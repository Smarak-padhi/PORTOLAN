/**
 * Gravitas Desktop — Trusted Task Bundle Verification Service (M4-A1)
 *
 * Implements read-only Task Brief Bundle verification:
 * - Authoritative project and repository binding validation
 * - Strict task directory and component-aware path containment
 * - Raw SHA-256 manifest checksum verification
 * - Strict manifest schema validation
 * - Complete, independent directory inventory enumeration (rejects unexpected files)
 * - Per-file cryptographic digest verification
 * - Base Git commit verification
 * - Distinguishes cryptographic integrity from export authenticity
 * - Strictly zero filesystem mutations, zero Docker/runner invocations, zero code application
 */

import { createHash, timingSafeEqual } from 'node:crypto'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { ValidatedRepoContext } from './types.js'
import {
  TASK_MANIFEST_SCHEMA_VERSION,
  TASK_ID_PATTERN,
  type TaskManifest,
} from './task-export.js'
import {
  type ITaskProvenanceKeyStore,
  type ITaskExportReceiptStore,
  type TaskExportReceipt,
  serializeReceiptCanonicalPayload,
  verifyReceiptHmac,
} from './task-provenance.js'

const execFileAsync = promisify(execFile)

// ============================================================================
// Constants & Ceilings
// ============================================================================

export const TASK_VERIFICATION_SCHEMA_VERSION = 'gravitas.task-bundle-verification.v1' as const

export const MAX_MANIFEST_BYTES = 2 * 1024 * 1024 // 2 MiB
export const MAX_CHECKSUM_FILE_BYTES = 1024 // 1 KiB
export const MAX_SOURCE_FILE_BYTES = 500 * 1024 // 500 KiB (512,000 bytes)
export const MAX_AGGREGATE_BYTES = 2 * 1024 * 1024 // 2 MiB
export const MAX_BUNDLE_FILES = 50
export const MAX_DIRECTORY_DEPTH = 8

const DOS_DEVICE_PATTERN = /^(?:[a-zA-Z]:)?[\\/]*(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.[^\\/]*)?(?:[\\/]|$)/i

// ============================================================================
// Error Contract
// ============================================================================

export type TaskVerificationErrorCode =
  | 'ERR_TASK_BUNDLE_NOT_FOUND'
  | 'ERR_TASK_BUNDLE_INVALID_PATH'
  | 'ERR_TASK_BUNDLE_UNSUPPORTED_SCHEMA'
  | 'ERR_TASK_BUNDLE_MANIFEST_INVALID'
  | 'ERR_TASK_BUNDLE_CHECKSUM_MISMATCH'
  | 'ERR_TASK_BUNDLE_FILE_MISSING'
  | 'ERR_TASK_BUNDLE_UNEXPECTED_FILE'
  | 'ERR_TASK_BUNDLE_FILE_HASH_MISMATCH'
  | 'ERR_TASK_BUNDLE_RESOURCE_LIMIT'
  | 'ERR_TASK_BUNDLE_PROJECT_MISMATCH'
  | 'ERR_TASK_BUNDLE_BINDING_MISMATCH'
  | 'ERR_TASK_BUNDLE_BASE_COMMIT_INVALID'
  | 'ERR_TASK_BUNDLE_STATE_DRIFT'
  | 'ERR_TASK_BUNDLE_AUTHENTICITY_UNPROVEN'
  | 'ERR_TASK_BUNDLE_PROVENANCE_INVALID'

export interface TaskVerificationErrorDetails {
  readonly code: TaskVerificationErrorCode
  readonly message: string
  readonly projectNodeId?: string | undefined
  readonly taskId?: string | undefined
  readonly details?: Record<string, unknown> | undefined
}

export class TaskVerificationError extends Error {
  public readonly code: TaskVerificationErrorCode
  public readonly projectNodeId?: string | undefined
  public readonly taskId?: string | undefined
  public readonly details?: Record<string, unknown> | undefined

  constructor(options: TaskVerificationErrorDetails) {
    super(sanitizeSafeMessage(options.message))
    this.name = 'TaskVerificationError'
    this.code = options.code
    this.projectNodeId = options.projectNodeId ? sanitizeSafeMessage(options.projectNodeId) : undefined
    this.taskId = options.taskId ? sanitizeSafeMessage(options.taskId) : undefined
    this.details = options.details
    Object.setPrototypeOf(this, TaskVerificationError.prototype)
  }
}

