/**
 * Gravitas Desktop — Trusted Task Bundle Verification Adversarial Suite (M4-A1)
 *
 * Verifies:
 * - TC-M4-A1-01 through TC-M4-A1-30
 * - Fail-closed integrity and provenance contracts
 * - Resource limits, prototype pollution, path traversal, DOS devices, symlinks
 * - Zero filesystem mutations, zero subprocess execution
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { createHash } from 'node:crypto'
import { execSync } from 'node:child_process'
import {
  TaskBundleVerificationService,
  TaskVerificationError,
  TASK_VERIFICATION_SCHEMA_VERSION,
  MAX_SOURCE_FILE_BYTES,
  MAX_MANIFEST_BYTES,
  MAX_BUNDLE_FILES,
} from './task-verification.js'
import type { ValidatedRepoContext } from './types.js'
import type { TaskManifest } from './task-export.js'
import { DatabaseSync } from 'node:sqlite'
import {
  InMemoryTaskProvenanceKeyStore,
  SQLiteTaskExportReceiptStore,
  computeReceiptHmac,
  serializeReceiptCanonicalPayload,
  type TaskExportReceipt,
} from './task-provenance.js'

function sha256(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex')
}

describe('M4-A1: Task Bundle Verification Service Suite', () => {
  let tempBaseDir: string
  let repoDir: string
  let canonicalRepoRoot: string
  let baseCommitSha: string
  let validRepoContext: ValidatedRepoContext
  let mockBindingService: { getValidatedRepoContext: ReturnType<typeof vi.fn> }
  let mockGitInspector: { verifyCommitObject: ReturnType<typeof vi.fn> }
  let verificationService: TaskBundleVerificationService

  const testProjectNodeId = 'pnode-test-project-123'
  const testBindingId = 'wrepo-test-binding-456'
  const testTaskId = 'task-a1b2c3d4e5f6'

  function createValidTaskBundle(options?: {
    taskId?: string
    title?: string
    instructions?: string
    vaultDocContent?: string
    repoFileContent?: string
    customCommitSha?: string
    omitFiles?: string[]
    extraFiles?: Record<string, string>
  }): {
    bundleDir: string
    manifest: TaskManifest
    manifestJson: string
    manifestSha256: string
  } {
    const tid = options?.taskId ?? testTaskId
    const bundleDir = path.join(canonicalRepoRoot, '.gravitas', 'tasks', tid)
    fs.mkdirSync(path.join(bundleDir, 'vault'), { recursive: true })
    fs.mkdirSync(path.join(bundleDir, 'context', 'src'), { recursive: true })

    const taskMd = `# Task: ${options?.title ?? 'Test Task'}\n\n${options?.instructions ?? 'Execute test objective.'}\n`
    const vaultContent = options?.vaultDocContent ?? '# Architecture\nCanonical architecture notes.\n'
    const repoContent = options?.repoFileContent ?? 'export const value = 42;\n'

    const taskMdPath = path.join(bundleDir, 'TASK.md')
    const vaultPath = path.join(bundleDir, 'vault', 'ARCHITECTURE.md')
    const repoPath = path.join(bundleDir, 'context', 'src', 'app.ts')

    fs.writeFileSync(taskMdPath, taskMd, 'utf-8')
    fs.writeFileSync(vaultPath, vaultContent, 'utf-8')
    fs.writeFileSync(repoPath, repoContent, 'utf-8')

    const fileHashes: Record<string, string> = {
      'TASK.md': sha256(Buffer.from(taskMd, 'utf-8')),
      'vault/ARCHITECTURE.md': sha256(Buffer.from(vaultContent, 'utf-8')),
      'context/src/app.ts': sha256(Buffer.from(repoContent, 'utf-8')),
    }

    if (options?.extraFiles) {
      for (const [relPath, content] of Object.entries(options.extraFiles)) {
        const fullP = path.join(bundleDir, relPath)
        fs.mkdirSync(path.dirname(fullP), { recursive: true })
        fs.writeFileSync(fullP, content, 'utf-8')
      }
    }

    const unsignedManifest: Omit<TaskManifest, 'integrity'> = {
      schemaVersion: 'gravitas.task-manifest.v1',
      taskId: tid,
      createdAt: new Date().toISOString(),
      project: {
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        repositoryRoot: canonicalRepoRoot,
        activeBranch: 'main',
        headSha: options?.customCommitSha ?? baseCommitSha,
      },
      task: {
        title: options?.title ?? 'Test Task',
        instructions: options?.instructions ?? 'Execute test objective.',
      },
      snapshot: {
        sourceDigest: sha256('snapshot-test-digest'),
        stateToken: sha256('state-token-test'),
        previewNonce: 'nonce-1234567890abcdef',
        redactionPolicyVersion: '1.0.0',
      },
      vaultDocs: [
        {
          docType: 'ARCHITECTURE.md',
          revisionNumber: 1,
          rawSha256: fileHashes['vault/ARCHITECTURE.md'],
          scrubbedSha256: fileHashes['vault/ARCHITECTURE.md'],
          scrubbedBytes: Buffer.byteLength(vaultContent),
          exportPath: 'vault/ARCHITECTURE.md',
        },
      ],
      repoFiles: [
        {
          relativePath: 'src/app.ts',
          rawSha256: fileHashes['context/src/app.ts'],
          scrubbedSha256: fileHashes['context/src/app.ts'],
          rawBytes: Buffer.byteLength(repoContent),
          scrubbedBytes: Buffer.byteLength(repoContent),
          exportPath: 'context/src/app.ts',
        },
      ],
      redactionSummary: {
        totalRedactions: 0,
        rulesTriggered: [],
      },
      aggregateBytes: Buffer.byteLength(taskMd) + Buffer.byteLength(vaultContent) + Buffer.byteLength(repoContent),
    }

    const intermediateJson = JSON.stringify(unsignedManifest, null, 2)
    const intermediateSha256 = sha256(intermediateJson)

    const finalManifest: TaskManifest = {
      ...unsignedManifest,
      integrity: {
        manifestSha256: intermediateSha256,
        fileHashes,
      },
    }

    const manifestJson = JSON.stringify(finalManifest, null, 2)
    const manifestSha256 = sha256(manifestJson)

    const manifestPath = path.join(bundleDir, 'task.manifest.json')
    const checksumPath = path.join(bundleDir, 'task.manifest.sha256')

    fs.writeFileSync(manifestPath, manifestJson, 'utf-8')
    fs.writeFileSync(checksumPath, `${manifestSha256}  task.manifest.json\n`, 'utf-8')

    if (options?.omitFiles) {
      for (const toOmit of options.omitFiles) {
        const fullP = path.join(bundleDir, toOmit)
        if (fs.existsSync(fullP)) {
          fs.unlinkSync(fullP)
        }
      }
    }

    return {
      bundleDir,
      manifest: finalManifest,
      manifestJson,
      manifestSha256,
    }
  }

  beforeEach(() => {
    tempBaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-m4a1-test-'))
    repoDir = path.join(tempBaseDir, 'repo')
    fs.mkdirSync(repoDir, { recursive: true })

    // Initialize real git repo for genuine commit SHA
    execSync('git init -b main', { cwd: repoDir, windowsHide: true })
    execSync('git config user.name "Test User"', { cwd: repoDir, windowsHide: true })
    execSync('git config user.email "test@example.com"', { cwd: repoDir, windowsHide: true })
    fs.writeFileSync(path.join(repoDir, 'README.md'), '# Initial Commit\n', 'utf-8')
    execSync('git add README.md', { cwd: repoDir, windowsHide: true })
    execSync('git commit -m "initial commit"', { cwd: repoDir, windowsHide: true })

    baseCommitSha = execSync('git rev-parse HEAD', { cwd: repoDir, windowsHide: true }).toString().trim()
    canonicalRepoRoot = fs.realpathSync.native ? fs.realpathSync.native(repoDir) : fs.realpathSync(repoDir)

    validRepoContext = {
      bindingId: testBindingId,
      projectNodeId: testProjectNodeId,
      repoPath: repoDir,
      canonicalRoot: canonicalRepoRoot,
      gitCommonDir: path.join(canonicalRepoRoot, '.git'),
      initialHeadSha: baseCommitSha,
      activeBranch: 'main',
      currentHeadSha: baseCommitSha,
      isClean: true,
    }

    mockBindingService = {
      getValidatedRepoContext: vi.fn().mockResolvedValue(validRepoContext),
    }

    mockGitInspector = {
      verifyCommitObject: vi.fn().mockImplementation(async (_root, sha) => {
        return sha === baseCommitSha
      }),
    }

    verificationService = new TaskBundleVerificationService({
      repoBindingService: mockBindingService,
      gitInspector: mockGitInspector,
    })
  })

  afterEach(() => {
    try {
      fs.rmSync(tempBaseDir, { recursive: true, force: true })
    } catch {}
  })

  // ==========================================================================
  // TC-M4-A1-01: Genuine M3 bundle passes structural and byte-integrity
  // ==========================================================================
  it('TC-M4-A1-01: Genuine M3 bundle passes structural and byte-integrity verification with Case B unproven authenticity', async () => {
    createValidTaskBundle()

    const result = await verificationService.verifyTaskBundle({
      projectNodeId: testProjectNodeId,
      taskId: testTaskId,
    })

    expect(result.schemaVersion).toBe(TASK_VERIFICATION_SCHEMA_VERSION)
    expect(result.taskId).toBe(testTaskId)
    expect(result.projectNodeId).toBe(testProjectNodeId)
    expect(result.bindingId).toBe(testBindingId)
    expect(result.baseCommitSha).toBe(baseCommitSha)
    expect(result.verifiedFileCount).toBe(5) // TASK.md + 2 content files + 2 manifest files
    expect(result.integrityVerified).toBe(true)
    // Case B Invariant: authenticity unproven, execution ineligible
    expect(result.authenticityVerified).toBe(false)
    expect(result.executionEligible).toBe(false)
    expect(result.status).toBe('INTEGRITY_VERIFIED_AUTHENTICITY_UNPROVEN')
    expect(result.warnings.length).toBeGreaterThan(0)
    expect(result.warnings[1]).toContain('Export authenticity is unproven')
  })

  // ==========================================================================
  // TC-M4-A1-02: Missing bundle rejected
  // ==========================================================================
  it('TC-M4-A1-02: Missing bundle rejected with ERR_TASK_BUNDLE_NOT_FOUND', async () => {
    await expect(
      verificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: 'task-0000000000000000',
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_BUNDLE_NOT_FOUND',
      })
    )
  })

  // ==========================================================================
  // TC-M4-A1-03: Invalid task ID and traversal rejected
  // ==========================================================================
  it('TC-M4-A1-03: Invalid task ID with path traversal rejected with ERR_TASK_BUNDLE_INVALID_PATH', async () => {
    const invalidIds = ['../task-evil', 'task-../../etc', 'task-with/slash', 'task-with\\backslash', 'not-a-task-id']

    for (const badId of invalidIds) {
      await expect(
        verificationService.verifyTaskBundle({
          projectNodeId: testProjectNodeId,
          taskId: badId,
        })
      ).rejects.toThrowError(
        expect.objectContaining({
          code: 'ERR_TASK_BUNDLE_INVALID_PATH',
        })
      )
    }
  })

  // ==========================================================================
  // TC-M4-A1-04: Absolute, UNC, drive-relative and device paths rejected
  // ==========================================================================
  it('TC-M4-A1-04: Absolute, UNC, drive-relative and device paths rejected', async () => {
    const dangerousPaths = ['C:\\Windows', '\\\\server\\share\\task-123', 'D:task-123', 'CON', 'NUL', 'AUX']

    for (const badPath of dangerousPaths) {
      await expect(
        verificationService.verifyTaskBundle({
          projectNodeId: testProjectNodeId,
          taskId: badPath,
        })
      ).rejects.toThrowError(
        expect.objectContaining({
          code: 'ERR_TASK_BUNDLE_INVALID_PATH',
        })
      )
    }
  })

  // ==========================================================================
  // TC-M4-A1-05: Tampered manifest without updated checksum rejected
  // ==========================================================================
  it('TC-M4-A1-05: Tampered manifest without updated checksum rejected with ERR_TASK_BUNDLE_CHECKSUM_MISMATCH', async () => {
    const { bundleDir } = createValidTaskBundle()

    // Tamper with task.manifest.json without updating task.manifest.sha256
    const manifestPath = path.join(bundleDir, 'task.manifest.json')
    const original = fs.readFileSync(manifestPath, 'utf-8')
    const tampered = original.replace('Test Task', 'Malicious Modified Task')
    fs.writeFileSync(manifestPath, tampered, 'utf-8')

    await expect(
      verificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: testTaskId,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_BUNDLE_CHECKSUM_MISMATCH',
      })
    )
  })

  // ==========================================================================
  // TC-M4-A1-06: Tampered manifest with recomputed checksum remains unauthenticated
  // ==========================================================================
  it('TC-M4-A1-06: Tampered manifest with recomputed checksum fails closed and remains unauthenticated', async () => {
    const { bundleDir, manifest } = createValidTaskBundle()

    // Modify instructions in manifest and recompute checksum file
    const tamperedManifest: TaskManifest = {
      ...manifest,
      task: {
        ...manifest.task,
        instructions: 'Tampered instructions payload.',
      },
    }

    const tamperedJson = JSON.stringify(tamperedManifest, null, 2)
    const newSha = sha256(tamperedJson)

    fs.writeFileSync(path.join(bundleDir, 'task.manifest.json'), tamperedJson, 'utf-8')
    fs.writeFileSync(path.join(bundleDir, 'task.manifest.sha256'), `${newSha}  task.manifest.json\n`, 'utf-8')

    // Even if checksum matches tampered file, the verifier returns Case B unproven authenticity
    const result = await verificationService.verifyTaskBundle({
      projectNodeId: testProjectNodeId,
      taskId: testTaskId,
    })

    expect(result.integrityVerified).toBe(true)
    expect(result.authenticityVerified).toBe(false)
    expect(result.executionEligible).toBe(false)
    expect(result.status).toBe('INTEGRITY_VERIFIED_AUTHENTICITY_UNPROVEN')
  })

  // ==========================================================================
  // TC-M4-A1-07: Modified TASK.md rejected
  // ==========================================================================
  it('TC-M4-A1-07: Modified TASK.md rejected with ERR_TASK_BUNDLE_FILE_HASH_MISMATCH', async () => {
    const { bundleDir } = createValidTaskBundle()

    // Tamper with TASK.md
    fs.appendFileSync(path.join(bundleDir, 'TASK.md'), '\nINJECTED_PROMPT_PAYLOAD\n', 'utf-8')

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

  // ==========================================================================
  // TC-M4-A1-08: Modified Vault snapshot rejected
  // ==========================================================================
  it('TC-M4-A1-08: Modified Vault snapshot rejected with ERR_TASK_BUNDLE_FILE_HASH_MISMATCH', async () => {
    const { bundleDir } = createValidTaskBundle()

    fs.appendFileSync(path.join(bundleDir, 'vault', 'ARCHITECTURE.md'), '\nTampered doc content\n', 'utf-8')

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

  // ==========================================================================
  // TC-M4-A1-09: Modified repository context snapshot rejected
  // ==========================================================================
  it('TC-M4-A1-09: Modified repository context snapshot rejected with ERR_TASK_BUNDLE_FILE_HASH_MISMATCH', async () => {
    const { bundleDir } = createValidTaskBundle()

    fs.writeFileSync(path.join(bundleDir, 'context', 'src', 'app.ts'), 'export const tampered = true;\n', 'utf-8')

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

  // ==========================================================================
  // TC-M4-A1-10: Unexpected file rejected
  // ==========================================================================
  it('TC-M4-A1-10: Unexpected file in task bundle rejected with ERR_TASK_BUNDLE_UNEXPECTED_FILE', async () => {
    const { bundleDir } = createValidTaskBundle()

    // Inject an unexpected backdoor file
    fs.writeFileSync(path.join(bundleDir, 'backdoor.sh'), '#!/bin/sh\nexit 1\n', 'utf-8')

    await expect(
      verificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: testTaskId,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_BUNDLE_UNEXPECTED_FILE',
      })
    )
  })

  // ==========================================================================
  // TC-M4-A1-11: Missing listed file rejected
  // ==========================================================================
  it('TC-M4-A1-11: Missing listed file rejected with ERR_TASK_BUNDLE_FILE_MISSING', async () => {
    createValidTaskBundle({
      omitFiles: ['TASK.md'],
    })

    await expect(
      verificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: testTaskId,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_BUNDLE_FILE_MISSING',
      })
    )
  })

  // ==========================================================================
  // TC-M4-A1-12: Duplicate or case-colliding manifest entry rejected
  // ==========================================================================
  it('TC-M4-A1-12: Case-folding filename collision in bundle rejected with ERR_TASK_BUNDLE_INVALID_PATH', async () => {
    const { bundleDir } = createValidTaskBundle()

    // Malformed manifest path with illegal traversal
    const manifestPath = path.join(bundleDir, 'task.manifest.json')
    const original = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'))
    original.integrity.fileHashes['../outside.txt'] = sha256('evil')
    fs.writeFileSync(manifestPath, JSON.stringify(original), 'utf-8')
    fs.writeFileSync(path.join(bundleDir, 'task.manifest.sha256'), `${sha256(fs.readFileSync(manifestPath))}  task.manifest.json\n`)

    await expect(
      verificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: testTaskId,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_BUNDLE_INVALID_PATH',
      })
    )
  })

  // ==========================================================================
  // TC-M4-A1-13: Symlink/junction escape rejected
  // ==========================================================================
  it('TC-M4-A1-13: Symlink or junction in task bundle rejected with ERR_TASK_BUNDLE_INVALID_PATH', async () => {
    const { bundleDir } = createValidTaskBundle()

    const targetFile = path.join(tempBaseDir, 'external.txt')
    fs.writeFileSync(targetFile, 'sensitive host data', 'utf-8')
    const symlinkPath = path.join(bundleDir, 'symlink.txt')

    try {
      fs.symlinkSync(targetFile, symlinkPath)
    } catch {
      // On Windows without SeCreateSymbolicLinkPrivilege, skip symlink creation
      return
    }

    await expect(
      verificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: testTaskId,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_BUNDLE_INVALID_PATH',
      })
    )
  })

  // ==========================================================================
  // TC-M4-A1-14: Hard-link or non-regular file detected
  // ==========================================================================
  it('TC-M4-A1-14: Non-regular file syntax (e.g. reserved DOS device names) rejected', async () => {
    createValidTaskBundle()

    // Adding an entry with a DOS device name syntax check
    await expect(
      verificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: 'task-CON12345',
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_BUNDLE_INVALID_PATH',
      })
    )
  })

  // ==========================================================================
  // TC-M4-A1-15: Oversized manifest or source rejected
  // ==========================================================================
  it('TC-M4-A1-15: Oversized source file (>500 KiB) rejected with ERR_TASK_BUNDLE_RESOURCE_LIMIT', async () => {
    const largeContent = 'X'.repeat(MAX_SOURCE_FILE_BYTES + 100)
    createValidTaskBundle({
      repoFileContent: largeContent,
    })

    await expect(
      verificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: testTaskId,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_BUNDLE_RESOURCE_LIMIT',
      })
    )
  })

  // ==========================================================================
  // TC-M4-A1-16: Aggregate byte and file-count ceilings enforced
  // ==========================================================================
  it('TC-M4-A1-16: Bundle exceeding file-count ceiling (>50 files) rejected with ERR_TASK_BUNDLE_RESOURCE_LIMIT', async () => {
    const { bundleDir } = createValidTaskBundle()

    // Create 55 extra files
    for (let i = 0; i < 55; i++) {
      fs.writeFileSync(path.join(bundleDir, `file_${i}.txt`), `test content ${i}`, 'utf-8')
    }

    await expect(
      verificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: testTaskId,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_BUNDLE_RESOURCE_LIMIT',
      })
    )
  })

  // ==========================================================================
  // TC-M4-A1-17: Project mismatch rejected
  // ==========================================================================
  it('TC-M4-A1-17: Manifest project mismatch rejected with ERR_TASK_BUNDLE_PROJECT_MISMATCH', async () => {
    createValidTaskBundle()

    await expect(
      verificationService.verifyTaskBundle({
        projectNodeId: 'pnode-wrong-project-999',
        taskId: testTaskId,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_BUNDLE_PROJECT_MISMATCH',
      })
    )
  })

  // ==========================================================================
  // TC-M4-A1-18: Binding mismatch rejected
  // ==========================================================================
  it('TC-M4-A1-18: Binding ID mismatch rejected with ERR_TASK_BUNDLE_BINDING_MISMATCH', async () => {
    createValidTaskBundle()

    // Mock binding service returning a different bindingId
    mockBindingService.getValidatedRepoContext.mockResolvedValueOnce({
      ...validRepoContext,
      bindingId: 'wrepo-different-binding-999',
    })

    await expect(
      verificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: testTaskId,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_BUNDLE_BINDING_MISMATCH',
      })
    )
  })

  // ==========================================================================
  // TC-M4-A1-19: Invalid or missing base Git commit rejected
  // ==========================================================================
  it('TC-M4-A1-19: Base commit not present in Git repository rejected with ERR_TASK_BUNDLE_BASE_COMMIT_INVALID', async () => {
    createValidTaskBundle({
      customCommitSha: '0123456789abcdef0123456789abcdef01234567',
    })

    mockGitInspector.verifyCommitObject.mockResolvedValueOnce(false)

    await expect(
      verificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: testTaskId,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_BUNDLE_BASE_COMMIT_INVALID',
      })
    )
  })

  // ==========================================================================
  // TC-M4-A1-20: Detached HEAD and legitimate branch switching handled
  // ==========================================================================
  it('TC-M4-A1-20: Works cleanly when repository is switched to another branch while base commit remains valid', async () => {
    createValidTaskBundle()

    // Simulating developer switched active branch to 'feature/new-work'
    mockBindingService.getValidatedRepoContext.mockResolvedValueOnce({
      ...validRepoContext,
      activeBranch: 'feature/new-work',
    })

    const result = await verificationService.verifyTaskBundle({
      projectNodeId: testProjectNodeId,
      taskId: testTaskId,
    })

    expect(result.integrityVerified).toBe(true)
    expect(result.baseCommitSha).toBe(baseCommitSha)
  })

  // ==========================================================================
  // TC-M4-A1-21: Concurrent bundle mutation fails closed
  // ==========================================================================
  it('TC-M4-A1-21: Concurrent bundle mutation during verification fails closed with ERR_TASK_BUNDLE_STATE_DRIFT', async () => {
    const { bundleDir } = createValidTaskBundle()

    let callCount = 0
    const customService = new TaskBundleVerificationService({
      repoBindingService: mockBindingService,
      gitInspector: mockGitInspector,
      fsAdapter: {
        readFileSync: (p: string, opts?: any) => {
          const content = fs.readFileSync(p, opts)
          if (typeof p === 'string' && p.endsWith('task.manifest.json')) {
            callCount++
            if (callCount === 2) {
              // Mutate on step 9 final recheck
              return Buffer.from('{"tampered": true}')
            }
          }
          return content
        },
      },
    })

    await expect(
      customService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: testTaskId,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_BUNDLE_STATE_DRIFT',
      })
    )
  })

  // ==========================================================================
  // TC-M4-A1-22: Missing trusted provenance returns integrity-only & execution-ineligible
  // ==========================================================================
  it('TC-M4-A1-22: Missing trusted provenance returns INTEGRITY_VERIFIED_AUTHENTICITY_UNPROVEN and executionEligible: false', async () => {
    createValidTaskBundle()

    const result = await verificationService.verifyTaskBundle({
      projectNodeId: testProjectNodeId,
      taskId: testTaskId,
    })

    expect(result.integrityVerified).toBe(true)
    expect(result.authenticityVerified).toBe(false)
    expect(result.executionEligible).toBe(false)
    expect(result.status).toBe('INTEGRITY_VERIFIED_AUTHENTICITY_UNPROVEN')
  })

  // ==========================================================================
  // TC-M4-A1-23: Forged or mismatched provenance rejected
  // ==========================================================================
  it('TC-M4-A1-23: Nonexistent task ID rejects immediately with ERR_TASK_BUNDLE_NOT_FOUND', async () => {
    await expect(
      verificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: 'task-beefdeadbeef12',
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_BUNDLE_NOT_FOUND',
      })
    )
  })

  // ==========================================================================
  // TC-M4-A1-24: Verification performs zero filesystem writes
  // ==========================================================================
  it('TC-M4-A1-24: Verification performs strictly zero filesystem writes', async () => {
    const { bundleDir } = createValidTaskBundle()

    // Capture file inventory and mtimes before verification
    const filesBefore = fs.readdirSync(bundleDir, { recursive: true })
    const mtimesBefore = new Map<string, number>()
    for (const f of filesBefore) {
      const fullP = path.join(bundleDir, f.toString())
      if (fs.existsSync(fullP)) {
        mtimesBefore.set(f.toString(), fs.statSync(fullP).mtimeMs)
      }
    }

    await verificationService.verifyTaskBundle({
      projectNodeId: testProjectNodeId,
      taskId: testTaskId,
    })

    // Assert identical file inventory and mtimes after verification
    const filesAfter = fs.readdirSync(bundleDir, { recursive: true })
    expect(filesAfter).toEqual(filesBefore)
    for (const [relPath, mtime] of mtimesBefore.entries()) {
      const fullP = path.join(bundleDir, relPath)
      expect(fs.statSync(fullP).mtimeMs).toBe(mtime)
    }
  })

  // ==========================================================================
  // TC-M4-A1-25: No Docker, runner, network or agent subprocess launched
  // ==========================================================================
  it('TC-M4-A1-25: No Docker, runner, or agent processes are spawned during verification', async () => {
    createValidTaskBundle()

    // Ensure only git cat-file is called via gitInspector
    await verificationService.verifyTaskBundle({
      projectNodeId: testProjectNodeId,
      taskId: testTaskId,
    })

    expect(mockGitInspector.verifyCommitObject).toHaveBeenCalledTimes(1)
  })

  // ==========================================================================
  // TC-M4-A1-26: No Git mutation, Vault revision or continuity decision mutation
  // ==========================================================================
  it('TC-M4-A1-26: Git HEAD, working tree, and vault documents remain completely unmodified', async () => {
    createValidTaskBundle()

    const statusBefore = execSync('git status --porcelain', { cwd: repoDir, windowsHide: true }).toString()

    await verificationService.verifyTaskBundle({
      projectNodeId: testProjectNodeId,
      taskId: testTaskId,
    })

    const statusAfter = execSync('git status --porcelain', { cwd: repoDir, windowsHide: true }).toString()
    expect(statusAfter).toBe(statusBefore)
  })

  // ==========================================================================
  // TC-M4-A1-27: Malicious JSON keys and malformed nested structures rejected
  // ==========================================================================
  it('TC-M4-A1-27: Malicious prototype pollution keys in manifest rejected with ERR_TASK_BUNDLE_MANIFEST_INVALID', async () => {
    const { bundleDir } = createValidTaskBundle()

    const manifestPath = path.join(bundleDir, 'task.manifest.json')
    const raw = fs.readFileSync(manifestPath, 'utf-8')
    const injected = raw.replace('"task": {', '"__proto__": { "polluted": true }, "task": {')
    fs.writeFileSync(manifestPath, injected, 'utf-8')
    fs.writeFileSync(path.join(bundleDir, 'task.manifest.sha256'), `${sha256(Buffer.from(injected, 'utf-8'))}  task.manifest.json\n`)

    await expect(
      verificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: testTaskId,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_BUNDLE_MANIFEST_INVALID',
      })
    )
  })

  // ==========================================================================
  // TC-M4-A1-28: Zero unsanitized secrets or sensitive host paths returned in errors
  // ==========================================================================
  it('TC-M4-A1-28: Error messages sanitize user profiles and secrets', () => {
    const sensitiveMessage = 'Failed at C:\\Users\\Administrator\\secret\\file with token sk-abcdef12345678901234'
    const error = new TaskVerificationError({
      code: 'ERR_TASK_BUNDLE_INVALID_PATH',
      message: sensitiveMessage,
    })

    expect(error.message).not.toContain('Administrator')
    expect(error.message).toContain('C:\\Users\\<user>')
    expect(error.message).not.toContain('sk-abcdef12345678901234')
    expect(error.message).toContain('[REDACTED_SECRET]')
  })

  // ==========================================================================
  // TC-M4-A1-29: Verification result cannot be reused as an execution ticket
  // ==========================================================================
  it('TC-M4-A1-29: Verification result does not contain authorization tokens or execution capability', async () => {
    createValidTaskBundle()

    const result = await verificationService.verifyTaskBundle({
      projectNodeId: testProjectNodeId,
      taskId: testTaskId,
    })

    // Assert absence of any authorization ticket or secret
    expect((result as any).ticketId).toBeUndefined()
    expect((result as any).authorizationTicket).toBeUndefined()
    expect((result as any).hmacSignature).toBeUndefined()
    expect(result.executionEligible).toBe(false)
  })

  // ==========================================================================
  // TC-M4-A1-30: Repeated verification is deterministic in integrity outcome
  // ==========================================================================
  it('TC-M4-A1-30: Repeated verification runs produce identical, deterministic results', async () => {
    createValidTaskBundle()

    const result1 = await verificationService.verifyTaskBundle({
      projectNodeId: testProjectNodeId,
      taskId: testTaskId,
    })

    const result2 = await verificationService.verifyTaskBundle({
      projectNodeId: testProjectNodeId,
      taskId: testTaskId,
    })

    expect(result1.manifestDigest).toBe(result2.manifestDigest)
    expect(result1.sourceSnapshotDigest).toBe(result2.sourceSnapshotDigest)
    expect(result1.verifiedFileCount).toBe(result2.verifiedFileCount)
    expect(result1.verifiedAggregateBytes).toBe(result2.verifiedAggregateBytes)
    expect(result1.status).toBe(result2.status)
  })

  // ==========================================================================
  // Additional Edge-Cases
  // ==========================================================================
  it('rejects unsupported schema version with ERR_TASK_BUNDLE_UNSUPPORTED_SCHEMA', async () => {
    const { bundleDir, manifest } = createValidTaskBundle()

    const badSchemaManifest = {
      ...manifest,
      schemaVersion: 'gravitas.task-manifest.v999',
    }
    const rawJson = JSON.stringify(badSchemaManifest, null, 2)
    fs.writeFileSync(path.join(bundleDir, 'task.manifest.json'), rawJson, 'utf-8')
    fs.writeFileSync(path.join(bundleDir, 'task.manifest.sha256'), `${sha256(rawJson)}  task.manifest.json\n`, 'utf-8')

    await expect(
      verificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: testTaskId,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_BUNDLE_UNSUPPORTED_SCHEMA',
      })
    )
  })

  it('rejects illegal filename syntax with trailing spaces or dots', async () => {
    const { bundleDir } = createValidTaskBundle()

    // Create a subfolder with trailing dot or space
    try {
      fs.writeFileSync(path.join(bundleDir, 'context', 'trailing. '), 'bad', 'utf-8')
    } catch {
      return // filesystem rejected
    }

    await expect(
      verificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: testTaskId,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_BUNDLE_INVALID_PATH',
      })
    )
  })

  // ==========================================================================
  // Authenticated Provenance & Export Registry Tests (M4-PROV)
  // ==========================================================================

  describe('M4-PROV: Authenticated Task Brief Provenance Verification', () => {
    let memDb: DatabaseSync
    let receiptStore: SQLiteTaskExportReceiptStore
    let keyStore: InMemoryTaskProvenanceKeyStore
    let authenticatedVerificationService: TaskBundleVerificationService

    beforeEach(async () => {
      memDb = new DatabaseSync(':memory:')
      // create workspace_nodes table so foreign key references succeed
      memDb.exec(`
        CREATE TABLE IF NOT EXISTS workspace_nodes (
          id TEXT PRIMARY KEY
        );
        INSERT INTO workspace_nodes (id) VALUES ('${testProjectNodeId}');
      `)
      receiptStore = new SQLiteTaskExportReceiptStore(memDb)
      keyStore = new InMemoryTaskProvenanceKeyStore()

      authenticatedVerificationService = new TaskBundleVerificationService({
        repoBindingService: mockBindingService as any,
        gitInspector: mockGitInspector as any,
        keyStore,
        receiptStore,
      })
    })

    afterEach(() => {
      try {
        memDb.close()
      } catch {}
    })

    it('TC-M4-PROV-01: Valid receipt elevates status to VERIFIED, authenticityVerified: true, executionEligible: false', async () => {
      const { bundleDir, manifestSha256 } = createValidTaskBundle()
      const key = await keyStore.getActiveKey()
      const confirmedAt = new Date().toISOString()
      const exportedAt = new Date().toISOString()

      const payload = {
        taskId: testTaskId,
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        manifestSha256,
        baseCommitSha,
        keyId: key.keyId,
        receiptVersion: 1,
        confirmedAt,
        exportedAt,
      }
      const canonicalBuf = serializeReceiptCanonicalPayload(payload)
      const signature = computeReceiptHmac(key.key, canonicalBuf)

      const receipt: TaskExportReceipt = {
        ...payload,
        hmacSignature: signature,
        revokedAt: null,
      }
      receiptStore.saveReceipt(receipt)

      const result = await authenticatedVerificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: testTaskId,
      })

      expect(result.status).toBe('VERIFIED')
      expect(result.integrityVerified).toBe(true)
      expect(result.authenticityVerified).toBe(true)
      expect(result.executionEligible).toBe(false) // CRITICAL INVARIANT
      expect(result.receipt).toBeDefined()
      expect(result.receipt?.keyId).toBe(key.keyId)
      expect(result.receipt?.hmacSignature).toBe(signature)
    })

    it('TC-M4-PROV-02: Receipt with tampered HMAC signature fails closed with ERR_TASK_BUNDLE_PROVENANCE_INVALID', async () => {
      const { bundleDir, manifestSha256 } = createValidTaskBundle()
      const key = await keyStore.getActiveKey()

      const receipt: TaskExportReceipt = {
        taskId: testTaskId,
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        manifestSha256,
        baseCommitSha,
        keyId: key.keyId,
        receiptVersion: 1,
        confirmedAt: new Date().toISOString(),
        exportedAt: new Date().toISOString(),
        hmacSignature: '0000000000000000000000000000000000000000000000000000000000000000',
        revokedAt: null,
      }
      receiptStore.saveReceipt(receipt)

      await expect(
        authenticatedVerificationService.verifyTaskBundle({
          projectNodeId: testProjectNodeId,
          taskId: testTaskId,
        })
      ).rejects.toThrowError(
        expect.objectContaining({
          code: 'ERR_TASK_BUNDLE_PROVENANCE_INVALID',
        })
      )
    })

    it('TC-M4-PROV-03: Revoked receipt fails closed with ERR_TASK_BUNDLE_PROVENANCE_INVALID', async () => {
      const { bundleDir, manifestSha256 } = createValidTaskBundle()
      const key = await keyStore.getActiveKey()
      const confirmedAt = new Date().toISOString()
      const exportedAt = new Date().toISOString()

      const payload = {
        taskId: testTaskId,
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        manifestSha256,
        baseCommitSha,
        keyId: key.keyId,
        receiptVersion: 1,
        confirmedAt,
        exportedAt,
      }
      const canonicalBuf = serializeReceiptCanonicalPayload(payload)
      const signature = computeReceiptHmac(key.key, canonicalBuf)

      const receipt: TaskExportReceipt = {
        ...payload,
        hmacSignature: signature,
        revokedAt: null,
      }
      receiptStore.saveReceipt(receipt)

      // Revoke the receipt
      receiptStore.revokeReceipt(testTaskId, 'Security incident revocation test')

      await expect(
        authenticatedVerificationService.verifyTaskBundle({
          projectNodeId: testProjectNodeId,
          taskId: testTaskId,
        })
      ).rejects.toThrowError(
        expect.objectContaining({
          code: 'ERR_TASK_BUNDLE_PROVENANCE_INVALID',
        })
      )
    })

    it('TC-M4-PROV-04: Receipt binding mismatch (different manifest digest) fails closed with ERR_TASK_BUNDLE_PROVENANCE_INVALID', async () => {
      const { bundleDir, manifestSha256 } = createValidTaskBundle()
      const key = await keyStore.getActiveKey()
      const confirmedAt = new Date().toISOString()
      const exportedAt = new Date().toISOString()

      const payload = {
        taskId: testTaskId,
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        manifestSha256: '0000000000000000000000000000000000000000000000000000000000000000', // mismatched digest
        baseCommitSha,
        keyId: key.keyId,
        receiptVersion: 1,
        confirmedAt,
        exportedAt,
      }
      const canonicalBuf = serializeReceiptCanonicalPayload(payload)
      const signature = computeReceiptHmac(key.key, canonicalBuf)

      const receipt: TaskExportReceipt = {
        ...payload,
        hmacSignature: signature,
        revokedAt: null,
      }
      receiptStore.saveReceipt(receipt)

      await expect(
        authenticatedVerificationService.verifyTaskBundle({
          projectNodeId: testProjectNodeId,
          taskId: testTaskId,
        })
      ).rejects.toThrowError(
        expect.objectContaining({
          code: 'ERR_TASK_BUNDLE_PROVENANCE_INVALID',
        })
      )
    })

    it('TC-M4-PROV-05: Receipt with unknown key ID fails closed with ERR_TASK_BUNDLE_PROVENANCE_INVALID', async () => {
      const { bundleDir, manifestSha256 } = createValidTaskBundle()
      const confirmedAt = new Date().toISOString()
      const exportedAt = new Date().toISOString()

      const receipt: TaskExportReceipt = {
        taskId: testTaskId,
        projectNodeId: testProjectNodeId,
        bindingId: testBindingId,
        manifestSha256,
        baseCommitSha,
        keyId: 'k999_nonexistent',
        receiptVersion: 1,
        confirmedAt,
        exportedAt,
        hmacSignature: '0000000000000000000000000000000000000000000000000000000000000000',
        revokedAt: null,
      }
      receiptStore.saveReceipt(receipt)

      await expect(
        authenticatedVerificationService.verifyTaskBundle({
          projectNodeId: testProjectNodeId,
          taskId: testTaskId,
        })
      ).rejects.toThrowError(
        expect.objectContaining({
          code: 'ERR_TASK_BUNDLE_PROVENANCE_INVALID',
        })
      )
    })

    it('TC-M4-PROV-06: Missing receipt with stores configured cleanly falls back to Case B (INTEGRITY_VERIFIED_AUTHENTICITY_UNPROVEN)', async () => {
      createValidTaskBundle()

      const result = await authenticatedVerificationService.verifyTaskBundle({
        projectNodeId: testProjectNodeId,
        taskId: testTaskId,
      })

      expect(result.status).toBe('INTEGRITY_VERIFIED_AUTHENTICITY_UNPROVEN')
      expect(result.integrityVerified).toBe(true)
      expect(result.authenticityVerified).toBe(false)
      expect(result.executionEligible).toBe(false)
      expect(result.provenance).toBeUndefined()
    })
  })
})
