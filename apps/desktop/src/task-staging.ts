/**
 * Gravitas Desktop — Race-Resistant Task Staging Subsystem (M4-A2)
 *
 * Implements:
 * - Remediation of SEC-R1-01: Single-pass chunk-based byte copy and on-the-fly digest computation
 * - Remediation of SEC-R1-02: Hard-link alias rejection (nlink === 1 enforcement) and non-following open
 * - Pre-flight verification integration: Requires genuine authenticated provenance from M4-PROV
 * - Fresh, unique staging directories outside active repository and task bundle trees
 * - Strict filesystem containment, DOS device rejection, symlink/junction defense
 * - Post-copy destination inventory re-enumeration and on-disk digest re-validation
 * - Sealed staging snapshot receipts with deterministic canonical inventory digests
 * - Fail-closed cleanup and lifecycle recovery
 * - STRICT INVARIANT: executionEligible remains FALSE across all states
 */

import * as fs from 'node:fs'
import * as path from 'node:path'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import {
  type TaskBundleVerificationService,
  type TaskBundleVerificationResult,
  TaskVerificationError,
} from './task-verification.js'
import type { TaskManifest } from './task-export.js'

// ============================================================================
// Constants & Limits
// ============================================================================

export const TASK_STAGING_SCHEMA_VERSION = 'gravitas.task-staging.v1' as const
export const TASK_STAGING_RECEIPT_VERSION = 1 as const

export const MAX_STAGING_FILE_BYTES = 500 * 1024 // 500 KiB per file
export const MAX_STAGING_AGGREGATE_BYTES = 2 * 1024 * 1024 // 2 MiB aggregate
export const MAX_STAGING_FILES = 50
export const MAX_STAGING_DIRECTORY_DEPTH = 8

export const STAGING_OWNERSHIP_MARKER_FILE = '.gravitas-staging-marker.json' as const
export const STAGING_RECEIPT_FILE = 'staging-receipt.json' as const

// Reserved DOS device names on Windows
const DOS_DEVICE_NAMES = new Set([
  'CON', 'PRN', 'AUX', 'NUL',
  'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9',
  'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9',
])

// ============================================================================
// Error Contract
// ============================================================================

export type TaskStagingErrorCode =
  | 'ERR_TASK_STAGING_UNVERIFIED'
  | 'ERR_TASK_STAGING_PROVENANCE_INVALID'
  | 'ERR_TASK_STAGING_ROOT_INVALID'
  | 'ERR_TASK_STAGING_COLLISION'
  | 'ERR_TASK_STAGING_INVALID_PATH'
  | 'ERR_TASK_STAGING_UNSAFE_OBJECT'
  | 'ERR_TASK_STAGING_HARDLINK_DETECTED'
  | 'ERR_TASK_STAGING_HARDLINK_UNVERIFIABLE'
  | 'ERR_TASK_STAGING_RESOURCE_LIMIT'
  | 'ERR_TASK_STAGING_SOURCE_DRIFT'
  | 'ERR_TASK_STAGING_CHECKSUM_MISMATCH'
  | 'ERR_TASK_STAGING_INVENTORY_MISMATCH'
  | 'ERR_TASK_STAGING_CLEANUP_FAILED'

export interface TaskStagingErrorDetails {
  readonly code: TaskStagingErrorCode
  readonly message: string
  readonly taskId?: string
  readonly projectNodeId?: string
  readonly relativePath?: string
  readonly details?: unknown
}

export class TaskStagingError extends Error {
  readonly code: TaskStagingErrorCode
  readonly taskId?: string
  readonly projectNodeId?: string
  readonly relativePath?: string
  readonly details?: unknown

  constructor(options: TaskStagingErrorDetails) {
    super(options.message)
    this.name = 'TaskStagingError'
    this.code = options.code
    this.taskId = options.taskId
    this.projectNodeId = options.projectNodeId
    this.relativePath = options.relativePath
    this.details = options.details
  }
}

// ============================================================================
// Interfaces
// ============================================================================

export interface StagedFileRecord {
  readonly relativePath: string
  readonly byteLength: number
  readonly sha256: string
}

export interface TaskStagingReceipt {
  readonly schemaVersion: typeof TASK_STAGING_SCHEMA_VERSION
  readonly receiptVersion: typeof TASK_STAGING_RECEIPT_VERSION
  readonly stagingId: string
  readonly taskId: string
  readonly projectNodeId: string
  readonly bindingId: string
  readonly baseCommitSha: string
  readonly sourceManifestDigest: string
  readonly stagingDirectory: string
  readonly stagedFiles: readonly StagedFileRecord[]
  readonly stagedFileCount: number
  readonly stagedAggregateBytes: number
  readonly stagingInventoryDigest: string
  readonly stagedAt: string
  readonly provenanceKeyId: string
  readonly provenanceSignature: string
  readonly executionEligible: false // CRITICAL INVARIANT
}

export interface StageTaskBundleInput {
  readonly projectNodeId: string
  readonly taskId: string
}

export interface TaskStagingResult {
  readonly success: true
  readonly stagingId: string
  readonly stagingDirectory: string
  readonly receipt: TaskStagingReceipt
  readonly executionEligible: false // CRITICAL INVARIANT
}

export interface TaskStagingFsAdapter {
  readonly lstatSync?: (filePath: string) => fs.Stats
  readonly fstatSync?: (fd: number) => fs.Stats
}

export interface TaskStagingFsHooks {
  /** Test hook called right before opening a source file */
  readonly onBeforeSourceOpen?: (relPath: string, fullPath: string) => void
  /** Test hook called between lstat and open */
  readonly onBetweenLstatAndOpen?: (relPath: string, fullPath: string) => void
  /** Test hook called during chunk copy with open file descriptors */
  readonly onDuringCopy?: (relPath: string, srcFd: number, destFd: number) => void
  /** Test hook called right before destination post-copy verification */
  readonly onBeforeDestinationVerification?: (stagingDir: string) => void
}

