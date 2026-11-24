/**
 * Gravitas Desktop — Authenticated Task Brief Provenance & Export Registry (M4-PROV)
 *
 * Implements authoritative export provenance tracking:
 * - Cryptographic master key lifecycle with versioning & rotation
 * - Electron safeStorage (Windows DPAPI) encryption with pluggable test harness driver
 * - Deterministic, versioned, length-prefixed canonical serialization (UTF-8 byte counts)
 * - HMAC-SHA256 signature generation and constant-time verification
 * - Durable SQLite receipt persistence in ideas-vault.db
 * - Strict owner-confirmation lifecycle binding (post-confirmation, post-publish)
 * - Fail-closed handling for missing keys, corrupted data, or unauthenticated legacy bundles
 * - Zero plaintext secret leakage across renderer, logs, or task briefs
 */

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import * as fs from 'node:fs'
import * as path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'

// ============================================================================
// Constants & Domain Separation
// ============================================================================

export const TASK_PROVENANCE_DOMAIN_PREFIX = 'gravitas.task-provenance.v1' as const
export const CURRENT_RECEIPT_VERSION = 1
export const DEFAULT_KEY_ID = 'k1'

// ============================================================================
// Error Contract
// ============================================================================

export type TaskProvenanceErrorCode =
  | 'ERR_PROVENANCE_KEY_UNAVAILABLE'
  | 'ERR_PROVENANCE_KEY_CORRUPTED'
  | 'ERR_PROVENANCE_KEY_ROTATION_FAILED'
  | 'ERR_PROVENANCE_SIGNATURE_INVALID'
  | 'ERR_PROVENANCE_RECEIPT_NOT_FOUND'
  | 'ERR_PROVENANCE_RECEIPT_REVOKED'
  | 'ERR_PROVENANCE_RECEIPT_CONFLICT'
  | 'ERR_PROVENANCE_VERSION_UNSUPPORTED'
  | 'ERR_PROVENANCE_STORAGE_FAILED'

export class TaskProvenanceError extends Error {
  public readonly code: TaskProvenanceErrorCode
  public readonly taskId?: string | undefined
  public readonly details?: Record<string, unknown> | undefined

  constructor(options: {
    code: TaskProvenanceErrorCode
    message: string
    taskId?: string | undefined
    details?: Record<string, unknown> | undefined
  }) {
    super(sanitizeSafeMessage(options.message))
    this.name = 'TaskProvenanceError'
    this.code = options.code
    this.taskId = options.taskId ? sanitizeSafeMessage(options.taskId) : undefined
    this.details = options.details
    Object.setPrototypeOf(this, TaskProvenanceError.prototype)
  }
}

export function sanitizeSafeMessage(str: string): string {
  if (!str || typeof str !== 'string') return ''
  return str
    .replace(/[A-Za-z]:\\[Uu]sers\\[^\\]+/gi, 'C:\\Users\\<user>')
    .replace(/\/home\/[^\/]+/gi, '/home/<user>')
    .replace(/\b(?:sk-[a-zA-Z0-9_\-]{10,}|ghp_[a-zA-Z0-9]{10,}|AKIA[0-9A-Z]{16})\b/g, '[REDACTED_SECRET]')
    .replace(/\beyJ[a-zA-Z0-9_\-]{10,}\.[a-zA-Z0-9_\-]{10,}\b/g, '[REDACTED_SECRET]')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
}

// ============================================================================
// Interfaces
// ============================================================================

export interface TaskExportReceipt {
  readonly taskId: string
  readonly projectNodeId: string
  readonly bindingId: string
  readonly manifestSha256: string
  readonly baseCommitSha: string
  readonly keyId: string
  readonly hmacSignature: string
  readonly receiptVersion: number
  readonly exportedAt: string
  readonly confirmedAt: string
  readonly revokedAt: string | null
}

export interface ITaskProvenanceKeyStore {
  getKey(keyId: string): Promise<Buffer>
  getActiveKey(): Promise<{ keyId: string; key: Buffer }>
  rotateKey(newKeyId?: string): Promise<{ keyId: string; key: Buffer }>
  provisionKey(options?: { newKeyId?: string; isRecovery?: boolean }): Promise<{ keyId: string; key: Buffer }>
  isEncryptionAvailable(): boolean
}

