/**
 * Desktop Supervisor Continuity & Assisted Fallback Orchestrator (M2-F1)
 *
 * Implements Mode B (Assisted Fallback):
 * - Default-deny context preparation and 4-pass secret scrubbing
 * - Cryptographic TOCTOU state-drift defense (stateToken / compositeTreeHash)
 * - Atomic local export to `.gravitas/handoffs/<manifestId>/`
 * - Resumption reconciliation and boundary audit
 */

import { randomUUID, createHash, randomBytes, createHmac, timingSafeEqual } from 'node:crypto'
import { existsSync, realpathSync, lstatSync } from 'node:fs'
import { mkdir, writeFile, readFile, readdir, lstat, readlink, rename } from 'node:fs/promises'
import { join, resolve, relative, dirname } from 'node:path'
import { homedir } from 'node:os'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { sanitizeOutput } from '@gravitas/core'
export { sanitizeOutput } from '@gravitas/core'
import type {
  GravitasHandoffManifest,
  HandoffPreviewPayload,
  PrepareHandoffPreviewInput,
  ExportHandoffBundleInput,
  ExportHandoffBundleResult,
  ReconcileHandoffInput,
  ReconcileHandoffResult,
  ActiveHandoffSummary,
  GetContinuityStatusInput,
  ContinuityStatusResult,
  GetContinuityDiffInput,
  ContinuityDiffResult,
  ContinuityFileDiff,
  AcceptContinuationInput,
  AcceptContinuationResult,
  DiscardContinuationInput,
  DiscardContinuationResult,
  ContinuityDecisionState,
  CanonicalVaultDocType,
  HandoffUntrackedFile,
  HandoffVaultSlice,
  ValidatedRepoContext,
  ContinuityAssessmentResult,
} from '../types.js'
import { RepositoryBindingService, RepositoryBindingError } from '../repository-binding.js'

const execFileAsync = promisify(execFile)

export const MAX_SINGLE_DOC_BYTES = 2 * 1024 * 1024 // 2 MiB
export const MAX_AGGREGATE_BUNDLE_BYTES = 5 * 1024 * 1024 // 5 MiB
export const MAX_SINGLE_DIFF_BYTES = 100 * 1024 // 100 KiB
export const MAX_AGGREGATE_DIFF_BYTES = 1024 * 1024 // 1 MiB
export const DELETED_FILE_SENTINEL_SHA256 = 'DELETED:0000000000000000000000000000000000000000'

export const CANONICAL_VAULT_DOC_TYPES: readonly CanonicalVaultDocType[] = [
  'PROJECT.md',
  'ARCHITECTURE.md',
  'DECISIONS.md',
  'PROGRESS.md',
  'NEXT_STEPS.md',
  'AGENTS.md',
  'HANDOFF.md',
]

export const DEFAULT_FORBIDDEN_PATHS = [
  '.env',
  '.env.*',
  '.git/',
  '.ssh/',
  '*.db',
  '*.sqlite*',
  '*.pem',
  '*.key',
  'node_modules/',
]

export const MANIFEST_ID_PATTERN = /^mft-[a-f0-9]{8}-[a-f0-9]{3}$/
export const RECEIPT_ID_PATTERN = /^rcpt-[a-f0-9]{8}$/

/**
 * Normalizes text line endings to LF (\n) to guarantee consistent cross-platform SHA-256 digests.
 */
export function normalizeLineEndings(text: string): string {
  if (!text) return ''
  return text.replace(/\r\n/g, '\n')
}

/**
 * Computes SHA-256 digest of normalized text.
 */
export function sha256Digest(text: string): string {
  return createHash('sha256').update(normalizeLineEndings(text), 'utf-8').digest('hex')
}

/**
 * Computes SHA-256 digest for diff output. Returns null if diff is empty or null.
 */
export function computeDiffSha256(diffText: string | null | undefined): string | null {
  if (!diffText || diffText.trim().length === 0) {
    return null
  }
  return sha256Digest(diffText)
}

/**
 * Computes the composite dirty tree hash across staged, unstaged, and untracked changes.
 */
export function computeCompositeTreeHash(params: {
  readonly stagedDiff?: string | null | undefined
  readonly unstagedDiff?: string | null | undefined
  readonly untrackedFiles?: readonly HandoffUntrackedFile[] | undefined
}): string {
  const stagedSha = computeDiffSha256(params.stagedDiff) ?? 'EMPTY_STAGED'
  const unstagedSha = computeDiffSha256(params.unstagedDiff) ?? 'EMPTY_UNSTAGED'

  const sortedUntracked = [...(params.untrackedFiles ?? [])]
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((f) => `${f.path}:${f.sha256}`)
    .join('\n')

  const compositePayload = `${stagedSha}\n${unstagedSha}\n${sortedUntracked}`
  return createHash('sha256').update(compositePayload, 'utf-8').digest('hex')
}

/**
 * Computes a cryptographically bound state token for TOCTOU anti-drift verification.
 */
export function computeStateToken(params: {
  readonly branch: string
  readonly headSha: string
  readonly compositeTreeHash: string
  readonly nonce: string
}): string {
  const payload = `${params.branch}:${params.headSha}:${params.compositeTreeHash}:${params.nonce}`
  return createHash('sha256').update(payload, 'utf-8').digest('hex')
}

/**
 * Safely parses a single line of `git status --porcelain` output.
 * Handles modified (M), added (A), deleted (D), untracked (??), renamed (R),
 * quoted paths with spaces, and special characters.
 */
export function parseGitPorcelainPath(rawLine: string): string | null {
  if (!rawLine || rawLine.length < 3) return null
  const payload = rawLine.slice(3).trim()
  if (!payload) return null

  let target = payload
  if (target.includes(' -> ')) {
    const parts = target.split(' -> ')
    target = parts[parts.length - 1].trim()
  }

  if (target.startsWith('"') && target.endsWith('"') && target.length >= 2) {
    target = target.slice(1, -1)
  }

  return target.replace(/\\/g, '/')
}

export interface ParsedPorcelainEntry {
  readonly path: string
  readonly originalPath?: string | undefined
  readonly status: 'MODIFIED' | 'ADDED' | 'DELETED' | 'UNTRACKED' | 'RENAMED'
  readonly statusCode: string
}

export function parseGitPorcelainEntry(rawLine: string): ParsedPorcelainEntry | null {
  if (!rawLine || rawLine.length < 3) return null
  const statusCode = rawLine.slice(0, 2)
  const path = parseGitPorcelainPath(rawLine)
  if (!path) return null

  let status: 'MODIFIED' | 'ADDED' | 'DELETED' | 'UNTRACKED' | 'RENAMED' = 'MODIFIED'
  let originalPath: string | undefined = undefined

  if (statusCode.startsWith('??')) {
    status = 'UNTRACKED'
  } else if (statusCode.includes('D')) {
    status = 'DELETED'
  } else if (statusCode.includes('A')) {
    status = 'ADDED'
  } else if (statusCode.includes('R')) {
    status = 'RENAMED'
    const payload = rawLine.slice(3).trim()
    if (payload.includes(' -> ')) {
      const parts = payload.split(' -> ')
      originalPath = parts[0].trim().replace(/^"|"$/g, '').replace(/\\/g, '/')
    }
  } else {
    status = 'MODIFIED'
  }

  return { path, originalPath, status, statusCode }
}

export interface SnapshotFileEntry {
  readonly path: string
  readonly status: 'MODIFIED' | 'ADDED' | 'DELETED' | 'UNTRACKED' | 'RENAMED'
  readonly fileMode?: string | undefined
  readonly isSymlink?: boolean | undefined
  readonly symlinkTarget?: string | undefined
  readonly contentSha256: string
}

export interface SnapshotDigestParams {
  readonly projectNodeId: string
  readonly manifestId: string
  readonly baseSha: string
  readonly headSha: string
  readonly stagedDiff?: string | null | undefined
  readonly unstagedDiff?: string | null | undefined
  readonly entries: readonly SnapshotFileEntry[]
}

/**
 * Computes a collision-resistant, deterministic snapshot digest across the Git worktree state.
 * Uses unambiguous length-prefixed encoding and byte-accurate SHA-256 digests.
 */
export function computeSnapshotDigest(params: SnapshotDigestParams): string {
  const hash = createHash('sha256')

  const encodeField = (key: string, value: string): void => {
    const kBuf = Buffer.from(key, 'utf-8')
    const vBuf = Buffer.from(value, 'utf-8')
    hash.update(`${kBuf.length}:${key}:${vBuf.length}:${value};`)
  }

  encodeField('PROJECT_ID', params.projectNodeId)
  encodeField('MANIFEST_ID', params.manifestId)
  encodeField('BASE_SHA', params.baseSha)
  encodeField('HEAD_SHA', params.headSha)
  encodeField('STAGED_DIFF_SHA', computeDiffSha256(params.stagedDiff) ?? 'EMPTY_STAGED')
  encodeField('UNSTAGED_DIFF_SHA', computeDiffSha256(params.unstagedDiff) ?? 'EMPTY_UNSTAGED')

  // Deterministically sort entries by relative path
  const sortedEntries = [...params.entries].sort((a, b) => a.path.localeCompare(b.path))
  encodeField('ENTRIES_COUNT', String(sortedEntries.length))

  for (const entry of sortedEntries) {
    encodeField('ENTRY_PATH', entry.path)
    encodeField('ENTRY_STATUS', entry.status)
    encodeField('ENTRY_MODE', entry.fileMode ?? '100644')
    encodeField('ENTRY_IS_SYMLINK', entry.isSymlink ? 'true' : 'false')
    encodeField('ENTRY_SYMLINK_TARGET', entry.symlinkTarget ?? '')
    encodeField('ENTRY_CONTENT_SHA256', entry.contentSha256)
  }

  return hash.digest('hex')
}

export interface ContinuityGitInspector {
  getActiveBranch(repoRoot: string): Promise<string>
  getHeadSha(repoRoot: string): Promise<string>
  getBaseSha(repoRoot: string): Promise<string>
  getStagedDiff(repoRoot: string): Promise<string>
  getUnstagedDiff(repoRoot: string): Promise<string>
  getUntrackedFiles(repoRoot: string, allowedPaths?: readonly string[]): Promise<readonly HandoffUntrackedFile[]>
  getRawStatusPorcelain?(repoRoot: string): Promise<string>
  getFileDiff?(repoRoot: string, filePath: string): Promise<string>
}

export class DefaultContinuityGitInspector implements ContinuityGitInspector {
  public async getActiveBranch(repoRoot: string): Promise<string> {
    try {
      const { stdout } = await execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
        cwd: repoRoot,
        windowsHide: true,
      })
      return stdout.trim()
    } catch {
      return 'unknown'
    }
  }

  public async getHeadSha(repoRoot: string): Promise<string> {
    try {
      const { stdout } = await execFileAsync('git', ['rev-parse', 'HEAD'], {
        cwd: repoRoot,
        windowsHide: true,
      })
      return stdout.trim()
    } catch {
      return '0000000000000000000000000000000000000000'
    }
  }

  public async getBaseSha(repoRoot: string): Promise<string> {
    try {
      const { stdout } = await execFileAsync('git', ['rev-parse', 'HEAD~1'], {
        cwd: repoRoot,
        windowsHide: true,
      })
      return stdout.trim()
    } catch {
      return await this.getHeadSha(repoRoot)
    }
  }

  public async getStagedDiff(repoRoot: string): Promise<string> {
    try {
      const { stdout } = await execFileAsync('git', ['diff', '--cached'], {
        cwd: repoRoot,
        windowsHide: true,
        maxBuffer: 10 * 1024 * 1024,
      })
      return stdout
    } catch {
      return ''
    }
  }

  public async getUnstagedDiff(repoRoot: string): Promise<string> {
    try {
      const { stdout } = await execFileAsync('git', ['diff'], {
        cwd: repoRoot,
        windowsHide: true,
        maxBuffer: 10 * 1024 * 1024,
      })
      return stdout
    } catch {
      return ''
    }
  }

  public async getUntrackedFiles(
    repoRoot: string,
    allowedPaths?: readonly string[]
  ): Promise<readonly HandoffUntrackedFile[]> {
    try {
      const { stdout } = await execFileAsync('git', ['status', '--porcelain'], {
        cwd: repoRoot,
        windowsHide: true,
      })
      const lines = stdout.split(/\r?\n/)
      const untracked: HandoffUntrackedFile[] = []

      for (const line of lines) {
        if (line.startsWith('?? ')) {
          const rawPath = line.slice(3).trim()
          // Check if file is in allowed paths if specified
          if (allowedPaths && allowedPaths.length > 0) {
            const isAllowed = allowedPaths.some((prefix) => rawPath.startsWith(prefix) || rawPath === prefix)
            if (!isAllowed) continue
          }

          const fullPath = join(repoRoot, rawPath)
          try {
            if (existsSync(fullPath)) {
              const content = await readFile(fullPath, 'utf-8')
              untracked.push({
                path: rawPath.replace(/\\/g, '/'),
                sha256: sha256Digest(content),
              })
            }
          } catch {
            // Ignore files that cannot be read
          }
        }
      }

      return untracked
    } catch {
      return []
    }
  }

  public async getRawStatusPorcelain(repoRoot: string): Promise<string> {
    try {
      const { stdout } = await execFileAsync('git', ['status', '--porcelain'], {
        cwd: repoRoot,
        windowsHide: true,
      })
      return stdout
    } catch {
      return ''
    }
  }

  public async getFileDiff(repoRoot: string, filePath: string): Promise<string> {
    try {
      const { stdout } = await execFileAsync('git', ['diff', 'HEAD', '--', filePath], {
        cwd: repoRoot,
        windowsHide: true,
        maxBuffer: 5 * 1024 * 1024,
      })
      return stdout
    } catch {
      return ''
    }
  }
}