// ============================================================================
// Interfaces
// ============================================================================

export interface TaskBundleVerificationResult {
  readonly schemaVersion: typeof TASK_VERIFICATION_SCHEMA_VERSION
  readonly taskId: string
  readonly projectNodeId: string
  readonly bindingId: string
  readonly bundleDirectory: string
  readonly manifestDigest: string
  readonly sourceSnapshotDigest: string
  readonly baseCommitSha: string
  readonly verifiedFileCount: number
  readonly verifiedAggregateBytes: number
  readonly integrityVerified: boolean
  readonly authenticityVerified: boolean
  readonly executionEligible: boolean
  readonly status:
    | 'VERIFIED'
    | 'INTEGRITY_VERIFIED_AUTHENTICITY_UNPROVEN'
    | 'BLOCKED'
  readonly receipt?: TaskExportReceipt
  readonly warnings: readonly string[]
  readonly verifiedAt: string
}

export interface VerifyTaskBundleInput {
  readonly projectNodeId: string
  readonly taskId: string
  readonly expectedSchemaVersion?: string | undefined
}

export interface TaskVerificationRepoBindingService {
  getValidatedRepoContext(projectNodeId: string): Promise<ValidatedRepoContext>
}

export interface TaskVerificationGitInspector {
  verifyCommitObject(repoRoot: string, commitSha: string): Promise<boolean>
}

export interface TaskVerificationFsAdapter {
  readFileSync?: (filePath: string, encoding?: any) => Buffer | string
}

export interface TaskVerificationDependencies {
  readonly repoBindingService: TaskVerificationRepoBindingService
  readonly gitInspector?: TaskVerificationGitInspector | undefined
  readonly fsAdapter?: TaskVerificationFsAdapter | undefined
  readonly keyStore?: ITaskProvenanceKeyStore | undefined
  readonly receiptStore?: ITaskExportReceiptStore | undefined
}

// ============================================================================
// Helper Sanitizers
// ============================================================================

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

function safeSha256(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex')
}

// ============================================================================
// TaskBundleVerificationService Implementation
// ============================================================================

export class TaskBundleVerificationService {
  private readonly repoBindingService: TaskVerificationRepoBindingService
  private readonly gitInspector: TaskVerificationGitInspector
  private readonly fsAdapter?: TaskVerificationFsAdapter | undefined
  private readonly keyStore?: ITaskProvenanceKeyStore | undefined
  private readonly receiptStore?: ITaskExportReceiptStore | undefined

  constructor(dependencies: TaskVerificationDependencies) {
    if (!dependencies || !dependencies.repoBindingService) {
      throw new Error('TaskBundleVerificationService requires repoBindingService dependency.')
    }
    this.repoBindingService = dependencies.repoBindingService
    this.fsAdapter = dependencies.fsAdapter
    this.keyStore = dependencies.keyStore
    this.receiptStore = dependencies.receiptStore
    this.gitInspector = dependencies.gitInspector ?? {
      verifyCommitObject: async (repoRoot: string, commitSha: string): Promise<boolean> => {
        try {
          const { stdout } = await execFileAsync('git', ['cat-file', '-t', commitSha], {
            cwd: repoRoot,
            windowsHide: true,
          })
          return stdout.trim() === 'commit'
        } catch {
          return false
        }
      },
    }
  }

  private readFileSync(filePath: string, encoding?: any): Buffer | string {
    if (this.fsAdapter?.readFileSync) {
      return this.fsAdapter.readFileSync(filePath, encoding)
    }
    return fs.readFileSync(filePath, encoding)
  }