export interface ITaskExportReceiptStore {
  saveReceipt(receipt: TaskExportReceipt): void
  getReceipt(taskId: string): TaskExportReceipt | null
  getReceiptByManifest(manifestSha256: string): TaskExportReceipt | null
  revokeReceipt(taskId: string, revokedAt?: string): void
}

export interface SafeStorageDriver {
  isEncryptionAvailable(): boolean
  encryptString(plainText: string): Buffer
  decryptString(encrypted: Buffer): string
}

// ============================================================================
// Canonical Length-Prefixed Serialization & MAC
// ============================================================================

/**
 * Serializes receipt security parameters into a deterministic, length-prefixed UTF-8 buffer.
 * Field ordering is fixed and prefixed by an explicit domain separation string.
 */
export function serializeReceiptCanonicalPayload(params: {
  taskId: string
  projectNodeId: string
  bindingId: string
  manifestSha256: string
  baseCommitSha: string
  keyId: string
  receiptVersion: number
  confirmedAt: string
  exportedAt: string
}): Buffer {
  const fields = [
    TASK_PROVENANCE_DOMAIN_PREFIX,
    params.taskId,
    params.projectNodeId,
    params.bindingId,
    params.manifestSha256.toLowerCase(),
    params.baseCommitSha.toLowerCase(),
    params.keyId,
    String(params.receiptVersion),
    params.confirmedAt,
    params.exportedAt,
  ]

  const parts: string[] = []
  for (const field of fields) {
    const byteLength = Buffer.byteLength(field, 'utf-8')
    parts.push(`${byteLength}:${field}`)
  }

  return Buffer.from(parts.join('|'), 'utf-8')
}

/**
 * Computes an HMAC-SHA256 digest over the canonical payload.
 */
export function computeReceiptHmac(key: Buffer, payload: Buffer): string {
  return createHmac('sha256', key).update(payload).digest('hex')
}

/**
 * Verifies a claimed HMAC-SHA256 signature in constant time.
 */
export function verifyReceiptHmac(key: Buffer, payload: Buffer, claimedSignature: string): boolean {
  if (!claimedSignature || typeof claimedSignature !== 'string' || claimedSignature.length !== 64) {
    return false
  }
  const expected = computeReceiptHmac(key, payload)
  const expectedBuf = Buffer.from(expected, 'hex')
  const claimedBuf = Buffer.from(claimedSignature, 'hex')
  if (expectedBuf.length !== 32 || claimedBuf.length !== 32) {
    return false
  }
  return timingSafeEqual(expectedBuf, claimedBuf)
}

// ============================================================================
// Electron safeStorage KeyStore Implementation (Option A)
// ============================================================================

interface EncryptedKeyRecord {
  version: number
  activeKeyId: string
  keys: Record<string, string> // keyId -> hex encoded encrypted Buffer
}

function resolveDefaultSafeStorage(): SafeStorageDriver | undefined {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const electron = require('electron')
    if (electron?.safeStorage) {
      return electron.safeStorage
    }
  } catch {
    // Non-electron environment
  }
  return undefined
}

export class ElectronSafeStorageKeyStore implements ITaskProvenanceKeyStore {
  private readonly storageDir: string
  private readonly keyFilePath: string
  private readonly driver: SafeStorageDriver | undefined
  private keyCache = new Map<string, Buffer>()
  private activeKeyId: string | null = null

  constructor(options: {
    storageDir: string
    safeStorage?: SafeStorageDriver | undefined
  }) {
    this.storageDir = path.resolve(options.storageDir)
    this.keyFilePath = path.join(this.storageDir, 'task-provenance-keys.enc')
    this.driver = options.safeStorage ?? resolveDefaultSafeStorage()
  }

  public isEncryptionAvailable(): boolean {
    try {
      return this.driver?.isEncryptionAvailable() === true
    } catch {
      return false
    }
  }

  public clearCache(): void {
    this.keyCache.clear()
    this.activeKeyId = null
  }

  public getKeyFilePath(): string {
    return this.keyFilePath
  }