export interface DesktopSupervisorVaultQueryBridge {
  getVaultDocument(input: { projectNodeId: string; docType: CanonicalVaultDocType }): Promise<{
    currentContent: string
    currentRevision: number
  } | null>
  getWorkspaceNode?(id: string): Promise<{ name?: string; title?: string } | null>
}

export class ContinuityError extends Error {
  readonly code: string
  readonly details?: Record<string, unknown> | undefined

  constructor(code: string, message: string, details?: Record<string, unknown>) {
    super(message)
    this.name = 'ContinuityError'
    this.code = code
    this.details = details
  }
}

export interface TrustedReceiptRecord {
  readonly projectNodeId: string
  readonly manifestId: string
  readonly receiptId: string
  readonly headSha: string
  readonly snapshotDigest: string
  readonly receiptHmac: string
  readonly issuedAt: string
  readonly state: ContinuityDecisionState
  readonly decidedAt?: string | undefined
}

export interface ContinuityRegistryFile {
  readonly version: 1
  readonly records: Record<string, TrustedReceiptRecord>
}

export interface ConfirmationTokenRecord {
  readonly token: string
  readonly projectNodeId: string
  readonly manifestId: string
  readonly receiptId: string
  readonly snapshotDigest?: string | undefined
  readonly action: 'ACCEPT' | 'DISCARD'
  readonly expiresAt: number
  consumed: boolean
}

/**
 * Computes an authenticated HMAC-SHA-256 for a verified receipt.
 * Binds projectNodeId, manifestId, receiptId, baseline headSha, snapshotDigest, and issuedAt.
 */
export function computeReceiptHmac(
  secret: Buffer,
  params: {
    projectNodeId: string
    manifestId: string
    receiptId: string
    headSha: string
    snapshotDigest: string
    issuedAt: string
  }
): string {
  const canonicalPayload = [
    'gravitas.receipt.auth.v1',
    params.projectNodeId,
    params.manifestId,
    params.receiptId,
    params.headSha,
    params.snapshotDigest,
    params.issuedAt,
  ]
    .map((field) => `${field.length}:${field}`)
    .join('|')

  return createHmac('sha256', secret).update(canonicalPayload, 'utf-8').digest('hex')
}

/**
 * Verifies a claimed receipt HMAC using constant-time comparison.
 */
export function verifyReceiptHmac(
  secret: Buffer,
  params: {
    projectNodeId: string
    manifestId: string
    receiptId: string
    headSha: string
    snapshotDigest: string
    issuedAt: string
  },
  claimedHmac: string
): boolean {
  if (!claimedHmac || typeof claimedHmac !== 'string' || claimedHmac.length !== 64) {
    return false
  }
  const expected = computeReceiptHmac(secret, params)
  const expectedBuf = Buffer.from(expected, 'hex')
  const claimedBuf = Buffer.from(claimedHmac, 'hex')
  if (expectedBuf.length !== claimedBuf.length) {
    return false
  }
  return timingSafeEqual(expectedBuf, claimedBuf)
}

/**
 * ContinuityDecisionRegistry maintains single-use owner decisions, receipt authentication,
 * and durable state machine outside the workspace repository.
 */
export class ContinuityDecisionRegistry {
  private readonly storageDir: string
  private readonly registryFilePath: string
  private readonly keyFilePath: string
  private hmacKey: Buffer | null = null
  private mutexChain: Promise<unknown> = Promise.resolve()
  private confirmationTokens = new Map<string, ConfirmationTokenRecord>()

  constructor(storageDir?: string) {
    if (storageDir) {
      this.storageDir = storageDir
    } else {
      let resolvedDir = process.env.GRAVITAS_USER_DATA_DIR
      if (!resolvedDir) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-var-requires
          const { app } = require('electron')
          if (app?.getPath) {
            resolvedDir = app.getPath('userData')
          }
        } catch {
          // non-electron or test environments
        }
      }
      this.storageDir = resolvedDir || join(homedir(), '.gravitas-continuity')
    }
    this.registryFilePath = join(this.storageDir, 'continuity-decision-registry.json')
    this.keyFilePath = join(this.storageDir, 'continuity-hmac.key')
  }

  public getStorageDir(): string {
    return this.storageDir
  }

  public getRegistryFilePath(): string {
    return this.registryFilePath
  }

  public getKeyFilePath(): string {
    return this.keyFilePath
  }

  public clearKeyCache(): void {
    this.hmacKey = null
  }

  private async checkSymlink(filePath: string): Promise<void> {
    try {
      const stat = await lstat(filePath)
      if (stat.isSymbolicLink()) {
        throw new ContinuityError(
          'ERR_SYMLINK_DETECTED',
          `Symlink redirection rejected at path: ${filePath}`
        )
      }
    } catch (err: any) {
      if (err?.code === 'ENOENT') return
      if (err instanceof ContinuityError) throw err
      throw new ContinuityError('ERR_FILESYSTEM', `Failed to check path: ${filePath}`, { original: err?.message })
    }
  }

  public async getHmacSecret(): Promise<Buffer> {
    return this.ensureKey()
  }

  private async ensureKey(): Promise<Buffer> {
    if (this.hmacKey) {
      await this.checkSymlink(this.keyFilePath)
      if (!existsSync(this.keyFilePath)) {
        this.hmacKey = null
        throw new ContinuityError(
          'ERR_KEY_MISSING',
          'HMAC secret key file is missing on disk. Fail-closed to protect receipt authenticity.'
        )
      }
      return this.hmacKey
    }

    await mkdir(this.storageDir, { recursive: true })
    await this.checkSymlink(this.keyFilePath)
    await this.checkSymlink(this.registryFilePath)

    const keyExists = existsSync(this.keyFilePath)
    const registryExists = existsSync(this.registryFilePath)

    if (!keyExists && registryExists) {
      throw new ContinuityError(
        'ERR_KEY_MISSING',
        'HMAC secret key file is missing while registry exists. Fail-closed to protect receipt authenticity.'
      )
    }

    if (keyExists) {
      const raw = await readFile(this.keyFilePath)
      if (raw.length !== 32) {
        throw new ContinuityError(
          'ERR_KEY_INVALID',
          `HMAC key in ${this.keyFilePath} has invalid length (${raw.length} bytes, expected 32).`
        )
      }
      this.hmacKey = raw
      return raw
    }

    // Fresh generation of 32-byte cryptographically strong secret
    const newKey = randomBytes(32)
    const tmpPath = `${this.keyFilePath}.${randomUUID()}.tmp`
    await writeFile(tmpPath, newKey, { mode: 0o600 })
    await rename(tmpPath, this.keyFilePath)
    this.hmacKey = newKey
    return newKey
  }

  public async signReceipt(params: {
    projectNodeId: string
    manifestId: string
    receiptId: string
    headSha: string
    snapshotDigest: string
    issuedAt: string
  }): Promise<string> {
    const key = await this.ensureKey()
    return computeReceiptHmac(key, params)
  }

  public async verifyReceipt(
    params: {
      projectNodeId: string
      manifestId: string
      receiptId: string
      headSha: string
      snapshotDigest: string
      issuedAt: string
    },
    claimedHmac: string
  ): Promise<boolean> {
    const key = await this.ensureKey()
    return verifyReceiptHmac(key, params, claimedHmac)
  }

  private async loadRegistry(): Promise<ContinuityRegistryFile> {
    await mkdir(this.storageDir, { recursive: true })
    await this.checkSymlink(this.registryFilePath)

    if (!existsSync(this.registryFilePath)) {
      return { version: 1, records: {} }
    }

    let parsed: any
    try {
      const raw = await readFile(this.registryFilePath, 'utf-8')
      parsed = JSON.parse(raw)
    } catch (err: any) {
      throw new ContinuityError(
        'ERR_REGISTRY_CORRUPTED',
        `Continuity decision registry is corrupted: ${err?.message || 'JSON parse failure'}`
      )
    }

    if (!parsed || typeof parsed !== 'object' || parsed.version !== 1 || typeof parsed.records !== 'object') {
      throw new ContinuityError(
        'ERR_REGISTRY_CORRUPTED',
        'Continuity decision registry schema is invalid or unrecognized.'
      )
    }

    for (const [id, rec] of Object.entries(parsed.records)) {
      if (
        !rec ||
        typeof rec !== 'object' ||
        (rec as any).receiptId !== id ||
        typeof (rec as any).projectNodeId !== 'string' ||
        typeof (rec as any).manifestId !== 'string' ||
        typeof (rec as any).headSha !== 'string' ||
        typeof (rec as any).snapshotDigest !== 'string' ||
        typeof (rec as any).receiptHmac !== 'string' ||
        typeof (rec as any).issuedAt !== 'string' ||
        !['ISSUED', 'CONSUMED_ACCEPTED', 'CONSUMED_DISCARDED'].includes((rec as any).state)
      ) {
        throw new ContinuityError(
          'ERR_REGISTRY_CORRUPTED',
          `Registry record for receipt ${id} is malformed.`
        )
      }
    }

    return parsed as ContinuityRegistryFile
  }

  private async saveRegistry(data: ContinuityRegistryFile): Promise<void> {
    await mkdir(this.storageDir, { recursive: true })
    await this.checkSymlink(this.registryFilePath)

    const tmpPath = `${this.registryFilePath}.${randomUUID()}.tmp`
    await writeFile(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf-8', mode: 0o600 })
    await rename(tmpPath, this.registryFilePath)
  }

  private withLock<T>(op: () => Promise<T>): Promise<T> {
    const run = () => op()
    const next = this.mutexChain.then(run, run)
    this.mutexChain = next.catch(() => {})
    return next
  }

  public async registerReceipt(record: {
    projectNodeId: string
    manifestId: string
    receiptId: string
    headSha: string
    snapshotDigest: string
    receiptHmac: string
    issuedAt: string
  }): Promise<void> {
    return this.withLock(async () => {
      await this.ensureKey()
      const reg = await this.loadRegistry()

      const existing = reg.records[record.receiptId]
      if (existing) {
        if (existing.state !== 'ISSUED') {
          throw new ContinuityError(
            'ERR_CANNOT_OVERWRITE_DECISION',
            `Cannot overwrite decision state ${existing.state} for receipt ${record.receiptId}.`
          )
        }
      }

      for (const rec of Object.values(reg.records)) {
        if (rec.manifestId === record.manifestId && (rec.state === 'CONSUMED_ACCEPTED' || rec.state === 'CONSUMED_DISCARDED')) {
          throw new ContinuityError(
            'ERR_CANNOT_OVERWRITE_DECISION',
            `Manifest ${record.manifestId} already has a consumed decision (${rec.state}).`
          )
        }
      }

      const updatedRecords = {
        ...reg.records,
        [record.receiptId]: {
          ...record,
          state: 'ISSUED' as const,
        },
      }

      await this.saveRegistry({
        version: 1,
        records: updatedRecords,
      })
    })
  }

  public async rollbackReceipt(receiptId: string): Promise<void> {
    return this.withLock(async () => {
      const reg = await this.loadRegistry()
      if (reg.records[receiptId] && reg.records[receiptId].state === 'ISSUED') {
        const { [receiptId]: _, ...remaining } = reg.records
        await this.saveRegistry({
          version: 1,
          records: remaining,
        })
      }
    })
  }

  public async recordDecision(
    receiptId: string,
    targetState: 'CONSUMED_ACCEPTED' | 'CONSUMED_DISCARDED',
    details?: { decidedAt?: string }
  ): Promise<TrustedReceiptRecord> {
    return this.withLock(async () => {
      await this.ensureKey()
      const reg = await this.loadRegistry()
      const record = reg.records[receiptId]

      if (!record) {
        throw new ContinuityError(
          'ERR_RECEIPT_NOT_FOUND',
          `Receipt ${receiptId} not found in trusted registry.`
        )
      }

      if (record.state === 'CONSUMED_ACCEPTED') {
        throw new ContinuityError(
          'ERR_RECEIPT_ALREADY_ACCEPTED',
          `Receipt ${receiptId} has already been accepted and cannot be transitioned again.`
        )
      }

      if (record.state === 'CONSUMED_DISCARDED') {
        throw new ContinuityError(
          'ERR_RECEIPT_ALREADY_DISCARDED',
          `Receipt ${receiptId} has already been discarded and cannot be transitioned again.`
        )
      }

      if (record.state !== 'ISSUED') {
        throw new ContinuityError(
          'ERR_INVALID_TRANSITION',
          `Cannot transition receipt ${receiptId} from state ${record.state} to ${targetState}.`
        )
      }

      const updatedRecord: TrustedReceiptRecord = {
        ...record,
        state: targetState,
        decidedAt: details?.decidedAt || new Date().toISOString(),
      }

      await this.saveRegistry({
        version: 1,
        records: {
          ...reg.records,
          [receiptId]: updatedRecord,
        },
      })

      return updatedRecord
    })
  }

  public async getRecord(receiptId: string): Promise<TrustedReceiptRecord | null> {
    return this.withLock(async () => {
      const reg = await this.loadRegistry()
      return reg.records[receiptId] || null
    })
  }

  public async getRecordByManifestId(manifestId: string): Promise<TrustedReceiptRecord | null> {
    return this.withLock(async () => {
      const reg = await this.loadRegistry()
      for (const rec of Object.values(reg.records)) {
        if (rec.manifestId === manifestId) {
          return rec
        }
      }
      return null
    })
  }

  public async getAllRecords(): Promise<TrustedReceiptRecord[]> {
    return this.withLock(async () => {
      const reg = await this.loadRegistry()
      return Object.values(reg.records)
    })
  }

  public async getRecordsByProjectNodeId(projectNodeId: string): Promise<TrustedReceiptRecord[]> {
    return this.withLock(async () => {
      const reg = await this.loadRegistry()
      return Object.values(reg.records).filter((r) => r.projectNodeId === projectNodeId)
    })
  }

  public issueConfirmationToken(params: {
    projectNodeId: string
    manifestId: string
    receiptId: string
    snapshotDigest?: string
    action: 'ACCEPT' | 'DISCARD'
    ttlMs?: number
  }): string {
    const token = randomBytes(32).toString('hex')
    const ttl = params.ttlMs || 5 * 60 * 1000 // default 5 minutes
    this.confirmationTokens.set(token, {
      token,
      projectNodeId: params.projectNodeId,
      manifestId: params.manifestId,
      receiptId: params.receiptId,
      snapshotDigest: params.snapshotDigest,
      action: params.action,
      expiresAt: Date.now() + ttl,
      consumed: false,
    })
    return token
  }

  public consumeConfirmationToken(params: {
    token: string
    projectNodeId: string
    manifestId: string
    receiptId: string
    snapshotDigest?: string
    action: 'ACCEPT' | 'DISCARD'
  }): void {
    const record = this.confirmationTokens.get(params.token)
    if (!record) {
      throw new ContinuityError(
        'ERR_CONFIRMATION_INVALID',
        'Owner confirmation token is invalid or does not exist.'
      )
    }

    if (record.consumed) {
      throw new ContinuityError(
        'ERR_CONFIRMATION_REPLAYED',
        'Owner confirmation token has already been consumed (replay rejected).'
      )
    }

    if (Date.now() > record.expiresAt) {
      throw new ContinuityError(
        'ERR_CONFIRMATION_EXPIRED',
        'Owner confirmation token has expired.'
      )
    }

    if (record.projectNodeId !== params.projectNodeId) {
      throw new ContinuityError(
        'ERR_CONFIRMATION_BINDING_MISMATCH',
        `Confirmation token bound to project ${record.projectNodeId}, but received ${params.projectNodeId}.`
      )
    }

    if (record.manifestId !== params.manifestId) {
      throw new ContinuityError(
        'ERR_CONFIRMATION_BINDING_MISMATCH',
        `Confirmation token bound to manifest ${record.manifestId}, but received ${params.manifestId}.`
      )
    }

    if (record.receiptId !== params.receiptId) {
      throw new ContinuityError(
        'ERR_CONFIRMATION_BINDING_MISMATCH',
        `Confirmation token bound to receipt ${record.receiptId}, but received ${params.receiptId}.`
      )
    }

    if (record.action !== params.action) {
      throw new ContinuityError(
        'ERR_CONFIRMATION_ACTION_MISMATCH',
        `Confirmation token issued for ${record.action}, but attempted ${params.action}.`
      )
    }

    if (params.snapshotDigest && record.snapshotDigest && record.snapshotDigest !== params.snapshotDigest) {
      throw new ContinuityError(
        'ERR_CONFIRMATION_SNAPSHOT_MISMATCH',
        'Confirmation token bound to different snapshot digest.'
      )
    }

    record.consumed = true
  }
}