  /**
   * Authoritatively verifies an existing M3 Task Brief Bundle.
   * Performs read-only integrity verification and provenance classification.
   */
  public async verifyTaskBundle(input: VerifyTaskBundleInput): Promise<TaskBundleVerificationResult> {
    // ------------------------------------------------------------------------
    // Step 1: Input Sanity
    // ------------------------------------------------------------------------
    if (!input || typeof input !== 'object') {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_MANIFEST_INVALID',
        message: 'Verification input must be an object.',
      })
    }

    const { projectNodeId, taskId, expectedSchemaVersion } = input

    if (!projectNodeId || typeof projectNodeId !== 'string' || projectNodeId.trim().length === 0) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_PROJECT_MISMATCH',
        message: 'A non-empty projectNodeId is required.',
      })
    }

    if (!taskId || typeof taskId !== 'string' || taskId.trim().length === 0) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_INVALID_PATH',
        message: 'A non-empty taskId is required.',
        projectNodeId,
      })
    }

    const trimmedTaskId = taskId.trim()

    // Validate taskId format strictly
    if (!TASK_ID_PATTERN.test(trimmedTaskId) || trimmedTaskId.includes('..') || trimmedTaskId.includes('/') || trimmedTaskId.includes('\\')) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_INVALID_PATH',
        message: `Task ID "${trimmedTaskId}" is invalid or contains prohibited characters.`,
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    // ------------------------------------------------------------------------
    // Step 2: Authoritative Repository Resolution
    // ------------------------------------------------------------------------
    let repoContext: ValidatedRepoContext
    try {
      repoContext = await this.repoBindingService.getValidatedRepoContext(projectNodeId)
    } catch (err: any) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_BINDING_MISMATCH',
        message: `Failed to resolve repository context for project: ${err?.message ?? 'binding error'}`,
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    const canonicalRoot = repoContext.canonicalRoot
    if (!canonicalRoot || !fs.existsSync(canonicalRoot)) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_BINDING_MISMATCH',
        message: 'Authoritative repository root does not exist.',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    // ------------------------------------------------------------------------
    // Step 3: Directory Containment & Symlink Inspection
    // ------------------------------------------------------------------------
    const expectedRelativeDir = path.join('.gravitas', 'tasks', trimmedTaskId)
    const bundleDir = path.resolve(canonicalRoot, expectedRelativeDir)

    // Check ancestors: canonicalRoot, .gravitas, tasks
    const gravitasDir = path.join(canonicalRoot, '.gravitas')
    const tasksDir = path.join(gravitasDir, 'tasks')

    if (!fs.existsSync(bundleDir)) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_NOT_FOUND',
        message: `Task bundle directory not found: .gravitas/tasks/${trimmedTaskId}`,
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    // Ancestor symlink/junction inspection
    for (const ancestor of [gravitasDir, tasksDir, bundleDir]) {
      if (fs.existsSync(ancestor)) {
        const lstat = fs.lstatSync(ancestor)
        if (lstat.isSymbolicLink()) {
          throw new TaskVerificationError({
            code: 'ERR_TASK_BUNDLE_INVALID_PATH',
            message: 'Symbolic links and junctions are forbidden in task paths.',
            projectNodeId,
            taskId: trimmedTaskId,
          })
        }
      }
    }

    const bundleLstat = fs.lstatSync(bundleDir)
    if (!bundleLstat.isDirectory()) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_INVALID_PATH',
        message: 'Task bundle target must be a directory.',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    // Native canonical containment verification
    const canonicalBundleDir = fs.realpathSync.native ? fs.realpathSync.native(bundleDir) : fs.realpathSync(bundleDir)
    const nativeCanonicalRoot = fs.realpathSync.native ? fs.realpathSync.native(canonicalRoot) : fs.realpathSync(canonicalRoot)

    const relToRoot = path.relative(nativeCanonicalRoot, canonicalBundleDir)
    if (relToRoot.startsWith('..') || path.isAbsolute(relToRoot)) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_INVALID_PATH',
        message: 'Task bundle directory escapes canonical repository boundary.',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    // Case-normalization comparison
    const expectedNormalized = path.normalize(expectedRelativeDir).toLowerCase()
    const relNormalized = path.normalize(relToRoot).toLowerCase()
    if (expectedNormalized !== relNormalized) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_INVALID_PATH',
        message: 'Task bundle path does not match authoritative containment path.',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    // ------------------------------------------------------------------------
    // Step 4: Manifest & Checksum File Inspection
    // ------------------------------------------------------------------------
    const manifestPath = path.join(canonicalBundleDir, 'task.manifest.json')
    const checksumPath = path.join(canonicalBundleDir, 'task.manifest.sha256')

    if (!fs.existsSync(manifestPath)) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_FILE_MISSING',
        message: 'Required bundle file missing: task.manifest.json',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    if (!fs.existsSync(checksumPath)) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_FILE_MISSING',
        message: 'Required bundle file missing: task.manifest.sha256',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    // Inspect checksum file
    const checksumLstat = fs.lstatSync(checksumPath)
    if (checksumLstat.isSymbolicLink() || !checksumLstat.isFile()) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_INVALID_PATH',
        message: 'task.manifest.sha256 must be a regular file.',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    if (checksumLstat.size > MAX_CHECKSUM_FILE_BYTES) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_RESOURCE_LIMIT',
        message: 'task.manifest.sha256 exceeds maximum size ceiling.',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    const rawChecksumText = (this.readFileSync(checksumPath, 'utf-8') as string).trim()
    const checksumMatch = /^([a-f0-9]{64})(?:\s+task\.manifest\.json)?$/i.exec(rawChecksumText)
    if (!checksumMatch) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_CHECKSUM_MISMATCH',
        message: 'task.manifest.sha256 is malformed or invalid.',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }
    const claimedManifestSha256 = checksumMatch[1].toLowerCase()

    // Inspect manifest file
    const manifestLstat = fs.lstatSync(manifestPath)
    if (manifestLstat.isSymbolicLink() || !manifestLstat.isFile()) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_INVALID_PATH',
        message: 'task.manifest.json must be a regular file.',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    if (manifestLstat.size > MAX_MANIFEST_BYTES) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_RESOURCE_LIMIT',
        message: 'task.manifest.json exceeds maximum size ceiling (2 MiB).',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    const rawManifestRead = this.readFileSync(manifestPath)
    const rawManifestBuffer = Buffer.isBuffer(rawManifestRead)
      ? rawManifestRead
      : Buffer.from(rawManifestRead as string)
    const computedManifestSha256 = safeSha256(rawManifestBuffer)

    // Compare raw manifest hash against checksum file
    const claimedBuf = Buffer.from(claimedManifestSha256, 'hex')
    const computedBuf = Buffer.from(computedManifestSha256, 'hex')
    if (claimedBuf.length !== 32 || computedBuf.length !== 32 || !timingSafeEqual(claimedBuf, computedBuf)) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_CHECKSUM_MISMATCH',
        message: 'Raw manifest SHA-256 does not match task.manifest.sha256.',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    // ------------------------------------------------------------------------
    // Step 5: Strict Manifest Schema & Prototype Pollution Audit
    // ------------------------------------------------------------------------
    let manifest: TaskManifest
    try {
      manifest = JSON.parse(rawManifestBuffer.toString('utf-8'))
    } catch {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_MANIFEST_INVALID',
        message: 'task.manifest.json is not valid JSON.',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    assertNoPrototypePollution(manifest)

    if (manifest.schemaVersion !== (expectedSchemaVersion ?? TASK_MANIFEST_SCHEMA_VERSION)) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_UNSUPPORTED_SCHEMA',
        message: `Unsupported manifest schema version: ${manifest?.schemaVersion ?? 'undefined'}`,
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    if (manifest.taskId !== trimmedTaskId) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_MANIFEST_INVALID',
        message: `Manifest taskId "${manifest?.taskId}" does not match target bundle directory "${trimmedTaskId}".`,
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    if (!manifest.project || typeof manifest.project !== 'object') {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_MANIFEST_INVALID',
        message: 'Manifest is missing project section.',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    if (manifest.project.projectNodeId !== projectNodeId) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_PROJECT_MISMATCH',
        message: `Manifest projectNodeId "${manifest.project.projectNodeId}" does not match active project "${projectNodeId}".`,
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    if (manifest.project.bindingId !== repoContext.bindingId) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_BINDING_MISMATCH',
        message: `Manifest bindingId "${manifest.project.bindingId}" does not match active binding "${repoContext.bindingId}".`,
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    if (!manifest.task || typeof manifest.task !== 'object' || typeof manifest.task.title !== 'string') {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_MANIFEST_INVALID',
        message: 'Manifest is missing valid task section.',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    if (!manifest.snapshot || typeof manifest.snapshot !== 'object' || typeof manifest.snapshot.sourceDigest !== 'string') {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_MANIFEST_INVALID',
        message: 'Manifest is missing valid snapshot section.',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    if (!manifest.integrity || typeof manifest.integrity !== 'object' || typeof manifest.integrity.fileHashes !== 'object') {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_MANIFEST_INVALID',
        message: 'Manifest is missing valid integrity.fileHashes map.',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    // ------------------------------------------------------------------------
    // Step 6: Base Git Commit Verification
    // ------------------------------------------------------------------------
    const baseCommitSha = manifest.project.headSha
    if (!baseCommitSha || typeof baseCommitSha !== 'string' || !/^[a-f0-9]{40}$/i.test(baseCommitSha)) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_BASE_COMMIT_INVALID',
        message: 'Manifest base commit SHA is missing or malformed.',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    const commitValid = await this.gitInspector.verifyCommitObject(canonicalRoot, baseCommitSha)
    if (!commitValid) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_BASE_COMMIT_INVALID',
        message: `Base commit "${baseCommitSha}" is not a valid commit object in this repository.`,
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    // ------------------------------------------------------------------------
    // Step 7: Independent Directory Inventory Crawl & Ceilings
    // ------------------------------------------------------------------------
    const discoveredFiles = new Map<string, { fullPath: string; size: number }>()
    enumerateBundleDirectory(canonicalBundleDir, '', discoveredFiles, 0)

    if (discoveredFiles.size > MAX_BUNDLE_FILES) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_RESOURCE_LIMIT',
        message: `Task bundle contains ${discoveredFiles.size} files, exceeding maximum ceiling of ${MAX_BUNDLE_FILES}.`,
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    // Expected files set
    const expectedFiles = new Set<string>()
    expectedFiles.add('task.manifest.json')
    expectedFiles.add('task.manifest.sha256')

    const fileHashes = manifest.integrity.fileHashes
    for (const rawRelPath of Object.keys(fileHashes)) {
      const normalized = rawRelPath.replace(/\\/g, '/')
      if (normalized.startsWith('/') || normalized.startsWith('../') || normalized.includes('/../')) {
        throw new TaskVerificationError({
          code: 'ERR_TASK_BUNDLE_INVALID_PATH',
          message: `Illegal path in manifest fileHashes: "${rawRelPath}".`,
          projectNodeId,
          taskId: trimmedTaskId,
        })
      }
      expectedFiles.add(normalized)
    }

    // Check for unexpected files on disk
    for (const discoveredPath of discoveredFiles.keys()) {
      if (!expectedFiles.has(discoveredPath)) {
        throw new TaskVerificationError({
          code: 'ERR_TASK_BUNDLE_UNEXPECTED_FILE',
          message: `Unexpected file present in task bundle: "${discoveredPath}".`,
          projectNodeId,
          taskId: trimmedTaskId,
          details: { file: discoveredPath },
        })
      }
    }

    // Check for missing expected files on disk
    for (const expectedPath of expectedFiles) {
      if (!discoveredFiles.has(expectedPath)) {
        throw new TaskVerificationError({
          code: 'ERR_TASK_BUNDLE_FILE_MISSING',
          message: `Declared bundle file is missing on disk: "${expectedPath}".`,
          projectNodeId,
          taskId: trimmedTaskId,
          details: { file: expectedPath },
        })
      }
    }

    // ------------------------------------------------------------------------
    // Step 8: Per-File Cryptographic Digest & Resource Ceilings Verification
    // ------------------------------------------------------------------------
    let totalVerifiedBytes = 0
    let totalVerifiedFiles = 0

    for (const [relPath, claimedHash] of Object.entries(fileHashes)) {
      const normalizedRelPath = relPath.replace(/\\/g, '/')
      const fileRecord = discoveredFiles.get(normalizedRelPath)
      if (!fileRecord) {
        throw new TaskVerificationError({
          code: 'ERR_TASK_BUNDLE_FILE_MISSING',
          message: `File missing from bundle: "${normalizedRelPath}".`,
          projectNodeId,
          taskId: trimmedTaskId,
        })
      }

      if (fileRecord.size > MAX_SOURCE_FILE_BYTES) {
        throw new TaskVerificationError({
          code: 'ERR_TASK_BUNDLE_RESOURCE_LIMIT',
          message: `File "${normalizedRelPath}" exceeds 500 KiB per-file limit (${fileRecord.size} bytes).`,
          projectNodeId,
          taskId: trimmedTaskId,
        })
      }

      totalVerifiedBytes += fileRecord.size
      if (totalVerifiedBytes > MAX_AGGREGATE_BYTES) {
        throw new TaskVerificationError({
          code: 'ERR_TASK_BUNDLE_RESOURCE_LIMIT',
          message: `Aggregate bundle size exceeds 2 MiB ceiling (${totalVerifiedBytes} bytes).`,
          projectNodeId,
          taskId: trimmedTaskId,
        })
      }

      // Read file raw bytes and hash
      const rawFileContent = this.readFileSync(fileRecord.fullPath)
      const fileBuffer = Buffer.isBuffer(rawFileContent) ? rawFileContent : Buffer.from(rawFileContent as string)

      if (fileBuffer.length !== fileRecord.size) {
        throw new TaskVerificationError({
          code: 'ERR_TASK_BUNDLE_STATE_DRIFT',
          message: `File size changed during verification: "${normalizedRelPath}".`,
          projectNodeId,
          taskId: trimmedTaskId,
        })
      }

      const computedFileHash = safeSha256(fileBuffer)
      const claimedFileBuf = Buffer.from(claimedHash.toLowerCase(), 'hex')
      const computedFileBuf = Buffer.from(computedFileHash, 'hex')

      if (claimedFileBuf.length !== 32 || computedFileBuf.length !== 32 || !timingSafeEqual(claimedFileBuf, computedFileBuf)) {
        throw new TaskVerificationError({
          code: 'ERR_TASK_BUNDLE_FILE_HASH_MISMATCH',
          message: `Hash mismatch for file: "${normalizedRelPath}".`,
          projectNodeId,
          taskId: trimmedTaskId,
          details: { file: normalizedRelPath },
        })
      }

      totalVerifiedFiles++
    }

    // ------------------------------------------------------------------------
    // Step 9: Final State-Drift Verification
    // ------------------------------------------------------------------------
    // Re-verify manifest has not drifted during per-file checks
    const finalRawManifest = this.readFileSync(manifestPath)
    const finalManifestBuffer = Buffer.isBuffer(finalRawManifest) ? finalRawManifest : Buffer.from(finalRawManifest as string)
    if (safeSha256(finalManifestBuffer) !== computedManifestSha256) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_STATE_DRIFT',
        message: 'task.manifest.json modified concurrently during verification.',
        projectNodeId,
        taskId: trimmedTaskId,
      })
    }

    // ------------------------------------------------------------------------
    // Step 10: Provenance & Authenticity Classification (M4-PROV)
    // ------------------------------------------------------------------------
    let authenticityVerified = false
    let verifiedReceipt: TaskExportReceipt | undefined

    if (this.receiptStore && this.keyStore) {
      const receipt = this.receiptStore.getReceipt(trimmedTaskId)
      if (receipt) {
        // Validate receipt schema version
        if (receipt.receiptVersion !== 1) {
          throw new TaskVerificationError({
            code: 'ERR_TASK_BUNDLE_PROVENANCE_INVALID',
            message: `Unsupported receipt version: ${receipt.receiptVersion}.`,
            projectNodeId,
            taskId: trimmedTaskId,
          })
        }

        // Validate receipt revocation state
        if (receipt.revokedAt) {
          throw new TaskVerificationError({
            code: 'ERR_TASK_BUNDLE_PROVENANCE_INVALID',
            message: `Task export receipt was revoked at ${receipt.revokedAt}.`,
            projectNodeId,
            taskId: trimmedTaskId,
          })
        }

        // Validate project node binding
        if (receipt.projectNodeId !== projectNodeId) {
          throw new TaskVerificationError({
            code: 'ERR_TASK_BUNDLE_PROJECT_MISMATCH',
            message: `Task export receipt project "${receipt.projectNodeId}" does not match requested project "${projectNodeId}".`,
            projectNodeId,
            taskId: trimmedTaskId,
          })
        }

        // Validate repository binding
        if (receipt.bindingId !== repoContext.bindingId) {
          throw new TaskVerificationError({
            code: 'ERR_TASK_BUNDLE_BINDING_MISMATCH',
            message: `Task export receipt bindingId "${receipt.bindingId}" does not match current repository binding "${repoContext.bindingId}".`,
            projectNodeId,
            taskId: trimmedTaskId,
          })
        }

        // Validate manifest SHA256 digest in constant time
        const claimedManifestShaBuf = Buffer.from(receipt.manifestSha256.toLowerCase(), 'hex')
        const computedManifestShaBuf = Buffer.from(computedManifestSha256.toLowerCase(), 'hex')
        if (
          claimedManifestShaBuf.length !== 32 ||
          computedManifestShaBuf.length !== 32 ||
          !timingSafeEqual(claimedManifestShaBuf, computedManifestShaBuf)
        ) {
          throw new TaskVerificationError({
            code: 'ERR_TASK_BUNDLE_PROVENANCE_INVALID',
            message: 'Task export receipt manifest digest does not match verified bundle manifest.',
            projectNodeId,
            taskId: trimmedTaskId,
          })
        }

        // Validate base commit SHA
        if (receipt.baseCommitSha.toLowerCase() !== baseCommitSha.toLowerCase()) {
          throw new TaskVerificationError({
            code: 'ERR_TASK_BUNDLE_BASE_COMMIT_INVALID',
            message: `Task export receipt base commit "${receipt.baseCommitSha}" does not match verified bundle commit "${baseCommitSha}".`,
            projectNodeId,
            taskId: trimmedTaskId,
          })
        }

        // Retrieve signing key from KeyStore
        let signingKey: Buffer
        try {
          signingKey = await this.keyStore.getKey(receipt.keyId)
        } catch (err: any) {
          throw new TaskVerificationError({
            code: 'ERR_TASK_BUNDLE_PROVENANCE_INVALID',
            message: `Failed to retrieve signing key "${receipt.keyId}" for receipt verification: ${sanitizeSafeMessage(err?.message ?? 'key unavailable')}`,
            projectNodeId,
            taskId: trimmedTaskId,
          })
        }

        // Recompute canonical payload
        const canonicalPayload = serializeReceiptCanonicalPayload({
          taskId: receipt.taskId,
          projectNodeId: receipt.projectNodeId,
          bindingId: receipt.bindingId,
          manifestSha256: receipt.manifestSha256,
          baseCommitSha: receipt.baseCommitSha,
          keyId: receipt.keyId,
          receiptVersion: receipt.receiptVersion,
          confirmedAt: receipt.confirmedAt,
          exportedAt: receipt.exportedAt,
        })

        // Verify HMAC in constant time
        const signatureValid = verifyReceiptHmac(signingKey, canonicalPayload, receipt.hmacSignature)
        if (!signatureValid) {
          throw new TaskVerificationError({
            code: 'ERR_TASK_BUNDLE_PROVENANCE_INVALID',
            message: 'Task export receipt HMAC signature verification failed: signature is invalid or tampered.',
            projectNodeId,
            taskId: trimmedTaskId,
          })
        }

        authenticityVerified = true
        verifiedReceipt = receipt
      }
    }

    if (authenticityVerified) {
      return {
        schemaVersion: TASK_VERIFICATION_SCHEMA_VERSION,
        taskId: trimmedTaskId,
        projectNodeId,
        bindingId: repoContext.bindingId,
        bundleDirectory: canonicalBundleDir,
        manifestDigest: computedManifestSha256,
        sourceSnapshotDigest: manifest.snapshot.sourceDigest,
        baseCommitSha,
        verifiedFileCount: totalVerifiedFiles + 2, // plus manifest & checksum file
        verifiedAggregateBytes: totalVerifiedBytes + manifestLstat.size + checksumLstat.size,
        integrityVerified: true,
        authenticityVerified: true,
        executionEligible: false, // CRITICAL: strictly false per M4-PROV Condition 4.D
        status: 'VERIFIED',
        receipt: verifiedReceipt,
        warnings: [
          'Task bundle cryptographic integrity and authenticated provenance verified.',
          'Execution eligibility remains fail-closed (executionEligible: false) pending M4-A2 staging, container sandboxing, and explicit execution authorization.',
        ],
        verifiedAt: new Date().toISOString(),
      }
    }

    // CASE B Fallback (no provenance record or legacy export)
    const warnings: string[] = [
      'Task bundle cryptographic and structural integrity verified.',
      'Export authenticity is unproven (no authenticated export receipt exists).',
      'Execution eligibility remains fail-closed (executionEligible: false) until authenticated in a separately authorized workflow.',
    ]

    return {
      schemaVersion: TASK_VERIFICATION_SCHEMA_VERSION,
      taskId: trimmedTaskId,
      projectNodeId,
      bindingId: repoContext.bindingId,
      bundleDirectory: canonicalBundleDir,
      manifestDigest: computedManifestSha256,
      sourceSnapshotDigest: manifest.snapshot.sourceDigest,
      baseCommitSha,
      verifiedFileCount: totalVerifiedFiles + 2, // plus manifest & checksum file
      verifiedAggregateBytes: totalVerifiedBytes + manifestLstat.size + checksumLstat.size,
      integrityVerified: true,
      authenticityVerified: false,
      executionEligible: false,
      status: 'INTEGRITY_VERIFIED_AUTHENTICITY_UNPROVEN',
      warnings,
      verifiedAt: new Date().toISOString(),
    }
  }
}

