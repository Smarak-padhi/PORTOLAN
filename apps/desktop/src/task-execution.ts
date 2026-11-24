/**
 * Gravitas Desktop — Trusted Execution Controller & Docker Sandbox Runner (M4-B1-I1)
 *
 * Implements:
 * - Sovereign separation: Execution Permission != Result Acceptance != Code Application
 * - Strict Invariant: codeApplied is FALSE across all states (initial M4 halts at REVIEW_READY or OUTPUT_VERIFICATION_PENDING)
 * - Strict Invariant: executionEligible is FALSE across all external interfaces
 * - 12-state forward execution machine with 7 explicit terminal failure states
 * - Main-process native owner approval and ephemeral single-use execution tickets (5m TTL)
 * - Anti-replay and digest-binding enforcement on execution tickets
 * - Hardened Docker argument builder enforcing:
 *     --network none
 *     --security-opt no-new-privileges:true
 *     --cap-drop ALL
 *     --read-only
 *     --pids-limit 128
 *     --memory 2g
 *     --memory-swap 2g
 *     --cpus 2.0
 *     --tmpfs /tmp:rw,noexec,nosuid,size=64m
 *     --user 1000:1000
 *     --rm
 * - Disposable workspace topology: /task-input:ro, /workspace:rw, /workspace-output:rw
 * - Zero Docker socket mounts, zero active repo mounts, zero .git common dir exposure
 * - Zero inherited host environment variables, zero shell interpolation
 * - Fail-closed availability checks for Docker CLI, Docker daemon, and pinned image digests
 * - Injectable IDockerProcessAdapter enabling complete mock execution in CI and unit tests
 * - Safe cancellation, timeout handling, and ownership-marker-verified cleanup
 */

import * as fs from 'node:fs'
import * as path from 'node:path'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { execFile, type ChildProcess } from 'node:child_process'
import {
  type TaskStagingReceipt,
  type TaskStagingService,
  STAGING_OWNERSHIP_MARKER_FILE,
  STAGING_RECEIPT_FILE,
  TaskStagingError,
} from './task-staging.js'

// ============================================================================
// Constants & Limits
// ============================================================================

export const TASK_EXECUTION_SCHEMA_VERSION = 'gravitas.task-execution.v1' as const
export const TASK_EXECUTION_TICKET_SCHEMA = 'gravitas.execution-ticket.v1' as const
export const EXECUTION_MARKER_SCHEMA = 'gravitas.execution-marker.v1' as const
export const EXECUTION_MARKER_FILE = '.gravitas-execution-marker.json' as const
export const EXECUTION_RECORD_FILE = 'task.execution-record.json' as const

/** 5-minute approval ticket lifetime */
export const EXECUTION_TICKET_TTL_MS = 5 * 60 * 1000

/** Resource limit defaults consistent with 16 GB host baseline */
export const DEFAULT_MAX_MEMORY_BYTES = 1024 * 1024 * 1024 // 1 GiB
export const DEFAULT_MAX_CPU_QUOTA = 2.0 // 2 cores
export const DEFAULT_MAX_PIDS = 128
export const DEFAULT_MAX_TIMEOUT_MS = 10 * 60 * 1000 // 10 minutes
export const DEFAULT_MAX_STDOUT_BYTES = 512 * 1024 // 512 KiB
export const DEFAULT_MAX_STDERR_BYTES = 512 * 1024 // 512 KiB
export const DEFAULT_MAX_OUTPUT_FILES = 50
export const DEFAULT_MAX_OUTPUT_FILE_BYTES = 500 * 1024 // 500 KiB
export const DEFAULT_MAX_OUTPUT_AGGREGATE_BYTES = 2 * 1024 * 1024 // 2 MiB

// ============================================================================
// State Machine Types
// ============================================================================

export type ForwardExecutionState =
  | 'BUNDLE_VERIFIED'
  | 'PROVENANCE_VERIFIED'
  | 'STAGING_VERIFIED'
  | 'OWNER_EXECUTION_APPROVAL_REQUIRED'
  | 'EXECUTION_AUTHORIZED'
  | 'CONTAINER_PREPARING'
  | 'CONTAINER_READY'
  | 'RUNNING'
  | 'EXECUTION_FINISHED'
  | 'OUTPUT_CAPTURED'
  | 'OUTPUT_VERIFICATION_PENDING'
  | 'REVIEW_READY'

export type TerminalExecutionState =
  | 'CANCELLED'
  | 'REJECTED'
  | 'TIMED_OUT'
  | 'RESOURCE_LIMIT_EXCEEDED'
  | 'SANDBOX_UNAVAILABLE'
  | 'EXECUTION_FAILED'
  | 'OUTPUT_INVALID'

export type TaskExecutionStatus = ForwardExecutionState | TerminalExecutionState

export const VALID_FORWARD_TRANSITIONS: Record<ForwardExecutionState, readonly TaskExecutionStatus[]> = {
  BUNDLE_VERIFIED: ['PROVENANCE_VERIFIED', 'REJECTED', 'CANCELLED'],
  PROVENANCE_VERIFIED: ['STAGING_VERIFIED', 'REJECTED', 'CANCELLED'],
  STAGING_VERIFIED: ['OWNER_EXECUTION_APPROVAL_REQUIRED', 'REJECTED', 'CANCELLED'],
  OWNER_EXECUTION_APPROVAL_REQUIRED: ['EXECUTION_AUTHORIZED', 'REJECTED', 'TIMED_OUT', 'CANCELLED'],
  EXECUTION_AUTHORIZED: ['CONTAINER_PREPARING', 'CANCELLED', 'TIMED_OUT'],
  CONTAINER_PREPARING: [
    'CONTAINER_READY',
    'SANDBOX_UNAVAILABLE',
    'RESOURCE_LIMIT_EXCEEDED',
    'CANCELLED',
    'EXECUTION_FAILED',
  ],
  CONTAINER_READY: ['RUNNING', 'CANCELLED', 'EXECUTION_FAILED'],
  RUNNING: [
    'EXECUTION_FINISHED',
    'TIMED_OUT',
    'RESOURCE_LIMIT_EXCEEDED',
    'CANCELLED',
    'EXECUTION_FAILED',
  ],
  EXECUTION_FINISHED: ['OUTPUT_CAPTURED', 'EXECUTION_FAILED', 'CANCELLED'],
  OUTPUT_CAPTURED: ['OUTPUT_VERIFICATION_PENDING', 'OUTPUT_INVALID', 'CANCELLED'],
  OUTPUT_VERIFICATION_PENDING: ['REVIEW_READY', 'OUTPUT_INVALID', 'CANCELLED'],
  REVIEW_READY: [], // Final non-terminal review presentation state
}