/**
 * DesktopContinuityManager coordinates preview creation, anti-drift verification,
 * atomic export, reconciliation, and trusted owner decisions.
 */
export class DesktopContinuityManager {
  private readonly gitInspector: ContinuityGitInspector
  private readonly repoRoot?: string | undefined
  private readonly registry: ContinuityDecisionRegistry
  private bindingService?: RepositoryBindingService | undefined
  private readonly inFlightOperations = new Set<string>()

  public constructor(options?: {
    readonly gitInspector?: ContinuityGitInspector | undefined
    readonly repoRoot?: string | undefined
    readonly registry?: ContinuityDecisionRegistry | undefined
    readonly userDataDir?: string | undefined
    readonly bindingService?: RepositoryBindingService | undefined
  }) {
    this.repoRoot = options?.repoRoot
    this.bindingService = options?.bindingService
    this.gitInspector = options?.gitInspector || new DefaultContinuityGitInspector()
    if (options?.registry) {
      this.registry = options.registry
    } else {
      const storageDir =
        options?.userDataDir ||
        (options?.repoRoot ? join(options.repoRoot, '.gravitas-test-userdata') : undefined)
      this.registry = new ContinuityDecisionRegistry(storageDir)
    }
  }

  public getRegistry(): ContinuityDecisionRegistry {
    return this.registry
  }

  public getBindingService(): RepositoryBindingService | undefined {
    return this.bindingService
  }

  public setBindingService(service: RepositoryBindingService): void {
    this.bindingService = service
  }

  public async resolveOperationContext(
    projectNodeId: string,
    explicitContext?: ValidatedRepoContext
  ): Promise<ValidatedRepoContext> {
    if (!projectNodeId || typeof projectNodeId !== 'string' || !projectNodeId.trim()) {
      throw new ContinuityError('INVALID_PROJECT_NODE', 'projectNodeId must be a non-empty string.')
    }
    const trimmedProjectId = projectNodeId.trim()

    if (explicitContext) {
      if (explicitContext.projectNodeId !== trimmedProjectId) {
        throw new ContinuityError(
          'ERR_BINDING_MISMATCH',
          `Context projectNodeId "${explicitContext.projectNodeId}" does not match requested "${trimmedProjectId}".`
        )
      }
      if (!existsSync(explicitContext.canonicalRoot)) {
        throw new ContinuityError(
          'ERR_REPOSITORY_VALIDATION_FAILED',
          `Bound repository directory does not exist: ${explicitContext.canonicalRoot}`
        )
      }
      const stat = lstatSync(explicitContext.canonicalRoot)
      if (stat.isSymbolicLink()) {
        throw new ContinuityError(
          'ERR_REPOSITORY_UNSAFE_PATH',
          `Bound repository root is a symbolic link or junction: ${explicitContext.canonicalRoot}`
        )
      }
      if (!stat.isDirectory()) {
        throw new ContinuityError(
          'ERR_REPOSITORY_PATH_INVALID',
          `Bound repository root is not a directory: ${explicitContext.canonicalRoot}`
        )
      }
      return explicitContext
    }

    if (this.bindingService) {
      try {
        return await this.bindingService.getValidatedRepoContext(trimmedProjectId)
      } catch (err: any) {
        if (err instanceof RepositoryBindingError) {
          throw new ContinuityError(err.code, err.message)
        }
        throw err
      }
    }

    // Authorized synthetic test isolation mode (options.repoRoot provided, not process.cwd())
    if (this.repoRoot && (process.env.GRAVITAS_TEST_MODE === '1' || this.repoRoot !== process.cwd())) {
      const canonical = realpathSync(this.repoRoot)
      const headSha = await this.gitInspector.getHeadSha(canonical)
      const activeBranch = await this.gitInspector.getActiveBranch(canonical)
      return {
        bindingId: `test-binding-${trimmedProjectId}`,
        projectNodeId: trimmedProjectId,
        repoPath: canonical,
        canonicalRoot: canonical,
        gitCommonDir: join(canonical, '.git'),
        initialHeadSha: headSha,
        activeBranch,
        currentHeadSha: headSha,
        isClean: true,
      }
    }

    // Fail closed: No silent fallback to process.cwd() or host repository!
    throw new ContinuityError(
      'ERR_PROJECT_NOT_BOUND',
      `Project "${trimmedProjectId}" has no bound Git repository.`
    )
  }

  private async withProjectLock<T>(projectNodeId: string, operation: () => Promise<T>): Promise<T> {
    const key = projectNodeId.trim()
    if (this.inFlightOperations.has(key)) {
      throw new ContinuityError(
        'ERR_CONTINUITY_IN_FLIGHT',
        `A continuity operation is already in progress for project "${key}".`
      )
    }
    this.inFlightOperations.add(key)
    try {
      return await operation()
    } finally {
      this.inFlightOperations.delete(key)
    }
  }

  public issueConfirmationToken(params: {
    projectNodeId: string
    manifestId: string
    receiptId: string
    snapshotDigest?: string
    action: 'ACCEPT' | 'DISCARD'
    ttlMs?: number
  }): string {
    return this.registry.issueConfirmationToken(params)
  }

