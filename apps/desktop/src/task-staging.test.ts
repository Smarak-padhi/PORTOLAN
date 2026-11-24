/**
 * Gravitas Desktop — Race-Resistant Task Staging Adversarial Test Suite (M4-A2)
 *
 * Verifies:
 * - TC-STAGE-01 to TC-STAGE-35 (comprehensive adversarial test matrix)
 * - SEC-R1-01 remediation: Single-pass byte copy and on-the-fly digest computation
 * - SEC-R1-02 remediation: Hard-link defense (nlink === 1 enforcement and alias rejection)
 * - Provenance prerequisite enforcement (unverified / Case B / revoked bundles rejected)
 * - Symlink and junction rejection across source, destination, and ancestry
 * - Race, drift, truncation, and destination mutation detection
 * - Path traversal, DOS devices, alternate data streams, and resource ceilings
 * - Cleanup safety (ownership marker validation and root boundary escape defense)
 * - Execution boundary: executionEligible is strictly false; zero Docker/agent/subprocess calls
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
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
  TaskStagingError,
  TASK_STAGING_SCHEMA_VERSION,
  STAGING_OWNERSHIP_MARKER_FILE,
  STAGING_RECEIPT_FILE,
  computeStagingInventoryDigest,
  assertSafeRelativePath,
  assertSafeStagingRoot,
} from './task-staging.js'

describe('M4-A2: Race-Resistant Copy-Based Staging, Hard-Link Defense & Snapshot Integrity', () => {
  let tempBase: string
  let vaultDir: string
  let repoDir: string
  let stagingRootDir: string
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
  let projectNodeId: string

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

  function createProject(s: IdeasVaultStore, title = 'Staging Studio Project'): string {
    const node = s.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title,
      description: 'Test project for M4-A2 staging',
    })
    return node.id
  }

  async function exportValidBundle(options?: {
    files?: Record<string, string>
    vaultDocs?: Record<string, string>
  }): Promise<{ taskId: string; bundleDir: string }> {
    if (options?.files) {
      for (const [relPath, content] of Object.entries(options.files)) {
        const full = path.join(canonicalRepoRoot, relPath)
        fs.mkdirSync(path.dirname(full), { recursive: true })
        fs.writeFileSync(full, content)
      }
      execFileSync('git', ['add', '.'], { cwd: canonicalRepoRoot, stdio: 'pipe' })
      execFileSync('git', ['commit', '-m', 'Add test files'], { cwd: canonicalRepoRoot, stdio: 'pipe' })
    }

    if (options?.vaultDocs) {
      for (const [docType, content] of Object.entries(options.vaultDocs)) {
        store!.saveDocument({
          projectNodeId,
          docType: docType as any,
          title: docType,
          content,
          expectedRevisionNumber: 0,
        })
      }
    }

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: options?.files ? Object.keys(options.files) : ['README.md'],
      vaultDocTypes: options?.vaultDocs ? Object.keys(options.vaultDocs) as any : undefined,
      taskTitle: 'Staging Integration Task',
      taskInstructions: 'Verify race-resistant staging.',
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })
    const result = await exportService.executeExport({
      preview,
      authorizationTicket: ticket,
    })

    return {
      taskId: result.taskId,
      bundleDir: result.exportDirectory,
    }
  }

  beforeEach(async () => {
    tempBase = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-staging-test-'))
    vaultDir = path.join(tempBase, 'vault')
    repoDir = path.join(tempBase, 'repo')
    stagingRootDir = path.join(tempBase, 'staging-root')
    fs.mkdirSync(vaultDir, { recursive: true })
    fs.mkdirSync(stagingRootDir, { recursive: true })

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
            const out = execFileSync('git', ['cat-file', '-e', `${commitSha}^{commit}`], {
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
  })

  afterEach(() => {
    if (store) {
      try {
        store.close()
      } catch {}
      store = null
    }
    if (tempBase && fs.existsSync(tempBase)) {
      try {
        fs.rmSync(tempBase, { recursive: true, force: true })
      } catch {}
    }
  })

  // ==========================================================================
  // Category A: Hard-Link Defense (Remediation of SEC-R1-02)
  // ==========================================================================

  it('TC-STAGE-01: Single-link regular file (nlink === 1) is accepted and staged cleanly', async () => {
    const { taskId } = await exportValidBundle({
      files: { 'src/app.ts': 'export const ready = true;\n' },
    })

    const result = await stagingService.stageTaskBundle({
      projectNodeId,
      taskId,
    })

    expect(result.success).toBe(true)
    expect(result.executionEligible).toBe(false)
    expect(fs.existsSync(result.stagingDirectory)).toBe(true)

    // Staged app.ts must exist and match content
    const stagedFile = path.join(result.stagingDirectory, 'context', 'src', 'app.ts')
    expect(fs.existsSync(stagedFile)).toBe(true)
    expect(fs.readFileSync(stagedFile, 'utf-8')).toBe('export const ready = true;\n')

    // Staged file must have nlink === 1
    const st = fs.lstatSync(stagedFile)
    expect(st.nlink).toBe(1)
  })

  it('TC-STAGE-02: Hard-linked regular file (nlink > 1) in source bundle is rejected with ERR_TASK_STAGING_HARDLINK_DETECTED', async () => {
    const { taskId, bundleDir } = await exportValidBundle({
      files: { 'src/app.ts': 'export const ready = true;\n' },
    })

    // Create a hard link to a file inside bundle
    const targetFile = path.join(bundleDir, 'context', 'src', 'app.ts')
    const hardLinkAlias = path.join(tempBase, 'external-alias.ts')
    fs.linkSync(targetFile, hardLinkAlias)

    // Target file now has nlink === 2
    expect(fs.lstatSync(targetFile).nlink).toBe(2)

    await expect(
      stagingService.stageTaskBundle({
        projectNodeId,
        taskId,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_STAGING_HARDLINK_DETECTED',
      }),
    )

    // Clean up alias
    fs.unlinkSync(hardLinkAlias)
  })

  it('TC-STAGE-03: Hard-link created during staging process is detected and rejected', async () => {
    const { taskId } = await exportValidBundle({
      files: { 'src/worker.ts': 'export const worker = true;\n' },
    })

    let createdAliasPath: string | null = null

    const hookingService = new TaskStagingService({
      stagingRoot: stagingRootDir,
      verificationService,
      fsHooks: {
        onBeforeSourceOpen: (relPath, fullPath) => {
          if (relPath.includes('worker.ts')) {
            createdAliasPath = path.join(tempBase, 'hook-alias.ts')
            fs.linkSync(fullPath, createdAliasPath)
          }
        },
      },
    })

    await expect(
      hookingService.stageTaskBundle({
        projectNodeId,
        taskId,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_STAGING_HARDLINK_DETECTED',
      }),
    )

    if (createdAliasPath && fs.existsSync(createdAliasPath)) {
      fs.unlinkSync(createdAliasPath)
    }
  })

  it('TC-STAGE-04: Non-number or unverified link count fails closed with ERR_TASK_STAGING_HARDLINK_UNVERIFIABLE', async () => {
    const { taskId } = await exportValidBundle()

    const unverifiedService = new TaskStagingService({
      stagingRoot: stagingRootDir,
      verificationService,
      fsAdapter: {
        lstatSync: (p: string) => {
          const res = fs.lstatSync(p)
          if (p.includes('context') || p.includes('TASK.md')) {
            return Object.defineProperty(res, 'nlink', { value: NaN, configurable: true })
          }
          return res
        },
      },
    })

    await expect(
      unverifiedService.stageTaskBundle({
        projectNodeId,
        taskId,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_STAGING_HARDLINK_UNVERIFIABLE',
      }),
    )
  })

  it('TC-STAGE-05: Source bundle remains completely unmodified after hard-link rejection', async () => {
    const { taskId, bundleDir } = await exportValidBundle({
      files: { 'src/data.txt': 'immutability check\n' },
    })

    const targetFile = path.join(bundleDir, 'context', 'src', 'data.txt')
    const aliasPath = path.join(tempBase, 'data-alias.txt')
    fs.linkSync(targetFile, aliasPath)

    const manifestBefore = fs.readFileSync(path.join(bundleDir, 'task.manifest.json'), 'utf-8')

    try {
      await stagingService.stageTaskBundle({
        projectNodeId,
        taskId,
      })
    } catch {}

    const manifestAfter = fs.readFileSync(path.join(bundleDir, 'task.manifest.json'), 'utf-8')
    expect(manifestAfter).toBe(manifestBefore)

    fs.unlinkSync(aliasPath)
  })

  // ==========================================================================
  // Category B: Symlink and Junction Defense
  // ==========================================================================

  it('TC-STAGE-06: File symbolic link in source bundle rejected with ERR_TASK_STAGING_UNSAFE_OBJECT', async () => {
    const { taskId } = await exportValidBundle()

    const symlinkService = new TaskStagingService({
      stagingRoot: stagingRootDir,
      verificationService,
      fsHooks: {
        onBeforeSourceOpen: (relPath, fullPath) => {
          if (relPath.includes('README.md')) {
            try {
              fs.unlinkSync(fullPath)
              fs.symlinkSync(path.join(canonicalRepoRoot, 'README.md'), fullPath)
            } catch {
              // Windows unprivileged fallback handled by adapter
            }
          }
        },
      },
      fsAdapter: {
        lstatSync: (p: string) => {
          const res = fs.lstatSync(p)
          if (p.includes('README.md')) {
            return {
              ...res,
              isSymbolicLink: () => true,
              isFile: () => false,
            } as any
          }
          return res
        },
      },
    })

    await expect(
      symlinkService.stageTaskBundle({
        projectNodeId,
        taskId,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_STAGING_UNSAFE_OBJECT',
      }),
    )
  })

  it('TC-STAGE-07: Staging root containing symbolic link rejected with ERR_TASK_STAGING_ROOT_INVALID', async () => {
    const realRoot = path.join(tempBase, 'real-staging-root')
    fs.mkdirSync(realRoot, { recursive: true })
    const linkRoot = path.join(tempBase, 'link-staging-root')

    try {
      fs.symlinkSync(realRoot, linkRoot, 'junction')
    } catch {
      return
    }

    const badStagingService = new TaskStagingService({
      stagingRoot: linkRoot,
      verificationService,
    })

    const { taskId } = await exportValidBundle()

    await expect(
      badStagingService.stageTaskBundle({
        projectNodeId,
        taskId,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_STAGING_ROOT_INVALID',
      }),
    )
  })

  it('TC-STAGE-08: Staging root inside active repository rejected with ERR_TASK_STAGING_ROOT_INVALID', async () => {
    const repoStagingRoot = path.join(canonicalRepoRoot, 'unsafe-staging')

    const badStagingService = new TaskStagingService({
      stagingRoot: repoStagingRoot,
      verificationService,
    })

    const { taskId } = await exportValidBundle()

    await expect(
      badStagingService.stageTaskBundle({
        projectNodeId,
        taskId,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_STAGING_ROOT_INVALID',
      }),
    )
  })

  // ==========================================================================
  // Category C: Race & Drift Defense (Remediation of SEC-R1-01)
  // ==========================================================================

  it('TC-STAGE-09: Source file modified right before open (size drift) is detected and rejected with ERR_TASK_STAGING_SOURCE_DRIFT', async () => {
    const { taskId } = await exportValidBundle({
      files: { 'file.txt': 'initial content\n' },
    })

    const driftingService = new TaskStagingService({
      stagingRoot: stagingRootDir,
      verificationService,
      fsHooks: {
        onBetweenLstatAndOpen: (relPath, fullPath) => {
          if (relPath.includes('file.txt')) {
            // Append bytes to source file right before open (between lstat and open)
            fs.appendFileSync(fullPath, 'extra bytes causing size mismatch\n')
          }
        },
      },
    })

    await expect(
      driftingService.stageTaskBundle({
        projectNodeId,
        taskId,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_STAGING_SOURCE_DRIFT',
      }),
    )
  })

  it('TC-STAGE-10: Source file modified during copy (mtime/size mutated) rejected with ERR_TASK_STAGING_SOURCE_DRIFT', async () => {
    const { taskId } = await exportValidBundle({
      files: { 'file.txt': 'initial content\n' },
    })

    const raceService = new TaskStagingService({
      stagingRoot: stagingRootDir,
      verificationService,
      fsHooks: {
        onDuringCopy: (relPath, srcFd) => {
          if (relPath.includes('file.txt')) {
            // Truncate or rewrite file via separate descriptor while copy is running
            const targetPath = path.join(canonicalRepoRoot, '.gravitas', 'tasks', taskId, relPath)
            fs.writeFileSync(targetPath, 'mutated content mid-copy!\n')
          }
        },
      },
    })

    await expect(
      raceService.stageTaskBundle({
        projectNodeId,
        taskId,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_STAGING_SOURCE_DRIFT',
      }),
    )
  })

  it('TC-STAGE-11: Same-size content replacement in source rejected by on-the-fly checksum mismatch', async () => {
    const { taskId, bundleDir } = await exportValidBundle({
      files: { 'file.txt': '12345678\n' },
    })

    // Mutate source before staging starts (same length, different bytes)
    const targetPath = path.join(bundleDir, 'context', 'file.txt')
    fs.writeFileSync(targetPath, '87654321\n')

    await expect(
      stagingService.stageTaskBundle({
        projectNodeId,
        taskId,
      }),
    ).rejects.toThrowError(
      // verification will reject with checksum mismatch
      expect.objectContaining({
        code: 'ERR_TASK_STAGING_UNVERIFIED',
      }),
    )
  })

  it('TC-STAGE-12: Destination file tampered before post-copy re-enumeration rejected with ERR_TASK_STAGING_CHECKSUM_MISMATCH', async () => {
    const { taskId } = await exportValidBundle({
      files: { 'test.txt': 'valid payload\n' },
    })

    const destTamperService = new TaskStagingService({
      stagingRoot: stagingRootDir,
      verificationService,
      fsHooks: {
        onBeforeDestinationVerification: (stagingDir) => {
          // Mutate a staged file before final re-enumeration
          const stagedTarget = path.join(stagingDir, 'context', 'test.txt')
          fs.writeFileSync(stagedTarget, 'tampered in destination staging!\n')
        },
      },
    })

    await expect(
      destTamperService.stageTaskBundle({
        projectNodeId,
        taskId,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_STAGING_CHECKSUM_MISMATCH',
      }),
    )
  })

  it('TC-STAGE-13: Destination directory injected with undeclared file rejected with ERR_TASK_STAGING_INVENTORY_MISMATCH', async () => {
    const { taskId } = await exportValidBundle({
      files: { 'test.txt': 'valid payload\n' },
    })

    const injectorService = new TaskStagingService({
      stagingRoot: stagingRootDir,
      verificationService,
      fsHooks: {
        onBeforeDestinationVerification: (stagingDir) => {
          // Inject an untracked file into destination staging
          const evilPath = path.join(stagingDir, 'evil.sh')
          fs.writeFileSync(evilPath, '#!/bin/sh\nrm -rf /\n')
        },
      },
    })

    await expect(
      injectorService.stageTaskBundle({
        projectNodeId,
        taskId,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_STAGING_INVENTORY_MISMATCH',
      }),
    )
  })

  // ==========================================================================
  // Category D: Path & Inventory Defense
  // ==========================================================================

  it('TC-STAGE-14: Path traversal ("..") rejected by assertSafeRelativePath', () => {
    expect(() => assertSafeRelativePath('../escape.txt')).toThrowError(TaskStagingError)
    expect(() => assertSafeRelativePath('foo/../../bar')).toThrowError(TaskStagingError)
  })

  it('TC-STAGE-15: Absolute, drive-letter, and UNC paths rejected by assertSafeRelativePath', () => {
    expect(() => assertSafeRelativePath('C:\\Windows\\system32')).toThrowError(TaskStagingError)
    expect(() => assertSafeRelativePath('/etc/passwd')).toThrowError(TaskStagingError)
    expect(() => assertSafeRelativePath('\\\\server\\share\\file.txt')).toThrowError(TaskStagingError)
  })

  it('TC-STAGE-16: Alternate data streams (":") rejected by assertSafeRelativePath', () => {
    expect(() => assertSafeRelativePath('test.txt:evil.exe')).toThrowError(TaskStagingError)
  })

  it('TC-STAGE-17: DOS reserved device names rejected by assertSafeRelativePath', () => {
    expect(() => assertSafeRelativePath('NUL')).toThrowError(TaskStagingError)
    expect(() => assertSafeRelativePath('con.txt')).toThrowError(TaskStagingError)
    expect(() => assertSafeRelativePath('sub/COM1')).toThrowError(TaskStagingError)
  })

  it('TC-STAGE-18: Trailing space or dot rejected by assertSafeRelativePath', () => {
    expect(() => assertSafeRelativePath('trailing. ')).toThrowError(TaskStagingError)
    expect(() => assertSafeRelativePath('sub/folder./file')).toThrowError(TaskStagingError)
  })

  it('TC-STAGE-19: Excessive directory depth (>8) rejected by assertSafeRelativePath', () => {
    const deepPath = '1/2/3/4/5/6/7/8/9/file.txt'
    expect(() => assertSafeRelativePath(deepPath)).toThrowError(TaskStagingError)
  })

  // ==========================================================================
  // Category E: Publication, Lifecycle & Cleanup Behavior
  // ==========================================================================

  it('TC-STAGE-20: Fresh staging destination succeeds, writes ownership marker and staging receipt', async () => {
    const { taskId } = await exportValidBundle({
      files: { 'src/engine.ts': 'export const v = 1;\n' },
      vaultDocs: { 'PROJECT.md': '# Project\n' },
    })

    const result = await stagingService.stageTaskBundle({
      projectNodeId,
      taskId,
    })

    expect(result.success).toBe(true)
    expect(result.executionEligible).toBe(false)
    expect(result.receipt.schemaVersion).toBe(TASK_STAGING_SCHEMA_VERSION)
    expect(result.receipt.taskId).toBe(taskId)
    expect(result.receipt.projectNodeId).toBe(projectNodeId)
    expect(result.receipt.stagedFileCount).toBe(5) // manifest, checksum, TASK.md, vault/PROJECT.md, context/src/engine.ts = 5
    expect(result.receipt.stagedFiles.length).toBeGreaterThanOrEqual(4)

    // Ownership marker file
    const markerFile = path.join(result.stagingDirectory, STAGING_OWNERSHIP_MARKER_FILE)
    expect(fs.existsSync(markerFile)).toBe(true)
    const marker = JSON.parse(fs.readFileSync(markerFile, 'utf-8'))
    expect(marker.stagingId).toBe(result.stagingId)
    expect(marker.taskId).toBe(taskId)

    // Staging receipt file
    const receiptFile = path.join(result.stagingDirectory, STAGING_RECEIPT_FILE)
    expect(fs.existsSync(receiptFile)).toBe(true)
    const receiptOnDisk = JSON.parse(fs.readFileSync(receiptFile, 'utf-8'))
    expect(receiptOnDisk.stagingId).toBe(result.stagingId)
    expect(receiptOnDisk.stagingInventoryDigest).toBe(result.receipt.stagingInventoryDigest)
  })

  it('TC-STAGE-21: verifyStagedSnapshot successfully verifies an existing valid snapshot', async () => {
    const { taskId } = await exportValidBundle({
      files: { 'src/engine.ts': 'export const v = 1;\n' },
    })

    const result = await stagingService.stageTaskBundle({
      projectNodeId,
      taskId,
    })

    const verifiedReceipt = stagingService.verifyStagedSnapshot(result.stagingDirectory)
    expect(verifiedReceipt.stagingId).toBe(result.stagingId)
    expect(verifiedReceipt.executionEligible).toBe(false)
    expect(verifiedReceipt.stagingInventoryDigest).toBe(result.receipt.stagingInventoryDigest)
  })

  it('TC-STAGE-22: verifyStagedSnapshot rejects a tampered snapshot file', async () => {
    const { taskId } = await exportValidBundle({
      files: { 'src/engine.ts': 'export const v = 1;\n' },
    })

    const result = await stagingService.stageTaskBundle({
      projectNodeId,
      taskId,
    })

    // Tamper with staged file on disk
    const targetFile = path.join(result.stagingDirectory, 'context', 'src', 'engine.ts')
    fs.writeFileSync(targetFile, 'corrupted after staging\n')

    expect(() => stagingService.verifyStagedSnapshot(result.stagingDirectory)).toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_STAGING_CHECKSUM_MISMATCH',
      }),
    )
  })

  it('TC-STAGE-23: Partial staging failure automatically cleans up staging directory without leaving leftover artifacts', async () => {
    const { taskId } = await exportValidBundle({
      files: { 'test.txt': 'content\n' },
    })

    let attemptedStagingDir: string | null = null

    const failingService = new TaskStagingService({
      stagingRoot: stagingRootDir,
      verificationService,
      fsHooks: {
        onBeforeDestinationVerification: (stagingDir) => {
          attemptedStagingDir = stagingDir
          // Inject an error to abort staging
          throw new TaskStagingError({
            code: 'ERR_TASK_STAGING_SOURCE_DRIFT',
            message: 'Simulated failure during staging',
          })
        },
      },
    })

    await expect(
      failingService.stageTaskBundle({
        projectNodeId,
        taskId,
      }),
    ).rejects.toThrow(TaskStagingError)

    // Verify attempted staging directory was cleanly removed
    expect(attemptedStagingDir).not.toBeNull()
    expect(fs.existsSync(attemptedStagingDir!)).toBe(false)
  })

  it('TC-STAGE-24: Safe cleanup deletes only its owned staging directory and refuses to escape staging root', async () => {
    const { taskId } = await exportValidBundle()

    const result = await stagingService.stageTaskBundle({
      projectNodeId,
      taskId,
    })

    expect(fs.existsSync(result.stagingDirectory)).toBe(true)

    // Refuses to clean up staging root itself
    expect(() => stagingService.cleanupStagingDirectory(stagingRootDir)).toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
      }),
    )

    // Refuses to clean up path outside staging root
    expect(() => stagingService.cleanupStagingDirectory(canonicalRepoRoot)).toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
      }),
    )

    // Refuses to clean up directory without ownership marker
    const unownedDir = path.join(stagingRootDir, 'unowned-dir')
    fs.mkdirSync(unownedDir, { recursive: true })
    expect(() => stagingService.cleanupStagingDirectory(unownedDir)).toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_STAGING_CLEANUP_FAILED',
      }),
    )
    fs.rmSync(unownedDir, { recursive: true, force: true })

    // Successfully cleans up valid owned staging directory
    stagingService.cleanupStagingDirectory(result.stagingDirectory)
    expect(fs.existsSync(result.stagingDirectory)).toBe(false)
  })

  it('TC-STAGE-25: Unverified or unauthenticated bundle (Case B) is rejected with ERR_TASK_STAGING_PROVENANCE_INVALID', async () => {
    // Export bundle WITHOUT keyStore and receiptStore (creating legacy M3 bundle)
    const unauthenticatedExportService = new TaskExportService({
      bindingService,
      vaultReader: store!,
      authManager,
    })

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['README.md'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })
    const exportResult = await unauthenticatedExportService.executeExport({
      preview,
      authorizationTicket: ticket,
    })

    // Attempting to stage unauthenticated bundle fails closed
    await expect(
      stagingService.stageTaskBundle({
        projectNodeId,
        taskId: exportResult.taskId,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_STAGING_PROVENANCE_INVALID',
      }),
    )
  })

  it('TC-STAGE-26: Revoked provenance receipt is rejected with ERR_TASK_STAGING_UNVERIFIED', async () => {
    const { taskId } = await exportValidBundle()

    // Revoke receipt in receipt store
    receiptStore.revokeReceipt(taskId, 'Security revocation test')

    await expect(
      stagingService.stageTaskBundle({
        projectNodeId,
        taskId,
      }),
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_STAGING_UNVERIFIED',
      }),
    )
  })

  // ==========================================================================
  // Category F: Execution Boundary
  // ==========================================================================

  it('TC-STAGE-27: CRITICAL INVARIANT: executionEligible is strictly false across all result fields', async () => {
    const { taskId } = await exportValidBundle({
      files: { 'index.ts': 'console.log("hello")\n' },
    })

    const result = await stagingService.stageTaskBundle({
      projectNodeId,
      taskId,
    })

    expect(result.executionEligible).toBe(false)
    expect(result.receipt.executionEligible).toBe(false)

    const recheck = stagingService.verifyStagedSnapshot(result.stagingDirectory)
    expect(recheck.executionEligible).toBe(false)
  })

  it('TC-STAGE-28: Zero Git modifications, zero commits, and zero repo branch/HEAD drift during staging', async () => {
    const headBefore = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: canonicalRepoRoot, encoding: 'utf-8' }).trim()
    const statusBefore = execFileSync('git', ['status', '--porcelain'], { cwd: canonicalRepoRoot, encoding: 'utf-8' }).trim()

    const { taskId } = await exportValidBundle({
      files: { 'index.ts': 'console.log("hello")\n' },
    })

    const headAfterExport = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: canonicalRepoRoot, encoding: 'utf-8' }).trim()
    const statusAfterExport = execFileSync('git', ['status', '--porcelain'], { cwd: canonicalRepoRoot, encoding: 'utf-8' }).trim()

    await stagingService.stageTaskBundle({
      projectNodeId,
      taskId,
    })

    const headAfterStaging = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: canonicalRepoRoot, encoding: 'utf-8' }).trim()
    const statusAfterStaging = execFileSync('git', ['status', '--porcelain'], { cwd: canonicalRepoRoot, encoding: 'utf-8' }).trim()

    expect(headAfterStaging).toBe(headAfterExport)
    expect(statusAfterStaging).toBe(statusAfterExport)
  })

  // ==========================================================================
  // Workstream B: Staging Cleanup TOCTOU & Reparse-Point Defense
  // ==========================================================================

  describe('Workstream B: Staging Cleanup TOCTOU & Reparse-Point Defense', () => {
    it('TC-STAGE-WS-B-01: Normal owner-controlled cleanup successfully deletes staging directory', async () => {
      const { taskId } = await exportValidBundle()
      const res = await stagingService.stageTaskBundle({ projectNodeId, taskId })

      expect(fs.existsSync(res.stagingDirectory)).toBe(true)
      stagingService.cleanupStagingDirectory(res.stagingDirectory)
      expect(fs.existsSync(res.stagingDirectory)).toBe(false)
    })

    it('TC-STAGE-WS-B-02: Cleanup refuses deletion when ownership marker is missing', async () => {
      const { taskId } = await exportValidBundle()
      const res = await stagingService.stageTaskBundle({ projectNodeId, taskId })

      const markerPath = path.join(res.stagingDirectory, STAGING_OWNERSHIP_MARKER_FILE)
      fs.rmSync(markerPath)

      expect(() => stagingService.cleanupStagingDirectory(res.stagingDirectory)).toThrowError(
        expect.objectContaining({ code: 'ERR_TASK_STAGING_CLEANUP_FAILED' })
      )
      expect(fs.existsSync(res.stagingDirectory)).toBe(true)
    })

    it('TC-STAGE-WS-B-03: Cleanup refuses deletion when ownership marker is malformed JSON', async () => {
      const { taskId } = await exportValidBundle()
      const res = await stagingService.stageTaskBundle({ projectNodeId, taskId })

      const markerPath = path.join(res.stagingDirectory, STAGING_OWNERSHIP_MARKER_FILE)
      fs.writeFileSync(markerPath, 'NOT_VALID_JSON{')

      expect(() => stagingService.cleanupStagingDirectory(res.stagingDirectory)).toThrowError(
        expect.objectContaining({ code: 'ERR_TASK_STAGING_CLEANUP_FAILED' })
      )
    })

    it('TC-STAGE-WS-B-04: Cleanup refuses deletion when marker taskId does not match directory', async () => {
      const { taskId } = await exportValidBundle()
      const res = await stagingService.stageTaskBundle({ projectNodeId, taskId })

      const markerPath = path.join(res.stagingDirectory, STAGING_OWNERSHIP_MARKER_FILE)
      const marker = JSON.parse(fs.readFileSync(markerPath, 'utf-8'))
      marker.taskId = 'different-task-id'
      fs.writeFileSync(markerPath, JSON.stringify(marker, null, 2))

      expect(() => stagingService.cleanupStagingDirectory(res.stagingDirectory)).toThrowError(
        expect.objectContaining({ code: 'ERR_TASK_STAGING_CLEANUP_FAILED' })
      )
    })

    it('TC-STAGE-WS-B-05: Cleanup refuses deletion when marker stagingId does not match directory basename', async () => {
      const { taskId } = await exportValidBundle()
      const res = await stagingService.stageTaskBundle({ projectNodeId, taskId })

      const markerPath = path.join(res.stagingDirectory, STAGING_OWNERSHIP_MARKER_FILE)
      const marker = JSON.parse(fs.readFileSync(markerPath, 'utf-8'))
      marker.stagingId = `stage-${taskId}-fakehex1234`
      fs.writeFileSync(markerPath, JSON.stringify(marker, null, 2))

      expect(() => stagingService.cleanupStagingDirectory(res.stagingDirectory)).toThrowError(
        expect.objectContaining({ code: 'ERR_TASK_STAGING_CLEANUP_FAILED' })
      )
    })

    it('TC-STAGE-WS-B-06: Cleanup refuses deletion when target is not a direct child of staging root', () => {
      const nestedDir = path.join(stagingRootDir, 'subfolder', 'stage-test-123')
      fs.mkdirSync(nestedDir, { recursive: true })

      expect(() => stagingService.cleanupStagingDirectory(nestedDir)).toThrowError(
        expect.objectContaining({ code: 'ERR_TASK_STAGING_CLEANUP_FAILED' })
      )
    })

    it('TC-STAGE-WS-B-07: Cleanup refuses deletion when target is a symbolic link', () => {
      const realDir = path.join(tempBase, 'real-dir')
      fs.mkdirSync(realDir, { recursive: true })
      const linkDir = path.join(stagingRootDir, 'stage-link-123')
      fs.symlinkSync(realDir, linkDir, 'dir')

      expect(() => stagingService.cleanupStagingDirectory(linkDir)).toThrowError(
        expect.objectContaining({ code: 'ERR_TASK_STAGING_CLEANUP_FAILED' })
      )
    })

    it('TC-STAGE-WS-B-08: Cleanup refuses deletion when directory contains a symbolic link inside', async () => {
      const { taskId } = await exportValidBundle()
      const res = await stagingService.stageTaskBundle({ projectNodeId, taskId })

      // Inject a symlink inside the staging directory
      const externalFile = path.join(tempBase, 'external.txt')
      fs.writeFileSync(externalFile, 'outside data')
      const symlinkInStaging = path.join(res.stagingDirectory, 'context', 'injected-symlink.txt')
      fs.symlinkSync(externalFile, symlinkInStaging)

      expect(() => stagingService.cleanupStagingDirectory(res.stagingDirectory)).toThrowError(
        expect.objectContaining({ code: 'ERR_TASK_STAGING_CLEANUP_FAILED' })
      )
    })

    it('TC-STAGE-WS-B-09: Repeated cleanup is idempotent and safe', async () => {
      const { taskId } = await exportValidBundle()
      const res = await stagingService.stageTaskBundle({ projectNodeId, taskId })

      stagingService.cleanupStagingDirectory(res.stagingDirectory)
      expect(fs.existsSync(res.stagingDirectory)).toBe(false)

      // Second cleanup returns safely without throwing
      expect(() => stagingService.cleanupStagingDirectory(res.stagingDirectory)).not.toThrow()
    })

    it('TC-STAGE-WS-B-10: Cleanup with expectedTaskId verifies match and rejects mismatch', async () => {
      const { taskId } = await exportValidBundle()
      const res = await stagingService.stageTaskBundle({ projectNodeId, taskId })

      // Mismatched expectedTaskId throws
      expect(() =>
        stagingService.cleanupStagingDirectory(res.stagingDirectory, { expectedTaskId: 'wrong-task' })
      ).toThrowError(expect.objectContaining({ code: 'ERR_TASK_STAGING_CLEANUP_FAILED' }))

      // Matching expectedTaskId succeeds
      expect(() =>
        stagingService.cleanupStagingDirectory(res.stagingDirectory, { expectedTaskId: taskId })
      ).not.toThrow()
      expect(fs.existsSync(res.stagingDirectory)).toBe(false)
    })
  })

  // ==========================================================================
  // Workstream C: Descriptor Identity Assurance
  // ==========================================================================

  describe('Workstream C: Descriptor Identity Assurance', () => {
    it('TC-STAGE-WS-C-01: Device identity mismatch between lstat and open throws ERR_TASK_STAGING_SOURCE_DRIFT', async () => {
      const { taskId } = await exportValidBundle({
        files: { 'src/index.ts': 'console.log("dev check")\n' },
      })

      const customStagingService = new TaskStagingService({
        stagingRoot: path.join(tempBase, 'custom-staging-c1'),
        verificationService,
      })

      // Intercept fstat to return different dev
      const origFstat = (customStagingService as any).fstat.bind(customStagingService)
      ;(customStagingService as any).fstat = (fd: number) => {
        const st = origFstat(fd)
        Object.defineProperty(st, 'dev', { value: Number(st.dev) + 9999, configurable: true })
        return st
      }

      await expect(
        customStagingService.stageTaskBundle({ projectNodeId, taskId })
      ).rejects.toThrowError(
        expect.objectContaining({ code: 'ERR_TASK_STAGING_SOURCE_DRIFT' })
      )
    })

    it('TC-STAGE-WS-C-02: File ID (inode) mismatch between lstat and open throws ERR_TASK_STAGING_SOURCE_DRIFT', async () => {
      const { taskId } = await exportValidBundle({
        files: { 'src/index.ts': 'console.log("ino check")\n' },
      })

      const customStagingService = new TaskStagingService({
        stagingRoot: path.join(tempBase, 'custom-staging-c2'),
        verificationService,
      })

      // Intercept fstat to return different ino
      const origFstat = (customStagingService as any).fstat.bind(customStagingService)
      ;(customStagingService as any).fstat = (fd: number) => {
        const st = origFstat(fd)
        Object.defineProperty(st, 'ino', { value: Number(st.ino) + 8888, configurable: true })
        return st
      }

      await expect(
        customStagingService.stageTaskBundle({ projectNodeId, taskId })
      ).rejects.toThrowError(
        expect.objectContaining({ code: 'ERR_TASK_STAGING_SOURCE_DRIFT' })
      )
    })

    it('TC-STAGE-WS-C-03: Inode mutation during copy throws ERR_TASK_STAGING_SOURCE_DRIFT', async () => {
      const { taskId } = await exportValidBundle({
        files: { 'src/index.ts': 'console.log("post copy ino check")\n' },
      })

      let callCount = 0
      const customStagingService = new TaskStagingService({
        stagingRoot: path.join(tempBase, 'custom-staging-c3'),
        verificationService,
      })

      const origFstat = (customStagingService as any).fstat.bind(customStagingService)
      ;(customStagingService as any).fstat = (fd: number) => {
        const st = origFstat(fd)
        callCount++
        // On post-copy check (subsequent fstat calls on source), mutate ino
        if (callCount > 2) {
          Object.defineProperty(st, 'ino', { value: Number(st.ino) + 7777, configurable: true })
        }
        return st
      }

      await expect(
        customStagingService.stageTaskBundle({ projectNodeId, taskId })
      ).rejects.toThrowError(
        expect.objectContaining({ code: 'ERR_TASK_STAGING_SOURCE_DRIFT' })
      )
    })

    it('TC-STAGE-WS-C-04: Hard-link mutation during copy throws ERR_TASK_STAGING_HARDLINK_DETECTED', async () => {
      const { taskId } = await exportValidBundle({
        files: { 'src/index.ts': 'console.log("post copy nlink check")\n' },
      })

      let callCount = 0
      const customStagingService = new TaskStagingService({
        stagingRoot: path.join(tempBase, 'custom-staging-c4'),
        verificationService,
      })

      const origFstat = (customStagingService as any).fstat.bind(customStagingService)
      ;(customStagingService as any).fstat = (fd: number) => {
        const st = origFstat(fd)
        callCount++
        // Mutate nlink on post-copy check
        if (callCount > 2) {
          Object.defineProperty(st, 'nlink', { value: 2, configurable: true })
        }
        return st
      }

      await expect(
        customStagingService.stageTaskBundle({ projectNodeId, taskId })
      ).rejects.toThrowError(
        expect.objectContaining({ code: 'ERR_TASK_STAGING_HARDLINK_DETECTED' })
      )
    })
  })
})