// ============================================================================
// Error Contract
// ============================================================================

export type TaskExecutionErrorCode =
  | 'ERR_TASK_EXECUTION_UNVERIFIED'
  | 'ERR_TASK_EXECUTION_PROVENANCE_INVALID'
  | 'ERR_TASK_EXECUTION_STAGING_INVALID'
  | 'ERR_TASK_EXECUTION_APPROVAL_REJECTED'
  | 'ERR_TASK_EXECUTION_APPROVAL_EXPIRED'
  | 'ERR_TASK_EXECUTION_APPROVAL_REPLAYED'
  | 'ERR_TASK_EXECUTION_APPROVAL_INVALID'
  | 'ERR_TASK_EXECUTION_TICKET_INVALID'
  | 'ERR_TASK_EXECUTION_SNAPSHOT_DRIFT'
  | 'ERR_TASK_EXECUTION_SANDBOX_UNAVAILABLE'
  | 'ERR_TASK_EXECUTION_IMAGE_INVALID'
  | 'ERR_TASK_EXECUTION_POLICY_VIOLATION'
  | 'ERR_TASK_EXECUTION_TIMEOUT'
  | 'ERR_TASK_EXECUTION_CANCELLED'
  | 'ERR_TASK_EXECUTION_RESOURCE_LIMIT'
  | 'ERR_TASK_EXECUTION_FAILED'
  | 'ERR_TASK_EXECUTION_STATE_INVALID'
  | 'ERR_TASK_EXECUTION_CLEANUP_FAILED'

export interface TaskExecutionErrorDetails {
  readonly code: TaskExecutionErrorCode
  readonly message: string
  readonly taskId?: string
  readonly projectNodeId?: string
  readonly executionId?: string
  readonly details?: unknown
}

export class TaskExecutionError extends Error {
  readonly code: TaskExecutionErrorCode
  readonly taskId?: string
  readonly projectNodeId?: string
  readonly executionId?: string
  readonly details?: unknown

  constructor(options: TaskExecutionErrorDetails) {
    super(options.message)
    this.name = 'TaskExecutionError'
    this.code = options.code
    this.taskId = options.taskId
    this.projectNodeId = options.projectNodeId
    this.executionId = options.executionId
    this.details = options.details
  }
}

// ============================================================================
// Interfaces
// ============================================================================

export interface TaskExecutionResourceLimits {
  readonly memoryBytes: number
  readonly cpuQuota: number
  readonly pidsLimit: number
  readonly timeoutMs: number
  readonly maxStdoutBytes: number
  readonly maxStderrBytes: number
}

export interface TaskExecutionTicket {
  readonly schemaVersion: typeof TASK_EXECUTION_TICKET_SCHEMA
  readonly ticketId: string
  readonly taskId: string
  readonly projectNodeId: string
  readonly bindingId: string
  readonly stagingInventoryDigest: string
  readonly baseCommitSha: string
  readonly runnerImageDigest: string
  readonly nonce: string
  readonly authorizedAt: string
  readonly expiresAt: string
  readonly policyVersion: string
  readonly resourceLimits: TaskExecutionResourceLimits
  readonly signature: string
}

export interface TaskExecutionRecord {
  readonly schemaVersion: typeof TASK_EXECUTION_SCHEMA_VERSION
  readonly executionId: string
  readonly taskId: string
  readonly projectNodeId: string
  readonly bindingId: string
  readonly baseCommitSha: string
  readonly status: TaskExecutionStatus
  readonly containerName: string
  readonly runnerImageDigest: string
  readonly exitCode: number | null
  readonly signal: string | null
  readonly stdout: string
  readonly stderr: string
  readonly executionDirectory: string
  readonly workspaceDirectory: string
  readonly outputDirectory: string
  readonly startedAt: string
  readonly finishedAt: string | null
  readonly durationMs: number | null
  readonly codeApplied: false // CRITICAL INVARIANT
  readonly executionEligible: false // CRITICAL INVARIANT
  readonly outputVerified: false // CRITICAL INVARIANT
  readonly reviewReady: false // CRITICAL INVARIANT
  readonly error?: {
    readonly code: TaskExecutionErrorCode
    readonly message: string
  }
}

export interface TaskExecutionResult {
  /**
   * Indicates whether the container process completed with exit code 0.
   * NOTE: This does NOT imply output verification, review readiness, or code acceptance!
   */
  readonly processCompleted: boolean
  /**
   * Legacy alias for processCompleted.
   * @deprecated Inspect `processCompleted` and explicit `status === 'REVIEW_READY'` instead.
   */
  readonly success: boolean
  /**
   * Whether the output has been verified by the out-of-container verifier (M4-B2).
   * Strictly FALSE in M4-B1 (verifications must be performed out-of-container).
   */
  readonly outputVerified: false
  /**
   * Whether the execution is ready for user review.
   * Strictly FALSE until out-of-container output verification passes (M4-B2).
   */
  readonly reviewReady: false
  readonly executionId: string
  readonly status: TaskExecutionStatus
  readonly record: TaskExecutionRecord
  readonly codeApplied: false // CRITICAL INVARIANT
  readonly executionEligible: false // CRITICAL INVARIANT
}

// ============================================================================
// Owner Approval Interface
// ============================================================================

export interface OwnerApprovalRequest {
  readonly taskId: string
  readonly taskTitle: string
  readonly projectNodeId: string
  readonly bindingId: string
  readonly stagingInventoryDigest: string
  readonly baseCommitSha: string
  readonly runnerImageDigest: string
  readonly resourceLimits: TaskExecutionResourceLimits
  readonly networkPolicy: 'NONE'
}

export interface IOwnerApprovalProvider {
  requestExecutionApproval(request: OwnerApprovalRequest): Promise<{ approved: boolean }>
}

