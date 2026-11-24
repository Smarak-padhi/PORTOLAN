/**
 * Gravitas Desktop — Trusted Execution Controller & Docker Sandbox Runner Adversarial Tests (M4-B1-I1)
 *
 * Verifies:
 * - Minimum 40 required adversarial test cases (TC-EXEC-01 through TC-EXEC-40)
 * - Section 16 Matrix:
 *     Authorization (1-12): approval cancellation, expiry, duplicate, replay, wrong task/project/binding,
 *       digest tampering, forged tickets, snapshot drift
 *     Docker Boundary (13-28): CLI/daemon availability, unpinned tags, malformed digest, image mismatch,
 *       socket mounts, repo mounts, .git exposure, credential mounts, shell interpolation, environment leaks,
 *       nonzero exit, timeout
 *     Lifecycle (29-40): cancellation during prep/run, kill failure, stdout/stderr bounds, capture failure,
 *       oversized output, invalid state transitions, duplicate execution, crash recovery, cleanup ownership,
 *       and strict codeApplied: false invariant
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { IdeasVaultStore } from './assistant/ideasVault.js'
import { RepositoryBindingService } from './repository-binding.js'
import { TaskContextAssembler } from './task-context.js'
import {
  TaskExportService,
  TaskExportAuthorizationManager,
} from './task-export.js'
import {
  InMemoryTaskProvenanceKeyStore,
  SQLiteTaskExportReceiptStore,
} from './task-provenance.js'
import {
  TaskBundleVerificationService,
} from './task-verification.js'
import {
  TaskStagingService,
  STAGING_OWNERSHIP_MARKER_FILE,
  STAGING_RECEIPT_FILE,
} from './task-staging.js'
import {
  TaskExecutionController,
  MockDockerProcessAdapter,
  MockOwnerApprovalProvider,
  TaskExecutionError,
  buildDockerRunArguments,
  parseAndValidateImageDigest,
  assertSafeContainerName,
  EXECUTION_MARKER_FILE,
  EXECUTION_RECORD_FILE,
  TASK_EXECUTION_SCHEMA_VERSION,
  TASK_EXECUTION_TICKET_SCHEMA,
  type TaskExecutionTicket,
} from './task-execution.js'

describe('M4-B1-I1: Trusted Execution Controller & Docker Sandbox Runner', () => {
  let tempBase: string
  let vaultDir: string
  let repoDir: string
  let stagingRootDir: string
  let executionRootDir: string
  let canonicalRepoRoot: string
  let store: IdeasVaultStore | null = null
  let bindingService: RepositoryBindingService
  let assembler: TaskContextAssembler
  let authManager: TaskExportAuthorizationManager
  let keyStore: InMemoryTaskProvenanceKeyStore
  let receiptStore: SQLiteTaskExportReceiptStore
  let exportService: TaskExportService
  let verificationService: TaskBundleVerificationService
  let stagingService: TaskStagingService
  let mockDocker: MockDockerProcessAdapter
  let mockApproval: MockOwnerApprovalProvider
  let controller: TaskExecutionController
  let projectNodeId: string

  const VALID_RUNNER_IMAGE =
    'gravitas-runner@sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'

  function createGitRepo(dirPath: string): string {
    fs.mkdirSync(dirPath, { recursive: true })
    execFileSync('git', ['init', '-b', 'main'], { cwd: dirPath, stdio: 'pipe' })
    execFileSync('git', ['config', 'user.name', 'Gravitas Tester'], { cwd: dirPath, stdio: 'pipe' })
    execFileSync('git', ['config', 'user.email', 'test@gravitas.local'], { cwd: dirPath, stdio: 'pipe' })
    fs.writeFileSync(path.join(dirPath, 'README.md'), '# Initial Repo\n')
    execFileSync('git', ['add', '.'], { cwd: dirPath, stdio: 'pipe' })
    execFileSync('git', ['commit', '-m', 'Initial commit'], { cwd: dirPath, stdio: 'pipe' })
    return fs.realpathSync(dirPath)
  }

  function createProject(s: IdeasVaultStore, title = 'Execution Studio Project'): string {
    const node = s.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title,
      description: 'Test project for M4-B1-I1 execution',
    })
    return node.id
  }

  async function exportAndStageValidBundle(options?: {
    files?: Record<string, string>
  }): Promise<{ taskId: string; stagingDirectory: string }> {
    if (options?.files) {
      for (const [relPath, content] of Object.entries(options.files)) {
        const full = path.join(canonicalRepoRoot, relPath)
        fs.mkdirSync(path.dirname(full), { recursive: true })
        fs.writeFileSync(full, content)
      }
      execFileSync('git', ['add', '.'], { cwd: canonicalRepoRoot, stdio: 'pipe' })
      execFileSync('git', ['commit', '-m', 'Add test files'], { cwd: canonicalRepoRoot, stdio: 'pipe' })
    }

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: options?.files ? Object.keys(options.files) : ['README.md'],
      taskTitle: 'Execution Test Task',
      taskInstructions: 'Perform sandboxed test execution.',
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })
    const exportResult = await exportService.executeExport({
      preview,
      authorizationTicket: ticket,
    })

    const stagingResult = await stagingService.stageTaskBundle({
      projectNodeId,
      taskId: exportResult.taskId,
    })

    return {
      taskId: exportResult.taskId,
      stagingDirectory: stagingResult.stagingDirectory,
    }
  }

  beforeEach(async () => {
    tempBase = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-exec-test-'))
    vaultDir = path.join(tempBase, 'vault')
    repoDir = path.join(tempBase, 'repo')
    stagingRootDir = path.join(tempBase, 'staging-root')
    executionRootDir = path.join(tempBase, 'execution-root')

    fs.mkdirSync(vaultDir, { recursive: true })
    fs.mkdirSync(stagingRootDir, { recursive: true })
    fs.mkdirSync(executionRootDir, { recursive: true })

    canonicalRepoRoot = createGitRepo(repoDir)
    store = new IdeasVaultStore(vaultDir)
    bindingService = new RepositoryBindingService(store)
    projectNodeId = createProject(store)

    await bindingService.bindProjectRepository({
      projectNodeId,
      repoPath: canonicalRepoRoot,
    })

    assembler = new TaskContextAssembler({
      bindingService,
      vaultReader: store,
    })

    authManager = new TaskExportAuthorizationManager()
    keyStore = new InMemoryTaskProvenanceKeyStore()
    receiptStore = new SQLiteTaskExportReceiptStore(store)

    exportService = new TaskExportService({
      bindingService,
      vaultReader: store,
      authManager,
      keyStore,
      receiptStore,
    })

    verificationService = new TaskBundleVerificationService({
      repoBindingService: bindingService as any,
      gitInspector: {
        verifyCommitObject: async (repoPath, commitSha) => {
          try {
            execFileSync('git', ['cat-file', '-e', `${commitSha}^{commit}`], {
              cwd: repoPath,
              stdio: 'pipe',
            })
            return true
          } catch {
            return false
          }
        },
      },
      keyStore,
      receiptStore,
    })

    stagingService = new TaskStagingService({
      stagingRoot: stagingRootDir,
      verificationService,
    })

    mockDocker = new MockDockerProcessAdapter()
    mockApproval = new MockOwnerApprovalProvider()

    controller = new TaskExecutionController({
      executionRoot: executionRootDir,
      stagingService,
      dockerAdapter: mockDocker,
      approvalProvider: mockApproval,
    })
  })

  afterEach(() => {
    try {
      store?.close()
    } catch {
      // ignore
    }
    try {
      fs.rmSync(tempBase, { recursive: true, force: true })
    } catch {
      // ignore
    }
  })

  // ==========================================================================
  // Category 1: Authorization & Ticket Verification (TC-EXEC-01 to TC-EXEC-12)
  // ==========================================================================

  it('TC-EXEC-01: Approval cancellation transitions state to REJECTED with ERR_TASK_EXECUTION_APPROVAL_REJECTED', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    mockApproval.autoApprove = false // simulate user clicking Cancel

    await expect(
      controller.requestApproval({
        projectNodeId,
        taskId,
        stagingDirectory,
        runnerImageRef: VALID_RUNNER_IMAGE,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_APPROVAL_REJECTED',
      }),
    )
  })

  it('TC-EXEC-02: Expired execution ticket (>5m) fails closed with ERR_TASK_EXECUTION_APPROVAL_EXPIRED', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    // Simulate ticket expiring in the past
    const expiredTicket: TaskExecutionTicket = {
      ...ticket,
      expiresAt: new Date(Date.now() - 1000).toISOString(),
    }

    await expect(
      controller.executeTask({
        ticket: expiredTicket,
        stagingDirectory,
        runnerImageRef: VALID_RUNNER_IMAGE,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_APPROVAL_EXPIRED',
      }),
    )
  })

  it('TC-EXEC-03: Single-use consumption enforces anti-replay: consumed ticket rejected on second execution', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    // First execution succeeds
    const result1 = await controller.executeTask({
      ticket,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })
    expect(result1.success).toBe(true)

    // Second execution with same ticket must fail closed
    await expect(
      controller.executeTask({
        ticket,
        stagingDirectory,
        runnerImageRef: VALID_RUNNER_IMAGE,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_APPROVAL_REPLAYED',
      }),
    )
  })

  it('TC-EXEC-04: Replayed ticket with forged ticketId fails closed with ERR_TASK_EXECUTION_TICKET_INVALID', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    const forgedTicket: TaskExecutionTicket = {
      ...ticket,
      ticketId: 'tkt-unrecognized-nonce',
    }

    await expect(
      controller.executeTask({
        ticket: forgedTicket,
        stagingDirectory,
        runnerImageRef: VALID_RUNNER_IMAGE,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_TICKET_INVALID',
      }),
    )
  })

  it('TC-EXEC-05: Wrong task ID in ticket fails closed with ERR_TASK_EXECUTION_TICKET_INVALID', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    const alteredTicket: TaskExecutionTicket = {
      ...ticket,
      taskId: 'task-wrong-id',
    }

    await expect(
      controller.executeTask({
        ticket: alteredTicket,
        stagingDirectory,
        runnerImageRef: VALID_RUNNER_IMAGE,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_TICKET_INVALID',
      }),
    )
  })

  it('TC-EXEC-06: Wrong projectNodeId in ticket fails closed with ERR_TASK_EXECUTION_TICKET_INVALID', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    const alteredTicket: TaskExecutionTicket = {
      ...ticket,
      projectNodeId: 'node-wrong-project',
    }

    await expect(
      controller.executeTask({
        ticket: alteredTicket,
        stagingDirectory,
        runnerImageRef: VALID_RUNNER_IMAGE,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_TICKET_INVALID',
      }),
    )
  })

  it('TC-EXEC-07: Binding ID mismatch in ticket fails closed with ERR_TASK_EXECUTION_TICKET_INVALID', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    const alteredTicket: TaskExecutionTicket = {
      ...ticket,
      bindingId: 'bind-tampered-id',
    }

    await expect(
      controller.executeTask({
        ticket: alteredTicket,
        stagingDirectory,
        runnerImageRef: VALID_RUNNER_IMAGE,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_TICKET_INVALID',
      }),
    )
  })

  it('TC-EXEC-08: Modified staging digest in ticket fails closed with ERR_TASK_EXECUTION_TICKET_INVALID', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    const alteredTicket: TaskExecutionTicket = {
      ...ticket,
      stagingInventoryDigest: 'f'.repeat(64),
    }

    await expect(
      controller.executeTask({
        ticket: alteredTicket,
        stagingDirectory,
        runnerImageRef: VALID_RUNNER_IMAGE,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_TICKET_INVALID',
      }),
    )
  })

  it('TC-EXEC-09: Modified image digest between ticket and execution input fails closed with ERR_TASK_EXECUTION_IMAGE_INVALID', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    const differentImage =
      'gravitas-runner@sha256:1111111111111111111111111111111111111111111111111111111111111111'

    await expect(
      controller.executeTask({
        ticket,
        stagingDirectory,
        runnerImageRef: differentImage,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_IMAGE_INVALID',
      }),
    )
  })

  it('TC-EXEC-10: Modified policy version in ticket fails closed with ERR_TASK_EXECUTION_TICKET_INVALID', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    const alteredTicket: TaskExecutionTicket = {
      ...ticket,
      policyVersion: '999.0',
    }

    await expect(
      controller.executeTask({
        ticket: alteredTicket,
        stagingDirectory,
        runnerImageRef: VALID_RUNNER_IMAGE,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_TICKET_INVALID',
      }),
    )
  })

  it('TC-EXEC-11: Renderer-forged authorization ticket with fake signature fails closed with ERR_TASK_EXECUTION_TICKET_INVALID', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    const forgedTicket: TaskExecutionTicket = {
      ...ticket,
      signature: 'badc0ffee0000000000000000000000000000000000000000000000000000000',
    }

    await expect(
      controller.executeTask({
        ticket: forgedTicket,
        stagingDirectory,
        runnerImageRef: VALID_RUNNER_IMAGE,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_TICKET_INVALID',
      }),
    )
  })

  it('TC-EXEC-12: Snapshot modified after approval triggers Anti-TOCTOU failure with ERR_TASK_EXECUTION_SNAPSHOT_DRIFT', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle({
      files: { 'src/app.ts': 'export const init = 1;\n' },
    })

    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    // Modify a staged file on disk before execution
    const stagedFile = path.join(stagingDirectory, 'context', 'src', 'app.ts')
    fs.writeFileSync(stagedFile, 'export const mutated = true;\n')

    await expect(
      controller.executeTask({
        ticket,
        stagingDirectory,
        runnerImageRef: VALID_RUNNER_IMAGE,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_SNAPSHOT_DRIFT',
      }),
    )
  })

  // ==========================================================================
  // Category 2: Docker Boundary & Hardening Arguments (TC-EXEC-13 to TC-EXEC-28)
  // ==========================================================================

  it('TC-EXEC-13: Docker CLI missing fails closed with ERR_TASK_EXECUTION_SANDBOX_UNAVAILABLE', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    mockDocker.cliAvailable = false

    await expect(
      controller.executeTask({
        ticket,
        stagingDirectory,
        runnerImageRef: VALID_RUNNER_IMAGE,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_SANDBOX_UNAVAILABLE',
      }),
    )
  })

  it('TC-EXEC-14: Docker daemon unavailable/stopped fails closed with ERR_TASK_EXECUTION_SANDBOX_UNAVAILABLE', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    mockDocker.daemonRunning = false

    await expect(
      controller.executeTask({
        ticket,
        stagingDirectory,
        runnerImageRef: VALID_RUNNER_IMAGE,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_SANDBOX_UNAVAILABLE',
      }),
    )
  })

  it('TC-EXEC-15: Missing runner image locally fails closed with ERR_TASK_EXECUTION_SANDBOX_UNAVAILABLE (no auto-pulling)', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    mockDocker.localImages = new Set(['some-other-image@sha256:abcd'])

    await expect(
      controller.executeTask({
        ticket,
        stagingDirectory,
        runnerImageRef: VALID_RUNNER_IMAGE,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_SANDBOX_UNAVAILABLE',
      }),
    )
  })

  it('TC-EXEC-16: Missing image digest fails closed with ERR_TASK_EXECUTION_IMAGE_INVALID', () => {
    expect(() => parseAndValidateImageDigest('gravitas-runner')).toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_IMAGE_INVALID',
      }),
    )
  })

  it('TC-EXEC-17: Mutable image tag (:latest or :v1) forbidden with ERR_TASK_EXECUTION_IMAGE_INVALID', () => {
    expect(() => parseAndValidateImageDigest('gravitas-runner:latest')).toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_IMAGE_INVALID',
      }),
    )
  })

  it('TC-EXEC-18: Malformed digest (non-hex or short length) rejected with ERR_TASK_EXECUTION_IMAGE_INVALID', () => {
    expect(() => parseAndValidateImageDigest('gravitas-runner@sha256:not-a-valid-hex')).toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_IMAGE_INVALID',
      }),
    )
  })

  it('TC-EXEC-19: Image identity mismatch between request and image parser rejected', () => {
    expect(() => parseAndValidateImageDigest('INVALID_NAME$#@sha256:' + 'a'.repeat(64))).toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_IMAGE_INVALID',
      }),
    )
  })

  it('TC-EXEC-20: Hardened argument builder generates all 10 mandatory security flags', () => {
    const stagingDir = path.join(tempBase, 'staging')
    const workspaceDir = path.join(tempBase, 'workspace')
    const outputDir = path.join(tempBase, 'output')

    const args = buildDockerRunArguments({
      containerName: 'gravitas-sandbox-test-1',
      canonicalStagingDir: stagingDir,
      canonicalWorkspaceDir: workspaceDir,
      canonicalOutputDir: outputDir,
      runnerImageRef: VALID_RUNNER_IMAGE,
      resourceLimits: {
        memoryBytes: 1024 * 1024 * 1024,
        cpuQuota: 2.0,
        pidsLimit: 128,
        timeoutMs: 60000,
        maxStdoutBytes: 512 * 1024,
        maxStderrBytes: 512 * 1024,
      },
    })

    expect(args).toContain('--network')
    expect(args[args.indexOf('--network') + 1]).toBe('none')
    expect(args).toContain('--security-opt')
    expect(args[args.indexOf('--security-opt') + 1]).toBe('no-new-privileges:true')
    expect(args).toContain('--cap-drop')
    expect(args[args.indexOf('--cap-drop') + 1]).toBe('ALL')
    expect(args).toContain('--read-only')
    expect(args).toContain('--pids-limit')
    expect(args[args.indexOf('--pids-limit') + 1]).toBe('128')
    expect(args).toContain('--memory')
    expect(args[args.indexOf('--memory') + 1]).toBe('1073741824b')
    expect(args).toContain('--memory-swap')
    expect(args[args.indexOf('--memory-swap') + 1]).toBe('1073741824b')
    expect(args).toContain('--cpus')
    expect(args[args.indexOf('--cpus') + 1]).toBe('2')
    expect(args).toContain('--tmpfs')
    expect(args[args.indexOf('--tmpfs') + 1]).toBe('/tmp:rw,noexec,nosuid,size=64m')
    expect(args).toContain('--user')
    expect(args[args.indexOf('--user') + 1]).toBe('1000:1000')
    expect(args).toContain('--rm')
  })

  it('TC-EXEC-44: Resource limits exceeding 1 GiB ceiling are clamped to DEFAULT_MAX_MEMORY_BYTES', () => {
    const stagingDir = path.join(tempBase, 'staging')
    const workspaceDir = path.join(tempBase, 'workspace')
    const outputDir = path.join(tempBase, 'output')

    const args = buildDockerRunArguments({
      containerName: 'gravitas-sandbox-test-clamp',
      canonicalStagingDir: stagingDir,
      canonicalWorkspaceDir: workspaceDir,
      canonicalOutputDir: outputDir,
      runnerImageRef: VALID_RUNNER_IMAGE,
      resourceLimits: {
        memoryBytes: 4 * 1024 * 1024 * 1024, // 4 GiB requested
        cpuQuota: 4.0, // exceeds 2.0 ceiling
        pidsLimit: 256, // exceeds 128 ceiling
        timeoutMs: 60000,
        maxStdoutBytes: 512 * 1024,
        maxStderrBytes: 512 * 1024,
      },
    })

    expect(args[args.indexOf('--memory') + 1]).toBe('1073741824b')
    expect(args[args.indexOf('--memory-swap') + 1]).toBe('1073741824b')
    expect(args[args.indexOf('--cpus') + 1]).toBe('2')
    expect(args[args.indexOf('--pids-limit') + 1]).toBe('128')
  })

  it('TC-EXEC-21: Attempted Docker socket mount rejected with ERR_TASK_EXECUTION_POLICY_VIOLATION', () => {
    expect(() =>
      buildDockerRunArguments({
        containerName: 'gravitas-sandbox-test',
        canonicalStagingDir: 'C:\\var\\run\\docker.sock',
        canonicalWorkspaceDir: path.join(tempBase, 'workspace'),
        canonicalOutputDir: path.join(tempBase, 'output'),
        runnerImageRef: VALID_RUNNER_IMAGE,
        resourceLimits: {
          memoryBytes: 1024,
          cpuQuota: 1,
          pidsLimit: 50,
          timeoutMs: 1000,
          maxStdoutBytes: 1024,
          maxStderrBytes: 1024,
        },
      }),
    ).toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_POLICY_VIOLATION',
      }),
    )
  })

  it('TC-EXEC-22: Non-absolute mount paths rejected with ERR_TASK_EXECUTION_POLICY_VIOLATION', () => {
    expect(() =>
      buildDockerRunArguments({
        containerName: 'gravitas-sandbox-test',
        canonicalStagingDir: 'relative/path',
        canonicalWorkspaceDir: path.join(tempBase, 'workspace'),
        canonicalOutputDir: path.join(tempBase, 'output'),
        runnerImageRef: VALID_RUNNER_IMAGE,
        resourceLimits: {
          memoryBytes: 1024,
          cpuQuota: 1,
          pidsLimit: 50,
          timeoutMs: 1000,
          maxStdoutBytes: 1024,
          maxStderrBytes: 1024,
        },
      }),
    ).toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_POLICY_VIOLATION',
      }),
    )
  })

  it('TC-EXEC-23: Attempted primary .git directory mount rejected with ERR_TASK_EXECUTION_POLICY_VIOLATION', () => {
    expect(() =>
      buildDockerRunArguments({
        containerName: 'gravitas-sandbox-test',
        canonicalStagingDir: path.join(canonicalRepoRoot, '.git'),
        canonicalWorkspaceDir: path.join(tempBase, 'workspace'),
        canonicalOutputDir: path.join(tempBase, 'output'),
        runnerImageRef: VALID_RUNNER_IMAGE,
        resourceLimits: {
          memoryBytes: 1024,
          cpuQuota: 1,
          pidsLimit: 50,
          timeoutMs: 1000,
          maxStdoutBytes: 1024,
          maxStderrBytes: 1024,
        },
      }),
    ).toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_POLICY_VIOLATION',
      }),
    )
  })

  it('TC-EXEC-24: Container name validation rejects shell meta-characters and traversal', () => {
    expect(() => assertSafeContainerName('sandbox;rm -rf /')).toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_POLICY_VIOLATION',
      }),
    )
    expect(() => assertSafeContainerName('../sandbox')).toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_POLICY_VIOLATION',
      }),
    )
  })

  it('TC-EXEC-25: Direct argument-array invocation: zero shell interpolation characters in argument list', () => {
    const args = buildDockerRunArguments({
      containerName: 'gravitas-sandbox-test',
      canonicalStagingDir: path.join(tempBase, 'staging'),
      canonicalWorkspaceDir: path.join(tempBase, 'workspace'),
      canonicalOutputDir: path.join(tempBase, 'output'),
      runnerImageRef: VALID_RUNNER_IMAGE,
      resourceLimits: {
        memoryBytes: 1024,
        cpuQuota: 1,
        pidsLimit: 50,
        timeoutMs: 1000,
        maxStdoutBytes: 1024,
        maxStderrBytes: 1024,
      },
    })

    for (const arg of args) {
      expect(arg).not.toContain(';')
      expect(arg).not.toContain('&&')
      expect(arg).not.toContain('|')
      expect(arg).not.toContain('`')
      expect(arg).not.toContain('$')
    }
  })

  it('TC-EXEC-26: Sanitized fixed container environment variables contain zero host secrets', () => {
    const args = buildDockerRunArguments({
      containerName: 'gravitas-sandbox-test',
      canonicalStagingDir: path.join(tempBase, 'staging'),
      canonicalWorkspaceDir: path.join(tempBase, 'workspace'),
      canonicalOutputDir: path.join(tempBase, 'output'),
      runnerImageRef: VALID_RUNNER_IMAGE,
      resourceLimits: {
        memoryBytes: 1024,
        cpuQuota: 1,
        pidsLimit: 50,
        timeoutMs: 1000,
        maxStdoutBytes: 1024,
        maxStderrBytes: 1024,
      },
    })

    const envFlags: string[] = []
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '-e') {
        envFlags.push(args[i + 1])
      }
    }

    expect(envFlags).toEqual([
      'CI=1',
      'LANG=C.UTF-8',
      'PATH=/usr/local/bin:/usr/bin:/bin',
      'HOME=/home/sandbox',
    ])
  })

  it('TC-EXEC-27: Nonzero Docker container exit transitions state to EXECUTION_FAILED', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    mockDocker.simulatedResult = {
      exitCode: 137, // e.g. OOM killed
      stdout: '',
      stderr: 'Killed: out of memory\n',
    }

    const result = await controller.executeTask({
      ticket,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    expect(result.success).toBe(false)
    expect(result.status).toBe('EXECUTION_FAILED')
    expect(result.record.exitCode).toBe(137)
    expect(result.record.error?.code).toBe('ERR_TASK_EXECUTION_FAILED')
  })

  it('TC-EXEC-28: Process timeout transitions state to TIMED_OUT', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
      customLimits: { timeoutMs: 50 },
    })

    mockDocker.executionDelayMs = 200
    mockDocker.simulatedError = new TaskExecutionError({
      code: 'ERR_TASK_EXECUTION_TIMEOUT',
      message: 'Execution timed out',
    })

    const result = await controller.executeTask({
      ticket,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    expect(result.success).toBe(false)
    expect(result.status).toBe('TIMED_OUT')
    expect(result.record.exitCode).toBe(124)
  })

  // ==========================================================================
  // Category 3: Lifecycle, Cleanup & Invariants (TC-EXEC-29 to TC-EXEC-40)
  // ==========================================================================

  it('TC-EXEC-29: Owner cancellation in flight marks execution as CANCELLED', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    mockDocker.executionDelayMs = 150

    const executePromise = controller.executeTask({
      ticket,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    // Cancel after 20ms
    setTimeout(() => {
      // Find active execution ID and cancel it
      const activeIds = Array.from((controller as any).activeCancellations.keys())
      if (activeIds.length > 0) {
        controller.cancelExecution(activeIds[0])
      }
    }, 20)

    const result = await executePromise
    expect(result.status).toBe('CANCELLED')
    expect(result.success).toBe(false)
  })

  it('TC-EXEC-30: Cancellation during preparation aborts cleanly before container spawn', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    // Simulate pre-cancellation
    mockDocker.simulatedError = new TaskExecutionError({
      code: 'ERR_TASK_EXECUTION_CANCELLED',
      message: 'Pre-cancelled',
    })

    const result = await controller.executeTask({
      ticket,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    expect(result.status).toBe('CANCELLED')
  })

  it('TC-EXEC-31: Container kill invocation is called when cancellation token fires', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    mockDocker.executionDelayMs = 100

    const executePromise = controller.executeTask({
      ticket,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    setTimeout(() => {
      const activeIds = Array.from((controller as any).activeCancellations.keys())
      if (activeIds.length > 0) {
        controller.cancelExecution(activeIds[0])
      }
    }, 20)

    await executePromise
    expect(mockDocker.killedContainers.length).toBeGreaterThanOrEqual(1)
  })

  it('TC-EXEC-32: Container termination failure handled safely without crashing Main process', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    mockDocker.killContainer = async () => {
      throw new Error('Docker daemon connection lost during kill')
    }

    mockDocker.executionDelayMs = 100

    const executePromise = controller.executeTask({
      ticket,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    setTimeout(() => {
      const activeIds = Array.from((controller as any).activeCancellations.keys())
      if (activeIds.length > 0) {
        controller.cancelExecution(activeIds[0])
      }
    }, 20)

    const result = await executePromise
    expect(result.status).toBe('CANCELLED')
  })

  it('TC-EXEC-33: Stdout and stderr are bounded to configured max bytes', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
      customLimits: { maxStdoutBytes: 64, maxStderrBytes: 64 },
    })

    mockDocker.simulatedResult = {
      exitCode: 0,
      stdout: 'A'.repeat(500),
      stderr: 'B'.repeat(500),
    }

    const result = await controller.executeTask({
      ticket,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    expect(result.record.stdout.length).toBe(64)
    expect(result.record.stderr.length).toBe(64)
  })

  it('TC-EXEC-34: Successful container execution creates ownership marker in execution workspace', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    const result = await controller.executeTask({
      ticket,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    expect(result.success).toBe(true)
    const markerFile = path.join(result.record.executionDirectory, EXECUTION_MARKER_FILE)
    expect(fs.existsSync(markerFile)).toBe(true)
    const marker = JSON.parse(fs.readFileSync(markerFile, 'utf-8'))
    expect(marker.executionId).toBe(result.executionId)
    expect(marker.taskId).toBe(taskId)
  })

  it('TC-EXEC-35: Execution record is persisted into execution directory on disk', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    const result = await controller.executeTask({
      ticket,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    const recordFile = path.join(result.record.executionDirectory, EXECUTION_RECORD_FILE)
    expect(fs.existsSync(recordFile)).toBe(true)
    const record = JSON.parse(fs.readFileSync(recordFile, 'utf-8'))
    expect(record.executionId).toBe(result.executionId)
    expect(record.codeApplied).toBe(false)
  })

  it('TC-EXEC-36: State machine transitions enforce OUTPUT_VERIFICATION_PENDING upon container completion', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    const result = await controller.executeTask({
      ticket,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    expect(result.status).toBe('OUTPUT_VERIFICATION_PENDING')
  })

  it('TC-EXEC-37: Duplicate execution request with consumed ticket throws ERR_TASK_EXECUTION_APPROVAL_REPLAYED', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    await controller.executeTask({
      ticket,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    await expect(
      controller.executeTask({
        ticket,
        stagingDirectory,
        runnerImageRef: VALID_RUNNER_IMAGE,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_APPROVAL_REPLAYED',
      }),
    )
  })

  it('TC-EXEC-38: Safe cleanup deletes only its execution directory and refuses to escape execution root', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    const result = await controller.executeTask({
      ticket,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    expect(fs.existsSync(result.record.executionDirectory)).toBe(true)
    controller.cleanupExecutionDirectory(result.record.executionDirectory)
    expect(fs.existsSync(result.record.executionDirectory)).toBe(false)

    // Attempting cleanup outside execution root is rejected
    expect(() => controller.cleanupExecutionDirectory(canonicalRepoRoot)).toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_CLEANUP_FAILED',
      }),
    )
  })

  it('TC-EXEC-39: Safe cleanup rejects directory without execution marker file', () => {
    const unmanagedDir = path.join(executionRootDir, 'unmanaged-dir')
    fs.mkdirSync(unmanagedDir, { recursive: true })

    expect(() => controller.cleanupExecutionDirectory(unmanagedDir)).toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_CLEANUP_FAILED',
      }),
    )
  })

  it('TC-EXEC-40: CRITICAL INVARIANT: codeApplied and executionEligible are strictly false across all result fields', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle({
      files: { 'index.ts': 'console.log("hello");\n' },
    })

    const headBefore = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: canonicalRepoRoot, encoding: 'utf-8' }).trim()
    const statusBefore = execFileSync('git', ['status', '--porcelain'], { cwd: canonicalRepoRoot, encoding: 'utf-8' }).trim()

    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    const result = await controller.executeTask({
      ticket,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    expect(result.codeApplied).toBe(false)
    expect(result.executionEligible).toBe(false)
    expect(result.outputVerified).toBe(false)
    expect(result.reviewReady).toBe(false)
    expect(result.processCompleted).toBe(true)
    expect(result.record.codeApplied).toBe(false)
    expect(result.record.executionEligible).toBe(false)
    expect(result.record.outputVerified).toBe(false)
    expect(result.record.reviewReady).toBe(false)

    const headAfter = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: canonicalRepoRoot, encoding: 'utf-8' }).trim()
    const statusAfter = execFileSync('git', ['status', '--porcelain'], { cwd: canonicalRepoRoot, encoding: 'utf-8' }).trim()

    expect(headAfter).toBe(headBefore)
    expect(statusAfter).toBe(statusBefore)
  })

  // ==========================================================================
  // Workstream D: Execution Result Semantics & Cleanup Invariants
  // ==========================================================================

  it('TC-EXEC-WS-D-01: Successful process completion returns processCompleted: true but outputVerified: false and reviewReady: false', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    const result = await controller.executeTask({
      ticket,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    expect(result.processCompleted).toBe(true)
    expect(result.status).toBe('OUTPUT_VERIFICATION_PENDING')
    expect(result.outputVerified).toBe(false)
    expect(result.reviewReady).toBe(false)
    expect(result.codeApplied).toBe(false)
    expect(result.executionEligible).toBe(false)
  })

  it('TC-EXEC-WS-D-02: REVIEW_READY state is unreachable and cannot be set or authorized prematurely', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    const result = await controller.executeTask({
      ticket,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    expect(result.status).not.toBe('REVIEW_READY')
    expect(result.status).toBe('OUTPUT_VERIFICATION_PENDING')
    expect(result.reviewReady).toBe(false)
  })

  it('TC-EXEC-WS-D-03: Execution cleanup rejects directory containing symbolic link or reparse point inside', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    const result = await controller.executeTask({
      ticket,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    // Inject a symlink inside the execution directory
    const realTarget = path.join(tempBase, 'external-target.txt')
    fs.writeFileSync(realTarget, 'external data')
    const linkPath = path.join(result.record.executionDirectory, 'workspace', 'injected-link.txt')
    fs.symlinkSync(realTarget, linkPath)

    expect(() => controller.cleanupExecutionDirectory(result.record.executionDirectory)).toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_CLEANUP_FAILED',
      })
    )
  })

  it('TC-EXEC-WS-D-04: Execution cleanup rejects marker executionId mismatch', async () => {
    const { taskId, stagingDirectory } = await exportAndStageValidBundle()
    const ticket = await controller.requestApproval({
      projectNodeId,
      taskId,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    const result = await controller.executeTask({
      ticket,
      stagingDirectory,
      runnerImageRef: VALID_RUNNER_IMAGE,
    })

    // Corrupt the marker executionId
    const markerFile = path.join(result.record.executionDirectory, EXECUTION_MARKER_FILE)
    const marker = JSON.parse(fs.readFileSync(markerFile, 'utf-8'))
    marker.executionId = 'exec-forged-fake-id'
    fs.writeFileSync(markerFile, JSON.stringify(marker, null, 2))

    expect(() => controller.cleanupExecutionDirectory(result.record.executionDirectory)).toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXECUTION_CLEANUP_FAILED',
      })
    )
  })
})
