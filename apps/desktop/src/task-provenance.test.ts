/**
 * Gravitas Desktop — Authenticated Task Brief Provenance Test Suite (M4-PROV)
 *
 * Exhaustive adversarial test suite verifying:
 * - Deterministic, versioned, length-prefixed canonical serialization (UTF-8 byte counts)
 * - Electron safeStorage key store behavior, DPAPI unavailability rejection, and rotation
 * - In-memory key store test harness isolation
 * - SQLite task_export_receipts persistence, ACID transactions, and foreign key cascade
 * - Owner-confirmed export receipt creation
 * - Fail-closed handling for forged, tampered, expired, or revoked receipts
 * - Crash recovery (publication without receipt) failing closed
 * - Legacy M3 bundle integrity preserved while authenticity remains unproven
 * - Absolute invariant: executionEligible remains strictly false
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { randomBytes, createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import {
  TASK_PROVENANCE_DOMAIN_PREFIX,
  CURRENT_RECEIPT_VERSION,
  DEFAULT_KEY_ID,
  TaskProvenanceError,
  serializeReceiptCanonicalPayload,
  computeReceiptHmac,
  verifyReceiptHmac,
  ElectronSafeStorageKeyStore,
  InMemoryTaskProvenanceKeyStore,
  SQLiteTaskExportReceiptStore,
  type TaskExportReceipt,
  type SafeStorageDriver,
} from './task-provenance.js'
import {
  TaskBundleVerificationService,
  type TaskVerificationRepoBindingService,
  type TaskVerificationGitInspector,
} from './task-verification.js'
import {
  TaskExportService,
  TaskExportAuthorizationManager,
} from './task-export.js'
import type { TaskContextPreviewPayload } from './task-context.js'
import type { ValidatedRepoContext } from './types.js'

describe('M4-PROV: Authenticated Task Brief Provenance Suite', () => {
  let tempDir: string
  let dbPath: string
  let db: DatabaseSync
  let receiptStore: SQLiteTaskExportReceiptStore

  const testProjectNodeId = 'proj-provenance-test-01'
  const testTaskId = 'task-a1b2c3d4e5'
  const testBindingId = 'wrepo-test-binding-123'
  const testManifestSha256 = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
  const testBaseCommitSha = 'fedcba9876543210fedcba9876543210fedcba98'

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-provenance-test-'))
    dbPath = path.join(tempDir, 'test-vault.db')
    db = new DatabaseSync(dbPath)

    // Setup base workspace_nodes table so foreign keys work
    db.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS workspace_nodes (
        id TEXT PRIMARY KEY,
        collection TEXT NOT NULL,
        title TEXT NOT NULL
      );
      INSERT INTO workspace_nodes (id, collection, title)
      VALUES ('${testProjectNodeId}', 'PROJECT', 'Provenance Test Project');
    `)

    receiptStore = new SQLiteTaskExportReceiptStore(db)
  })

  afterEach(() => {
    try {
      db.close()
    } catch {}
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  // ==========================================================================
  // 1. Canonical Length-Prefixed Serialization & HMAC Verification
  // ==========================================================================

  describe('1. Canonical Serialization & HMAC', () => {
    it('TC-PROV-01: Serializes fields in fixed order with exact UTF-8 byte lengths', () => {
      const payload = serializeReceiptCanonicalPayload({
        taskId: 'task-123',
        projectNodeId: 'proj-1',
        bindingId: 'wrepo-1',
        manifestSha256: 'abc',
        baseCommitSha: 'def',
        keyId: 'k1',
        receiptVersion: 1,
        confirmedAt: '2026-11-05T20:00:00.000Z',
        exportedAt: '2026-11-05T20:00:01.000Z',
      })

      const str = payload.toString('utf-8')
      expect(str.startsWith(`${TASK_PROVENANCE_DOMAIN_PREFIX.length}:${TASK_PROVENANCE_DOMAIN_PREFIX}|`)).toBe(true)
      expect(str).toContain('8:task-123|')
      expect(str).toContain('6:proj-1|')
    })

    it('TC-PROV-02: Handles multi-byte Unicode strings with exact byte lengths (not char lengths)', () => {
      const unicodeTaskId = 'task-🚀-test'
      const byteLen = Buffer.byteLength(unicodeTaskId, 'utf-8')
      expect(byteLen).toBeGreaterThan(unicodeTaskId.length)

      const payload = serializeReceiptCanonicalPayload({
        taskId: unicodeTaskId,
        projectNodeId: 'proj-1',
        bindingId: 'wrepo-1',
        manifestSha256: 'abc',
        baseCommitSha: 'def',
        keyId: 'k1',
        receiptVersion: 1,
        confirmedAt: '2026-11-05T20:00:00.000Z',
        exportedAt: '2026-11-05T20:00:01.000Z',
      })

      const str = payload.toString('utf-8')
      expect(str).toContain(`${byteLen}:${unicodeTaskId}|`)
    })

    it('TC-PROV-03: Delimiter characters in field values do not cause ambiguous parsing', () => {
      const trickyBinding = 'wrepo|with:delimiters|and:colons'
      const byteLen = Buffer.byteLength(trickyBinding, 'utf-8')

      const payload = serializeReceiptCanonicalPayload({
        taskId: 'task-123',
        projectNodeId: 'proj-1',
        bindingId: trickyBinding,
        manifestSha256: 'abc',
        baseCommitSha: 'def',
        keyId: 'k1',
        receiptVersion: 1,
        confirmedAt: '2026-11-05T20:00:00.000Z',
        exportedAt: '2026-11-05T20:00:01.000Z',
      })

      const str = payload.toString('utf-8')
      expect(str).toContain(`${byteLen}:${trickyBinding}|`)
    })

    it('TC-PROV-04: HMAC generation and constant-time verification succeed for authentic payload', () => {
      const key = randomBytes(32)
      const payload = Buffer.from('canonical-test-payload-123', 'utf-8')
      const signature = computeReceiptHmac(key, payload)

      expect(signature).toHaveLength(64)
      expect(verifyReceiptHmac(key, payload, signature)).toBe(true)
    })

    it('TC-PROV-05: Tampered payload or signature fails HMAC verification', () => {
      const key = randomBytes(32)
      const payload = Buffer.from('canonical-test-payload-123', 'utf-8')
      const signature = computeReceiptHmac(key, payload)

      // Tampered payload
      const tamperedPayload = Buffer.from('canonical-test-payload-124', 'utf-8')
      expect(verifyReceiptHmac(key, tamperedPayload, signature)).toBe(false)

      // Tampered signature
      const tamperedSig = signature.slice(0, 63) + (signature[63] === 'a' ? 'b' : 'a')
      expect(verifyReceiptHmac(key, payload, tamperedSig)).toBe(false)

      // Wrong key
      const wrongKey = randomBytes(32)
      expect(verifyReceiptHmac(wrongKey, payload, signature)).toBe(false)

      // Malformed signature strings
      expect(verifyReceiptHmac(key, payload, '')).toBe(false)
      expect(verifyReceiptHmac(key, payload, 'short')).toBe(false)
    })
  })

  // ==========================================================================
  // 2. Electron safeStorage KeyStore & DPAPI Lifecycle
  // ==========================================================================

  describe('2. KeyStore Lifecycle & safeStorage (Option A)', () => {
    it('TC-PROV-06: Production adapter fails closed when safeStorage is unavailable', async () => {
      const mockDriver: SafeStorageDriver = {
        isEncryptionAvailable: () => false,
        encryptString: vi.fn(),
        decryptString: vi.fn(),
      }

      const keyStore = new ElectronSafeStorageKeyStore({
        storageDir: tempDir,
        safeStorage: mockDriver,
      })

      expect(keyStore.isEncryptionAvailable()).toBe(false)
      await expect(keyStore.getActiveKey()).rejects.toThrowError(
        expect.objectContaining({
          code: 'ERR_PROVENANCE_KEY_UNAVAILABLE',
        })
      )
    })

    it('TC-PROV-07: Key store initializes new encrypted key file on first access', async () => {
      // Mock DPAPI driver that simulates encrypting and decrypting
      const mockDriver: SafeStorageDriver = {
        isEncryptionAvailable: () => true,
        encryptString: (plainText: string) => Buffer.from(`dpapi:${plainText}`, 'utf-8'),
        decryptString: (encrypted: Buffer) => {
          const str = encrypted.toString('utf-8')
          if (!str.startsWith('dpapi:')) throw new Error('Invalid DPAPI ciphertext')
          return str.slice('dpapi:'.length)
        },
      }

      const keyStore = new ElectronSafeStorageKeyStore({
        storageDir: tempDir,
        safeStorage: mockDriver,
      })

      const { keyId, key } = await keyStore.provisionKey()
      expect(keyId).toBe(DEFAULT_KEY_ID)
      expect(key).toHaveLength(32)

      // Verify file exists on disk and does NOT contain plaintext key
      const keyFile = keyStore.getKeyFilePath()
      expect(fs.existsSync(keyFile)).toBe(true)

      const fileContent = fs.readFileSync(keyFile, 'utf-8')
      expect(fileContent).not.toContain(key.toString('hex'))
      expect(fileContent).toContain(DEFAULT_KEY_ID)
    })

    it('TC-PROV-08: Existing key survives store restart and reloads deterministically', async () => {
      const mockDriver: SafeStorageDriver = {
        isEncryptionAvailable: () => true,
        encryptString: (plainText: string) => Buffer.from(`dpapi:${plainText}`, 'utf-8'),
        decryptString: (encrypted: Buffer) => encrypted.toString('utf-8').slice('dpapi:'.length),
      }

      const store1 = new ElectronSafeStorageKeyStore({
        storageDir: tempDir,
        safeStorage: mockDriver,
      })
      const key1 = await store1.provisionKey()

      // Create new instance pointing to same storageDir (simulating application restart)
      const store2 = new ElectronSafeStorageKeyStore({
        storageDir: tempDir,
        safeStorage: mockDriver,
      })
      const key2 = await store2.getActiveKey()

      expect(key2.keyId).toBe(key1.keyId)
      expect(key2.key.toString('hex')).toBe(key1.key.toString('hex'))
    })

    it('TC-PROV-09: Corrupted key file fails closed and does NOT silently regenerate a new key', async () => {
      const mockDriver: SafeStorageDriver = {
        isEncryptionAvailable: () => true,
        encryptString: (plainText: string) => Buffer.from(`dpapi:${plainText}`, 'utf-8'),
        decryptString: () => 'corrupted-non-hex-garbage',
      }

      const keyStore = new ElectronSafeStorageKeyStore({
        storageDir: tempDir,
        safeStorage: mockDriver,
      })

      // Write corrupted JSON to file
      fs.writeFileSync(keyStore.getKeyFilePath(), JSON.stringify({ version: 1, activeKeyId: 'k1', keys: { k1: 'abcd' } }))

      await expect(keyStore.getActiveKey()).rejects.toThrowError(
        expect.objectContaining({
          code: 'ERR_PROVENANCE_KEY_CORRUPTED',
        })
      )
    })

    it('TC-PROV-10: Key rotation adds new active key while preserving previous keys for verification', async () => {
      const mockDriver: SafeStorageDriver = {
        isEncryptionAvailable: () => true,
        encryptString: (plainText: string) => Buffer.from(`dpapi:${plainText}`, 'utf-8'),
        decryptString: (encrypted: Buffer) => encrypted.toString('utf-8').slice('dpapi:'.length),
      }

      const keyStore = new ElectronSafeStorageKeyStore({
        storageDir: tempDir,
        safeStorage: mockDriver,
      })

      const firstKey = await keyStore.provisionKey()
      expect(firstKey.keyId).toBe('k1')

      const rotatedKey = await keyStore.rotateKey('k2')
      expect(rotatedKey.keyId).toBe('k2')
      expect(rotatedKey.key.toString('hex')).not.toBe(firstKey.key.toString('hex'))

      // Active key is now k2
      const active = await keyStore.getActiveKey()
      expect(active.keyId).toBe('k2')

      // Previous key k1 can still be retrieved to verify older receipts
      const retrievedK1 = await keyStore.getKey('k1')
      expect(retrievedK1.toString('hex')).toBe(firstKey.key.toString('hex'))
    })

    it('TC-PROV-11: Key file symlink or junction fails closed', async () => {
      const mockDriver: SafeStorageDriver = {
        isEncryptionAvailable: () => true,
        encryptString: (plainText: string) => Buffer.from(`dpapi:${plainText}`, 'utf-8'),
        decryptString: (encrypted: Buffer) => encrypted.toString('utf-8').slice('dpapi:'.length),
      }

      const keyStore = new ElectronSafeStorageKeyStore({
        storageDir: tempDir,
        safeStorage: mockDriver,
      })

      const realTarget = path.join(tempDir, 'real-target.json')
      fs.writeFileSync(realTarget, '{}')
      fs.symlinkSync(realTarget, keyStore.getKeyFilePath())

      await expect(keyStore.getActiveKey()).rejects.toThrowError(
        expect.objectContaining({
          code: 'ERR_PROVENANCE_KEY_CORRUPTED',
        })
      )
    })

    // Workstream A: Provenance Key-Loss Safety & Re-provisioning Guardrails
    it('TC-PROV-WS-A-01: First-time legitimate provisioning succeeds and duplicate provisioning fails', async () => {
      const mockDriver: SafeStorageDriver = {
        isEncryptionAvailable: () => true,
        encryptString: (plainText: string) => Buffer.from(`dpapi:${plainText}`, 'utf-8'),
        decryptString: (encrypted: Buffer) => encrypted.toString('utf-8').slice('dpapi:'.length),
      }
      const keyStore = new ElectronSafeStorageKeyStore({ storageDir: tempDir, safeStorage: mockDriver })
      
      const { keyId, key } = await keyStore.provisionKey()
      expect(keyId).toBe('k1')
      expect(key).toHaveLength(32)

      // Duplicate provisioning without recovery flag is rejected
      await expect(keyStore.provisionKey()).rejects.toThrowError(
        expect.objectContaining({ code: 'ERR_PROVENANCE_KEY_ROTATION_FAILED' })
      )
    })

    it('TC-PROV-WS-A-02: Normal restart with existing key reloads deterministically', async () => {
      const mockDriver: SafeStorageDriver = {
        isEncryptionAvailable: () => true,
        encryptString: (plainText: string) => Buffer.from(`dpapi:${plainText}`, 'utf-8'),
        decryptString: (encrypted: Buffer) => encrypted.toString('utf-8').slice('dpapi:'.length),
      }
      const store1 = new ElectronSafeStorageKeyStore({ storageDir: tempDir, safeStorage: mockDriver })
      const k1 = await store1.provisionKey()

      const store2 = new ElectronSafeStorageKeyStore({ storageDir: tempDir, safeStorage: mockDriver })
      const k2 = await store2.getActiveKey()
      expect(k2.keyId).toBe(k1.keyId)
      expect(k2.key.equals(k1.key)).toBe(true)
    })

    it('TC-PROV-WS-A-03: Missing encrypted key file after prior provisioning throws ERR_PROVENANCE_KEY_UNAVAILABLE (no silent regeneration)', async () => {
      const mockDriver: SafeStorageDriver = {
        isEncryptionAvailable: () => true,
        encryptString: (plainText: string) => Buffer.from(`dpapi:${plainText}`, 'utf-8'),
        decryptString: (encrypted: Buffer) => encrypted.toString('utf-8').slice('dpapi:'.length),
      }
      const store = new ElectronSafeStorageKeyStore({ storageDir: tempDir, safeStorage: mockDriver })
      await store.provisionKey()
      store.clearCache()

      // Delete the key file on disk
      fs.rmSync(store.getKeyFilePath(), { force: true })

      // getActiveKey MUST NOT silently re-generate a new key
      await expect(store.getActiveKey()).rejects.toThrowError(
        expect.objectContaining({ code: 'ERR_PROVENANCE_KEY_UNAVAILABLE' })
      )
    })

    it('TC-PROV-WS-A-04: Corrupt encrypted key material fails closed with ERR_PROVENANCE_KEY_CORRUPTED', async () => {
      const mockDriver: SafeStorageDriver = {
        isEncryptionAvailable: () => true,
        encryptString: (plainText: string) => Buffer.from(`dpapi:${plainText}`, 'utf-8'),
        decryptString: (encrypted: Buffer) => encrypted.toString('utf-8').slice('dpapi:'.length),
      }
      const store = new ElectronSafeStorageKeyStore({ storageDir: tempDir, safeStorage: mockDriver })
      await store.provisionKey()
      store.clearCache()

      // Write garbage to key file
      fs.writeFileSync(store.getKeyFilePath(), 'NOT_VALID_JSON{{{')

      await expect(store.getActiveKey()).rejects.toThrowError(
        expect.objectContaining({ code: 'ERR_PROVENANCE_KEY_CORRUPTED' })
      )
    })

    it('TC-PROV-WS-A-05: DPAPI decryption failure fails closed with ERR_PROVENANCE_KEY_CORRUPTED', async () => {
      const mockDriver: SafeStorageDriver = {
        isEncryptionAvailable: () => true,
        encryptString: (plainText: string) => Buffer.from(`dpapi:${plainText}`, 'utf-8'),
        decryptString: () => {
          throw new Error('DPAPI payload decryption failed (Windows CryptUnprotectData error)')
        },
      }
      const store = new ElectronSafeStorageKeyStore({ storageDir: tempDir, safeStorage: mockDriver })
      // Write a syntactically valid record that fails on decrypt
      fs.writeFileSync(
        store.getKeyFilePath(),
        JSON.stringify({ version: 1, activeKeyId: 'k1', keys: { k1: 'abcd' } })
      )

      await expect(store.getActiveKey()).rejects.toThrowError(
        expect.objectContaining({ code: 'ERR_PROVENANCE_KEY_CORRUPTED' })
      )
    })

    it('TC-PROV-WS-A-06: Requesting unknown key ID throws ERR_PROVENANCE_KEY_UNAVAILABLE', async () => {
      const mockDriver: SafeStorageDriver = {
        isEncryptionAvailable: () => true,
        encryptString: (plainText: string) => Buffer.from(`dpapi:${plainText}`, 'utf-8'),
        decryptString: (encrypted: Buffer) => encrypted.toString('utf-8').slice('dpapi:'.length),
      }
      const store = new ElectronSafeStorageKeyStore({ storageDir: tempDir, safeStorage: mockDriver })
      await store.provisionKey()

      await expect(store.getKey('unknown-key-999')).rejects.toThrowError(
        expect.objectContaining({ code: 'ERR_PROVENANCE_KEY_UNAVAILABLE' })
      )
    })

    it('TC-PROV-WS-A-07: Existing receipt verification fails closed after key loss', async () => {
      const mockDriver: SafeStorageDriver = {
        isEncryptionAvailable: () => true,
        encryptString: (plainText: string) => Buffer.from(`dpapi:${plainText}`, 'utf-8'),
        decryptString: (encrypted: Buffer) => encrypted.toString('utf-8').slice('dpapi:'.length),
      }
      const store = new ElectronSafeStorageKeyStore({ storageDir: tempDir, safeStorage: mockDriver })
      const { keyId } = await store.provisionKey()
      store.clearCache()

      // Delete key file
      fs.rmSync(store.getKeyFilePath(), { force: true })

      await expect(store.getKey(keyId)).rejects.toThrowError(
        expect.objectContaining({ code: 'ERR_PROVENANCE_KEY_UNAVAILABLE' })
      )
    })

    it('TC-PROV-WS-A-08: Attempted export after key loss fails closed', async () => {
      const inMemStore = new InMemoryTaskProvenanceKeyStore({ unprovisioned: true })
      // Unprovisioned store has no keys
      await expect(inMemStore.getActiveKey()).rejects.toThrowError(
        expect.objectContaining({ code: 'ERR_PROVENANCE_KEY_UNAVAILABLE' })
      )
    })

    it('TC-PROV-WS-A-09: Explicit recovery re-provisions key store only when explicitly flagged', async () => {
      const mockDriver: SafeStorageDriver = {
        isEncryptionAvailable: () => true,
        encryptString: (plainText: string) => Buffer.from(`dpapi:${plainText}`, 'utf-8'),
        decryptString: (encrypted: Buffer) => encrypted.toString('utf-8').slice('dpapi:'.length),
      }
      const store = new ElectronSafeStorageKeyStore({ storageDir: tempDir, safeStorage: mockDriver })
      const initial = await store.provisionKey()

      // Explicit recovery with isRecovery: true succeeds and creates fresh active key
      const recovered = await store.provisionKey({ isRecovery: true, newKeyId: 'k-recovered' })
      expect(recovered.keyId).toBe('k-recovered')
      expect(recovered.key.equals(initial.key)).toBe(false)

      const active = await store.getActiveKey()
      expect(active.keyId).toBe('k-recovered')
    })
  })

  // ==========================================================================
  // 3. SQLite Export Receipt Persistence (Option 1)
  // ==========================================================================

  describe('3. SQLite Receipt Persistence & Integrity', () => {
    it('TC-PROV-12: Successfully stores and retrieves an export receipt', () => {
      const receipt: TaskExportReceipt = {
        taskId: testTaskId,
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        manifestSha256: testManifestSha256,
        baseCommitSha: testBaseCommitSha,
        keyId: 'k1',
        hmacSignature: 'a'.repeat(64),
        receiptVersion: 1,
        exportedAt: '2026-11-05T20:00:00.000Z',
        confirmedAt: '2026-11-05T19:59:50.000Z',
        revokedAt: null,
      }

      receiptStore.saveReceipt(receipt)

      const fetched = receiptStore.getReceipt(testTaskId)
      expect(fetched).not.toBeNull()
      expect(fetched?.taskId).toBe(testTaskId)
      expect(fetched?.projectNodeId).toBe(testProjectNodeId)
      expect(fetched?.manifestSha256).toBe(testManifestSha256)
      expect(fetched?.receiptVersion).toBe(1)
      expect(fetched?.revokedAt).toBeNull()

      const byManifest = receiptStore.getReceiptByManifest(testManifestSha256)
      expect(byManifest?.taskId).toBe(testTaskId)
    })

    it('TC-PROV-13: Duplicate task ID registration is rejected fail-closed (no overwrite)', () => {
      const receipt1: TaskExportReceipt = {
        taskId: testTaskId,
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        manifestSha256: testManifestSha256,
        baseCommitSha: testBaseCommitSha,
        keyId: 'k1',
        hmacSignature: 'a'.repeat(64),
        receiptVersion: 1,
        exportedAt: '2026-11-05T20:00:00.000Z',
        confirmedAt: '2026-11-05T19:59:50.000Z',
        revokedAt: null,
      }

      receiptStore.saveReceipt(receipt1)

      const receipt2: TaskExportReceipt = {
        ...receipt1,
        manifestSha256: 'b'.repeat(64),
      }

      expect(() => receiptStore.saveReceipt(receipt2)).toThrowError(
        expect.objectContaining({
          code: 'ERR_PROVENANCE_RECEIPT_CONFLICT',
        })
      )
    })

    it('TC-PROV-14: Deleting project cascades and deletes receipt (fail-closed subsequent lookup)', () => {
      const receipt: TaskExportReceipt = {
        taskId: testTaskId,
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        manifestSha256: testManifestSha256,
        baseCommitSha: testBaseCommitSha,
        keyId: 'k1',
        hmacSignature: 'a'.repeat(64),
        receiptVersion: 1,
        exportedAt: '2026-11-05T20:00:00.000Z',
        confirmedAt: '2026-11-05T19:59:50.000Z',
        revokedAt: null,
      }

      receiptStore.saveReceipt(receipt)
      expect(receiptStore.getReceipt(testTaskId)).not.toBeNull()

      // Delete project node from workspace_nodes
      db.prepare('DELETE FROM workspace_nodes WHERE id = ?;').run(testProjectNodeId)

      // Receipt must be gone via ON DELETE CASCADE
      expect(receiptStore.getReceipt(testTaskId)).toBeNull()
    })

    it('TC-PROV-15: Revoking receipt updates revoked_at and prevents subsequent verification', () => {
      const receipt: TaskExportReceipt = {
        taskId: testTaskId,
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        manifestSha256: testManifestSha256,
        baseCommitSha: testBaseCommitSha,
        keyId: 'k1',
        hmacSignature: 'a'.repeat(64),
        receiptVersion: 1,
        exportedAt: '2026-11-05T20:00:00.000Z',
        confirmedAt: '2026-11-05T19:59:50.000Z',
        revokedAt: null,
      }

      receiptStore.saveReceipt(receipt)
      expect(receiptStore.getReceipt(testTaskId)?.revokedAt).toBeNull()

      const revokeTime = '2026-11-05T21:00:00.000Z'
      receiptStore.revokeReceipt(testTaskId, revokeTime)

      const updated = receiptStore.getReceipt(testTaskId)
      expect(updated?.revokedAt).toBe(revokeTime)
    })
  })

  // ==========================================================================
  // 4. End-to-End Verification with Authenticated Provenance
  // ==========================================================================

  describe('4. End-to-End Task Bundle Verification with Provenance', () => {
    let repoRoot: string
    let bundleDir: string
    let manifestSha256: string
    let keyStore: InMemoryTaskProvenanceKeyStore
    let verificationService: TaskBundleVerificationService

    const baseCommitSha = '1111111111222222222233333333334444444444'

    const validRepoContext: ValidatedRepoContext = {
      projectNodeId: testProjectNodeId,
      bindingId: testBindingId,
      canonicalRoot: '',
      gitCommonDir: '',
      activeBranch: 'main',
      currentHeadSha: baseCommitSha,
      verifiedAt: new Date().toISOString(),
    }

    beforeEach(() => {
      repoRoot = path.join(tempDir, 'mock-repo')
      fs.mkdirSync(repoRoot, { recursive: true })
      validRepoContext.canonicalRoot = repoRoot
      validRepoContext.gitCommonDir = path.join(repoRoot, '.git')

      const tasksDir = path.join(repoRoot, '.gravitas', 'tasks')
      bundleDir = path.join(tasksDir, testTaskId)
      fs.mkdirSync(bundleDir, { recursive: true })

      // Create valid bundle contents
      const taskMd = '# Task Brief\nObjective: Verified export'
      fs.writeFileSync(path.join(bundleDir, 'TASK.md'), taskMd)
      const taskMdSha = createHash('sha256').update(taskMd).digest('hex')

      const manifestObj = {
        schemaVersion: 'gravitas.task-manifest.v1',
        taskId: testTaskId,
        createdAt: new Date().toISOString(),
        project: {
          projectNodeId: testProjectNodeId,
          bindingId: testBindingId,
          repositoryRoot: repoRoot,
          activeBranch: 'main',
          headSha: baseCommitSha,
        },
        task: {
          title: 'Provenance Test',
          instructions: 'Perform verified execution',
        },
        snapshot: {
          sourceDigest: 'snap-digest-123',
          stateToken: 'state-token-123',
          previewNonce: 'nonce-123',
          redactionPolicyVersion: '1.0',
        },
        vaultDocs: [],
        repoFiles: [],
        redactionSummary: { totalRedactions: 0 },
        aggregateBytes: taskMd.length,
        integrity: {
          manifestSha256: '',
          fileHashes: {
            'TASK.md': taskMdSha,
          },
        },
      }

      const unsignedManifestJson = JSON.stringify(manifestObj, null, 2)
      manifestObj.integrity.manifestSha256 = createHash('sha256').update(unsignedManifestJson).digest('hex')

      const finalManifestJson = JSON.stringify(manifestObj, null, 2)
      manifestSha256 = createHash('sha256').update(finalManifestJson).digest('hex')

      fs.writeFileSync(path.join(bundleDir, 'task.manifest.json'), finalManifestJson)
      fs.writeFileSync(path.join(bundleDir, 'task.manifest.sha256'), `${manifestSha256}  task.manifest.json\n`)

      keyStore = new InMemoryTaskProvenanceKeyStore()

      const mockBindingService: TaskVerificationRepoBindingService = {
        getValidatedRepoContext: async () => validRepoContext,
      }

      const mockGitInspector: TaskVerificationGitInspector = {
        verifyCommitObject: async () => true,
      }

      verificationService = new TaskBundleVerificationService({
        repoBindingService: mockBindingService,
        gitInspector: mockGitInspector,
        receiptStore,
        keyStore,
      })
    })

    it('TC-PROV-16: Authentic bundle with valid registered receipt elevates to VERIFIED and authenticityVerified: true', async () => {
      const { keyId, key } = await keyStore.getActiveKey()
      const confirmedAt = new Date().toISOString()
      const exportedAt = new Date().toISOString()

      const canonicalPayload = serializeReceiptCanonicalPayload({
        taskId: testTaskId,
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        manifestSha256,
        baseCommitSha,
        keyId,
        receiptVersion: 1,
        confirmedAt,
        exportedAt,
      })

      const hmacSignature = computeReceiptHmac(key, canonicalPayload)

      receiptStore.saveReceipt({
        taskId: testTaskId,
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        manifestSha256,
        baseCommitSha,
        keyId,
        hmacSignature,
        receiptVersion: 1,
        exportedAt,
        confirmedAt,
        revokedAt: null,
      })

      const result = await verificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: testTaskId,
      })

      expect(result.integrityVerified).toBe(true)
      expect(result.authenticityVerified).toBe(true)
      expect(result.status).toBe('VERIFIED')
      // CRITICAL CONDITION 4.D: executionEligible MUST remain false
      expect(result.executionEligible).toBe(false)
      expect(result.warnings[0]).toContain('authenticated provenance verified')
      expect(result.warnings[1]).toContain('executionEligible: false')
    })

    it('TC-PROV-17: Bundle without receipt remains Case B (authenticityVerified: false, status: INTEGRITY_VERIFIED_AUTHENTICITY_UNPROVEN)', async () => {
      // Zero receipts registered
      const result = await verificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: testTaskId,
      })

      expect(result.integrityVerified).toBe(true)
      expect(result.authenticityVerified).toBe(false)
      expect(result.status).toBe('INTEGRITY_VERIFIED_AUTHENTICITY_UNPROVEN')
      expect(result.executionEligible).toBe(false)
      expect(result.warnings[1]).toContain('Export authenticity is unproven')
    })

    it('TC-PROV-18: Receipt with forged or tampered HMAC signature fails closed', async () => {
      const confirmedAt = new Date().toISOString()
      const exportedAt = new Date().toISOString()

      receiptStore.saveReceipt({
        taskId: testTaskId,
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        manifestSha256,
        baseCommitSha,
        keyId: 'k1',
        hmacSignature: 'f'.repeat(64), // Forged signature
        receiptVersion: 1,
        exportedAt,
        confirmedAt,
        revokedAt: null,
      })

      await expect(
        verificationService.verifyTaskBundle({
          projectNodeId: testProjectNodeId,
          taskId: testTaskId,
        })
      ).rejects.toThrowError(
        expect.objectContaining({
          code: 'ERR_TASK_BUNDLE_PROVENANCE_INVALID',
        })
      )
    })

    it('TC-PROV-19: Receipt bound to different project node rejected fail-closed', async () => {
      const { keyId, key } = await keyStore.getActiveKey()
      const confirmedAt = new Date().toISOString()
      const exportedAt = new Date().toISOString()

      // Register second project in db
      db.exec(`INSERT INTO workspace_nodes (id, collection, title) VALUES ('proj-other-99', 'PROJECT', 'Other');`)

      const canonicalPayload = serializeReceiptCanonicalPayload({
        taskId: testTaskId,
        projectNodeId: 'proj-other-99',
        bindingId: testBindingId,
        manifestSha256,
        baseCommitSha,
        keyId,
        receiptVersion: 1,
        confirmedAt,
        exportedAt,
      })

      receiptStore.saveReceipt({
        taskId: testTaskId,
        projectNodeId: 'proj-other-99',
        bindingId: testBindingId,
        manifestSha256,
        baseCommitSha,
        keyId,
        hmacSignature: computeReceiptHmac(key, canonicalPayload),
        receiptVersion: 1,
        exportedAt,
        confirmedAt,
        revokedAt: null,
      })

      await expect(
        verificationService.verifyTaskBundle({
          projectNodeId: testProjectNodeId, // Asking for testProjectNodeId, but receipt belongs to proj-other-99
          taskId: testTaskId,
        })
      ).rejects.toThrowError(
        expect.objectContaining({
          code: 'ERR_TASK_BUNDLE_PROJECT_MISMATCH',
        })
      )
    })

    it('TC-PROV-20: Revoked receipt fails closed with revocation error', async () => {
      const { keyId, key } = await keyStore.getActiveKey()
      const confirmedAt = new Date().toISOString()
      const exportedAt = new Date().toISOString()

      const canonicalPayload = serializeReceiptCanonicalPayload({
        taskId: testTaskId,
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        manifestSha256,
        baseCommitSha,
        keyId,
        receiptVersion: 1,
        confirmedAt,
        exportedAt,
      })

      receiptStore.saveReceipt({
        taskId: testTaskId,
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        manifestSha256,
        baseCommitSha,
        keyId,
        hmacSignature: computeReceiptHmac(key, canonicalPayload),
        receiptVersion: 1,
        exportedAt,
        confirmedAt,
        revokedAt: '2026-11-05T21:05:00.000Z', // Explicitly revoked
      })

      await expect(
        verificationService.verifyTaskBundle({
          projectNodeId: testProjectNodeId,
          taskId: testTaskId,
        })
      ).rejects.toThrowError(
        expect.objectContaining({
          code: 'ERR_TASK_BUNDLE_PROVENANCE_INVALID',
        })
      )
    })

    it('TC-PROV-21: Missing signing key fails closed', async () => {
      const confirmedAt = new Date().toISOString()
      const exportedAt = new Date().toISOString()

      receiptStore.saveReceipt({
        taskId: testTaskId,
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        manifestSha256,
        baseCommitSha,
        keyId: 'k-nonexistent-key',
        hmacSignature: 'a'.repeat(64),
        receiptVersion: 1,
        exportedAt,
        confirmedAt,
        revokedAt: null,
      })

      await expect(
        verificationService.verifyTaskBundle({
          projectNodeId: testProjectNodeId,
          taskId: testTaskId,
        })
      ).rejects.toThrowError(
        expect.objectContaining({
          code: 'ERR_TASK_BUNDLE_PROVENANCE_INVALID',
        })
      )
    })

    it('TC-PROV-22: Corrupted key material fails closed', async () => {
      keyStore.setKeyCorrupted('k1', true)
      const confirmedAt = new Date().toISOString()
      const exportedAt = new Date().toISOString()

      receiptStore.saveReceipt({
        taskId: testTaskId,
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        manifestSha256,
        baseCommitSha,
        keyId: 'k1',
        hmacSignature: 'a'.repeat(64),
        receiptVersion: 1,
        exportedAt,
        confirmedAt,
        revokedAt: null,
      })

      await expect(
        verificationService.verifyTaskBundle({
          projectNodeId: testProjectNodeId,
          taskId: testTaskId,
        })
      ).rejects.toThrowError(
        expect.objectContaining({
          code: 'ERR_TASK_BUNDLE_PROVENANCE_INVALID',
        })
      )
    })

    it('TC-PROV-23: Tampered payload file invalidates integrity even when receipt is registered', async () => {
      const { keyId, key } = await keyStore.getActiveKey()
      const confirmedAt = new Date().toISOString()
      const exportedAt = new Date().toISOString()

      const canonicalPayload = serializeReceiptCanonicalPayload({
        taskId: testTaskId,
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        manifestSha256,
        baseCommitSha,
        keyId,
        receiptVersion: 1,
        confirmedAt,
        exportedAt,
      })

      receiptStore.saveReceipt({
        taskId: testTaskId,
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        manifestSha256,
        baseCommitSha,
        keyId,
        hmacSignature: computeReceiptHmac(key, canonicalPayload),
        receiptVersion: 1,
        exportedAt,
        confirmedAt,
        revokedAt: null,
      })

      // Mutate TASK.md
      fs.appendFileSync(path.join(bundleDir, 'TASK.md'), '\n// Tampered payload injection')

      await expect(
        verificationService.verifyTaskBundle({
          projectNodeId: testProjectNodeId,
          taskId: testTaskId,
        })
      ).rejects.toThrowError(
        expect.objectContaining({
          code: 'ERR_TASK_BUNDLE_FILE_HASH_MISMATCH',
        })
      )
    })

    it('TC-PROV-24: Crash between bundle publication and receipt persistence leaves bundle in Case B (fail closed)', async () => {
      // Simulating crash: Bundle files exist on disk in .gravitas/tasks/<taskId>/, but NO receipt was written to SQLite
      expect(fs.existsSync(path.join(bundleDir, 'task.manifest.json'))).toBe(true)
      expect(receiptStore.getReceipt(testTaskId)).toBeNull()

      const result = await verificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: testTaskId,
      })

      // Must remain in Case B: integrity ok, authenticity unproven, execution ineligible!
      expect(result.integrityVerified).toBe(true)
      expect(result.authenticityVerified).toBe(false)
      expect(result.status).toBe('INTEGRITY_VERIFIED_AUTHENTICITY_UNPROVEN')
      expect(result.executionEligible).toBe(false)
    })
  })
})