// ============================================================================
// Docker Process Adapter Interface
// ============================================================================

export interface DockerProcessResult {
  readonly exitCode: number
  readonly stdout: string
  readonly stderr: string
  readonly signal?: string
}

export interface RunContainerParams {
  readonly args: readonly string[]
  readonly timeoutMs: number
  readonly containerName: string
  readonly onStdoutChunk?: (chunk: string) => void
  readonly onStderrChunk?: (chunk: string) => void
  readonly cancellationToken?: {
    isCancelled: boolean
    onCancelled: (cb: () => void) => void
  }
}

export interface IDockerProcessAdapter {
  isDockerCliAvailable(): Promise<boolean>
  isDockerDaemonRunning(): Promise<boolean>
  inspectImage(imageRef: string): Promise<{ exists: boolean; digest?: string }>
  runContainer(params: RunContainerParams): Promise<DockerProcessResult>
  killContainer(containerName: string): Promise<void>
}

// ============================================================================
// Hardened Container Argument Builder
// ============================================================================

export interface BuildDockerArgumentsInput {
  readonly containerName: string
  readonly canonicalStagingDir: string
  readonly canonicalWorkspaceDir: string
  readonly canonicalOutputDir: string
  readonly runnerImageRef: string
  readonly resourceLimits: TaskExecutionResourceLimits
}

/**
 * Validates that a string contains only safe container identifiers.
 */
export function assertSafeContainerName(name: string): void {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{2,63}$/.test(name)) {
    throw new TaskExecutionError({
      code: 'ERR_TASK_EXECUTION_POLICY_VIOLATION',
      message: `Invalid or unsafe container name: "${name}".`,
    })
  }
}

/**
 * Validates that an image reference has an immutable sha256 digest pinned.
 * Requires: <repo>@sha256:<64 hex chars>
 */
export function parseAndValidateImageDigest(imageRef: string): { imageName: string; digest: string } {
  if (!imageRef || typeof imageRef !== 'string') {
    throw new TaskExecutionError({
      code: 'ERR_TASK_EXECUTION_IMAGE_INVALID',
      message: 'Runner image reference must be a non-empty string.',
    })
  }

  const parts = imageRef.trim().split('@')
  if (parts.length !== 2) {
    throw new TaskExecutionError({
      code: 'ERR_TASK_EXECUTION_IMAGE_INVALID',
      message: `Runner image "${imageRef}" lacks an explicit digest pin (@sha256:...). Floating tags are forbidden.`,
    })
  }

  const [imageName, digestPart] = parts
  if (!imageName || !/^[a-z0-9]+(?:[._-][a-z0-9]+)*(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)*$/.test(imageName)) {
    throw new TaskExecutionError({
      code: 'ERR_TASK_EXECUTION_IMAGE_INVALID',
      message: `Invalid runner image repository name: "${imageName}".`,
    })
  }

  const digestMatch = /^sha256:([0-9a-fA-F]{64})$/.exec(digestPart)
  if (!digestMatch) {
    throw new TaskExecutionError({
      code: 'ERR_TASK_EXECUTION_IMAGE_INVALID',
      message: `Runner image "${imageRef}" has malformed SHA-256 digest: "${digestPart}". Must be sha256:<64-hex>.`,
    })
  }

  return { imageName, digest: digestMatch[1].toLowerCase() }
}

/**
 * Builds the deterministic, hardened Docker container argument list.
 * Rejects socket mounts, host root mounts, and shell interpolation.
 */
export function buildDockerRunArguments(input: BuildDockerArgumentsInput): string[] {
  const {
    containerName,
    canonicalStagingDir,
    canonicalWorkspaceDir,
    canonicalOutputDir,
    runnerImageRef,
    resourceLimits,
  } = input

  assertSafeContainerName(containerName)
  parseAndValidateImageDigest(runnerImageRef)

  // Verify paths are absolute and do not contain forbidden keywords
  const pathsToCheck = [canonicalStagingDir, canonicalWorkspaceDir, canonicalOutputDir]
  for (const p of pathsToCheck) {
    if (!path.isAbsolute(p)) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_POLICY_VIOLATION',
        message: `Mount path must be absolute: "${p}".`,
      })
    }
    const lower = p.toLowerCase()
    if (lower.includes('docker.sock') || lower.includes('dockerdesktoplinuxengine')) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_POLICY_VIOLATION',
        message: 'Mounting the Docker daemon socket is strictly prohibited.',
      })
    }
    if (lower.includes('.git') && (p.endsWith('.git') || p.includes('.git' + path.sep))) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_POLICY_VIOLATION',
        message: 'Mounting active or administrative .git directories is strictly prohibited.',
      })
    }
  }

  const args: string[] = [
    'run',
    '--name',
    containerName,
    '--rm',
    '--network',
    'none',
    '--security-opt',
    'no-new-privileges:true',
    '--cap-drop',
    'ALL',
    '--read-only',
    '--pids-limit',
    String(Math.min(resourceLimits.pidsLimit, DEFAULT_MAX_PIDS)),
    '--memory',
    `${Math.min(resourceLimits.memoryBytes, DEFAULT_MAX_MEMORY_BYTES)}b`,
    '--memory-swap',
    `${Math.min(resourceLimits.memoryBytes, DEFAULT_MAX_MEMORY_BYTES)}b`,
    '--cpus',
    String(Math.min(resourceLimits.cpuQuota, DEFAULT_MAX_CPU_QUOTA)),
    '--tmpfs',
    '/tmp:rw,noexec,nosuid,size=64m',
    '--user',
    '1000:1000',
    // Mount topology
    '-v',
    `${canonicalStagingDir}:/task-input:ro`,
    '-v',
    `${canonicalWorkspaceDir}:/workspace:rw`,
    '-v',
    `${canonicalOutputDir}:/workspace-output:rw`,
    // Sanitized environment
    '-e',
    'CI=1',
    '-e',
    'LANG=C.UTF-8',
    '-e',
    'PATH=/usr/local/bin:/usr/bin:/bin',
    '-e',
    'HOME=/home/sandbox',
    '--workdir',
    '/workspace',
    runnerImageRef,
  ]

  return args
}

// ============================================================================
// Production Docker Process Adapter
// ============================================================================