  public async getActiveKey(): Promise<{ keyId: string; key: Buffer }> {
    this.assertEncryptionAvailable()

    if (this.activeKeyId && this.keyCache.has(this.activeKeyId)) {
      return { keyId: this.activeKeyId, key: this.keyCache.get(this.activeKeyId)! }
    }

    const record = await this.loadRecord()
    if (!record) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_UNAVAILABLE',
        message: `Task provenance key material is missing at "${this.keyFilePath}". Automatic silent regeneration is forbidden. Explicit owner-controlled provisioning or recovery is required.`,
      })
    }

    const activeKeyBuf = await this.decryptKey(record.activeKeyId, record.keys[record.activeKeyId])

    this.activeKeyId = record.activeKeyId
    this.keyCache.set(record.activeKeyId, activeKeyBuf)

    return { keyId: record.activeKeyId, key: activeKeyBuf }
  }

  public async getKey(keyId: string): Promise<Buffer> {
    this.assertEncryptionAvailable()

    if (this.keyCache.has(keyId)) {
      return this.keyCache.get(keyId)!
    }

    const record = await this.loadRecord()
    if (!record || !record.keys[keyId]) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_UNAVAILABLE',
        message: `Task provenance key "${keyId}" not found in secure key store.`,
      })
    }

    const keyBuf = await this.decryptKey(keyId, record.keys[keyId])
    this.keyCache.set(keyId, keyBuf)
    return keyBuf
  }

  public async provisionKey(options?: {
    newKeyId?: string
    isRecovery?: boolean
  }): Promise<{ keyId: string; key: Buffer }> {
    this.assertEncryptionAvailable()

    const existing = await this.loadRecord()
    if (existing && !options?.isRecovery) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_ROTATION_FAILED',
        message: 'Key store is already provisioned. Use rotateKey() for existing stores or explicit recovery to re-provision.',
      })
    }

    const keyId = options?.newKeyId ?? DEFAULT_KEY_ID
    const rawKey = randomBytes(32)
    const encryptedHex = this.driver!.encryptString(rawKey.toString('hex')).toString('hex')

    const record: EncryptedKeyRecord = {
      version: 1,
      activeKeyId: keyId,
      keys: {
        ...(existing?.keys ?? {}),
        [keyId]: encryptedHex,
      },
    }

    await this.persistRecord(record)
    this.keyCache.set(keyId, rawKey)
    this.activeKeyId = keyId

    return { keyId, key: rawKey }
  }

  public async rotateKey(newKeyIdOverride?: string): Promise<{ keyId: string; key: Buffer }> {
    this.assertEncryptionAvailable()

    const record = await this.loadRecord()
    if (!record) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_UNAVAILABLE',
        message: 'Cannot rotate keys: key store is not provisioned.',
      })
    }

    const nextKeyId = newKeyIdOverride ?? `k${Date.now()}`

    if (record.keys[nextKeyId]) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_ROTATION_FAILED',
        message: `Key ID "${nextKeyId}" already exists. Cannot rotate to duplicate key ID.`,
      })
    }

    const rawNewKey = randomBytes(32)
    const encryptedHex = this.driver!.encryptString(rawNewKey.toString('hex')).toString('hex')

    record.keys[nextKeyId] = encryptedHex
    record.activeKeyId = nextKeyId

    await this.persistRecord(record)

    this.activeKeyId = nextKeyId
    this.keyCache.set(nextKeyId, rawNewKey)

    return { keyId: nextKeyId, key: rawNewKey }
  }

  private assertEncryptionAvailable(): void {
    if (!this.isEncryptionAvailable()) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_UNAVAILABLE',
        message: 'Electron safeStorage (DPAPI) is not available on this host. Fail closed.',
      })
    }
  }

  private checkSymlink(targetPath: string): void {
    try {
      const lstat = fs.lstatSync(targetPath)
      if (lstat.isSymbolicLink()) {
        throw new TaskProvenanceError({
          code: 'ERR_PROVENANCE_KEY_CORRUPTED',
          message: `Symlink forbidden at secure key path: ${targetPath}`,
        })
      }
    } catch (err: any) {
      if (err?.code === 'ENOENT') return
      if (err instanceof TaskProvenanceError) throw err
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_STORAGE_FAILED',
        message: `Failed to inspect key path: ${err?.message ?? 'filesystem error'}`,
      })
    }
  }

  private async loadRecord(): Promise<EncryptedKeyRecord | null> {
    this.checkSymlink(this.storageDir)
    this.checkSymlink(this.keyFilePath)

    if (!fs.existsSync(this.keyFilePath)) {
      return null
    }

    try {
      const raw = fs.readFileSync(this.keyFilePath, 'utf-8')
      const parsed = JSON.parse(raw) as EncryptedKeyRecord
      if (!parsed || parsed.version !== 1 || !parsed.activeKeyId || typeof parsed.keys !== 'object') {
        throw new Error('Malformed key record format')
      }
      return parsed
    } catch (err: any) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_CORRUPTED',
        message: `Key record at "${this.keyFilePath}" is corrupted or unreadable: ${err?.message ?? 'parse error'}`,
      })
    }
  }



  private async persistRecord(record: EncryptedKeyRecord): Promise<void> {
    fs.mkdirSync(this.storageDir, { recursive: true })
    this.checkSymlink(this.storageDir)

    const tmpFile = `${this.keyFilePath}.${randomBytes(4).toString('hex')}.tmp`
    try {
      fs.writeFileSync(tmpFile, JSON.stringify(record, null, 2), { encoding: 'utf-8', mode: 0o600 })
      fs.renameSync(tmpFile, this.keyFilePath)
    } catch (err: any) {
      if (fs.existsSync(tmpFile)) {
        try {
          fs.rmSync(tmpFile, { force: true })
        } catch {}
      }
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_STORAGE_FAILED',
        message: `Failed to persist key record: ${err?.message ?? 'filesystem error'}`,
      })
    }
  }

  private async decryptKey(keyId: string, encryptedHex: string): Promise<Buffer> {
    if (!encryptedHex || typeof encryptedHex !== 'string') {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_CORRUPTED',
        message: `Encrypted key data for "${keyId}" is missing or malformed.`,
      })
    }

    try {
      const encryptedBuf = Buffer.from(encryptedHex, 'hex')
      const decryptedHex = this.driver!.decryptString(encryptedBuf)
      const keyBuf = Buffer.from(decryptedHex, 'hex')
      if (keyBuf.length !== 32) {
        throw new Error(`Invalid decrypted key length: expected 32 bytes, got ${keyBuf.length}`)
      }
      return keyBuf
    } catch (err: any) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_CORRUPTED',
        message: `Failed to decrypt key "${keyId}" with DPAPI: ${err?.message ?? 'decryption error'}. Fail closed.`,
      })
    }
  }
}