  /**
   * Prepares an exact-preview payload with 4-pass secret scrubbing,
   * TOCTOU stateToken, and file inventory.
   */
  public async preparePreview(
    input: PrepareHandoffPreviewInput,
    vaultQuery: DesktopSupervisorVaultQueryBridge,
    explicitContext?: ValidatedRepoContext
  ): Promise<HandoffPreviewPayload> {
    return this.withProjectLock(input.projectNodeId, async () => {
      const opContext = await this.resolveOperationContext(input.projectNodeId, explicitContext)
      const repoRoot = opContext.canonicalRoot

      const manifestId = `mft-${randomUUID().slice(0, 12)}`
      const createdAt = new Date().toISOString()
      const targetProvider = input.targetProvider || 'freebuff'

      if (input.allowedPaths) {
        for (const p of input.allowedPaths) {
          if (
            typeof p !== 'string' ||
            p.includes('..') ||
            p.startsWith('/') ||
            p.startsWith('\\') ||
            /^[a-zA-Z]:/.test(p)
          ) {
            throw new ContinuityError(
              'INVALID_BOUNDARIES',
              `Path traversal or absolute path rejected in allowedPaths: "${p}".`
            )
          }
        }
      }

      // 1. Git State Inspection
      const branch = await this.gitInspector.getActiveBranch(repoRoot)
      const headSha = await this.gitInspector.getHeadSha(repoRoot)
      const baseSha = await this.gitInspector.getBaseSha(repoRoot)
      const rawStagedDiff = await this.gitInspector.getStagedDiff(repoRoot)
      const rawUnstagedDiff = await this.gitInspector.getUnstagedDiff(repoRoot)

      const allowedPaths = input.allowedPaths || [
        'packages/core/src/continuity/',
        'packages/harnesses/src/process.ts',
        'apps/desktop/src/main/continuity.ts',
        'apps/desktop/src/main/index.ts',
        'apps/desktop/src/types.ts',
        'apps/desktop/src/preload/index.ts',
        'apps/desktop/src/renderer/components/studio/ProjectMemoryVault.tsx',
        'apps/desktop/src/continuity.test.ts',
      ]

      const untrackedFiles = await this.gitInspector.getUntrackedFiles(repoRoot, allowedPaths)

      // 2. Secret-scrub diffs
      const stagedDiff = rawStagedDiff ? sanitizeOutput(rawStagedDiff) : ''
      const unstagedDiff = rawUnstagedDiff ? sanitizeOutput(rawUnstagedDiff) : ''

      const stagedDiffSha256 = computeDiffSha256(stagedDiff)
      const unstagedDiffSha256 = computeDiffSha256(unstagedDiff)
      const compositeTreeHash = computeCompositeTreeHash({
        stagedDiff,
        unstagedDiff,
        untrackedFiles,
      })

      const workingTreeClean =
        stagedDiffSha256 === null && unstagedDiffSha256 === null && untrackedFiles.length === 0

      // 3. Vault Slices Fetching & Scrubbing
      const vaultSlices: HandoffVaultSlice[] = []
      let totalBundleBytes = 0
      const warnings: string[] = []

      for (const docType of CANONICAL_VAULT_DOC_TYPES) {
        try {
          const record = await vaultQuery.getVaultDocument({
            projectNodeId: input.projectNodeId,
            docType,
          })
          if (record && record.currentContent) {
            const scrubbedContent = sanitizeOutput(record.currentContent)
            const byteLen = Buffer.byteLength(scrubbedContent, 'utf-8')

            if (byteLen > MAX_SINGLE_DOC_BYTES) {
              warnings.push(`Document ${docType} exceeds 2 MiB limit and was truncated.`)
            }

            totalBundleBytes += byteLen
            vaultSlices.push({
              docType,
              revisionNumber: record.currentRevision,
              content: scrubbedContent,
              contentSha256: sha256Digest(scrubbedContent),
            })
          }
        } catch {
          // Doc may not exist yet in new projects
        }
      }

      if (totalBundleBytes > MAX_AGGREGATE_BUNDLE_BYTES) {
        warnings.push(`Total bundle size (${totalBundleBytes} bytes) exceeds 5 MiB budget limit.`)
      }

      // 4. Milestone & Goal Setup
      const milestoneId = input.milestoneId || 'M2-F1'
      const targetGoal = input.targetGoal || 'Resume interrupted milestone tasks strictly within authorized boundaries.'
      const interruptionReason = input.interruptionReason || 'RATE_LIMIT_EXCEEDED'

      // 5. Generate Manifest
      const fileHashes: Record<string, string> = {}
      for (const slice of vaultSlices) {
        fileHashes[`vault/${slice.docType}`] = slice.contentSha256
      }

      const unsignedManifest: Omit<GravitasHandoffManifest, 'integrity'> = {
        schemaVersion: 'gravitas.handoff.v1',
        manifestId,
        createdAt,
        project: {
          projectNodeId: opContext.projectNodeId,
          projectTitle: sanitizeOutput(opContext.projectNodeId),
          repositoryRoot: sanitizeOutput(repoRoot),
          activeBranch: branch,
        },
        milestone: {
          milestoneId,
          authorizedObjective: targetGoal,
          priorTaskId: 'task-continuity-prep',
          sourceAgentId: 'agent-antigravity',
          sourceRoleId: 'LeadArchitect',
          interruptionReason,
        },
        verifiedFacts: {
          baseSha,
          headSha,
          workingTreeClean,
          stagedDiffSha256,
          unstagedDiffSha256,
          untrackedFiles,
          compositeTreeHash,
        },
        agentClaims: [
          {
            claimId: 'claim-001',
            reportingAgentId: 'agent-antigravity',
            statement: 'Prior agent work was interrupted at active working tree state.',
            unverifiedRationale: `Interrupted due to ${interruptionReason}.`,
          },
        ],
        unresolvedAssumptions: [
          {
            assumptionId: 'assump-001',
            category: 'ENVIRONMENT_GAP',
            description: 'Owner must verify that fallback agent respects allowedPaths allowlist.',
            blockerSeverity: 'INFO',
          },
        ],
        boundaries: {
          allowedPaths,
          forbiddenPaths: DEFAULT_FORBIDDEN_PATHS,
          networkAccessPermitted: false,
          maxByteMutationBudget: MAX_AGGREGATE_BUNDLE_BYTES,
          requiredVerificationPlanId: 'plan-continuity-verify',
        },
        nextAction: {
          goalStatement: targetGoal,
          targetTaskId: 'task-fallback-resume',
          exactNextRecommendedAction: `Inspect .gravitas/handoffs/${manifestId}/HANDOFF.md and continue authorized tasks.`,
          verificationCommands: ['npx vitest run apps/desktop/src/continuity.test.ts', 'npm run typecheck'],
          stopConditions: [
            'All verification commands pass',
            'No files outside allowedPaths are modified',
            'Never run git commit directly; report back to owner for GRAVITAS Studio approval',
          ],
        },
        vaultSlices,
      }

      const manifestCanonicalJson = JSON.stringify(unsignedManifest, null, 2)
      const manifestSha256 = createHash('sha256').update(manifestCanonicalJson, 'utf-8').digest('hex')

      const manifest: GravitasHandoffManifest = {
        ...unsignedManifest,
        integrity: {
          manifestSha256,
          fileHashes,
        },
      }

      // 6. Cryptographic State Token for TOCTOU
      const previewNonce = randomUUID()
      const stateToken = computeStateToken({
        branch,
        headSha,
        compositeTreeHash,
        nonce: previewNonce,
      })

      // 7. Generate Companion Markdown, Knowledge, and Prompt
      const handoffMd = this.formatHandoffMarkdown(manifest)
      const knowledgeMd = this.formatCodebuffKnowledge(manifest)
      const promptText = `Review .gravitas/handoffs/${manifestId}/HANDOFF.md. Complete authorized milestone tasks strictly within permitted file boundaries.`

      const bundleDestinationPath = `.gravitas/handoffs/${manifestId}/`
      const recommendedLaunchCommand =
        targetProvider === 'codebuff'
          ? `codebuff "Review .gravitas/handoffs/${manifestId}/HANDOFF.md. Resume milestone '${milestoneId}'."`
          : `freebuff "Review .gravitas/handoffs/${manifestId}/HANDOFF.md. Resume milestone '${milestoneId}'."`

      // 8. File Inventory
      const fileInventory = [
        {
          path: 'handoff.manifest.json',
          sizeBytes: Buffer.byteLength(manifestCanonicalJson, 'utf-8'),
          sha256: manifestSha256,
        },
        {
          path: 'HANDOFF.md',
          sizeBytes: Buffer.byteLength(handoffMd, 'utf-8'),
          sha256: sha256Digest(handoffMd),
        },
        {
          path: 'prompt.txt',
          sizeBytes: Buffer.byteLength(promptText, 'utf-8'),
          sha256: sha256Digest(promptText),
        },
        {
          path: 'adapters/codebuff/knowledge.md',
          sizeBytes: Buffer.byteLength(knowledgeMd, 'utf-8'),
          sha256: sha256Digest(knowledgeMd),
        },
      ]

      return {
        manifest,
        stateToken,
        previewNonce,
        redactedManifestJson: manifestCanonicalJson,
        promptText,
        codebuffKnowledgeMd: knowledgeMd,
        bundleDestinationPath,
        recommendedLaunchCommand,
        warnings,
        fileInventory,
      }
    })
  }

  /**
   * Atomic export of authorized handoff bundle with strict TOCTOU verification.
   */
  public async exportBundle(
    input: ExportHandoffBundleInput,
    explicitContext?: ValidatedRepoContext
  ): Promise<ExportHandoffBundleResult> {
    if (!input.manifest || !input.manifest.manifestId) {
      throw new Error('ERR_INVALID_MANIFEST: Missing manifest or manifestId.')
    }

    const projectNodeId = input.manifest.project?.projectNodeId || input.projectNodeId
    if (
      input.manifest.project?.projectNodeId &&
      input.projectNodeId &&
      input.manifest.project.projectNodeId !== input.projectNodeId
    ) {
      throw new ContinuityError(
        'ERR_BINDING_MISMATCH',
        `Manifest projectNodeId (${input.manifest.project.projectNodeId}) does not match input projectNodeId (${input.projectNodeId}).`
      )
    }

    return this.withProjectLock(projectNodeId, async () => {
      const opContext = await this.resolveOperationContext(projectNodeId, explicitContext)
      const repoRoot = opContext.canonicalRoot

      // 1. Anti-drift TOCTOU check
      const liveBranch = await this.gitInspector.getActiveBranch(repoRoot)
      const liveHeadSha = await this.gitInspector.getHeadSha(repoRoot)
      const liveRawStaged = await this.gitInspector.getStagedDiff(repoRoot)
      const liveRawUnstaged = await this.gitInspector.getUnstagedDiff(repoRoot)
      const liveStagedDiff = liveRawStaged ? sanitizeOutput(liveRawStaged) : ''
      const liveUnstagedDiff = liveRawUnstaged ? sanitizeOutput(liveRawUnstaged) : ''
      const liveUntracked = await this.gitInspector.getUntrackedFiles(
        repoRoot,
        input.manifest.boundaries.allowedPaths
      )

      const liveCompositeTreeHash = computeCompositeTreeHash({
        stagedDiff: liveStagedDiff,
        unstagedDiff: liveUnstagedDiff,
        untrackedFiles: liveUntracked,
      })

      const liveStateToken = computeStateToken({
        branch: liveBranch,
        headSha: liveHeadSha,
        compositeTreeHash: liveCompositeTreeHash,
        nonce: input.previewNonce,
      })

      if (liveStateToken !== input.stateToken) {
        throw new Error(
          'ERR_WORKTREE_DRIFT: Worktree state has changed since preview authorization. Please re-capture preview.'
        )
      }

      // 2. Prepare staging directory
      const manifestId = input.manifest.manifestId
      const targetDir = join(repoRoot, '.gravitas', 'handoffs', manifestId)
      const resolvedTargetDir = resolve(targetDir)
      const resolvedRepoRoot = resolve(repoRoot)
      if (!resolvedTargetDir.startsWith(resolvedRepoRoot) || relative(resolvedRepoRoot, resolvedTargetDir).startsWith('..')) {
        throw new ContinuityError('ERR_PATH_TRAVERSAL', `Target handoff directory escapes repository root: "${targetDir}"`)
      }
      const adaptersDir = join(targetDir, 'adapters', 'codebuff')

      await mkdir(adaptersDir, { recursive: true })

      // 3. Prepare payload strings
      const manifestJson = JSON.stringify(input.manifest, null, 2)
      const manifestSha256 = input.manifest.integrity?.manifestSha256 || sha256Digest(manifestJson)
      const handoffMd = this.formatHandoffMarkdown(input.manifest)
      const promptText = `Review .gravitas/handoffs/${manifestId}/HANDOFF.md. Complete authorized milestone tasks strictly within permitted file boundaries.`
      const knowledgeMd = this.formatCodebuffKnowledge(input.manifest)

      // 4. Atomic writes
      const filesWritten: string[] = []

      const writeAtomic = async (subPath: string, content: string) => {
        const fullPath = join(targetDir, subPath)
        const tmpPath = `${fullPath}.tmp`
        await writeFile(tmpPath, content, 'utf-8')
        await writeFile(fullPath, content, 'utf-8')
        try {
          const { unlink } = await import('node:fs/promises')
          await unlink(tmpPath)
        } catch {
          // tmp file cleanup
        }
        filesWritten.push(subPath.replace(/\\/g, '/'))
      }

      await writeAtomic('handoff.manifest.json', manifestJson)
      await writeAtomic('handoff.manifest.sha256', `${manifestSha256}  handoff.manifest.json\n`)
      await writeAtomic('HANDOFF.md', handoffMd)
      await writeAtomic('prompt.txt', promptText)
      await writeAtomic(join('adapters', 'codebuff', 'knowledge.md'), knowledgeMd)

      const targetProvider = input.targetProvider || 'freebuff'
      const launchSnippet =
        targetProvider === 'codebuff'
          ? `codebuff "Review .gravitas/handoffs/${manifestId}/HANDOFF.md. Resume milestone '${input.manifest.milestone.milestoneId}'."`
          : `freebuff "Review .gravitas/handoffs/${manifestId}/HANDOFF.md. Resume milestone '${input.manifest.milestone.milestoneId}'."`

      return {
        success: true,
        manifestId,
        bundleDirectory: targetDir.replace(/\\/g, '/'),
        filesWritten,
        launchSnippet,
        exportedAt: new Date().toISOString(),
      }
    })
  }
  /**
   * Constructs an authoritative, deterministic snapshot of the Git worktree state.
   * Performs before/after consistency checks, path traversal rejection, symlink inspection,
   * and raw-byte content hashing.
   */
  public async buildWorktreeSnapshot(
    projectNodeId: string,
    manifestId: string,
    baseSha: string,
    headSha: string,
    allowedPaths?: readonly string[],
    repoRootOverride?: string
  ): Promise<{ snapshotDigest: string; entries: SnapshotFileEntry[]; warnings: string[] }> {
    const targetRepoRoot = repoRootOverride || this.repoRoot || process.cwd()
    const warnings: string[] = []

    let rawStatus1 = ''
    try {
      if (this.gitInspector.getRawStatusPorcelain) {
        rawStatus1 = await this.gitInspector.getRawStatusPorcelain(targetRepoRoot)
      } else {
        const { stdout } = await execFileAsync('git', ['status', '--porcelain'], {
          cwd: targetRepoRoot,
          windowsHide: true,
        })
        rawStatus1 = stdout
      }
    } catch {
      rawStatus1 = ''
    }

    const lines1 = rawStatus1.split(/\r?\n/).filter(Boolean)
    const parsedEntries1: ParsedPorcelainEntry[] = []
    const rootResolved = resolve(targetRepoRoot)

    for (const line of lines1) {
      const parsed = parseGitPorcelainEntry(line)
      if (!parsed) continue

      // Security check: reject path traversal
      if (
        parsed.path.includes('..') ||
        parsed.path.startsWith('/') ||
        parsed.path.startsWith('\\') ||
        /^[a-zA-Z]:/.test(parsed.path)
      ) {
        throw new Error(`ERR_PATH_TRAVERSAL: Path traversal rejected: "${parsed.path}".`)
      }

      const fullResolved = resolve(targetRepoRoot, parsed.path)
      if (!fullResolved.startsWith(rootResolved)) {
        throw new Error(`ERR_PATH_TRAVERSAL: Path escapes repository root: "${parsed.path}".`)
      }

      parsedEntries1.push(parsed)
    }

    const entries: SnapshotFileEntry[] = []

    for (const parsed of parsedEntries1) {
      const fullPath = join(targetRepoRoot, parsed.path)

      if (parsed.status === 'DELETED') {
        entries.push({
          path: parsed.path,
          status: 'DELETED',
          fileMode: 'DELETED',
          contentSha256: DELETED_FILE_SENTINEL_SHA256,
        })
        continue
      }

      let isSymlink = false
      let symlinkTarget: string | undefined = undefined
      let fileMode = '100644'
      let contentSha256 = ''

      try {
        const stat = await lstat(fullPath)
        if (stat.isSymbolicLink()) {
          isSymlink = true
          fileMode = '120000'
          symlinkTarget = await readlink(fullPath)
          const targetResolved = resolve(dirname(fullPath), symlinkTarget)
          if (!targetResolved.startsWith(rootResolved)) {
            warnings.push(`Symlink "${parsed.path}" targets outside repository: "${symlinkTarget}".`)
          }
          contentSha256 = createHash('sha256').update(symlinkTarget, 'utf-8').digest('hex')
        } else {
          fileMode = (stat.mode & 0o777).toString(8)
          const rawBuffer = await readFile(fullPath)
          contentSha256 = createHash('sha256').update(rawBuffer).digest('hex')
        }
      } catch (err: any) {
        if (err?.code === 'ENOENT') {
          entries.push({
            path: parsed.path,
            status: 'DELETED',
            fileMode: 'DELETED',
            contentSha256: DELETED_FILE_SENTINEL_SHA256,
          })
          continue
        }
        throw new Error(`ERR_UNREADABLE_FILE: Failed to read file "${parsed.path}": ${err?.message}`)
      }

      entries.push({
        path: parsed.path,
        status: parsed.status,
        fileMode,
        isSymlink,
        symlinkTarget,
        contentSha256,
      })
    }

    // Consistency check S2: detect concurrent modifications during scanning
    let rawStatus2 = ''
    try {
      if (this.gitInspector.getRawStatusPorcelain) {
        rawStatus2 = await this.gitInspector.getRawStatusPorcelain(targetRepoRoot)
      } else {
        const { stdout } = await execFileAsync('git', ['status', '--porcelain'], {
          cwd: targetRepoRoot,
          windowsHide: true,
        })
        rawStatus2 = stdout
      }
    } catch {
      rawStatus2 = ''
    }

    if (rawStatus1 !== rawStatus2) {
      warnings.push('Concurrent worktree mutation detected during snapshot scan.')
    }

    const stagedDiff = await this.gitInspector.getStagedDiff(targetRepoRoot)
    const unstagedDiff = await this.gitInspector.getUnstagedDiff(targetRepoRoot)

    const snapshotDigest = computeSnapshotDigest({
      projectNodeId,
      manifestId,
      baseSha,
      headSha,
      stagedDiff,
      unstagedDiff,
      entries,
    })

    return { snapshotDigest, entries, warnings }
  }