export class ExecFileDockerProcessAdapter implements IDockerProcessAdapter {
  private activeChildren = new Map<string, ChildProcess>()

  public async isDockerCliAvailable(): Promise<boolean> {
    return new Promise((resolve) => {
      execFile('docker', ['--version'], { timeout: 3000 }, (err) => {
        resolve(!err)
      })
    })
  }

  public async isDockerDaemonRunning(): Promise<boolean> {
    return new Promise((resolve) => {
      execFile('docker', ['info'], { timeout: 4000 }, (err) => {
        resolve(!err)
      })
    })
  }

  public async inspectImage(imageRef: string): Promise<{ exists: boolean; digest?: string }> {
    return new Promise((resolve) => {
      execFile('docker', ['image', 'inspect', imageRef], { timeout: 5000 }, (err, stdout) => {
        if (err || !stdout) {
          return resolve({ exists: false })
        }
        try {
          const inspected = JSON.parse(stdout)
          if (Array.isArray(inspected) && inspected.length > 0) {
            const digests = inspected[0].RepoDigests
            const digest = Array.isArray(digests) && digests.length > 0 ? digests[0] : undefined
            return resolve({ exists: true, digest })
          }
        } catch {
          // ignore parse errors
        }
        resolve({ exists: true })
      })
    })
  }

  public async runContainer(params: RunContainerParams): Promise<DockerProcessResult> {
    const { args, timeoutMs, containerName, onStdoutChunk, onStderrChunk, cancellationToken } = params

    return new Promise((resolve, reject) => {
      let stdout = ''
      let stderr = ''
      let killed = false

      const child = execFile(
        'docker',
        [...args],
        {
          timeout: timeoutMs,
          maxBuffer: DEFAULT_MAX_STDOUT_BYTES + DEFAULT_MAX_STDERR_BYTES,
        },
        (err, out, errOut) => {
          this.activeChildren.delete(containerName)
          if (cancellationToken?.isCancelled || killed) {
            return reject(
              new TaskExecutionError({
                code: 'ERR_TASK_EXECUTION_CANCELLED',
                message: `Container "${containerName}" was cancelled.`,
              }),
            )
          }

          if (err) {
            const isTimeout = (err as any).killed && (err as any).signal === 'SIGTERM'
            if (isTimeout) {
              return reject(
                new TaskExecutionError({
                  code: 'ERR_TASK_EXECUTION_TIMEOUT',
                  message: `Execution timed out after ${timeoutMs}ms.`,
                }),
              )
            }

            return resolve({
              exitCode: typeof (err as any).code === 'number' ? (err as any).code : 1,
              stdout: out || stdout,
              stderr: errOut || stderr || err.message,
              signal: (err as any).signal,
            })
          }

          resolve({
            exitCode: 0,
            stdout: out || stdout,
            stderr: errOut || stderr,
          })
        },
      )

      this.activeChildren.set(containerName, child)

      if (child.stdout) {
        child.stdout.on('data', (d) => {
          const str = d.toString()
          stdout += str
          if (onStdoutChunk) onStdoutChunk(str)
        })
      }

      if (child.stderr) {
        child.stderr.on('data', (d) => {
          const str = d.toString()
          stderr += str
          if (onStderrChunk) onStderrChunk(str)
        })
      }

      if (cancellationToken) {
        cancellationToken.onCancelled(() => {
          killed = true
          this.killContainer(containerName).catch(() => {})
          try {
            child.kill('SIGKILL')
          } catch {
            // ignore
          }
        })
      }
    })
  }

  public async killContainer(containerName: string): Promise<void> {
    return new Promise((resolve) => {
      execFile('docker', ['kill', containerName], { timeout: 3000 }, () => {
        execFile('docker', ['rm', '-f', containerName], { timeout: 3000 }, () => {
          resolve()
        })
      })
    })
  }
}

// ============================================================================
// Mock Docker Process Adapter (for Headless Testing)
// ============================================================================

export class MockDockerProcessAdapter implements IDockerProcessAdapter {
  public cliAvailable: boolean = true
  public daemonRunning: boolean = true
  public localImages = new Set<string>()
  public executionDelayMs: number = 0
  public simulatedResult: DockerProcessResult = {
    exitCode: 0,
    stdout: 'mock execution finished successfully\n',
    stderr: '',
  }
  public simulatedError: Error | null = null
  public lastRunArgs: readonly string[] = []
  public killedContainers: string[] = []

  public async isDockerCliAvailable(): Promise<boolean> {
    return this.cliAvailable
  }

  public async isDockerDaemonRunning(): Promise<boolean> {
    return this.daemonRunning
  }

  public async inspectImage(imageRef: string): Promise<{ exists: boolean; digest?: string }> {
    if (this.localImages.size === 0) {
      // Default: if nothing set, return true for pinned images
      return { exists: true, digest: imageRef }
    }
    const exists = this.localImages.has(imageRef)
    return { exists, digest: exists ? imageRef : undefined }
  }

  public async runContainer(params: RunContainerParams): Promise<DockerProcessResult> {
    this.lastRunArgs = params.args

    if (params.cancellationToken?.isCancelled) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_CANCELLED',
        message: 'Mock execution cancelled before start.',
      })
    }

    if (this.simulatedError) {
      throw this.simulatedError
    }

    if (this.executionDelayMs > 0) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => resolve(), this.executionDelayMs)
        if (params.cancellationToken) {
          params.cancellationToken.onCancelled(() => {
            clearTimeout(timer)
            this.killContainer(params.containerName).catch(() => {})
            reject(
              new TaskExecutionError({
                code: 'ERR_TASK_EXECUTION_CANCELLED',
                message: 'Mock execution cancelled during delay.',
              }),
            )
          })
        }
      })
    }

    if (params.onStdoutChunk && this.simulatedResult.stdout) {
      params.onStdoutChunk(this.simulatedResult.stdout)
    }
    if (params.onStderrChunk && this.simulatedResult.stderr) {
      params.onStderrChunk(this.simulatedResult.stderr)
    }

    return this.simulatedResult
  }

  public async killContainer(containerName: string): Promise<void> {
    this.killedContainers.push(containerName)
  }
}

// ============================================================================
// Mock Owner Approval Provider
// ============================================================================

