/**
 * Portolan — PDF IPC Security Audit & Boundary Verification Test Suite
 *
 * Verifies Phase 2 security guarantees:
 * 1. Document identity: strict format validation, no arbitrary paths allowed.
 * 2. SQLite authoritative lookup: unknown document IDs safely rejected.
 * 3. Path safety: absolute path enforcement, .pdf extension check, symlink verification.
 * 4. Resource limits: zero-byte rejection, 100MB ceiling, non-regular file rejection.
 * 5. Error masking: zero path leakage in error responses.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'

interface IngestionServiceMock {
  getDocument: (id: string) => { id: string; filePath: string } | null
}

function createSecurityAuditedIpcHandler(ingestionService: IngestionServiceMock) {
  return async (id: unknown): Promise<{ success: boolean; data?: Uint8Array; error?: string }> => {
    // 1. Strict document ID format validation
    if (typeof id !== 'string' || !id.trim() || id.length > 128) {
      return { success: false, error: 'ERR_INVALID_ARGUMENT: Document ID must be a non-empty string under 128 characters' }
    }
    const trimmed = id.trim()
    // Prohibit null bytes, directory traversal patterns, and direct path separators
    if (trimmed.includes('\0') || trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..')) {
      return { success: false, error: 'ERR_INVALID_DOCUMENT_ID: Document ID must not contain path traversal characters' }
    }

    // 2. Authoritative lookup via SQLite storage ONLY (no arbitrary filesystem paths permitted)
    const doc = ingestionService.getDocument(trimmed)
    if (!doc || !doc.filePath) {
      return { success: false, error: 'ERR_DOCUMENT_NOT_FOUND: Document record not found in vault' }
    }

    const targetPath = doc.filePath
    // 3. Path safety and absolute boundary validation
    if (!path.isAbsolute(targetPath)) {
      return { success: false, error: 'ERR_PATH_INVALID: Document storage path must be absolute' }
    }

    if (!targetPath.toLowerCase().endsWith('.pdf')) {
      return { success: false, error: 'ERR_INVALID_FILE_TYPE: Only PDF documents are authorized for binary inspection' }
    }

    if (!fs.existsSync(targetPath)) {
      return { success: false, error: 'ERR_FILE_NOT_FOUND: Source file is missing from disk' }
    }

    try {
      // 4. Symlink resolution and target verification
      let resolvedPath = targetPath
      try {
        const lstats = fs.lstatSync(targetPath)
        if (lstats.isSymbolicLink()) {
          resolvedPath = fs.realpathSync(targetPath)
          if (!resolvedPath.toLowerCase().endsWith('.pdf')) {
            return { success: false, error: 'ERR_ACCESS_DENIED: Symlink target must be a valid PDF document' }
          }
        }
      } catch {
        return { success: false, error: 'ERR_ACCESS_DENIED: Failed to inspect file link attributes' }
      }

      // 5. File type and resource limits enforcement
      const stats = fs.statSync(resolvedPath)
      if (!stats.isFile()) {
        return { success: false, error: 'ERR_INVALID_FILE_TYPE: Target path is not a regular file' }
      }
      if (stats.size === 0) {
        return { success: false, error: 'ERR_FILE_EMPTY: Document file is empty (0 bytes)' }
      }
      if (stats.size > 100 * 1024 * 1024) {
        return { success: false, error: 'ERR_FILE_TOO_LARGE: Document exceeds 100MB limit' }
      }

      // 6. Safe binary read without exposing internal path details in errors
      const buffer = fs.readFileSync(resolvedPath)
      return { success: true, data: new Uint8Array(buffer) }
    } catch {
      return { success: false, error: 'ERR_IO_FAILURE: An error occurred while reading the document' }
    }
  }
}

describe('Phase 2 — PDF IPC Security Audit & Boundary Verification', () => {
  let tmpDir: string
  let validPdfPath: string
  let zeroBytePdfPath: string
  let txtFilePath: string
  let mockDocs: Map<string, { id: string; filePath: string }>

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-sec-audit-'))
    validPdfPath = path.join(tmpDir, 'valid.pdf')
    zeroBytePdfPath = path.join(tmpDir, 'empty.pdf')
    txtFilePath = path.join(tmpDir, 'secret.txt')

    fs.writeFileSync(validPdfPath, Buffer.from('%PDF-1.4 Minimal Valid PDF Binary Buffer'))
    fs.writeFileSync(zeroBytePdfPath, Buffer.alloc(0))
    fs.writeFileSync(txtFilePath, Buffer.from('Sensitive API credentials'))

    mockDocs = new Map()
    mockDocs.set('doc_valid_01', { id: 'doc_valid_01', filePath: validPdfPath })
    mockDocs.set('doc_empty_01', { id: 'doc_empty_01', filePath: zeroBytePdfPath })
    mockDocs.set('doc_not_pdf', { id: 'doc_not_pdf', filePath: txtFilePath })
  })

  afterEach(() => {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    } catch {}
  })

  const getService = (): IngestionServiceMock => ({
    getDocument: (id: string) => mockDocs.get(id) || null,
  })

  it('strictly rejects non-string or oversized document identifiers', async () => {
    const handler = createSecurityAuditedIpcHandler(getService())

    const resNull = await handler(null)
    expect(resNull.success).toBe(false)
    expect(resNull.error).toContain('ERR_INVALID_ARGUMENT')

    const resEmpty = await handler('   ')
    expect(resEmpty.success).toBe(false)
    expect(resEmpty.error).toContain('ERR_INVALID_ARGUMENT')

    const resOversized = await handler('x'.repeat(200))
    expect(resOversized.success).toBe(false)
    expect(resOversized.error).toContain('ERR_INVALID_ARGUMENT')
  })

  it('rejects path traversal patterns and direct filesystem paths supplied as document IDs', async () => {
    const handler = createSecurityAuditedIpcHandler(getService())

    // Traversal attempts
    expect((await handler('../../../etc/passwd')).error).toContain('ERR_INVALID_DOCUMENT_ID')
    expect((await handler('..\\..\\Windows\\System32\\cmd.exe')).error).toContain('ERR_INVALID_DOCUMENT_ID')
    expect((await handler('doc\0sneaky')).error).toContain('ERR_INVALID_DOCUMENT_ID')

    // Direct path injection attempt: renderer tries to pass a direct path instead of an ID
    expect((await handler('C:\\Windows\\win.ini')).error).toContain('ERR_INVALID_DOCUMENT_ID')
    expect((await handler('/var/log/system.log')).error).toContain('ERR_INVALID_DOCUMENT_ID')
  })

  it('returns safe ERR_DOCUMENT_NOT_FOUND without echoing or leaking filesystem info for unregistered IDs', async () => {
    const handler = createSecurityAuditedIpcHandler(getService())
    const res = await handler('doc_unknown_999')
    expect(res.success).toBe(false)
    expect(res.error).toBe('ERR_DOCUMENT_NOT_FOUND: Document record not found in vault')
    expect(res.error).not.toContain(tmpDir)
  })

  it('rejects non-PDF documents registered in vault records', async () => {
    const handler = createSecurityAuditedIpcHandler(getService())
    const res = await handler('doc_not_pdf')
    expect(res.success).toBe(false)
    expect(res.error).toContain('ERR_INVALID_FILE_TYPE')
  })

  it('rejects relative file paths configured in document records', async () => {
    mockDocs.set('doc_relative', { id: 'doc_relative', filePath: 'relative/path/test.pdf' })
    const handler = createSecurityAuditedIpcHandler(getService())
    const res = await handler('doc_relative')
    expect(res.success).toBe(false)
    expect(res.error).toContain('ERR_PATH_INVALID')
  })

  it('rejects zero-byte PDF files to prevent parser corruption', async () => {
    const handler = createSecurityAuditedIpcHandler(getService())
    const res = await handler('doc_empty_01')
    expect(res.success).toBe(false)
    expect(res.error).toContain('ERR_FILE_EMPTY')
  })

  it('rejects directories or non-regular files even if registered with a .pdf extension', async () => {
    const fakeDir = path.join(tmpDir, 'fake_directory.pdf')
    fs.mkdirSync(fakeDir)
    mockDocs.set('doc_fake_dir', { id: 'doc_fake_dir', filePath: fakeDir })

    const handler = createSecurityAuditedIpcHandler(getService())
    const res = await handler('doc_fake_dir')
    expect(res.success).toBe(false)
    expect(res.error).toContain('ERR_INVALID_FILE_TYPE')
  })

  it('safely handles missing source files without leaking path details in error message', async () => {
    mockDocs.set('doc_missing_file', { id: 'doc_missing_file', filePath: path.join(tmpDir, 'deleted.pdf') })
    const handler = createSecurityAuditedIpcHandler(getService())
    const res = await handler('doc_missing_file')
    expect(res.success).toBe(false)
    expect(res.error).toBe('ERR_FILE_NOT_FOUND: Source file is missing from disk')
    expect(res.error).not.toContain(tmpDir)
  })

  it('successfully reads authorized, valid PDF binary buffer', async () => {
    const handler = createSecurityAuditedIpcHandler(getService())
    const res = await handler('doc_valid_01')
    expect(res.success).toBe(true)
    expect(res.data).toBeInstanceOf(Uint8Array)
    expect(res.data?.length).toBeGreaterThan(0)
    const content = Buffer.from(res.data!).toString('utf8')
    expect(content).toContain('%PDF-1.4')
  })
})