// ============================================================================
// In-Memory KeyStore Implementation (Injectable Test Provider)
// ============================================================================

export class InMemoryTaskProvenanceKeyStore implements ITaskProvenanceKeyStore {
  private readonly keys = new Map<string, Buffer>()
  private activeKeyId: string
  private encryptionAvailable: boolean
  private corruptedKeys = new Set<string>()

  constructor(options?: {
    initialKeyId?: string
    initialKey?: Buffer
    encryptionAvailable?: boolean
    unprovisioned?: boolean
  }) {
    this.activeKeyId = options?.initialKeyId ?? DEFAULT_KEY_ID
    this.encryptionAvailable = options?.encryptionAvailable ?? true
    if (!options?.unprovisioned) {
      const key = options?.initialKey ?? randomBytes(32)
      this.keys.set(this.activeKeyId, key)
    }
  }

  public isEncryptionAvailable(): boolean {
    return this.encryptionAvailable
  }

  public setEncryptionAvailable(available: boolean): void {
    this.encryptionAvailable = available
  }

  public setKeyCorrupted(keyId: string, corrupted = true): void {
    if (corrupted) {
      this.corruptedKeys.add(keyId)
    } else {
      this.corruptedKeys.delete(keyId)
    }
  }

  public deleteKey(keyId: string): void {
    this.keys.delete(keyId)
  }