export interface TaskStagingDependencies {
  readonly stagingRoot: string
  readonly verificationService: TaskBundleVerificationService
  readonly fsAdapter?: TaskStagingFsAdapter
  readonly fsHooks?: TaskStagingFsHooks
}

interface StagingOwnershipMarker {
  readonly schemaVersion: 'gravitas.staging-marker.v1'
  readonly stagingId: string
  readonly taskId: string
  readonly projectNodeId: string
  readonly createdAt: string
}

// ============================================================================
// Canonical Inventory Digest Helpers
// ============================================================================

/**
 * Computes deterministic SHA-256 digest of staged inventory using
 * length-prefixed UTF-8 serialization.
 */
export function computeStagingInventoryDigest(files: readonly StagedFileRecord[]): string {
  const sorted = [...files].sort((a, b) => {
    if (a.relativePath < b.relativePath) return -1
    if (a.relativePath > b.relativePath) return 1
    return 0
  })

  let payload = `gravitas.staging-inventory.v1|${sorted.length}`
  for (const item of sorted) {
    const relBuf = Buffer.from(item.relativePath, 'utf-8')
    const shaBuf = Buffer.from(item.sha256.toLowerCase(), 'utf-8')
    const sizeStr = item.byteLength.toString(10)
    const sizeBuf = Buffer.from(sizeStr, 'utf-8')

    payload += `|${relBuf.length}:${item.relativePath}|${shaBuf.length}:${item.sha256.toLowerCase()}|${sizeBuf.length}:${sizeStr}`
  }

  return createHash('sha256').update(payload, 'utf-8').digest('hex')
}

// ============================================================================
// Path Validation Helpers
// ============================================================================

export function assertSafeRelativePath(relPath: string): void {
  if (typeof relPath !== 'string' || relPath.trim().length === 0) {
    throw new TaskStagingError({
      code: 'ERR_TASK_STAGING_INVALID_PATH',
      message: 'Path must be a non-empty string.',
      relativePath: String(relPath),
    })
  }

  // Reject absolute paths, drive letters, UNC paths
  if (
    path.isAbsolute(relPath) ||
    /^[a-zA-Z]:/.test(relPath) ||
    relPath.startsWith('\\\\') ||
    relPath.startsWith('//')
  ) {
    throw new TaskStagingError({
      code: 'ERR_TASK_STAGING_INVALID_PATH',
      message: `Absolute, device, or UNC paths are forbidden: "${relPath}".`,
      relativePath: relPath,
    })
  }

  // Reject alternate data streams (contains ':')
  if (relPath.includes(':')) {
    throw new TaskStagingError({
      code: 'ERR_TASK_STAGING_INVALID_PATH',
      message: `Alternate data stream syntax (":") is forbidden: "${relPath}".`,
      relativePath: relPath,
    })
  }

  // Normalize separators to forward slashes for segment parsing
  const segments = relPath.replace(/\\/g, '/').split('/')

  // Reject excessive directory depth
  if (segments.length > MAX_STAGING_DIRECTORY_DEPTH) {
    throw new TaskStagingError({
      code: 'ERR_TASK_STAGING_RESOURCE_LIMIT',
      message: `Path depth (${segments.length}) exceeds maximum ceiling of ${MAX_STAGING_DIRECTORY_DEPTH}: "${relPath}".`,
      relativePath: relPath,
    })
  }

  for (const seg of segments) {
    if (!seg || seg === '.') {
      continue
    }

    // Traversal check
    if (seg === '..') {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_INVALID_PATH',
        message: `Path traversal ("..") is forbidden: "${relPath}".`,
        relativePath: relPath,
      })
    }

    // Trailing dot or space check
    if (/[. ]$/.test(seg)) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_INVALID_PATH',
        message: `Trailing space or dot in path component is forbidden: "${seg}" in "${relPath}".`,
        relativePath: relPath,
      })
    }

    // DOS reserved device names check
    const baseSeg = seg.split('.')[0]!.toUpperCase()
    if (DOS_DEVICE_NAMES.has(baseSeg)) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_INVALID_PATH',
        message: `Reserved DOS device name "${baseSeg}" is forbidden: "${relPath}".`,
        relativePath: relPath,
      })
    }
  }
}

/**
 * Validates that stagingRoot is an absolute directory, contains no symlinks,
 * and does not collide with active repository or bundle directories.
 */
export function assertSafeStagingRoot(
  stagingRoot: string,
  repoRoot?: string,
  bundleDir?: string,
): string {
  if (typeof stagingRoot !== 'string' || stagingRoot.trim().length === 0) {
    throw new TaskStagingError({
      code: 'ERR_TASK_STAGING_ROOT_INVALID',
      message: 'Staging root path must be a non-empty string.',
    })
  }

  if (!path.isAbsolute(stagingRoot)) {
    throw new TaskStagingError({
      code: 'ERR_TASK_STAGING_ROOT_INVALID',
      message: `Staging root must be an absolute path: "${stagingRoot}".`,
    })
  }

  // 1. Inspect un-resolved path and ancestors for symlinks / junctions before resolving
  const resolved = path.resolve(stagingRoot)
  let checkPath = resolved
  while (true) {
    if (fs.existsSync(checkPath)) {
      const st = fs.lstatSync(checkPath)
      if (st.isSymbolicLink()) {
        throw new TaskStagingError({
          code: 'ERR_TASK_STAGING_ROOT_INVALID',
          message: `Staging root ancestry contains symbolic link or junction: "${checkPath}".`,
        })
      }
    }
    const parent = path.dirname(checkPath)
    if (parent === checkPath) break
    checkPath = parent
  }

  // Ensure staging root exists or parent exists
  if (!fs.existsSync(stagingRoot)) {
    fs.mkdirSync(stagingRoot, { recursive: true, mode: 0o700 })
  }

  const nativeRealRoot = fs.realpathSync.native ? fs.realpathSync.native(stagingRoot) : fs.realpathSync(stagingRoot)

  // Verify stagingRoot and its ancestors have no symlinks/junctions
  let current = nativeRealRoot
  while (true) {
    const st = fs.lstatSync(current)
    if (st.isSymbolicLink()) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_ROOT_INVALID',
        message: `Staging root ancestry contains symbolic link: "${current}".`,
      })
    }
    const parent = path.dirname(current)
    if (parent === current) break
    current = parent
  }

  // Staging root must NOT be inside active repository
  if (repoRoot) {
    const nativeRepoRoot = fs.realpathSync.native ? fs.realpathSync.native(repoRoot) : fs.realpathSync(repoRoot)
    const relToRepo = path.relative(nativeRepoRoot, nativeRealRoot)
    if (relToRepo === '' || (!relToRepo.startsWith('..') && !path.isAbsolute(relToRepo))) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_ROOT_INVALID',
        message: `Staging root "${stagingRoot}" cannot reside inside active repository "${repoRoot}".`,
      })
    }
  }

  // Staging root must NOT be inside bundle directory
  if (bundleDir && fs.existsSync(bundleDir)) {
    const nativeBundleDir = fs.realpathSync.native ? fs.realpathSync.native(bundleDir) : fs.realpathSync(bundleDir)
    const relToBundle = path.relative(nativeBundleDir, nativeRealRoot)
    if (relToBundle === '' || (!relToBundle.startsWith('..') && !path.isAbsolute(relToBundle))) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_ROOT_INVALID',
        message: `Staging root "${stagingRoot}" cannot reside inside task bundle "${bundleDir}".`,
      })
    }
  }

  return nativeRealRoot
}