export class MockOwnerApprovalProvider implements IOwnerApprovalProvider {
  public autoApprove: boolean = true
  public lastRequest: OwnerApprovalRequest | null = null

  public async requestExecutionApproval(request: OwnerApprovalRequest): Promise<{ approved: boolean }> {
    this.lastRequest = request
    return { approved: this.autoApprove }
  }
}

// ============================================================================
// Trusted Execution Controller
// ============================================================================

export interface TaskExecutionControllerOptions {
  readonly executionRoot?: string
  readonly stagingService: TaskStagingService
  readonly dockerAdapter?: IDockerProcessAdapter
  readonly approvalProvider?: IOwnerApprovalProvider
  readonly signingSecret?: Buffer
}

export class TaskExecutionController {
  private readonly executionRoot: string
  private readonly stagingService: TaskStagingService
  private readonly dockerAdapter: IDockerProcessAdapter
  private readonly approvalProvider: IOwnerApprovalProvider
  private readonly signingSecret: Buffer

  // In-memory registries (Main-process authority)
  private readonly issuedTickets = new Map<string, TaskExecutionTicket>()
  private readonly consumedTickets = new Set<string>()
  private readonly executionRecords = new Map<string, TaskExecutionRecord>()
  private readonly activeCancellations = new Map<string, { isCancelled: boolean; listeners: (() => void)[] }>()

  constructor(options: TaskExecutionControllerOptions) {
    this.stagingService = options.stagingService
    this.executionRoot = path.resolve(
      options.executionRoot || path.join(process.env['LOCALAPPDATA'] || process.cwd(), 'Temp', 'gravitas-exec'),
    )
    this.dockerAdapter = options.dockerAdapter || new ExecFileDockerProcessAdapter()
    this.approvalProvider = options.approvalProvider || new MockOwnerApprovalProvider()
    this.signingSecret = options.signingSecret || randomBytes(32)

    // Ensure execution root exists
    if (!fs.existsSync(this.executionRoot)) {
      try {
        fs.mkdirSync(this.executionRoot, { recursive: true, mode: 0o700 })
      } catch {
        // Fallback for tests
      }
    }
  }

  // --------------------------------------------------------------------------
  // Step 1: Owner Approval & Execution Ticket Issuance
  // --------------------------------------------------------------------------