  public async provisionKey(options?: {
    newKeyId?: string
    isRecovery?: boolean
  }): Promise<{ keyId: string; key: Buffer }> {
    if (!this.encryptionAvailable) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_UNAVAILABLE',
        message: 'In-memory test store encryption unavailable (simulated DPAPI failure).',
      })
    }
    if (this.keys.size > 0 && !options?.isRecovery) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_ROTATION_FAILED',
        message: 'Key store is already provisioned. Use rotateKey() for existing stores or explicit recovery to re-provision.',
      })
    }
    const keyId = options?.newKeyId ?? DEFAULT_KEY_ID
    const key = randomBytes(32)
    this.activeKeyId = keyId
    this.keys.set(keyId, key)
    return { keyId, key }
  }

  public async getActiveKey(): Promise<{ keyId: string; key: Buffer }> {
    if (!this.encryptionAvailable) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_UNAVAILABLE',
        message: 'In-memory test store encryption unavailable (simulated DPAPI failure).',
      })
    }
    if (this.corruptedKeys.has(this.activeKeyId)) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_CORRUPTED',
        message: `Simulated corruption on key "${this.activeKeyId}".`,
      })
    }
    const key = this.keys.get(this.activeKeyId)
    if (!key) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_UNAVAILABLE',
        message: `Task provenance key material is missing or unprovisioned. Automatic silent key regeneration is forbidden.`,
      })
    }
    return { keyId: this.activeKeyId, key }
  }

  public async getKey(keyId: string): Promise<Buffer> {
    if (!this.encryptionAvailable) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_UNAVAILABLE',
        message: 'In-memory test store encryption unavailable (simulated DPAPI failure).',
      })
    }
    if (this.corruptedKeys.has(keyId)) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_CORRUPTED',
        message: `Simulated corruption on key "${keyId}".`,
      })
    }
    const key = this.keys.get(keyId)
    if (!key) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_UNAVAILABLE',
        message: `Key "${keyId}" not found in memory store.`,
      })
    }
    return key
  }

  public async rotateKey(newKeyIdOverride?: string): Promise<{ keyId: string; key: Buffer }> {
    if (!this.encryptionAvailable) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_ROTATION_FAILED',
        message: 'Cannot rotate key: encryption unavailable.',
      })
    }
    const nextKeyId = newKeyIdOverride ?? `k${Date.now()}`
    if (this.keys.has(nextKeyId)) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_KEY_ROTATION_FAILED',
        message: `Duplicate key ID "${nextKeyId}".`,
      })
    }
    const newKey = randomBytes(32)
    this.keys.set(nextKeyId, newKey)
    this.activeKeyId = nextKeyId
    return { keyId: nextKeyId, key: newKey }
  }
}

// ============================================================================
// SQLite Export Receipt Store Implementation (Option 1)
// ============================================================================

export class SQLiteTaskExportReceiptStore implements ITaskExportReceiptStore {
  private readonly db: DatabaseSync