// ============================================================================
// Task Staging Service Implementation
// ============================================================================

export class TaskStagingService {
  private readonly stagingRoot: string
  private readonly verificationService: TaskBundleVerificationService
  private readonly fsAdapter?: TaskStagingFsAdapter
  private readonly fsHooks?: TaskStagingFsHooks

  constructor(dependencies: TaskStagingDependencies) {
    if (!dependencies || !dependencies.stagingRoot) {
      throw new Error('TaskStagingService requires stagingRoot dependency.')
    }
    if (!dependencies.verificationService) {
      throw new Error('TaskStagingService requires verificationService dependency.')
    }

    this.stagingRoot = path.resolve(dependencies.stagingRoot)
    this.verificationService = dependencies.verificationService
    this.fsAdapter = dependencies.fsAdapter
    this.fsHooks = dependencies.fsHooks
  }

  private lstat(p: string): fs.Stats {
    return this.fsAdapter?.lstatSync ? this.fsAdapter.lstatSync(p) : fs.lstatSync(p)
  }

  private fstat(fd: number): fs.Stats {
    return this.fsAdapter?.fstatSync ? this.fsAdapter.fstatSync(fd) : fs.fstatSync(fd)
  }

  /**
   * Stages an authenticated Task Brief bundle into a fresh, isolated staging directory.
   * Derives all final integrity from the exact bytes copied.
   */
  public async stageTaskBundle(input: StageTaskBundleInput): Promise<TaskStagingResult> {
    if (!input || typeof input !== 'object') {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_UNVERIFIED',
        message: 'Staging input must be an object.',
      })
    }

    const { projectNodeId, taskId } = input
    const trimmedTaskId = typeof taskId === 'string' ? taskId.trim() : ''

    if (!trimmedTaskId || !projectNodeId) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_INVALID_PATH',
        message: 'Invalid projectNodeId or taskId for staging.',
        taskId: trimmedTaskId,
        projectNodeId,
      })
    }

    // ------------------------------------------------------------------------
    // Step 1: Pre-Flight Verification & Authenticated Provenance Gate
    // ------------------------------------------------------------------------
    let verificationResult: TaskBundleVerificationResult
    try {
      verificationResult = await this.verificationService.verifyTaskBundle({
        projectNodeId,
        taskId: trimmedTaskId,
      })
    } catch (err: any) {
      if (err instanceof TaskVerificationError) {
        throw new TaskStagingError({
          code: 'ERR_TASK_STAGING_UNVERIFIED',
          message: `Task bundle verification failed: ${err.message}`,
          taskId: trimmedTaskId,
          projectNodeId,
          details: err,
        })
      }
      throw err
    }

    // Strictly enforce that bundle passed complete verification with authenticated provenance
    if (
      verificationResult.status !== 'VERIFIED' ||
      !verificationResult.integrityVerified ||
      !verificationResult.authenticityVerified ||
      !verificationResult.receipt
    ) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_PROVENANCE_INVALID',
        message: `Task bundle "${trimmedTaskId}" lacks authenticated provenance (status: "${verificationResult.status}"). Only authenticated owner-confirmed bundles can be staged.`,
        taskId: trimmedTaskId,
        projectNodeId,
      })
    }

    const bundleDir = verificationResult.bundleDirectory
    if (!bundleDir || !fs.existsSync(bundleDir)) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_UNVERIFIED',
        message: `Verified bundle directory does not exist: "${bundleDir}".`,
        taskId: trimmedTaskId,
        projectNodeId,
      })
    }

    // ------------------------------------------------------------------------
    // Step 2: Establish Trusted Staging Destination Root
    // ------------------------------------------------------------------------
    // Bundle dir is <repoRoot>/.gravitas/tasks/<taskId> (3 levels down from repoRoot)
    const repoRoot = path.resolve(bundleDir, '..', '..', '..')
    const canonicalStagingRoot = assertSafeStagingRoot(this.stagingRoot, repoRoot, bundleDir)

    // Generate unique staging directory
    const stagingHex = randomBytes(8).toString('hex')
    const stagingId = `stage-${trimmedTaskId}-${stagingHex}`
    const stagingDirectory = path.join(canonicalStagingRoot, stagingId)

    if (fs.existsSync(stagingDirectory)) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_COLLISION',
        message: `Staging directory collision: destination "${stagingDirectory}" already exists.`,
        taskId: trimmedTaskId,
        projectNodeId,
      })
    }

    // Create fresh staging directory exclusively
    try {
      fs.mkdirSync(stagingDirectory, { recursive: false, mode: 0o700 })
    } catch (err: any) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_COLLISION',
        message: `Failed to create exclusive staging directory: ${err?.message}`,
        taskId: trimmedTaskId,
        projectNodeId,
      })
    }

    let stagingSucceeded = false
    try {
      // Write ownership marker immediately
      const marker: StagingOwnershipMarker = {
        schemaVersion: 'gravitas.staging-marker.v1',
        stagingId,
        taskId: trimmedTaskId,
        projectNodeId,
        createdAt: new Date().toISOString(),
      }
      const markerPath = path.join(stagingDirectory, STAGING_OWNERSHIP_MARKER_FILE)
      fs.writeFileSync(markerPath, JSON.stringify(marker, null, 2), { mode: 0o600 })

      // ------------------------------------------------------------------------
      // Step 3: Establish Trusted Source Inventory from Verified Manifest
      // ------------------------------------------------------------------------
      const manifestPath = path.join(bundleDir, 'task.manifest.json')
      const manifestRaw = fs.readFileSync(manifestPath, 'utf-8')
      const manifest: TaskManifest = JSON.parse(manifestRaw)

      // Expected files to stage:
      // 1. task.manifest.json
      // 2. task.manifest.sha256
      // 3. all entries in manifest.integrity.fileHashes
      const expectedFiles = new Map<string, string>()
      expectedFiles.set('task.manifest.json', verificationResult.manifestDigest)

      // Checksum file digest
      const checksumPath = path.join(bundleDir, 'task.manifest.sha256')
      const checksumRaw = fs.readFileSync(checksumPath)
      expectedFiles.set('task.manifest.sha256', createHash('sha256').update(checksumRaw).digest('hex'))

      for (const [relPath, hash] of Object.entries(manifest.integrity.fileHashes)) {
        assertSafeRelativePath(relPath)
        expectedFiles.set(relPath, hash)
      }

      if (expectedFiles.size > MAX_STAGING_FILES) {
        throw new TaskStagingError({
          code: 'ERR_TASK_STAGING_RESOURCE_LIMIT',
          message: `Task bundle contains ${expectedFiles.size} files, exceeding maximum staging ceiling of ${MAX_STAGING_FILES}.`,
          taskId: trimmedTaskId,
          projectNodeId,
        })
      }

      // Check for case-folding collisions
      const seenLower = new Set<string>()
      for (const relPath of expectedFiles.keys()) {
        const lower = relPath.toLowerCase()
        if (seenLower.has(lower)) {
          throw new TaskStagingError({
            code: 'ERR_TASK_STAGING_INVALID_PATH',
            message: `Case-folding filename collision detected: "${relPath}".`,
            taskId: trimmedTaskId,
            projectNodeId,
            relativePath: relPath,
          })
        }
        seenLower.add(lower)
      }

      // ------------------------------------------------------------------------
      // Step 4: Race-Resistant Single-Pass Byte Copy & Hashing (SEC-R1-01 & SEC-R1-02)
      // ------------------------------------------------------------------------
      const stagedRecords: StagedFileRecord[] = []
      let aggregateBytesCopied = 0

      for (const [relPath, expectedSha] of expectedFiles.entries()) {
        const srcFullPath = path.join(bundleDir, relPath)
        const destFullPath = path.join(stagingDirectory, relPath)

        // Test hook prior to opening source
        if (this.fsHooks?.onBeforeSourceOpen) {
          this.fsHooks.onBeforeSourceOpen(relPath, srcFullPath)
        }

        const record = this.copyFileSinglePass({
          relPath,
          srcFullPath,
          destFullPath,
          stagingDir: stagingDirectory,
          expectedSha,
          taskId: trimmedTaskId,
          projectNodeId,
          runningAggregateBytes: aggregateBytesCopied,
        })

        stagedRecords.push(record)
        aggregateBytesCopied += record.byteLength
      }

      // ------------------------------------------------------------------------
      // Step 5: Destination Post-Copy Re-Enumeration & Complete On-Disk Audit
      // ------------------------------------------------------------------------
      if (this.fsHooks?.onBeforeDestinationVerification) {
        this.fsHooks.onBeforeDestinationVerification(stagingDirectory)
      }

      this.verifyStagedDestinationInventory({
        stagingDirectory,
        expectedRecords: stagedRecords,
        taskId: trimmedTaskId,
        projectNodeId,
      })

      // ------------------------------------------------------------------------
      // Step 6: Seal Staging Receipt
      // ------------------------------------------------------------------------
      const inventoryDigest = computeStagingInventoryDigest(stagedRecords)

      const receipt: TaskStagingReceipt = {
        schemaVersion: TASK_STAGING_SCHEMA_VERSION,
        receiptVersion: TASK_STAGING_RECEIPT_VERSION,
        stagingId,
        taskId: trimmedTaskId,
        projectNodeId,
        bindingId: verificationResult.bindingId,
        baseCommitSha: verificationResult.baseCommitSha,
        sourceManifestDigest: verificationResult.manifestDigest,
        stagingDirectory,
        stagedFiles: stagedRecords,
        stagedFileCount: stagedRecords.length,
        stagedAggregateBytes: aggregateBytesCopied,
        stagingInventoryDigest: inventoryDigest,
        stagedAt: new Date().toISOString(),
        provenanceKeyId: verificationResult.receipt.keyId,
        provenanceSignature: verificationResult.receipt.hmacSignature,
        executionEligible: false, // CRITICAL INVARIANT: strictly false!
      }

      // Write receipt into staging directory
      const receiptPath = path.join(stagingDirectory, STAGING_RECEIPT_FILE)
      fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2), { mode: 0o600 })

      stagingSucceeded = true

      return {
        success: true,
        stagingId,
        stagingDirectory,
        receipt,
        executionEligible: false,
      }
    } finally {
      // If any step failed before completion, cleanly remove the incomplete staging directory
      if (!stagingSucceeded) {
        try {
          this.cleanupStagingDirectory(stagingDirectory)
        } catch {
          // Best effort cleanup on failure path
        }
      }
    }
  }

  /**
   * Re-verifies an existing staged snapshot directory on disk (e.g. after application restart).
   */
  public verifyStagedSnapshot(stagingDirectory: string): TaskStagingReceipt {
    const canonicalDir = path.resolve(stagingDirectory)
    if (!fs.existsSync(canonicalDir)) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_UNVERIFIED',
        message: `Staging directory does not exist: "${stagingDirectory}".`,
      })
    }

    const receiptPath = path.join(canonicalDir, STAGING_RECEIPT_FILE)
    if (!fs.existsSync(receiptPath)) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_UNVERIFIED',
        message: `Staging receipt missing in "${stagingDirectory}".`,
      })
    }

    let receipt: TaskStagingReceipt
    try {
      receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf-8'))
    } catch {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_UNVERIFIED',
        message: `Corrupted staging receipt in "${stagingDirectory}".`,
      })
    }

    if (receipt.schemaVersion !== TASK_STAGING_SCHEMA_VERSION || receipt.receiptVersion !== 1) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_UNVERIFIED',
        message: `Unsupported staging receipt version in "${stagingDirectory}".`,
      })
    }

    // Verify inventory on disk matches receipt
    this.verifyStagedDestinationInventory({
      stagingDirectory: canonicalDir,
      expectedRecords: receipt.stagedFiles,
      taskId: receipt.taskId,
      projectNodeId: receipt.projectNodeId,
    })

    // Recompute inventory digest
    const computedInventoryDigest = computeStagingInventoryDigest(receipt.stagedFiles)
    if (computedInventoryDigest.toLowerCase() !== receipt.stagingInventoryDigest.toLowerCase()) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_INVENTORY_MISMATCH',
        message: 'Staging inventory digest does not match computed snapshot digest.',
        taskId: receipt.taskId,
        projectNodeId: receipt.projectNodeId,
      })
    }

    return receipt
  }

  /**
   * Safely deletes a specific staging directory, enforcing ownership, path bounds,
   * marker validation, and complete symlink/junction/reparse-point defense.
   */
  public cleanupStagingDirectory(
    stagingDirectory: string,
    options?: { expectedTaskId?: string; expectedStagingId?: string },
  ): void {
    if (!stagingDirectory || typeof stagingDirectory !== 'string') {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
        message: 'Invalid staging directory for cleanup.',
      })
    }

    const resolvedTarget = path.resolve(stagingDirectory)
    const canonicalRoot = assertSafeStagingRoot(this.stagingRoot)

    if (resolvedTarget === canonicalRoot) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
        message: 'Refusing to clean up the staging root itself.',
      })
    }

    // Direct parent containment: stagingDirectory must be directly housed within canonicalRoot
    if (path.resolve(path.dirname(resolvedTarget)).toLowerCase() !== canonicalRoot.toLowerCase()) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
        message: `Cleanup path "${stagingDirectory}" is outside approved staging root or not a direct child.`,
      })
    }

    if (!fs.existsSync(resolvedTarget)) {
      return // Already clean
    }

    // Inspect target path with lstat (disallows symlinks or non-directories)
    const st = fs.lstatSync(resolvedTarget)
    if (st.isSymbolicLink()) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
        message: 'Symbolic link detected at cleanup target.',
      })
    }
    if (!st.isDirectory()) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
        message: 'Cleanup target is not a directory.',
      })
    }

    // Verify canonical path has not been substituted via junction or symlink redirection
    let realTarget: string
    try {
      realTarget = fs.realpathSync(resolvedTarget)
    } catch (err: any) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
        message: `Failed to resolve realpath for cleanup target: ${err?.message}`,
      })
    }

    if (realTarget.toLowerCase() !== resolvedTarget.toLowerCase()) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
        message: `Cleanup target path redirection detected (resolved: "${resolvedTarget}", real: "${realTarget}").`,
      })
    }

    // Verify ownership marker exists inside target
    const markerPath = path.join(resolvedTarget, STAGING_OWNERSHIP_MARKER_FILE)
    if (!fs.existsSync(markerPath)) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
        message: `Ownership marker file missing in "${resolvedTarget}". Refusing to delete unknown directory.`,
      })
    }

    const markerLstat = fs.lstatSync(markerPath)
    if (markerLstat.isSymbolicLink() || !markerLstat.isFile()) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
        message: 'Ownership marker is not a regular file.',
      })
    }

    let marker: any
    try {
      const markerText = fs.readFileSync(markerPath, 'utf-8')
      marker = JSON.parse(markerText)
      if (
        !marker ||
        marker.schemaVersion !== 'gravitas.staging-marker.v1' ||
        typeof marker.stagingId !== 'string' ||
        typeof marker.taskId !== 'string'
      ) {
        throw new Error('Invalid marker schema')
      }
    } catch {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
        message: `Corrupted ownership marker in "${resolvedTarget}". Refusing to delete.`,
      })
    }

    // Directory name must match marker.stagingId and follow convention stage-<taskId>-<hex>
    const dirBasename = path.basename(resolvedTarget)
    if (marker.stagingId !== dirBasename || !marker.stagingId.startsWith(`stage-${marker.taskId}-`)) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
        message: `Ownership marker ID mismatch: directory "${dirBasename}" does not match marker stagingId "${marker.stagingId}".`,
      })
    }

    if (options?.expectedTaskId && marker.taskId !== options.expectedTaskId) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
        message: `Ownership marker taskId mismatch: expected "${options.expectedTaskId}", found "${marker.taskId}".`,
      })
    }

    if (options?.expectedStagingId && marker.stagingId !== options.expectedStagingId) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
        message: `Ownership marker stagingId mismatch: expected "${options.expectedStagingId}", found "${marker.stagingId}".`,
      })
    }

    // Deep pre-deletion scan: verify zero symlinks, junctions, or reparse points inside target tree
    this.assertNoReparsePointsInside(resolvedTarget)

    // Execute recursive deletion
    try {
      fs.rmSync(resolvedTarget, { recursive: true, force: true })
    } catch (err: any) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
        message: `Deletion failed for "${resolvedTarget}": ${err?.message}`,
      })
    }

    if (fs.existsSync(resolvedTarget)) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
        message: `Partial cleanup failure: directory still exists after rmSync: "${resolvedTarget}". Refusing unsafe fallback.`,
      })
    }
  }

  private assertNoReparsePointsInside(dir: string): void {
    const entries = fs.readdirSync(dir, { withFileTypes: true })
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name)
      const st = fs.lstatSync(fullPath)
      if (st.isSymbolicLink()) {
        throw new TaskStagingError({
          code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
          message: `Symlink or reparse point detected inside cleanup target: "${fullPath}". Refusing cleanup.`,
        })
      }
      if (st.isDirectory()) {
        const real = fs.realpathSync(fullPath)
        if (real.toLowerCase() !== fullPath.toLowerCase()) {
          throw new TaskStagingError({
            code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
            message: `Directory junction or redirection detected inside cleanup target: "${fullPath}". Refusing cleanup.`,
          })
        }
        this.assertNoReparsePointsInside(fullPath)
      }
    }
  }

  // --------------------------------------------------------------------------
  // Internal Single-Pass Copy & Audit Helpers
  // --------------------------------------------------------------------------

  private copyFileSinglePass(params: {
    relPath: string
    srcFullPath: string
    destFullPath: string
    stagingDir: string
    expectedSha: string
    taskId: string
    projectNodeId: string
    runningAggregateBytes: number
  }): StagedFileRecord {
    const {
      relPath,
      srcFullPath,
      destFullPath,
      stagingDir,
      expectedSha,
      taskId,
      projectNodeId,
      runningAggregateBytes,
    } = params

    // 1. Pre-open lstat inspection (SEC-R1-02 hard-link & object defense)
    if (!fs.existsSync(srcFullPath)) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_SOURCE_DRIFT',
        message: `Source file missing: "${relPath}".`,
        taskId,
        projectNodeId,
        relativePath: relPath,
      })
    }

    const srcLstat = this.lstat(srcFullPath)
    if (srcLstat.isSymbolicLink()) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_UNSAFE_OBJECT',
        message: `Symbolic link forbidden in source bundle: "${relPath}".`,
        taskId,
        projectNodeId,
        relativePath: relPath,
      })
    }

    if (!srcLstat.isFile()) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_UNSAFE_OBJECT',
        message: `Source object is not a regular file: "${relPath}".`,
        taskId,
        projectNodeId,
        relativePath: relPath,
      })
    }

    // SEC-R1-02: Hard-link check
    if (typeof srcLstat.nlink !== 'number' || isNaN(srcLstat.nlink)) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_HARDLINK_UNVERIFIABLE',
        message: `Unable to verify hard-link count on source file: "${relPath}".`,
        taskId,
        projectNodeId,
        relativePath: relPath,
      })
    }

    if (srcLstat.nlink !== 1) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_HARDLINK_DETECTED',
        message: `Hard-linked file detected (nlink=${srcLstat.nlink}) in source bundle: "${relPath}". Hard-link aliases are forbidden.`,
        taskId,
        projectNodeId,
        relativePath: relPath,
      })
    }

    if (srcLstat.size > MAX_STAGING_FILE_BYTES) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_RESOURCE_LIMIT',
        message: `Source file size (${srcLstat.size} bytes) exceeds limit (${MAX_STAGING_FILE_BYTES}): "${relPath}".`,
        taskId,
        projectNodeId,
        relativePath: relPath,
      })
    }

    // Test hook called between lstat and open (detects drift)
    if (this.fsHooks?.onBetweenLstatAndOpen) {
      this.fsHooks.onBetweenLstatAndOpen(relPath, srcFullPath)
    }

    // 2. Open source file
    let srcFd: number
    try {
      srcFd = fs.openSync(srcFullPath, 'r')
    } catch (err: any) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_SOURCE_DRIFT',
        message: `Failed to open source file "${relPath}": ${err?.message}`,
        taskId,
        projectNodeId,
        relativePath: relPath,
      })
    }

    try {
      // 3. Post-open fstat inspection
      const srcFstat = this.fstat(srcFd)
      if (!srcFstat.isFile()) {
        throw new TaskStagingError({
          code: 'ERR_TASK_STAGING_UNSAFE_OBJECT',
          message: `Opened source descriptor is not a regular file: "${relPath}".`,
          taskId,
          projectNodeId,
          relativePath: relPath,
        })
      }

      if (srcFstat.nlink !== 1) {
        throw new TaskStagingError({
          code: 'ERR_TASK_STAGING_HARDLINK_DETECTED',
          message: `Opened source descriptor has nlink=${srcFstat.nlink}: "${relPath}".`,
          taskId,
          projectNodeId,
          relativePath: relPath,
        })
      }

      if (srcFstat.size !== srcLstat.size) {
        throw new TaskStagingError({
          code: 'ERR_TASK_STAGING_SOURCE_DRIFT',
          message: `Source file size mutated between lstat and open: "${relPath}".`,
          taskId,
          projectNodeId,
          relativePath: relPath,
        })
      }

      // Workstream C: Descriptor identity verification (dev and ino)
      if (typeof srcLstat.dev === 'number' && typeof srcFstat.dev === 'number' && srcLstat.dev !== srcFstat.dev) {
        throw new TaskStagingError({
          code: 'ERR_TASK_STAGING_SOURCE_DRIFT',
          message: `Source device ID mismatch between lstat (${srcLstat.dev}) and fstat (${srcFstat.dev}) for "${relPath}".`,
          taskId,
          projectNodeId,
          relativePath: relPath,
        })
      }

      if (
        (typeof srcLstat.ino === 'number' || typeof srcLstat.ino === 'bigint') &&
        (typeof srcFstat.ino === 'number' || typeof srcFstat.ino === 'bigint') &&
        srcLstat.ino !== srcFstat.ino
      ) {
        throw new TaskStagingError({
          code: 'ERR_TASK_STAGING_SOURCE_DRIFT',
          message: `Source file ID (inode) mismatch between lstat (${srcLstat.ino}) and fstat (${srcFstat.ino}) for "${relPath}".`,
          taskId,
          projectNodeId,
          relativePath: relPath,
        })
      }

      // 4. Ensure destination parent directory exists
      const destDir = path.dirname(destFullPath)
      this.ensureSecureDirectory(destDir, stagingDir, taskId, projectNodeId)

      // 5. Open destination file exclusively (wx = O_CREAT | O_EXCL | O_WRONLY)
      let destFd: number
      try {
        destFd = fs.openSync(destFullPath, 'wx', 0o600)
      } catch (err: any) {
        throw new TaskStagingError({
          code: 'ERR_TASK_STAGING_COLLISION',
          message: `Destination file already exists or could not be exclusively created: "${destFullPath}": ${err?.message}`,
          taskId,
          projectNodeId,
          relativePath: relPath,
        })
      }

      try {
        // Test hook during chunk copy
        if (this.fsHooks?.onDuringCopy) {
          this.fsHooks.onDuringCopy(relPath, srcFd, destFd)
        }

        // 6. Bounded chunk copy loop & SHA-256 computation
        const hasher = createHash('sha256')
        const buffer = Buffer.alloc(64 * 1024) // 64 KiB buffer
        let bytesRead = 0
        let totalCopied = 0

        while ((bytesRead = fs.readSync(srcFd, buffer, 0, buffer.length, null)) > 0) {
          totalCopied += bytesRead

          if (totalCopied > MAX_STAGING_FILE_BYTES) {
            throw new TaskStagingError({
              code: 'ERR_TASK_STAGING_RESOURCE_LIMIT',
              message: `File exceeded size ceiling during copy: "${relPath}".`,
              taskId,
              projectNodeId,
              relativePath: relPath,
            })
          }

          if (runningAggregateBytes + totalCopied > MAX_STAGING_AGGREGATE_BYTES) {
            throw new TaskStagingError({
              code: 'ERR_TASK_STAGING_RESOURCE_LIMIT',
              message: `Aggregate staging size exceeded limit of ${MAX_STAGING_AGGREGATE_BYTES} bytes.`,
              taskId,
              projectNodeId,
              relativePath: relPath,
            })
          }

          const chunk = buffer.subarray(0, bytesRead)
          hasher.update(chunk)
          fs.writeSync(destFd, chunk, 0, bytesRead)
        }

        // Flush destination bytes to disk
        fs.fsyncSync(destFd)

        // 7. Verify written count matches initial size
        if (totalCopied !== srcFstat.size) {
          throw new TaskStagingError({
            code: 'ERR_TASK_STAGING_SOURCE_DRIFT',
            message: `Copied byte count (${totalCopied}) differed from opened source size (${srcFstat.size}) for "${relPath}".`,
            taskId,
            projectNodeId,
            relativePath: relPath,
          })
        }

        // 8. Post-copy re-check source descriptor (metadata and identity stability)
        const srcFstatAfter = this.fstat(srcFd)
        if (
          srcFstatAfter.size !== srcFstat.size ||
          srcFstatAfter.mtimeMs !== srcFstat.mtimeMs
        ) {
          throw new TaskStagingError({
            code: 'ERR_TASK_STAGING_SOURCE_DRIFT',
            message: `Source file was modified during copy: "${relPath}".`,
            taskId,
            projectNodeId,
            relativePath: relPath,
          })
        }

        if (srcFstatAfter.dev !== srcFstat.dev || srcFstatAfter.ino !== srcFstat.ino) {
          throw new TaskStagingError({
            code: 'ERR_TASK_STAGING_SOURCE_DRIFT',
            message: `Source file descriptor identity (dev/ino) mutated during copy for "${relPath}".`,
            taskId,
            projectNodeId,
            relativePath: relPath,
          })
        }

        if (srcFstatAfter.nlink !== 1) {
          throw new TaskStagingError({
            code: 'ERR_TASK_STAGING_HARDLINK_DETECTED',
            message: `Source hard-link count mutated during copy (nlink=${srcFstatAfter.nlink}) for "${relPath}".`,
            taskId,
            projectNodeId,
            relativePath: relPath,
          })
        }

        // 9. Compare computed digest of copied bytes with manifest digest in constant time
        const computedSha = hasher.digest('hex')
        const computedBuf = Buffer.from(computedSha.toLowerCase(), 'hex')
        const expectedBuf = Buffer.from(expectedSha.toLowerCase(), 'hex')

        if (
          computedBuf.length !== 32 ||
          expectedBuf.length !== 32 ||
          !timingSafeEqual(computedBuf, expectedBuf)
        ) {
          throw new TaskStagingError({
            code: 'ERR_TASK_STAGING_CHECKSUM_MISMATCH',
            message: `Copied bytes SHA-256 "${computedSha}" does not match expected manifest digest "${expectedSha}" for "${relPath}".`,
            taskId,
            projectNodeId,
            relativePath: relPath,
          })
        }

        return {
          relativePath: relPath,
          byteLength: totalCopied,
          sha256: computedSha,
        }
      } finally {
        fs.closeSync(destFd)
      }
    } finally {
      fs.closeSync(srcFd)
    }
  }

  private verifyStagedDestinationInventory(params: {
    stagingDirectory: string
    expectedRecords: readonly StagedFileRecord[]
    taskId: string
    projectNodeId: string
  }): void {
    const { stagingDirectory, expectedRecords, taskId, projectNodeId } = params

    // Re-crawl complete staging directory
    const discovered = new Map<string, { fullPath: string; size: number }>()
    this.enumerateDirectory(stagingDirectory, '', discovered, 0, taskId, projectNodeId)

    // Expected map (normalized forward slashes)
    const expectedMap = new Map<string, StagedFileRecord>()
    for (const rec of expectedRecords) {
      expectedMap.set(rec.relativePath.replace(/\\/g, '/'), rec)
    }

    // Check for unexpected or extra files (ignoring marker and receipt)
    for (const [relPath, info] of discovered.entries()) {
      if (relPath === STAGING_OWNERSHIP_MARKER_FILE || relPath === STAGING_RECEIPT_FILE) {
        continue
      }

      if (!expectedMap.has(relPath)) {
        throw new TaskStagingError({
          code: 'ERR_TASK_STAGING_INVENTORY_MISMATCH',
          message: `Unexpected file found in staging snapshot: "${relPath}".`,
          taskId,
          projectNodeId,
          relativePath: relPath,
        })
      }

      const expected = expectedMap.get(relPath)!

      // Inspect destination file stats
      const destLstat = fs.lstatSync(info.fullPath)
      if (destLstat.isSymbolicLink() || !destLstat.isFile()) {
        throw new TaskStagingError({
          code: 'ERR_TASK_STAGING_UNSAFE_OBJECT',
          message: `Staged destination object is not a regular file: "${relPath}".`,
          taskId,
          projectNodeId,
          relativePath: relPath,
        })
      }

      if (destLstat.nlink !== 1) {
        throw new TaskStagingError({
          code: 'ERR_TASK_STAGING_HARDLINK_DETECTED',
          message: `Staged destination file has hard-link alias (nlink=${destLstat.nlink}): "${relPath}".`,
          taskId,
          projectNodeId,
          relativePath: relPath,
        })
      }

      if (destLstat.size !== expected.byteLength) {
        throw new TaskStagingError({
          code: 'ERR_TASK_STAGING_CHECKSUM_MISMATCH',
          message: `Staged file size (${destLstat.size}) on disk does not match copied size (${expected.byteLength}) for "${relPath}".`,
          taskId,
          projectNodeId,
          relativePath: relPath,
        })
      }

      // Re-read and re-hash destination file from disk
      const onDiskBytes = fs.readFileSync(info.fullPath)
      const onDiskSha = createHash('sha256').update(onDiskBytes).digest('hex')
      const onDiskBuf = Buffer.from(onDiskSha.toLowerCase(), 'hex')
      const expectedBuf = Buffer.from(expected.sha256.toLowerCase(), 'hex')

      if (
        onDiskBuf.length !== 32 ||
        expectedBuf.length !== 32 ||
        !timingSafeEqual(onDiskBuf, expectedBuf)
      ) {
        throw new TaskStagingError({
          code: 'ERR_TASK_STAGING_CHECKSUM_MISMATCH',
          message: `Staged file on-disk digest "${onDiskSha}" does not match recorded digest "${expected.sha256}" for "${relPath}".`,
          taskId,
          projectNodeId,
          relativePath: relPath,
        })
      }
    }

    // Check for missing files
    for (const [relPath] of expectedMap.entries()) {
      if (!discovered.has(relPath)) {
        throw new TaskStagingError({
          code: 'ERR_TASK_STAGING_INVENTORY_MISMATCH',
          message: `Declared file missing from staging destination: "${relPath}".`,
          taskId,
          projectNodeId,
          relativePath: relPath,
        })
      }
    }
  }

  private enumerateDirectory(
    currentDir: string,
    relativePrefix: string,
    collector: Map<string, { fullPath: string; size: number }>,
    depth: number,
    taskId: string,
    projectNodeId: string,
  ): void {
    if (depth > MAX_STAGING_DIRECTORY_DEPTH) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_RESOURCE_LIMIT',
        message: `Staging directory exceeds maximum recursion depth of ${MAX_STAGING_DIRECTORY_DEPTH}.`,
        taskId,
        projectNodeId,
      })
    }

    const entries = fs.readdirSync(currentDir, { withFileTypes: true })
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name)
      const relPath = relativePrefix ? `${relativePrefix}/${entry.name}` : entry.name

      assertSafeRelativePath(relPath)

      const lstat = fs.lstatSync(fullPath)
      if (lstat.isSymbolicLink()) {
        throw new TaskStagingError({
          code: 'ERR_TASK_STAGING_UNSAFE_OBJECT',
          message: `Symbolic link detected in staging directory: "${relPath}".`,
          taskId,
          projectNodeId,
          relativePath: relPath,
        })
      }

      if (lstat.isDirectory()) {
        this.enumerateDirectory(fullPath, relPath, collector, depth + 1, taskId, projectNodeId)
      } else if (lstat.isFile()) {
        collector.set(relPath, { fullPath, size: lstat.size })
      } else {
        throw new TaskStagingError({
          code: 'ERR_TASK_STAGING_UNSAFE_OBJECT',
          message: `Non-regular object detected in staging directory: "${relPath}".`,
          taskId,
          projectNodeId,
          relativePath: relPath,
        })
      }
    }
  }

  private ensureSecureDirectory(
    targetDir: string,
    stagingDir: string,
    taskId: string,
    projectNodeId: string,
  ): void {
    const rel = path.relative(stagingDir, targetDir)
    if (rel === '' || rel === '.') return
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new TaskStagingError({
        code: 'ERR_TASK_STAGING_INVALID_PATH',
        message: `Attempted to create directory outside staging directory: "${targetDir}".`,
        taskId,
        projectNodeId,
      })
    }

    // Create segments iteratively, validating each ancestor
    const parts = rel.replace(/\\/g, '/').split('/')
    let current = stagingDir
    for (const part of parts) {
      current = path.join(current, part)
      if (!fs.existsSync(current)) {
        fs.mkdirSync(current, { recursive: false, mode: 0o700 })
      } else {
        const st = fs.lstatSync(current)
        if (st.isSymbolicLink() || !st.isDirectory()) {
          throw new TaskStagingError({
            code: 'ERR_TASK_STAGING_UNSAFE_OBJECT',
            message: `Directory component is a symlink or non-directory: "${current}".`,
            taskId,
            projectNodeId,
          })
        }
      }
    }
  }
}