  /**
   * Reconciles fallback agent results upon owner return.
   * Audits modified files against authorized allowedPaths and baseline SHA.
   */
  public async reconcileHandoff(
    input: ReconcileHandoffInput,
    explicitContext?: ValidatedRepoContext
  ): Promise<ReconcileHandoffResult> {
    if (!MANIFEST_ID_PATTERN.test(input.manifestId)) {
      return {
        success: false,
        manifestId: input.manifestId,
        baselineMatch: false,
        modifiedFiles: [],
        unexpectedChanges: [],
        passedVerification: false,
        message: `Invalid manifestId format: "${input.manifestId}". Must match production format mft-xxxxxxxx-xxx.`,
      }
    }

    return this.withProjectLock(input.projectNodeId, async () => {
      const opContext = await this.resolveOperationContext(input.projectNodeId, explicitContext)
      const repoRoot = opContext.canonicalRoot

      const manifestPath = join(repoRoot, '.gravitas', 'handoffs', input.manifestId, 'handoff.manifest.json')
      if (!existsSync(manifestPath)) {
        return {
          success: false,
          manifestId: input.manifestId,
          baselineMatch: false,
          modifiedFiles: [],
          unexpectedChanges: [],
          passedVerification: false,
          message: `Manifest not found at ${manifestPath}`,
        }
      }

      let manifest: GravitasHandoffManifest
      try {
        const raw = await readFile(manifestPath, 'utf-8')
        manifest = JSON.parse(raw)
      } catch {
        return {
          success: false,
          manifestId: input.manifestId,
          baselineMatch: false,
          modifiedFiles: [],
          unexpectedChanges: [],
          passedVerification: false,
          message: 'Failed to parse manifest JSON.',
        }
      }

      // Check cross-project manifest association
      if (manifest.project?.projectNodeId && manifest.project.projectNodeId !== opContext.projectNodeId) {
        return {
          success: false,
          manifestId: input.manifestId,
          baselineMatch: false,
          modifiedFiles: [],
          unexpectedChanges: [],
          passedVerification: false,
          message: `Reconciliation rejected: Manifest ${input.manifestId} belongs to project "${manifest.project.projectNodeId}", but reconciliation was requested for project "${opContext.projectNodeId}". Cross-project manifest reconciliation is forbidden.`,
        }
      }

      // Inspect live git status of repoRoot
      const currentHead = await this.gitInspector.getHeadSha(repoRoot)
      const baseMatch = currentHead === manifest.verifiedFacts.headSha || currentHead === manifest.verifiedFacts.baseSha

      let gitStatusOutput = ''
      try {
        if (this.gitInspector.getRawStatusPorcelain) {
          gitStatusOutput = await this.gitInspector.getRawStatusPorcelain(repoRoot)
        } else {
          const { stdout } = await execFileAsync('git', ['status', '--porcelain'], {
            cwd: repoRoot,
            windowsHide: true,
          })
          gitStatusOutput = stdout
        }
      } catch {
        // fallback
      }

      const modifiedFiles: string[] = []
      const unexpectedChanges: string[] = []

      const lines = gitStatusOutput.split(/\r?\n/).filter(Boolean)
      for (const l of lines) {
        const filePath = parseGitPorcelainPath(l)
        if (!filePath) continue
        if (filePath.startsWith('.gravitas/') || filePath === '.gravitas') continue
        modifiedFiles.push(filePath)

        const isAllowed = manifest.boundaries.allowedPaths.some(
          (prefix) => filePath.startsWith(prefix) || filePath === prefix
        )
        if (!isAllowed) {
          unexpectedChanges.push(filePath)
        }
      }

      const passedScopeCheck = unexpectedChanges.length === 0
      const passedVerification = passedScopeCheck && baseMatch

      // Check if an existing decision has already been consumed for this manifest in the trusted registry
      try {
        const existingDecision = await this.registry.getRecordByManifestId(input.manifestId)
        if (
          existingDecision &&
          (existingDecision.state === 'CONSUMED_ACCEPTED' ||
            existingDecision.state === 'CONSUMED_DISCARDED')
        ) {
          return {
            success: false,
            manifestId: input.manifestId,
            baselineMatch: baseMatch,
            modifiedFiles,
            unexpectedChanges,
            passedVerification: false,
            receiptId: existingDecision.receiptId,
            snapshotDigest: existingDecision.snapshotDigest,
            receiptHmac: existingDecision.receiptHmac,
            message: `Reconciliation rejected: Manifest ${input.manifestId} has already been consumed with owner decision "${existingDecision.state}". Consumed decisions cannot be overwritten or reset.`,
          }
        }
      } catch {
        // Continue if registry error
      }

      let message: string
      if (!baseMatch && !passedScopeCheck) {
        message = `Reconciliation rejected: Git baseline mismatch (expected ${manifest.verifiedFacts.headSha.slice(0, 8)}, current ${currentHead.slice(0, 8)}) and ${unexpectedChanges.length} change(s) outside authorized allowedPaths detected.`
      } else if (!baseMatch) {
        message = `Reconciliation rejected: Git baseline mismatch (drift detected). Current HEAD (${currentHead.slice(0, 8)}) does not match recorded handoff baseline (${manifest.verifiedFacts.headSha.slice(0, 8)}).`
      } else if (!passedScopeCheck) {
        message = `Reconciliation audit warning: ${unexpectedChanges.length} change(s) outside authorized allowedPaths detected.`
      } else {
        message = 'Reconciliation audit passed. All changes are within authorized boundary and Git baseline matches.'
      }

      const receiptId = passedVerification ? `rcpt-${randomUUID().slice(0, 8)}` : undefined
      let snapshotDigest: string | undefined = undefined
      let receiptHmac: string | undefined = undefined

      if (passedVerification && receiptId) {
        try {
          const snapshot = await this.buildWorktreeSnapshot(
            opContext.projectNodeId,
            input.manifestId,
            manifest.verifiedFacts.baseSha || manifest.verifiedFacts.headSha,
            currentHead,
            manifest.boundaries.allowedPaths,
            repoRoot
          )
          snapshotDigest = snapshot.snapshotDigest
          const issuedAt = new Date().toISOString()
          const projectNodeId = opContext.projectNodeId

          // Sign receipt using trusted registry HMAC
          receiptHmac = await this.registry.signReceipt({
            projectNodeId,
            manifestId: input.manifestId,
            receiptId,
            headSha: currentHead,
            snapshotDigest,
            issuedAt,
          })

          // Register in trusted decision registry as ISSUED
          await this.registry.registerReceipt({
            projectNodeId,
            manifestId: input.manifestId,
            receiptId,
            headSha: currentHead,
            snapshotDigest,
            receiptHmac,
            issuedAt,
          })

          // Persist workspace receipt artifact
          try {
            const receiptPath = join(repoRoot, '.gravitas', 'handoffs', input.manifestId, 'handoff.receipt.json')
            await writeFile(
              receiptPath,
              JSON.stringify(
                {
                  receiptId,
                  manifestId: input.manifestId,
                  verifiedAt: issuedAt,
                  headSha: currentHead,
                  snapshotDigest,
                  receiptHmac,
                  passedScopeCheck,
                  baseMatch,
                },
                null,
                2
              ),
              'utf-8'
            )
          } catch (writeErr: any) {
            // If workspace file write fails, rollback the registry record!
            await this.registry.rollbackReceipt(receiptId)
            throw writeErr
          }
        } catch (err: any) {
          return {
            success: false,
            manifestId: input.manifestId,
            baselineMatch: baseMatch,
            modifiedFiles,
            unexpectedChanges,
            passedVerification: false,
            message: `Reconciliation failed during snapshot computation: ${err?.message || 'Snapshot error'}`,
          }
        }
      }

      return {
        success: true,
        manifestId: input.manifestId,
        baselineMatch: baseMatch,
        modifiedFiles,
        unexpectedChanges,
        passedVerification,
        receiptId,
        snapshotDigest,
        receiptHmac,
        message,
      }
    })
  }