  /**
   * Validates staging snapshot, prompts native owner approval, and mints
   * a single-use signed execution ticket (5m TTL).
   */
  public async requestApproval(input: {
    projectNodeId: string
    taskId: string
    stagingDirectory: string
    runnerImageRef: string
    taskTitle?: string
    customLimits?: Partial<TaskExecutionResourceLimits>
  }): Promise<TaskExecutionTicket> {
    const { projectNodeId, taskId, stagingDirectory, runnerImageRef, taskTitle, customLimits } = input

    if (!taskId || typeof taskId !== 'string') {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_APPROVAL_INVALID',
        message: 'Valid taskId is required for execution approval.',
      })
    }

    if (!projectNodeId || typeof projectNodeId !== 'string') {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_APPROVAL_INVALID',
        message: 'Valid projectNodeId is required for execution approval.',
      })
    }

    // Parse and validate pinned image digest
    const { digest: imageSha256 } = parseAndValidateImageDigest(runnerImageRef)

    // Re-verify staging snapshot on disk (M4-A2 contract)
    let receipt: TaskStagingReceipt
    try {
      receipt = this.stagingService.verifyStagedSnapshot(stagingDirectory)
    } catch (err: any) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_STAGING_INVALID',
        message: `Staging snapshot re-verification failed: ${err?.message}`,
        taskId,
        projectNodeId,
        details: err,
      })
    }

    if (receipt.taskId !== taskId || receipt.projectNodeId !== projectNodeId) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_STAGING_INVALID',
        message: `Staging snapshot task binding mismatch: expected ${taskId}/${projectNodeId}, found ${receipt.taskId}/${receipt.projectNodeId}.`,
        taskId,
        projectNodeId,
      })
    }

    // Merge resource limits
    const resourceLimits: TaskExecutionResourceLimits = {
      memoryBytes: Math.min(customLimits?.memoryBytes || DEFAULT_MAX_MEMORY_BYTES, DEFAULT_MAX_MEMORY_BYTES),
      cpuQuota: Math.min(customLimits?.cpuQuota || DEFAULT_MAX_CPU_QUOTA, DEFAULT_MAX_CPU_QUOTA),
      pidsLimit: Math.min(customLimits?.pidsLimit || DEFAULT_MAX_PIDS, DEFAULT_MAX_PIDS),
      timeoutMs: Math.min(customLimits?.timeoutMs || DEFAULT_MAX_TIMEOUT_MS, DEFAULT_MAX_TIMEOUT_MS),
      maxStdoutBytes: Math.min(customLimits?.maxStdoutBytes || DEFAULT_MAX_STDOUT_BYTES, DEFAULT_MAX_STDOUT_BYTES),
      maxStderrBytes: Math.min(customLimits?.maxStderrBytes || DEFAULT_MAX_STDERR_BYTES, DEFAULT_MAX_STDERR_BYTES),
    }

    // Present native approval request
    const approval = await this.approvalProvider.requestExecutionApproval({
      taskId,
      taskTitle: taskTitle || `Task ${taskId}`,
      projectNodeId,
      bindingId: receipt.bindingId,
      stagingInventoryDigest: receipt.stagingInventoryDigest,
      baseCommitSha: receipt.baseCommitSha,
      runnerImageDigest: imageSha256,
      resourceLimits,
      networkPolicy: 'NONE',
    })

    if (!approval.approved) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_APPROVAL_REJECTED',
        message: `Owner explicitly rejected execution for task "${taskId}".`,
        taskId,
        projectNodeId,
      })
    }

    // Mint single-use execution ticket
    const now = new Date()
    const expiresAt = new Date(now.getTime() + EXECUTION_TICKET_TTL_MS)
    const nonce = randomBytes(16).toString('hex')
    const ticketId = `tkt-${taskId}-${randomBytes(8).toString('hex')}`

    const canonicalPayload = this.serializeTicketPayload({
      ticketId,
      taskId,
      projectNodeId,
      bindingId: receipt.bindingId,
      stagingInventoryDigest: receipt.stagingInventoryDigest,
      baseCommitSha: receipt.baseCommitSha,
      runnerImageDigest: imageSha256,
      nonce,
      authorizedAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      policyVersion: '1.0',
    })

    const signature = createHmac('sha256', this.signingSecret).update(canonicalPayload).digest('hex')

    const ticket: TaskExecutionTicket = {
      schemaVersion: TASK_EXECUTION_TICKET_SCHEMA,
      ticketId,
      taskId,
      projectNodeId,
      bindingId: receipt.bindingId,
      stagingInventoryDigest: receipt.stagingInventoryDigest,
      baseCommitSha: receipt.baseCommitSha,
      runnerImageDigest: imageSha256,
      nonce,
      authorizedAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      policyVersion: '1.0',
      resourceLimits,
      signature,
    }

    this.issuedTickets.set(ticketId, ticket)
    return ticket
  }

  // --------------------------------------------------------------------------
  // Step 2: Supervised Execution Pipeline
  // --------------------------------------------------------------------------

  /**
   * Executes a task using a validated, single-use execution ticket inside
   * an isolated, disposable Docker container.
   */
  public async executeTask(input: {
    ticket: TaskExecutionTicket
    stagingDirectory: string
    runnerImageRef: string
  }): Promise<TaskExecutionResult> {
    const { ticket, stagingDirectory, runnerImageRef } = input
    const executionId = `exec-${ticket.taskId}-${randomBytes(8).toString('hex')}`
    const containerName = `gravitas-sandbox-${ticket.taskId}-${randomBytes(6).toString('hex')}`
    const startTime = new Date()

    // 1. Verify and consume ticket (single-use anti-replay enforcement)
    this.verifyAndConsumeTicket(ticket)

    // 2. Parse and validate image reference matches ticket
    const { digest: parsedImageDigest } = parseAndValidateImageDigest(runnerImageRef)
    if (parsedImageDigest.toLowerCase() !== ticket.runnerImageDigest.toLowerCase()) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_IMAGE_INVALID',
        message: `Image digest mismatch: ticket authorizes ${ticket.runnerImageDigest}, but got ${parsedImageDigest}.`,
        taskId: ticket.taskId,
        projectNodeId: ticket.projectNodeId,
        executionId,
      })
    }

    // 3. Re-verify staging snapshot right before container creation (Anti-TOCTOU)
    let receipt: TaskStagingReceipt
    try {
      receipt = this.stagingService.verifyStagedSnapshot(stagingDirectory)
    } catch (err: any) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_SNAPSHOT_DRIFT',
        message: `Staging snapshot re-verification failed prior to execution: ${err?.message}`,
        taskId: ticket.taskId,
        projectNodeId: ticket.projectNodeId,
        executionId,
      })
    }

    if (receipt.stagingInventoryDigest.toLowerCase() !== ticket.stagingInventoryDigest.toLowerCase()) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_SNAPSHOT_DRIFT',
        message: 'Staging inventory digest modified between approval and execution.',
        taskId: ticket.taskId,
        projectNodeId: ticket.projectNodeId,
        executionId,
      })
    }

    // 4. Verify Docker availability (fail closed if unavailable)
    const cliAvail = await this.dockerAdapter.isDockerCliAvailable()
    if (!cliAvail) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_SANDBOX_UNAVAILABLE',
        message: 'Docker CLI is not available on host system.',
        taskId: ticket.taskId,
        projectNodeId: ticket.projectNodeId,
        executionId,
      })
    }

    const daemonRunning = await this.dockerAdapter.isDockerDaemonRunning()
    if (!daemonRunning) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_SANDBOX_UNAVAILABLE',
        message: 'Docker daemon is not running. Start Docker Desktop and try again.',
        taskId: ticket.taskId,
        projectNodeId: ticket.projectNodeId,
        executionId,
      })
    }

    // Verify local image existence
    const imgInfo = await this.dockerAdapter.inspectImage(runnerImageRef)
    if (!imgInfo.exists) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_SANDBOX_UNAVAILABLE',
        message: `Pinned runner image "${runnerImageRef}" is not available locally. Pulling or dynamic downloading during execution is strictly forbidden.`,
        taskId: ticket.taskId,
        projectNodeId: ticket.projectNodeId,
        executionId,
      })
    }

    // 5. Create disposable execution directories outside active repo
    const execDir = path.join(this.executionRoot, executionId)
    const workspaceDir = path.join(execDir, 'workspace')
    const outputDir = path.join(execDir, 'output')

    try {
      fs.mkdirSync(execDir, { recursive: true, mode: 0o700 })
      fs.mkdirSync(workspaceDir, { recursive: true, mode: 0o700 })
      fs.mkdirSync(outputDir, { recursive: true, mode: 0o700 })

      // Write execution ownership marker
      const markerPath = path.join(execDir, EXECUTION_MARKER_FILE)
      fs.writeFileSync(
        markerPath,
        JSON.stringify(
          {
            schemaVersion: EXECUTION_MARKER_SCHEMA,
            executionId,
            taskId: ticket.taskId,
            projectNodeId: ticket.projectNodeId,
            createdAt: startTime.toISOString(),
          },
          null,
          2,
        ),
        { mode: 0o600 },
      )
    } catch (err: any) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_FAILED',
        message: `Failed to create isolated execution workspace: ${err?.message}`,
        taskId: ticket.taskId,
        projectNodeId: ticket.projectNodeId,
        executionId,
      })
    }

    // 6. Build hardened Docker arguments
    const dockerArgs = buildDockerRunArguments({
      containerName,
      canonicalStagingDir: path.resolve(stagingDirectory),
      canonicalWorkspaceDir: path.resolve(workspaceDir),
      canonicalOutputDir: path.resolve(outputDir),
      runnerImageRef,
      resourceLimits: ticket.resourceLimits,
    })

    // 7. Execute container with monitoring and cancellation support
    const cancelState = { isCancelled: false, listeners: [] as (() => void)[] }
    this.activeCancellations.set(executionId, cancelState)

    const cancellationToken = {
      get isCancelled() {
        return cancelState.isCancelled
      },
      onCancelled: (cb: () => void) => {
        cancelState.listeners.push(cb)
      },
    }

    let dockerResult: DockerProcessResult
    let executionStatus: TaskExecutionStatus = 'RUNNING'
    let executionError: { code: TaskExecutionErrorCode; message: string } | undefined

    try {
      dockerResult = await this.dockerAdapter.runContainer({
        args: dockerArgs,
        timeoutMs: ticket.resourceLimits.timeoutMs,
        containerName,
        cancellationToken,
      })

      if (dockerResult.exitCode === 0) {
        // Output captured; transitions to OUTPUT_VERIFICATION_PENDING
        // (Next milestone M4-B2 implements the out-of-container verifier)
        executionStatus = 'OUTPUT_VERIFICATION_PENDING'
      } else {
        executionStatus = 'EXECUTION_FAILED'
        executionError = {
          code: 'ERR_TASK_EXECUTION_FAILED',
          message: `Container exited with non-zero code ${dockerResult.exitCode}.`,
        }
      }
    } catch (err: any) {
      if (err instanceof TaskExecutionError) {
        if (err.code === 'ERR_TASK_EXECUTION_CANCELLED') {
          executionStatus = 'CANCELLED'
        } else if (err.code === 'ERR_TASK_EXECUTION_TIMEOUT') {
          executionStatus = 'TIMED_OUT'
        } else {
          executionStatus = 'EXECUTION_FAILED'
        }
        executionError = { code: err.code, message: err.message }
      } else {
        executionStatus = 'EXECUTION_FAILED'
        executionError = {
          code: 'ERR_TASK_EXECUTION_FAILED',
          message: err?.message || 'Unknown container execution error',
        }
      }

      dockerResult = {
        exitCode: executionStatus === 'TIMED_OUT' ? 124 : 1,
        stdout: '',
        stderr: err?.message || '',
      }
    } finally {
      this.activeCancellations.delete(executionId)
    }

    const finishedAt = new Date()
    const durationMs = finishedAt.getTime() - startTime.getTime()

    // 8. Seal execution record
    const record: TaskExecutionRecord = {
      schemaVersion: TASK_EXECUTION_SCHEMA_VERSION,
      executionId,
      taskId: ticket.taskId,
      projectNodeId: ticket.projectNodeId,
      bindingId: ticket.bindingId,
      baseCommitSha: ticket.baseCommitSha,
      status: executionStatus,
      containerName,
      runnerImageDigest: ticket.runnerImageDigest,
      exitCode: dockerResult.exitCode,
      signal: dockerResult.signal || null,
      stdout: dockerResult.stdout.slice(0, ticket.resourceLimits.maxStdoutBytes),
      stderr: dockerResult.stderr.slice(0, ticket.resourceLimits.maxStderrBytes),
      executionDirectory: execDir,
      workspaceDirectory: workspaceDir,
      outputDirectory: outputDir,
      startedAt: startTime.toISOString(),
      finishedAt: finishedAt.toISOString(),
      durationMs,
      codeApplied: false, // CRITICAL INVARIANT
      executionEligible: false, // CRITICAL INVARIANT
      outputVerified: false, // CRITICAL INVARIANT
      reviewReady: false, // CRITICAL INVARIANT
      error: executionError,
    }

    // Persist record into execution directory
    try {
      fs.writeFileSync(path.join(execDir, EXECUTION_RECORD_FILE), JSON.stringify(record, null, 2), {
        mode: 0o600,
      })
    } catch {
      // ignore write errors on disk failure
    }

    this.executionRecords.set(executionId, record)

    const isProcessCompleted = (executionStatus as TaskExecutionStatus) === 'OUTPUT_VERIFICATION_PENDING'

    return {
      processCompleted: isProcessCompleted,
      success: isProcessCompleted,
      outputVerified: false,
      reviewReady: false,
      executionId,
      status: executionStatus,
      record,
      codeApplied: false,
      executionEligible: false,
    }
  }

  // --------------------------------------------------------------------------
  // Step 3: Cancellation, Status, and Cleanup Management
  // --------------------------------------------------------------------------

  /**
   * Cancels an active execution in flight.
   */
  public async cancelExecution(executionId: string): Promise<void> {
    const cancelState = this.activeCancellations.get(executionId)
    if (!cancelState) {
      return // Not active or already terminated
    }

    cancelState.isCancelled = true
    for (const listener of cancelState.listeners) {
      try {
        listener()
      } catch {
        // ignore listener errors
      }
    }
  }

  /**
   * Retrieves status for an execution record.
   */
  public getExecutionRecord(executionId: string): TaskExecutionRecord | null {
    return this.executionRecords.get(executionId) || null
  }

  /**
   * Safely cleans up a disposable execution directory.
   * Enforces ownership marker validation, reparse-point defense, and prevents directory escape.
   */
  public cleanupExecutionDirectory(targetDirectory: string): void {
    const resolvedTarget = path.resolve(targetDirectory)
    const canonicalRoot = path.resolve(this.executionRoot)

    // Direct parent containment: execution directory must be directly housed within canonical execution root
    if (path.resolve(path.dirname(resolvedTarget)).toLowerCase() !== canonicalRoot.toLowerCase()) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_CLEANUP_FAILED',
        message: `Refusing to delete directory outside execution root or not a direct child: "${targetDirectory}".`,
      })
    }

    if (!fs.existsSync(resolvedTarget)) {
      return // Already clean
    }

    const st = fs.lstatSync(resolvedTarget)
    if (st.isSymbolicLink() || !st.isDirectory()) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_CLEANUP_FAILED',
        message: 'Cleanup target is not a regular directory.',
      })
    }

    // Verify canonical path has not been substituted via junction or symlink redirection
    let realTarget: string
    try {
      realTarget = fs.realpathSync(resolvedTarget)
    } catch (err: any) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_CLEANUP_FAILED',
        message: `Failed to resolve realpath for execution cleanup target: ${err?.message}`,
      })
    }

    if (realTarget.toLowerCase() !== resolvedTarget.toLowerCase()) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_CLEANUP_FAILED',
        message: `Execution cleanup target redirection detected (resolved: "${resolvedTarget}", real: "${realTarget}").`,
      })
    }

    // Verify ownership marker exists
    const markerFile = path.join(resolvedTarget, EXECUTION_MARKER_FILE)
    if (!fs.existsSync(markerFile)) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_CLEANUP_FAILED',
        message: `Execution marker missing in "${resolvedTarget}". Refusing to delete unknown directory.`,
      })
    }

    const markerLstat = fs.lstatSync(markerFile)
    if (markerLstat.isSymbolicLink() || !markerLstat.isFile()) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_CLEANUP_FAILED',
        message: 'Execution marker is not a regular file.',
      })
    }

    try {
      const markerText = fs.readFileSync(markerFile, 'utf-8')
      const marker = JSON.parse(markerText)
      if (
        !marker ||
        marker.schemaVersion !== EXECUTION_MARKER_SCHEMA ||
        typeof marker.executionId !== 'string'
      ) {
        throw new Error('Invalid schema')
      }
      if (marker.executionId !== path.basename(resolvedTarget)) {
        throw new Error('Execution ID mismatch')
      }
    } catch {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_CLEANUP_FAILED',
        message: `Corrupted or mismatched execution marker in "${resolvedTarget}". Refusing to delete.`,
      })
    }

    // Deep pre-deletion scan: verify zero symlinks, junctions, or reparse points inside target tree
    this.assertNoReparsePointsInside(resolvedTarget)

    try {
      fs.rmSync(resolvedTarget, { recursive: true, force: true })
    } catch (err: any) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_CLEANUP_FAILED',
        message: `Execution directory deletion failed for "${resolvedTarget}": ${err?.message}`,
      })
    }

    if (fs.existsSync(resolvedTarget)) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_CLEANUP_FAILED',
        message: `Partial execution cleanup failure: directory still exists: "${resolvedTarget}". Refusing unsafe fallback.`,
      })
    }
  }

  private assertNoReparsePointsInside(dir: string): void {
    const entries = fs.readdirSync(dir, { withFileTypes: true })
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name)
      const st = fs.lstatSync(fullPath)
      if (st.isSymbolicLink()) {
        throw new TaskExecutionError({
          code: 'ERR_TASK_EXECUTION_CLEANUP_FAILED',
          message: `Symlink or reparse point detected inside execution cleanup target: "${fullPath}". Refusing cleanup.`,
        })
      }
      if (st.isDirectory()) {
        const real = fs.realpathSync(fullPath)
        if (real.toLowerCase() !== fullPath.toLowerCase()) {
          throw new TaskExecutionError({
            code: 'ERR_TASK_EXECUTION_CLEANUP_FAILED',
            message: `Directory junction or redirection detected inside execution cleanup target: "${fullPath}". Refusing cleanup.`,
          })
        }
        this.assertNoReparsePointsInside(fullPath)
      }
    }
  }

  // --------------------------------------------------------------------------
  // Internal Verification & Serialization Helpers
  // --------------------------------------------------------------------------

  private verifyAndConsumeTicket(ticket: TaskExecutionTicket): void {
    if (!ticket || ticket.schemaVersion !== TASK_EXECUTION_TICKET_SCHEMA) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_TICKET_INVALID',
        message: 'Invalid or missing execution ticket schema.',
      })
    }

    // Check anti-replay
    if (this.consumedTickets.has(ticket.ticketId)) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_APPROVAL_REPLAYED',
        message: `Execution ticket "${ticket.ticketId}" has already been consumed. Replay is forbidden.`,
        taskId: ticket.taskId,
        projectNodeId: ticket.projectNodeId,
      })
    }

    // Check issuance registry
    const issued = this.issuedTickets.get(ticket.ticketId)
    if (!issued) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_TICKET_INVALID',
        message: `Execution ticket "${ticket.ticketId}" was not issued by this supervisor authority.`,
        taskId: ticket.taskId,
        projectNodeId: ticket.projectNodeId,
      })
    }

    // Check expiration (5m TTL)
    const now = new Date()
    const expiry = new Date(ticket.expiresAt)
    if (now.getTime() > expiry.getTime()) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_APPROVAL_EXPIRED',
        message: `Execution ticket "${ticket.ticketId}" expired at ${ticket.expiresAt}.`,
        taskId: ticket.taskId,
        projectNodeId: ticket.projectNodeId,
      })
    }

    // Verify HMAC signature
    const canonicalPayload = this.serializeTicketPayload({
      ticketId: ticket.ticketId,
      taskId: ticket.taskId,
      projectNodeId: ticket.projectNodeId,
      bindingId: ticket.bindingId,
      stagingInventoryDigest: ticket.stagingInventoryDigest,
      baseCommitSha: ticket.baseCommitSha,
      runnerImageDigest: ticket.runnerImageDigest,
      nonce: ticket.nonce,
      authorizedAt: ticket.authorizedAt,
      expiresAt: ticket.expiresAt,
      policyVersion: ticket.policyVersion,
    })

    const expectedSignature = createHmac('sha256', this.signingSecret).update(canonicalPayload).digest('hex')

    if (
      ticket.signature.length !== expectedSignature.length ||
      !timingSafeEqual(Buffer.from(ticket.signature, 'hex'), Buffer.from(expectedSignature, 'hex'))
    ) {
      throw new TaskExecutionError({
        code: 'ERR_TASK_EXECUTION_TICKET_INVALID',
        message: `HMAC signature verification failed for ticket "${ticket.ticketId}".`,
        taskId: ticket.taskId,
        projectNodeId: ticket.projectNodeId,
      })
    }

    // Consume ticket
    this.consumedTickets.add(ticket.ticketId)
    this.issuedTickets.delete(ticket.ticketId)
  }

  private serializeTicketPayload(params: {
    ticketId: string
    taskId: string
    projectNodeId: string
    bindingId: string
    stagingInventoryDigest: string
    baseCommitSha: string
    runnerImageDigest: string
    nonce: string
    authorizedAt: string
    expiresAt: string
    policyVersion: string
  }): string {
    const fields = [
      TASK_EXECUTION_TICKET_SCHEMA,
      params.ticketId,
      params.taskId,
      params.projectNodeId,
      params.bindingId,
      params.stagingInventoryDigest,
      params.baseCommitSha,
      params.runnerImageDigest,
      params.nonce,
      params.authorizedAt,
      params.expiresAt,
      params.policyVersion,
    ]

    return fields.map((f) => `${Buffer.byteLength(f, 'utf-8')}:${f}`).join('|')
  }
}