// ============================================================================
// Internal Directory Enumeration Helper
// ============================================================================

function enumerateBundleDirectory(
  currentDir: string,
  relativePrefix: string,
  collector: Map<string, { fullPath: string; size: number }>,
  depth: number
): void {
  if (depth > MAX_DIRECTORY_DEPTH) {
    throw new TaskVerificationError({
      code: 'ERR_TASK_BUNDLE_RESOURCE_LIMIT',
      message: `Bundle directory exceeds maximum nesting depth (${MAX_DIRECTORY_DEPTH}).`,
    })
  }

  const entries = fs.readdirSync(currentDir, { withFileTypes: true })

  for (const entry of entries) {
    const entryName = entry.name

    // Check Windows reserved device names
    if (DOS_DEVICE_PATTERN.test(entryName)) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_INVALID_PATH',
        message: `Reserved DOS device name forbidden: "${entryName}".`,
      })
    }

    // Check trailing dots, spaces, or alternate data streams
    if (entryName.endsWith('.') || entryName.endsWith(' ') || entryName.includes(':') || entryName.includes('\0')) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_INVALID_PATH',
        message: `Illegal filename syntax: "${entryName}".`,
      })
    }

    const fullPath = path.join(currentDir, entryName)
    const relPath = relativePrefix ? `${relativePrefix}/${entryName}` : entryName

    // Symlink / junction check
    const lstat = fs.lstatSync(fullPath)
    if (lstat.isSymbolicLink()) {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_INVALID_PATH',
        message: `Symbolic link forbidden in task bundle: "${relPath}".`,
      })
    }

    if (lstat.isDirectory()) {
      enumerateBundleDirectory(fullPath, relPath, collector, depth + 1)
    } else if (lstat.isFile()) {
      // Case-folding collision check for Windows
      const lowerRel = relPath.toLowerCase()
      for (const existingKey of collector.keys()) {
        if (existingKey.toLowerCase() === lowerRel && existingKey !== relPath) {
          throw new TaskVerificationError({
            code: 'ERR_TASK_BUNDLE_INVALID_PATH',
            message: `Case-folding filename collision detected: "${relPath}" vs "${existingKey}".`,
          })
        }
      }
      collector.set(relPath, { fullPath, size: lstat.size })
    } else {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_INVALID_PATH',
        message: `Non-regular file object in bundle: "${relPath}".`,
      })
    }
  }
}

function assertNoPrototypePollution(obj: unknown): void {
  if (!obj || typeof obj !== 'object') return

  if (Array.isArray(obj)) {
    for (const item of obj) {
      assertNoPrototypePollution(item)
    }
    return
  }

  for (const key of Object.keys(obj as Record<string, unknown>)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      throw new TaskVerificationError({
        code: 'ERR_TASK_BUNDLE_MANIFEST_INVALID',
        message: `Prototype pollution key "${key}" detected in manifest.`,
      })
    }
    assertNoPrototypePollution((obj as Record<string, unknown>)[key])
  }
}