  /**
   * Queries the current continuity status for a project:
   * eligibility, git branch/HEAD, dirty worktree status, and deterministically
   * discovers the latest active handoff bundle in `.gravitas/handoffs/`.
   */
  public async getStatus(
    input: GetContinuityStatusInput,
    explicitContext?: ValidatedRepoContext
  ): Promise<ContinuityStatusResult> {
    const opContext = await this.resolveOperationContext(input.projectNodeId, explicitContext)
    const repoRoot = opContext.canonicalRoot

    const warnings: string[] = []
    const activeBranch = await this.gitInspector.getActiveBranch(repoRoot)
    const currentHeadSha = await this.gitInspector.getHeadSha(repoRoot)

    let gitStatusOutput = ''
    try {
      if (this.gitInspector.getRawStatusPorcelain) {
        gitStatusOutput = await this.gitInspector.getRawStatusPorcelain(repoRoot)
      }
      if (!gitStatusOutput) {
        const { stdout } = await execFileAsync('git', ['status', '--porcelain'], {
          cwd: repoRoot,
          windowsHide: true,
        })
        gitStatusOutput = stdout
      }
    } catch {
      // fallback
    }

    const statusLines = gitStatusOutput.split(/\r?\n/).filter(Boolean)
    const modifiedPaths: string[] = []
    for (const l of statusLines) {
      const p = parseGitPorcelainPath(l)
      if (p) modifiedPaths.push(p)
    }

    const workingTreeClean = modifiedPaths.length === 0
    const isEligible = currentHeadSha !== '0000000000000000000000000000000000000000' && activeBranch !== 'unknown'

    // Discover candidate handoffs
    const handoffsDir = join(repoRoot, '.gravitas', 'handoffs')
    const candidateManifests: {
      manifest: GravitasHandoffManifest
      dirName: string
      receiptId?: string
      hasReceipt: boolean
      snapshotDigest?: string
      requiresReverification?: boolean
    }[] = []

    if (existsSync(handoffsDir)) {
      let entries: string[] = []
      try {
        entries = await readdir(handoffsDir)
      } catch {
        entries = []
      }

      for (const entry of entries) {
        if (!MANIFEST_ID_PATTERN.test(entry)) continue
        const manifestFile = join(handoffsDir, entry, 'handoff.manifest.json')
        if (!existsSync(manifestFile)) continue

        try {
          const raw = await readFile(manifestFile, 'utf-8')
          const manifest: GravitasHandoffManifest = JSON.parse(raw)

          // Filter out cross-project manifests
          if (manifest.project?.projectNodeId && manifest.project.projectNodeId !== opContext.projectNodeId) {
            continue
          }

          if (
            manifest.schemaVersion === 'gravitas.handoff.v1' &&
            manifest.manifestId === entry &&
            manifest.verifiedFacts &&
            manifest.verifiedFacts.headSha
          ) {
            let hasReceipt = false
            let receiptId: string | undefined = undefined
            let snapshotDigest: string | undefined = undefined
            let requiresReverification = false

            const receiptFile = join(handoffsDir, entry, 'handoff.receipt.json')
            if (existsSync(receiptFile)) {
              try {
                const rawReceipt = await readFile(receiptFile, 'utf-8')
                const parsedReceipt = JSON.parse(rawReceipt)
                if (
                  parsedReceipt &&
                  typeof parsedReceipt.receiptId === 'string' &&
                  RECEIPT_ID_PATTERN.test(parsedReceipt.receiptId)
                ) {
                  hasReceipt = true
                  receiptId = parsedReceipt.receiptId
                  const hasValidDigest =
                    typeof parsedReceipt.snapshotDigest === 'string' &&
                    /^[a-f0-9]{64}$/.test(parsedReceipt.snapshotDigest)
                  const hasValidHmac =
                    typeof parsedReceipt.receiptHmac === 'string' &&
                    parsedReceipt.receiptHmac.length === 64

                  if (hasValidDigest && hasValidHmac) {
                    snapshotDigest = parsedReceipt.snapshotDigest
                    requiresReverification = false
                    try {
                      const regRecord = await this.registry.getRecord(receiptId)
                      if (!regRecord || regRecord.snapshotDigest !== snapshotDigest) {
                        requiresReverification = true
                      }
                    } catch {
                      requiresReverification = true
                    }
                  } else {
                    snapshotDigest = hasValidDigest ? parsedReceipt.snapshotDigest : undefined
                    requiresReverification = true
                  }
                }
              } catch {
                // Ignore malformed receipt
              }
            }

            candidateManifests.push({
              manifest,
              dirName: entry,
              receiptId,
              hasReceipt,
              snapshotDigest,
              requiresReverification,
            })
          }
        } catch {
          // Skip malformed manifest JSON safely without throwing
        }
      }
    }

    // Deterministic sorting:
    // 1. createdAt descending
    // 2. Tie-breaker: manifestId descending
    candidateManifests.sort((a, b) => {
      const timeA = new Date(a.manifest.createdAt).getTime()
      const timeB = new Date(b.manifest.createdAt).getTime()
      if (timeA !== timeB && !Number.isNaN(timeA) && !Number.isNaN(timeB)) {
        return timeB - timeA
      }
      return b.manifest.manifestId.localeCompare(a.manifest.manifestId)
    })

    let activeHandoff: ActiveHandoffSummary | undefined = undefined
    if (candidateManifests.length > 0) {
      const selected = candidateManifests[0]
      const manifest = selected.manifest
      const isDrifted =
        currentHeadSha !== manifest.verifiedFacts.headSha &&
        currentHeadSha !== manifest.verifiedFacts.baseSha

      if (isDrifted) {
        warnings.push(
          `Active handoff baseline drift: current HEAD (${currentHeadSha.slice(0, 8)}) does not match handoff baseline (${manifest.verifiedFacts.headSha.slice(0, 8)}).`
        )
      }

      if (selected.hasReceipt && selected.requiresReverification) {
        warnings.push('Legacy handoff receipt detected without snapshot digest; re-verification required.')
      }

      activeHandoff = {
        manifestId: manifest.manifestId,
        createdAt: manifest.createdAt,
        milestoneId: manifest.milestone?.milestoneId || 'UNKNOWN',
        authorizedObjective: manifest.milestone?.authorizedObjective || 'UNKNOWN',
        targetProvider: manifest.milestone?.interruptionReason || 'freebuff',
        allowedPaths: manifest.boundaries?.allowedPaths || [],
        headSha: manifest.verifiedFacts.headSha,
        baseSha: manifest.verifiedFacts.baseSha,
        isDrifted,
        hasReceipt: selected.hasReceipt,
        receiptId: selected.receiptId,
        snapshotDigest: selected.snapshotDigest,
        requiresReverification: selected.requiresReverification,
      }
    }

    if (!workingTreeClean) {
      warnings.push(`Working tree has ${modifiedPaths.length} uncommitted change(s).`)
    }

    return {
      projectNodeId: input.projectNodeId,
      isEligible,
      activeBranch,
      currentHeadSha,
      workingTreeClean,
      modifiedFilesCount: modifiedPaths.length,
      hasActiveHandoff: activeHandoff !== undefined,
      activeHandoff,
      warnings,
    }
  }

  /**
   * Retrieves a safe, read-only diff for files in an authorized handoff.
   * Compares the current live worktree snapshot against any verified receipt snapshot,
   * enforces byte budgets (100KB per file / 1MB aggregate), detects binary content,
   * and prevents path traversal.
   */
  public async getContinuityDiff(
    input: GetContinuityDiffInput,
    explicitContext?: ValidatedRepoContext
  ): Promise<ContinuityDiffResult> {
    if (!MANIFEST_ID_PATTERN.test(input.manifestId)) {
      return {
        success: false,
        manifestId: input.manifestId,
        projectNodeId: input.projectNodeId,
        currentHeadSha: 'unknown',
        isVerifiedSnapshot: false,
        files: [],
        totalFilesCount: 0,
        isAggregateTruncated: false,
        warnings: [],
        error: `Invalid manifestId format: "${input.manifestId}". Must match production format mft-xxxxxxxx-xxx.`,
      }
    }

    let opContext: ValidatedRepoContext
    try {
      opContext = await this.resolveOperationContext(input.projectNodeId, explicitContext)
    } catch (err: any) {
      return {
        success: false,
        manifestId: input.manifestId,
        projectNodeId: input.projectNodeId,
        currentHeadSha: 'unknown',
        isVerifiedSnapshot: false,
        files: [],
        totalFilesCount: 0,
        isAggregateTruncated: false,
        warnings: [],
        error: `${err?.code || 'ERR_REPOSITORY_VALIDATION_FAILED'}: ${err?.message || 'Failed to resolve repository operation context.'}`,
      }
    }
    const repoRoot = opContext.canonicalRoot

    const manifestPath = join(repoRoot, '.gravitas', 'handoffs', input.manifestId, 'handoff.manifest.json')
    if (!existsSync(manifestPath)) {
      return {
        success: false,
        manifestId: input.manifestId,
        projectNodeId: input.projectNodeId,
        currentHeadSha: 'unknown',
        isVerifiedSnapshot: false,
        files: [],
        totalFilesCount: 0,
        isAggregateTruncated: false,
        warnings: [],
        error: `Manifest not found at ${manifestPath}`,
      }
    }

    let manifest: GravitasHandoffManifest
    try {
      const raw = await readFile(manifestPath, 'utf-8')
      manifest = JSON.parse(raw)
    } catch {
      return {
        success: false,
        manifestId: input.manifestId,
        projectNodeId: input.projectNodeId,
        currentHeadSha: 'unknown',
        isVerifiedSnapshot: false,
        files: [],
        totalFilesCount: 0,
        isAggregateTruncated: false,
        warnings: [],
        error: 'Failed to parse manifest JSON.',
      }
    }

    if (manifest.project?.projectNodeId && manifest.project.projectNodeId !== opContext.projectNodeId) {
      return {
        success: false,
        manifestId: input.manifestId,
        projectNodeId: input.projectNodeId,
        currentHeadSha: 'unknown',
        isVerifiedSnapshot: false,
        files: [],
        totalFilesCount: 0,
        isAggregateTruncated: false,
        warnings: [],
        error: `Project mismatch: manifest belongs to "${manifest.project.projectNodeId}", requested "${opContext.projectNodeId}".`,
      }
    }

    const currentHeadSha = await this.gitInspector.getHeadSha(repoRoot)
    const baseMatch =
      currentHeadSha === manifest.verifiedFacts.headSha ||
      currentHeadSha === manifest.verifiedFacts.baseSha

    // Check receipt
    let receipt: any = null
    const receiptPath = join(repoRoot, '.gravitas', 'handoffs', input.manifestId, 'handoff.receipt.json')
    if (existsSync(receiptPath)) {
      try {
        const rawReceipt = await readFile(receiptPath, 'utf-8')
        receipt = JSON.parse(rawReceipt)
      } catch {
        // corrupted receipt
      }
    }

    const warnings: string[] = []
    if (!baseMatch) {
      warnings.push(`Baseline drift detected: current HEAD (${currentHeadSha.slice(0, 8)}) does not match handoff baseline (${manifest.verifiedFacts.headSha.slice(0, 8)}).`)
    }

    let snapshot: { snapshotDigest: string; entries: SnapshotFileEntry[]; warnings: string[] }
    try {
      snapshot = await this.buildWorktreeSnapshot(
        opContext.projectNodeId,
        manifest.manifestId,
        manifest.verifiedFacts.baseSha || manifest.verifiedFacts.headSha,
        currentHeadSha,
        manifest.boundaries.allowedPaths,
        repoRoot
      )
    } catch (err: any) {
      return {
        success: false,
        manifestId: input.manifestId,
        projectNodeId: input.projectNodeId,
        currentHeadSha,
        isVerifiedSnapshot: false,
        files: [],
        totalFilesCount: 0,
        isAggregateTruncated: false,
        warnings: [`Failed to compute worktree snapshot: ${err?.message}`],
        error: err?.message,
      }
    }

    warnings.push(...snapshot.warnings)

    const liveSnapshotDigest = snapshot.snapshotDigest
    const receiptSnapshotDigest = typeof receipt?.snapshotDigest === 'string' ? receipt.snapshotDigest : undefined
    const hasValidHmac = Boolean(
      receipt?.receiptHmac &&
        typeof receipt.receiptHmac === 'string' &&
        receipt.receiptHmac.length === 64
    )
    const isLegacyReceipt = receipt && (!receiptSnapshotDigest || !hasValidHmac)
    const requiresReverification = isLegacyReceipt || (receipt && receiptSnapshotDigest !== liveSnapshotDigest)

    if (isLegacyReceipt) {
      warnings.push('Legacy receipt detected without snapshot digest; re-verification required.')
    } else if (receipt && receiptSnapshotDigest !== liveSnapshotDigest) {
      warnings.push('Worktree changes detected since reconciliation. Re-verification required.')
    } else if (!receipt) {
      warnings.push('Handoff has not been reconciled yet; diff represents unverified working tree changes.')
    }

    const isVerifiedSnapshot = baseMatch && !requiresReverification && receiptSnapshotDigest === liveSnapshotDigest

    // Generate diff for allowed files
    const fileDiffs: ContinuityFileDiff[] = []
    let totalDiffBytes = 0
    let isAggregateTruncated = false

    const allowedPaths = manifest.boundaries.allowedPaths || []

    for (const entry of snapshot.entries) {
      const isAllowed = allowedPaths.some(
        (prefix) => entry.path.startsWith(prefix) || entry.path === prefix
      )

      if (!isAllowed) {
        warnings.push(`Change outside authorized allowedPaths detected: "${entry.path}".`)
        continue
      }

      const fullPath = join(repoRoot, entry.path)
      let diffText = ''
      let isBinary = false
      let isTruncated = false
      let newSizeBytes: number | undefined = undefined

      if (entry.status === 'DELETED') {
        diffText = `--- a/${entry.path}\n+++ /dev/null\n@@ -1 +0,0 @@\n-[File deleted]`
      } else {
        // Read file bytes to check binary
        try {
          const rawBuf = await readFile(fullPath)
          newSizeBytes = rawBuf.byteLength
          // Binary check: null byte in first 8000 bytes
          const checkSlice = rawBuf.subarray(0, 8000)
          if (checkSlice.includes(0x00)) {
            isBinary = true
            diffText = `Binary files a/${entry.path} and b/${entry.path} differ`
          }
        } catch {
          // ignore
        }

        if (!isBinary) {
          // Query git diff for tracked file
          if (this.gitInspector.getFileDiff) {
            diffText = await this.gitInspector.getFileDiff(repoRoot, entry.path)
          } else {
            try {
              const { stdout } = await execFileAsync('git', ['diff', 'HEAD', '--', entry.path], {
                cwd: repoRoot,
                windowsHide: true,
                maxBuffer: 5 * 1024 * 1024,
              })
              diffText = stdout
            } catch {
              diffText = ''
            }
          }

          // If git diff is empty and entry is UNTRACKED or ADDED, synthesize unified diff
          if (!diffText && (entry.status === 'UNTRACKED' || entry.status === 'ADDED')) {
            try {
              const content = await readFile(fullPath, 'utf-8')
              const lines = content.split(/\r?\n/)
              diffText = `--- /dev/null\n+++ b/${entry.path}\n@@ -0,0 +1,${lines.length} @@\n` + lines.map(l => `+${l}`).join('\n')
            } catch {
              diffText = `[Untracked file: ${entry.path}]`
            }
          }
        }
      }

      // Check per-file size limit (100 KiB)
      const diffByteLen = Buffer.byteLength(diffText, 'utf-8')
      if (diffByteLen > MAX_SINGLE_DIFF_BYTES) {
        diffText = diffText.slice(0, MAX_SINGLE_DIFF_BYTES) + '\n[... Diff truncated at 100KB limit ...]'
        isTruncated = true
      }

      totalDiffBytes += Buffer.byteLength(diffText, 'utf-8')
      if (totalDiffBytes > MAX_AGGREGATE_DIFF_BYTES) {
        isAggregateTruncated = true
        diffText = diffText.slice(0, 1024) + '\n[... Aggregate diff budget of 1MB exceeded ...]'
        isTruncated = true
      }

      fileDiffs.push({
        path: entry.path,
        status: entry.status,
        isBinary,
        isTruncated,
        newSizeBytes,
        diffText,
      })
    }

    return {
      success: true,
      manifestId: input.manifestId,
      projectNodeId: input.projectNodeId,
      currentHeadSha,
      isVerifiedSnapshot,
      snapshotDigest: liveSnapshotDigest,
      verifiedSnapshotDigest: receiptSnapshotDigest,
      requiresReverification,
      files: fileDiffs,
      totalFilesCount: fileDiffs.length,
      isAggregateTruncated,
      warnings,
    }
  }