  constructor(dbOrVault: DatabaseSync | { getDatabase(): DatabaseSync }) {
    if (!dbOrVault) {
      throw new Error('SQLiteTaskExportReceiptStore requires a DatabaseSync or IdeasVaultStore instance')
    }
    if (typeof (dbOrVault as { getDatabase?: unknown }).getDatabase === 'function') {
      this.db = (dbOrVault as { getDatabase(): DatabaseSync }).getDatabase()
    } else {
      this.db = dbOrVault as DatabaseSync
    }
    this.ensureSchema()
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS task_export_receipts (
        task_id TEXT PRIMARY KEY,
        project_node_id TEXT NOT NULL REFERENCES workspace_nodes(id) ON DELETE CASCADE,
        binding_id TEXT NOT NULL,
        manifest_sha256 TEXT NOT NULL,
        base_commit_sha TEXT NOT NULL,
        key_id TEXT NOT NULL,
        hmac_signature TEXT NOT NULL,
        receipt_version INTEGER NOT NULL DEFAULT 1 CHECK (receipt_version >= 1),
        exported_at TEXT NOT NULL,
        confirmed_at TEXT NOT NULL,
        revoked_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_task_receipts_project ON task_export_receipts(project_node_id);
      CREATE INDEX IF NOT EXISTS idx_task_receipts_manifest ON task_export_receipts(manifest_sha256);
    `)
  }

  public saveReceipt(receipt: TaskExportReceipt): void {
    if (!receipt || typeof receipt !== 'object') {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_STORAGE_FAILED',
        message: 'Receipt must be a non-null object.',
      })
    }
    if (!receipt.taskId || !receipt.projectNodeId || !receipt.manifestSha256 || !receipt.hmacSignature) {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_STORAGE_FAILED',
        message: 'Receipt contains missing required fields.',
        taskId: receipt.taskId,
      })
    }

    const stmt = this.db.prepare(`
      INSERT INTO task_export_receipts (
        task_id, project_node_id, binding_id, manifest_sha256,
        base_commit_sha, key_id, hmac_signature, receipt_version,
        exported_at, confirmed_at, revoked_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
    `)

    try {
      stmt.run(
        receipt.taskId,
        receipt.projectNodeId,
        receipt.bindingId,
        receipt.manifestSha256.toLowerCase(),
        receipt.baseCommitSha.toLowerCase(),
        receipt.keyId,
        receipt.hmacSignature,
        receipt.receiptVersion ?? 1,
        receipt.exportedAt,
        receipt.confirmedAt,
        receipt.revokedAt ?? null
      )
    } catch (err: any) {
      if (err?.code === 'SQLITE_CONSTRAINT_PRIMARYKEY' || err?.message?.includes('UNIQUE constraint failed')) {
        throw new TaskProvenanceError({
          code: 'ERR_PROVENANCE_RECEIPT_CONFLICT',
          message: `Task export receipt for "${receipt.taskId}" already exists. Overwriting is strictly prohibited.`,
          taskId: receipt.taskId,
        })
      }
      if (err?.code === 'SQLITE_CONSTRAINT_FOREIGNKEY' || err?.message?.includes('FOREIGN KEY constraint failed')) {
        throw new TaskProvenanceError({
          code: 'ERR_PROVENANCE_STORAGE_FAILED',
          message: `Project node "${receipt.projectNodeId}" does not exist in workspace_nodes.`,
          taskId: receipt.taskId,
        })
      }
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_STORAGE_FAILED',
        message: `Database error saving receipt: ${err?.message ?? 'unknown database error'}`,
        taskId: receipt.taskId,
      })
    }
  }

  public getReceipt(taskId: string): TaskExportReceipt | null {
    if (!taskId || typeof taskId !== 'string') return null
    const stmt = this.db.prepare(`
      SELECT task_id, project_node_id, binding_id, manifest_sha256,
             base_commit_sha, key_id, hmac_signature, receipt_version,
             exported_at, confirmed_at, revoked_at
      FROM task_export_receipts
      WHERE task_id = ?;
    `)
    const row = stmt.get(taskId.trim()) as any
    if (!row) return null

    return {
      taskId: row.task_id,
      projectNodeId: row.project_node_id,
      bindingId: row.binding_id,
      manifestSha256: row.manifest_sha256,
      baseCommitSha: row.base_commit_sha,
      keyId: row.key_id,
      hmacSignature: row.hmac_signature,
      receiptVersion: Number(row.receipt_version),
      exportedAt: row.exported_at,
      confirmedAt: row.confirmed_at,
      revokedAt: row.revoked_at ?? null,
    }
  }

  public getReceiptByManifest(manifestSha256: string): TaskExportReceipt | null {
    if (!manifestSha256 || typeof manifestSha256 !== 'string') return null
    const stmt = this.db.prepare(`
      SELECT task_id, project_node_id, binding_id, manifest_sha256,
             base_commit_sha, key_id, hmac_signature, receipt_version,
             exported_at, confirmed_at, revoked_at
      FROM task_export_receipts
      WHERE manifest_sha256 = ?;
    `)
    const row = stmt.get(manifestSha256.trim().toLowerCase()) as any
    if (!row) return null

    return {
      taskId: row.task_id,
      projectNodeId: row.project_node_id,
      bindingId: row.binding_id,
      manifestSha256: row.manifest_sha256,
      baseCommitSha: row.base_commit_sha,
      keyId: row.key_id,
      hmacSignature: row.hmac_signature,
      receiptVersion: Number(row.receipt_version),
      exportedAt: row.exported_at,
      confirmedAt: row.confirmed_at,
      revokedAt: row.revoked_at ?? null,
    }
  }

  public revokeReceipt(taskId: string, revokedAt?: string): void {
    if (!taskId || typeof taskId !== 'string') {
      throw new TaskProvenanceError({
        code: 'ERR_PROVENANCE_STORAGE_FAILED',
        message: 'taskId is required to revoke a receipt.',
      })
    }
    const timestamp = revokedAt ?? new Date().toISOString()
    const stmt = this.db.prepare(`
      UPDATE task_export_receipts
      SET revoked_at = ?
      WHERE task_id = ? AND revoked_at IS NULL;
    `)
    const info = stmt.run(timestamp, taskId.trim())
    if (Number(info.changes) === 0) {
      const existing = this.getReceipt(taskId.trim())
      if (!existing) {
        throw new TaskProvenanceError({
          code: 'ERR_PROVENANCE_RECEIPT_NOT_FOUND',
          message: `Cannot revoke: receipt for task "${taskId}" does not exist.`,
          taskId,
        })
      }
      // Already revoked is an idempotent success
    }
  }
}