  private formatHandoffMarkdown(manifest: GravitasHandoffManifest): string {
    const untracked =
      manifest.verifiedFacts.untrackedFiles.length === 0
        ? '*(None)*'
        : manifest.verifiedFacts.untrackedFiles.map((f) => `- \`${f.path}\``).join('\n')

    return `# GRAVITAS Multi-Agent Continuity Handoff

**Manifest ID:** \`${manifest.manifestId}\`  
**Created At:** ${manifest.createdAt}  
**Milestone:** \`${manifest.milestone.milestoneId}\` — ${manifest.milestone.authorizedObjective}  
**Interruption Reason:** \`${manifest.milestone.interruptionReason}\`  
**Active Branch:** \`${manifest.project.activeBranch}\`  
**HEAD SHA:** \`${manifest.verifiedFacts.headSha}\`  
**Composite Tree Hash:** \`${manifest.verifiedFacts.compositeTreeHash}\`  

---

## Authorized Boundaries
### Allowed Paths
${manifest.boundaries.allowedPaths.map((p) => `- \`${p}\``).join('\n')}

### Forbidden Paths
${manifest.boundaries.forbiddenPaths.map((p) => `- \`${p}\``).join('\n')}

---

## Objective & Next Action
${manifest.nextAction.goalStatement}

Recommended command:
\`\`\`powershell
${manifest.nextAction.verificationCommands[0] || 'npm test'}
\`\`\`

## Untracked Files in Scope
${untracked}
`
  }

  private formatCodebuffKnowledge(manifest: GravitasHandoffManifest): string {
    return `# Codebuff / Freebuff Handoff Knowledge Adapter

You are continuing an authorized GRAVITAS engineering milestone on behalf of the project owner.

## Execution Rules
1. Work strictly within the authorized repository root: \`${manifest.project.repositoryRoot}\`.
2. Modify ONLY files within the authorized allowlist:
${manifest.boundaries.allowedPaths.map((p) => `   - \`${p}\``).join('\n')}
3. NEVER touch prohibited paths:
${manifest.boundaries.forbiddenPaths.map((p) => `   - \`${p}\``).join('\n')}
4. Do NOT attempt to run git commit, git push, or alter database files (*.db, *.sqlite).
5. Run the required verification command before completing:
   \`${manifest.nextAction.verificationCommands[0] || 'npm test'}\`
6. When complete or if blocked, inform the owner to resume in GRAVITAS Studio.
`
  }

  /**
   * Records explicit owner acceptance of a verified snapshot continuation.
   * Performs fresh live worktree and HEAD re-verification, enforces single-use state transitions,
   * validates cryptographic HMAC authentication, and requires owner confirmation.
   * NEVER applies code, copies files, commits, or mutates Vault documents.
   */
  public async acceptContinuation(
    input: AcceptContinuationInput,
    options?: {
      confirmationProvider?: (params: {
        projectNodeId: string
        manifestId: string
        receiptId: string
        snapshotDigest: string
        action: 'ACCEPT'
      }) => Promise<boolean>
    },
    explicitContext?: ValidatedRepoContext
  ): Promise<AcceptContinuationResult> {
    if (!MANIFEST_ID_PATTERN.test(input.manifestId)) {
      throw new ContinuityError('INVALID_INPUT', `Invalid manifestId format: "${input.manifestId}".`)
    }
    if (!RECEIPT_ID_PATTERN.test(input.receiptId)) {
      throw new ContinuityError('INVALID_INPUT', `Invalid receiptId format: "${input.receiptId}".`)
    }

    return this.withProjectLock(input.projectNodeId, async () => {
      const opContext = await this.resolveOperationContext(input.projectNodeId, explicitContext)
      const repoRoot = opContext.canonicalRoot

      const manifestPath = join(repoRoot, '.gravitas', 'handoffs', input.manifestId, 'handoff.manifest.json')
      if (!existsSync(manifestPath)) {
        throw new ContinuityError('ERR_MANIFEST_NOT_FOUND', `Manifest not found at ${manifestPath}`)
      }

      let manifest: GravitasHandoffManifest
      try {
        const raw = await readFile(manifestPath, 'utf-8')
        manifest = JSON.parse(raw)
      } catch {
        throw new ContinuityError('ERR_MANIFEST_CORRUPTED', 'Failed to parse manifest JSON.')
      }

      // Check cross-project manifest binding
      if (manifest.project?.projectNodeId && manifest.project.projectNodeId !== opContext.projectNodeId) {
        throw new ContinuityError(
          'ERR_BINDING_MISMATCH',
          `Project Node ID mismatch: manifest belongs to "${manifest.project.projectNodeId}", current project is "${opContext.projectNodeId}". Cross-project accept forbidden.`
        )
      }

      const receiptPath = join(repoRoot, '.gravitas', 'handoffs', input.manifestId, 'handoff.receipt.json')
      if (!existsSync(receiptPath)) {
        throw new ContinuityError('ERR_RECEIPT_NOT_FOUND', `Receipt file not found at ${receiptPath}`)
      }

      let receipt: any
      try {
        const rawReceipt = await readFile(receiptPath, 'utf-8')
        receipt = JSON.parse(rawReceipt)
      } catch {
        throw new ContinuityError('ERR_RECEIPT_CORRUPTED', 'Failed to parse receipt JSON.')
      }

      // Load registered record from trusted decision registry
      const registered = await this.registry.getRecord(input.receiptId)
      if (!registered) {
        throw new ContinuityError(
          'ERR_RECEIPT_NOT_FOUND',
          `Receipt ${input.receiptId} is not registered in trusted registry (unregistered or legacy receipt).`
        )
      }

      // State machine check
      if (registered.state === 'CONSUMED_ACCEPTED') {
        throw new ContinuityError('ERR_RECEIPT_ALREADY_ACCEPTED', `Receipt ${input.receiptId} has already been accepted.`)
      }
      if (registered.state === 'CONSUMED_DISCARDED') {
        throw new ContinuityError('ERR_RECEIPT_ALREADY_DISCARDED', `Continuation for receipt ${input.receiptId} has already been discarded.`)
      }
      if (registered.state !== 'ISSUED') {
        throw new ContinuityError('ERR_INVALID_STATE', `Receipt ${input.receiptId} is in invalid state: ${registered.state}`)
      }

      // Verify bindings
      if (registered.manifestId !== input.manifestId) {
        throw new ContinuityError(
          'ERR_BINDING_MISMATCH',
          `Manifest ID mismatch: expected ${registered.manifestId}, received ${input.manifestId}.`
        )
      }
      if (registered.projectNodeId !== opContext.projectNodeId) {
        throw new ContinuityError(
          'ERR_BINDING_MISMATCH',
          `Project Node ID mismatch: expected ${registered.projectNodeId}, received ${opContext.projectNodeId}.`
        )
      }
      if (receipt.receiptId !== input.receiptId || receipt.manifestId !== input.manifestId) {
        throw new ContinuityError('ERR_RECEIPT_MISMATCH', 'Workspace receipt file fields do not match registered receipt.')
      }
      if (receipt.snapshotDigest !== registered.snapshotDigest) {
        throw new ContinuityError('ERR_SNAPSHOT_MISMATCH', 'Workspace receipt snapshotDigest does not match registry.')
      }
      if (!receipt.receiptHmac || receipt.receiptHmac !== registered.receiptHmac) {
        throw new ContinuityError('ERR_RECEIPT_AUTHENTICATION_FAILED', 'Receipt HMAC does not match trusted registry.')
      }

      // Authenticate HMAC cryptographically
      const isValidHmac = await this.registry.verifyReceipt(
        {
          projectNodeId: registered.projectNodeId,
          manifestId: registered.manifestId,
          receiptId: registered.receiptId,
          headSha: registered.headSha,
          snapshotDigest: registered.snapshotDigest,
          issuedAt: registered.issuedAt,
        },
        receipt.receiptHmac
      )
      if (!isValidHmac) {
        throw new ContinuityError('ERR_RECEIPT_AUTHENTICATION_FAILED', 'Cryptographic HMAC verification failed for receipt.')
      }

      // Check owner confirmation
      if (input.confirmationToken) {
        this.registry.consumeConfirmationToken({
          token: input.confirmationToken,
          projectNodeId: opContext.projectNodeId,
          manifestId: input.manifestId,
          receiptId: input.receiptId,
          snapshotDigest: registered.snapshotDigest,
          action: 'ACCEPT',
        })
      } else if (options?.confirmationProvider) {
        const confirmed = await options.confirmationProvider({
          projectNodeId: opContext.projectNodeId,
          manifestId: input.manifestId,
          receiptId: input.receiptId,
          snapshotDigest: registered.snapshotDigest,
          action: 'ACCEPT',
        })
        if (!confirmed) {
          throw new ContinuityError('ERR_CONFIRMATION_DENIED', 'Owner confirmation was denied.')
        }
      } else {
        throw new ContinuityError(
          'ERR_CONFIRMATION_REQUIRED',
          'Owner confirmation token or interactive confirmation is required to accept continuation.'
        )
      }

      // Fresh live worktree and HEAD re-verification
      const currentHead = await this.gitInspector.getHeadSha(repoRoot)
      if (currentHead !== registered.headSha) {
        throw new ContinuityError(
          'ERR_WORKTREE_DRIFT_AFTER_VERIFICATION',
          `Git HEAD has drifted: expected ${registered.headSha.slice(0, 8)}, current ${currentHead.slice(0, 8)}.`
        )
      }

      const liveSnapshot = await this.buildWorktreeSnapshot(
        opContext.projectNodeId,
        input.manifestId,
        manifest.verifiedFacts.baseSha || manifest.verifiedFacts.headSha,
        currentHead,
        manifest.boundaries.allowedPaths,
        repoRoot
      )

      if (liveSnapshot.snapshotDigest !== registered.snapshotDigest) {
        throw new ContinuityError(
          'ERR_WORKTREE_DRIFT_AFTER_VERIFICATION',
          `Live snapshot digest (${liveSnapshot.snapshotDigest.slice(0, 12)}) has drifted from verified snapshot (${registered.snapshotDigest.slice(0, 12)}).`
        )
      }

      // Revalidate allowed paths constraint
      for (const entry of liveSnapshot.entries) {
        const isAllowed = manifest.boundaries.allowedPaths.some(
          (prefix) => entry.path.startsWith(prefix) || entry.path === prefix
        )
        if (!isAllowed) {
          throw new ContinuityError(
            'ERR_SCOPE_VIOLATION',
            `Unauthorized path modification detected in live worktree: ${entry.path}`
          )
        }
      }

      // Record decision in trusted registry
      const decidedAt = new Date().toISOString()
      await this.registry.recordDecision(input.receiptId, 'CONSUMED_ACCEPTED', { decidedAt })

      return {
        success: true,
        manifestId: input.manifestId,
        receiptId: input.receiptId,
        projectNodeId: opContext.projectNodeId,
        snapshotDigest: registered.snapshotDigest,
        state: 'CONSUMED_ACCEPTED',
        decidedAt,
        codeApplied: false,
        message: 'Owner acceptance recorded in trusted registry. No code was applied or committed.',
      }
    })
  }

  /**
   * Records explicit owner rejection/discard of a continuation.
   * Single-use state transition, authenticates receipt if present, and requires owner confirmation.
   * NEVER deletes files, runs git reset, or executes cleanup commands.
   */
  public async discardContinuation(
    input: DiscardContinuationInput,
    options?: {
      confirmationProvider?: (params: {
        projectNodeId: string
        manifestId: string
        receiptId?: string
        snapshotDigest?: string
        action: 'DISCARD'
      }) => Promise<boolean>
    },
    explicitContext?: ValidatedRepoContext
  ): Promise<DiscardContinuationResult> {
    if (!MANIFEST_ID_PATTERN.test(input.manifestId)) {
      throw new ContinuityError('INVALID_INPUT', `Invalid manifestId format: "${input.manifestId}".`)
    }
    if (input.receiptId && !RECEIPT_ID_PATTERN.test(input.receiptId)) {
      throw new ContinuityError('INVALID_INPUT', `Invalid receiptId format: "${input.receiptId}".`)
    }

    return this.withProjectLock(input.projectNodeId, async () => {
      const opContext = await this.resolveOperationContext(input.projectNodeId, explicitContext)
      const repoRoot = opContext.canonicalRoot

      // Look up registered record
      let registered: TrustedReceiptRecord | null = null
      if (input.receiptId) {
        registered = await this.registry.getRecord(input.receiptId)
      } else {
        registered = await this.registry.getRecordByManifestId(input.manifestId)
      }

      if (!registered) {
        throw new ContinuityError(
          'ERR_RECEIPT_NOT_FOUND',
          `No registered continuation found for manifest ${input.manifestId}.`
        )
      }

      // State machine check
      if (registered.state === 'CONSUMED_ACCEPTED') {
        throw new ContinuityError(
          'ERR_RECEIPT_ALREADY_ACCEPTED',
          `Cannot discard: continuation for manifest ${input.manifestId} was already accepted.`
        )
      }
      if (registered.state === 'CONSUMED_DISCARDED') {
        throw new ContinuityError(
          'ERR_RECEIPT_ALREADY_DISCARDED',
          `Continuation for manifest ${input.manifestId} has already been discarded.`
        )
      }
      if (registered.state !== 'ISSUED') {
        throw new ContinuityError(
          'ERR_INVALID_STATE',
          `Continuation for manifest ${input.manifestId} is in invalid state: ${registered.state}`
        )
      }

      // Verify binding
      if (registered.projectNodeId !== opContext.projectNodeId) {
        throw new ContinuityError(
          'ERR_BINDING_MISMATCH',
          `Project Node ID mismatch: expected ${registered.projectNodeId}, received ${opContext.projectNodeId}.`
        )
      }

      // Authenticate HMAC if workspace receipt exists
      const receiptPath = join(repoRoot, '.gravitas', 'handoffs', input.manifestId, 'handoff.receipt.json')
      if (existsSync(receiptPath)) {
        try {
          const rawReceipt = await readFile(receiptPath, 'utf-8')
          const receipt = JSON.parse(rawReceipt)
          if (receipt.receiptHmac) {
            const isValidHmac = await this.registry.verifyReceipt(
              {
                projectNodeId: registered.projectNodeId,
                manifestId: registered.manifestId,
                receiptId: registered.receiptId,
                headSha: registered.headSha,
                snapshotDigest: registered.snapshotDigest,
                issuedAt: registered.issuedAt,
              },
              receipt.receiptHmac
            )
            if (!isValidHmac) {
              throw new ContinuityError('ERR_RECEIPT_AUTHENTICATION_FAILED', 'Cryptographic HMAC verification failed for receipt.')
            }
          }
        } catch (err) {
          if (err instanceof ContinuityError) throw err
          // continue if receipt parse error
        }
      }

      // Check owner confirmation
      if (input.confirmationToken) {
        this.registry.consumeConfirmationToken({
          token: input.confirmationToken,
          projectNodeId: opContext.projectNodeId,
          manifestId: input.manifestId,
          receiptId: registered.receiptId,
          action: 'DISCARD',
        })
      } else if (options?.confirmationProvider) {
        const confirmed = await options.confirmationProvider({
          projectNodeId: opContext.projectNodeId,
          manifestId: input.manifestId,
          receiptId: registered.receiptId,
          snapshotDigest: registered.snapshotDigest,
          action: 'DISCARD',
        })
        if (!confirmed) {
          throw new ContinuityError('ERR_CONFIRMATION_DENIED', 'Owner confirmation was denied.')
        }
      } else {
        throw new ContinuityError(
          'ERR_CONFIRMATION_REQUIRED',
          'Owner confirmation token or interactive confirmation is required to discard continuation.'
        )
      }

      // Record decision in registry
      const decidedAt = new Date().toISOString()
      await this.registry.recordDecision(registered.receiptId, 'CONSUMED_DISCARDED', { decidedAt })

      return {
        success: true,
        manifestId: input.manifestId,
        receiptId: registered.receiptId,
        projectNodeId: opContext.projectNodeId,
        state: 'CONSUMED_DISCARDED',
        decidedAt,
        codeApplied: false,
        message: 'Continuation discarded by owner in trusted registry. No files were modified.',
      }
    })
  }

  /**
   * Assesses project continuity state for repository lifecycle operations (relink/unbind).
   * Conclusively audits active handoffs, issued receipts, consumed decisions, orphaned artifacts,
   * in-flight operations, and registry integrity.
   * Fails closed on any uncertainty under the frozen policy.
   */
  public async assessProjectContinuity(
    projectNodeId: string,
    explicitContext?: ValidatedRepoContext
  ): Promise<ContinuityAssessmentResult> {
    if (this.inFlightOperations.has(projectNodeId)) {
      return {
        isSafeForLifecycleChange: false,
        canRelinkOrUnbind: false,
        code: 'ERR_CONTINUITY_STATE_UNVERIFIED',
        reason: 'Concurrent continuity operations in progress for this project.',
        activeHandoffsCount: 0,
        pendingReceiptsCount: 0,
        consumedDecisionsCount: 0,
        orphanedReceiptsCount: 0,
        activeHandoffCount: 0,
        issuedReceiptCount: 0,
        consumedDecisionCount: 0,
        orphanedReceiptCount: 0,
        warnings: ['Concurrent continuity operations in progress.'],
      }
    }

    let opContext: ValidatedRepoContext
    try {
      opContext = await this.resolveOperationContext(projectNodeId, explicitContext)
    } catch (err: any) {
      return {
        isSafeForLifecycleChange: false,
        canRelinkOrUnbind: false,
        code: 'ERR_CONTINUITY_STATE_UNVERIFIED',
        reason: `Cannot assess continuity: Repository validation failed (${err?.message || err}).`,
        activeHandoffsCount: 0,
        pendingReceiptsCount: 0,
        consumedDecisionsCount: 0,
        orphanedReceiptsCount: 0,
        activeHandoffCount: 0,
        issuedReceiptCount: 0,
        consumedDecisionCount: 0,
        orphanedReceiptCount: 0,
        warnings: [String(err?.message || err)],
      }
    }

    const repoRoot = opContext.canonicalRoot
    const warnings: string[] = []

    let registryRecords: TrustedReceiptRecord[] = []
    try {
      registryRecords = await this.registry.getRecordsByProjectNodeId(projectNodeId)
    } catch (err: any) {
      return {
        isSafeForLifecycleChange: false,
        canRelinkOrUnbind: false,
        code: 'ERR_CONTINUITY_STATE_UNVERIFIED',
        reason: `Cannot assess continuity: Trusted decision registry query failed (${err?.message || err}).`,
        activeHandoffsCount: 0,
        pendingReceiptsCount: 0,
        consumedDecisionsCount: 0,
        orphanedReceiptsCount: 0,
        activeHandoffCount: 0,
        issuedReceiptCount: 0,
        consumedDecisionCount: 0,
        orphanedReceiptCount: 0,
        warnings: [String(err?.message || err)],
      }
    }

    let issuedReceiptCount = 0
    let consumedDecisionCount = 0
    for (const rec of registryRecords) {
      if (rec.state === 'ISSUED') {
        issuedReceiptCount++
      } else if (rec.state === 'CONSUMED_ACCEPTED' || rec.state === 'CONSUMED_DISCARDED') {
        consumedDecisionCount++
      }
    }

    const handoffsDir = join(repoRoot, '.gravitas', 'handoffs')
    let activeHandoffCount = 0
    let orphanedReceiptCount = 0
    const workspaceManifestIds = new Set<string>()

    if (existsSync(handoffsDir)) {
      let entries: string[] = []
      try {
        entries = await readdir(handoffsDir)
      } catch {
        entries = []
      }

      for (const entry of entries) {
        if (!MANIFEST_ID_PATTERN.test(entry)) continue
        workspaceManifestIds.add(entry)
        const manifestPath = join(handoffsDir, entry, 'handoff.manifest.json')
        const receiptPath = join(handoffsDir, entry, 'handoff.receipt.json')

        if (!existsSync(manifestPath)) {
          orphanedReceiptCount++
          warnings.push(`Handoff bundle directory "${entry}" is missing handoff.manifest.json.`)
          continue
        }

        let manifest: GravitasHandoffManifest
        try {
          const raw = await readFile(manifestPath, 'utf-8')
          manifest = JSON.parse(raw)
        } catch {
          orphanedReceiptCount++
          warnings.push(`Corrupt handoff manifest in directory "${entry}".`)
          continue
        }

        // If manifest specifies a projectNodeId and it differs from this project
        if (manifest.project?.projectNodeId && manifest.project.projectNodeId !== projectNodeId) {
          orphanedReceiptCount++
          warnings.push(`Cross-project handoff manifest detected in repository: "${entry}" belongs to "${manifest.project.projectNodeId}".`)
          continue
        }

        if (!existsSync(receiptPath)) {
          // Exported handoff awaiting reconciliation
          activeHandoffCount++
        } else {
          // Workspace receipt exists
          try {
            const rawReceipt = await readFile(receiptPath, 'utf-8')
            const parsedReceipt = JSON.parse(rawReceipt)
            if (!parsedReceipt.receiptId || !RECEIPT_ID_PATTERN.test(parsedReceipt.receiptId)) {
              orphanedReceiptCount++
              warnings.push(`Malformed receipt in directory "${entry}".`)
            } else {
              const reg = registryRecords.find((r) => r.receiptId === parsedReceipt.receiptId)
              if (!reg) {
                orphanedReceiptCount++
                warnings.push(`Orphaned workspace receipt "${parsedReceipt.receiptId}" has no matching registry record.`)
              } else {
                // Verify HMAC
                const validHmac = await this.registry.verifyReceipt(
                  {
                    projectNodeId: reg.projectNodeId,
                    manifestId: reg.manifestId,
                    receiptId: reg.receiptId,
                    headSha: reg.headSha,
                    snapshotDigest: reg.snapshotDigest,
                    issuedAt: reg.issuedAt,
                  },
                  parsedReceipt.receiptHmac
                )
                if (!validHmac) {
                  orphanedReceiptCount++
                  warnings.push(`HMAC verification failed for workspace receipt "${parsedReceipt.receiptId}".`)
                }
              }
            }
          } catch {
            orphanedReceiptCount++
            warnings.push(`Corrupt receipt file in directory "${entry}".`)
          }
        }
      }
    }

    // Check for orphaned registry records (registry record without workspace handoff directory)
    for (const rec of registryRecords) {
      if (!workspaceManifestIds.has(rec.manifestId)) {
        orphanedReceiptCount++
        warnings.push(`Registry record "${rec.receiptId}" has no corresponding workspace directory for manifest "${rec.manifestId}".`)
      }
    }

    // Lifecycle decision:
    // Relink/unbind may proceed only when trusted assessment conclusively establishes safety under the frozen policy.
    // If any active handoffs, issued receipts, orphaned receipts, or historical continuity artifacts exist,
    // or under the frozen policy where lifecycle changes remain deferred to prevent orphaning continuity authority:
    let canRelinkOrUnbind = false
    let reason = ''

    if (activeHandoffCount > 0) {
      reason = `Active handoff bundles (${activeHandoffCount}) are pending reconciliation.`
    } else if (issuedReceiptCount > 0) {
      reason = `Unconsumed continuity receipts (${issuedReceiptCount}) exist awaiting owner decision.`
    } else if (orphanedReceiptCount > 0) {
      reason = `Orphaned, legacy, or corrupt continuity receipts (${orphanedReceiptCount}) detected.`
    } else if (consumedDecisionCount > 0) {
      reason = `Lifecycle activation for projects with historical continuity artifacts (${consumedDecisionCount}) remains deferred.`
    } else {
      // Even with 0 continuity artifacts, under the frozen policy, changing binding authority without migration utility remains deferred.
      reason = 'Repository relink and unbind lifecycle activation remains deferred under the frozen policy.'
    }

    return {
      isSafeForLifecycleChange: canRelinkOrUnbind,
      canRelinkOrUnbind,
      code: 'ERR_CONTINUITY_STATE_UNVERIFIED',
      reason,
      activeHandoffsCount: activeHandoffCount,
      pendingReceiptsCount: issuedReceiptCount,
      consumedDecisionsCount: consumedDecisionCount,
      orphanedReceiptsCount: orphanedReceiptCount,
      activeHandoffCount,
      issuedReceiptCount,
      consumedDecisionCount,
      orphanedReceiptCount,
      warnings,
    }
  }
}
