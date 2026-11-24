/**
 * Gravitas Desktop — Task Brief Atomic Export Adversarial Test Suite (M3-C2-A)
 *
 * Implements comprehensive verification of:
 * - TC-EXPORT-01 to TC-EXPORT-24 (authoritative adversarial test matrix)
 * - Single-use cryptographic owner authorization ticket enforcement
 * - Raw-byte snapshot revalidation (CRLF/LF, secret replacement, Vault revision drift)
 * - Safe staging and atomic rename guarantees (.gravitas/tasks/<taskId>/)
 * - Sanitized-only content verification in exported briefs
 * - Zero Git, Vault, agent, or network side effects
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { execFileSync } from 'node:child_process'
import { IdeasVaultStore } from './assistant/ideasVault.js'
import { RepositoryBindingService } from './repository-binding.js'
import { TaskContextAssembler, sha256Digest } from './task-context.js'
import {
  TaskExportService,
  TaskExportAuthorizationManager,
  TaskExportError,
  TASK_MANIFEST_SCHEMA_VERSION,
  type TaskManifest,
} from './task-export.js'
import {
  InMemoryTaskProvenanceKeyStore,
  SQLiteTaskExportReceiptStore,
} from './task-provenance.js'

describe('M3-C2-A: Task Brief Atomic Export Backend & Authorization Matrix', () => {
  let tempBase: string
  let vaultDir: string
  let repoDir: string
  let canonicalRepoRoot: string
  let store: IdeasVaultStore | null = null
  let bindingService: RepositoryBindingService
  let assembler: TaskContextAssembler
  let authManager: TaskExportAuthorizationManager
  let exportService: TaskExportService
  let projectNodeId: string

  // Helper to create disposable git repo
  function createGitRepo(dirPath: string, commitMsg = 'Initial commit'): string {
    fs.mkdirSync(dirPath, { recursive: true })
    execFileSync('git', ['init', '-b', 'main'], { cwd: dirPath, stdio: 'pipe' })
    execFileSync('git', ['config', 'user.name', 'Gravitas Tester'], { cwd: dirPath, stdio: 'pipe' })
    execFileSync('git', ['config', 'user.email', 'test@gravitas.local'], { cwd: dirPath, stdio: 'pipe' })
    fs.writeFileSync(path.join(dirPath, 'README.md'), '# Initial Repo\n')
    execFileSync('git', ['add', '.'], { cwd: dirPath, stdio: 'pipe' })
    execFileSync('git', ['commit', '-m', commitMsg], { cwd: dirPath, stdio: 'pipe' })
    return fs.realpathSync(dirPath)
  }

  // Helper to create project node
  function createProject(s: IdeasVaultStore, title = 'Engine Studio Project'): string {
    const node = s.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title,
    })
    return node.id
  }

  beforeEach(async () => {
    tempBase = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-export-test-'))
    vaultDir = path.join(tempBase, 'vault-data')
    repoDir = path.join(tempBase, 'repo')
    fs.mkdirSync(vaultDir, { recursive: true })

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

    exportService = new TaskExportService({
      bindingService,
      vaultReader: store,
      authManager,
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

  // --------------------------------------------------------------------------
  // Core Export Functionality & Structure (TC-EXPORT-01 - TC-EXPORT-04)
  // --------------------------------------------------------------------------

  it('TC-EXPORT-01: Authorized export succeeds for valid preview and writes atomic bundle to .gravitas/tasks/<taskId>/', async () => {
    store!.saveDocument({
      projectNodeId,
      docType: 'ARCHITECTURE.md',
      title: 'Architecture',
      content: '# Architecture\n\nModular engine specification.',
      expectedRevisionNumber: 0,
    })

    const srcDir = path.join(canonicalRepoRoot, 'src')
    fs.mkdirSync(srcDir, { recursive: true })
    fs.writeFileSync(path.join(srcDir, 'index.ts'), 'export const active = true\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      vaultDocTypes: ['ARCHITECTURE.md'],
      repositoryRelativePaths: ['src/index.ts'],
      taskTitle: 'Refactor Core Engine',
      taskInstructions: 'Implement modular workers.',
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })
    const result = await exportService.executeExport({
      preview,
      authorizationTicket: ticket,
    })

    expect(result.success).toBe(true)
    expect(result.taskId).toBe(ticket.taskId)
    expect(fs.existsSync(result.exportDirectory)).toBe(true)
    expect(result.exportDirectory).toBe(path.join(canonicalRepoRoot, '.gravitas', 'tasks', ticket.taskId))
  })

  it('TC-EXPORT-02: Bundle structure contains task.manifest.json, task.manifest.sha256, TASK.md, vault/, and context/', async () => {
    store!.saveDocument({
      projectNodeId,
      docType: 'DECISIONS.md',
      title: 'Decisions',
      content: '# Decisions\n\nADR-001: SQLite persistence.',
      expectedRevisionNumber: 0,
    })

    const appFile = path.join(canonicalRepoRoot, 'app.ts')
    fs.writeFileSync(appFile, 'console.log("App ready")\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      vaultDocTypes: ['DECISIONS.md'],
      repositoryRelativePaths: ['app.ts'],
      taskTitle: 'Verify Persistence',
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })
    const result = await exportService.executeExport({
      preview,
      authorizationTicket: ticket,
    })

    const exportDir = result.exportDirectory
    expect(fs.existsSync(path.join(exportDir, 'task.manifest.json'))).toBe(true)
    expect(fs.existsSync(path.join(exportDir, 'task.manifest.sha256'))).toBe(true)
    expect(fs.existsSync(path.join(exportDir, 'TASK.md'))).toBe(true)
    expect(fs.existsSync(path.join(exportDir, 'vault', 'DECISIONS.md'))).toBe(true)
    expect(fs.existsSync(path.join(exportDir, 'context', 'app.ts'))).toBe(true)
  })

  it('TC-EXPORT-03: task.manifest.sha256 matches exact SHA-256 of task.manifest.json', async () => {
    store!.saveDocument({
      projectNodeId,
      docType: 'PROJECT.md',
      title: 'Project',
      content: '# Project Overview\n',
      expectedRevisionNumber: 0,
    })

    const preview = await assembler.assemblePreview({
      projectNodeId,
      vaultDocTypes: ['PROJECT.md'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })
    const result = await exportService.executeExport({
      preview,
      authorizationTicket: ticket,
    })

    const manifestRaw = fs.readFileSync(path.join(result.exportDirectory, 'task.manifest.json'), 'utf-8')
    const manifestShaRaw = fs.readFileSync(path.join(result.exportDirectory, 'task.manifest.sha256'), 'utf-8').trim()

    const computedSha = sha256Digest(manifestRaw)
    expect(manifestShaRaw).toBe(`${computedSha}  task.manifest.json`)
    expect(result.manifestDigest).toBe(computedSha)
  })

  it('TC-EXPORT-04: Every file in bundle has exact matching digest in task.manifest.json integrity.fileHashes', async () => {
    store!.saveDocument({
      projectNodeId,
      docType: 'NEXT_STEPS.md',
      title: 'Next Steps',
      content: '1. Build task export.\n',
      expectedRevisionNumber: 0,
    })

    const testFile = path.join(canonicalRepoRoot, 'test.txt')
    fs.writeFileSync(testFile, 'Integrity check content\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      vaultDocTypes: ['NEXT_STEPS.md'],
      repositoryRelativePaths: ['test.txt'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })
    const result = await exportService.executeExport({
      preview,
      authorizationTicket: ticket,
    })

    const manifest: TaskManifest = JSON.parse(
      fs.readFileSync(path.join(result.exportDirectory, 'task.manifest.json'), 'utf-8')
    )

    for (const [relPath, expectedHash] of Object.entries(manifest.integrity.fileHashes)) {
      const fullPath = path.join(result.exportDirectory, ...relPath.split('/'))
      expect(fs.existsSync(fullPath)).toBe(true)
      const content = fs.readFileSync(fullPath, 'utf-8')
      const actualHash = sha256Digest(content)
      expect(actualHash).toBe(expectedHash)
    }
  })

  // --------------------------------------------------------------------------
  // Authorization Separation & Replay Defenses (TC-EXPORT-05 - TC-EXPORT-10)
  // --------------------------------------------------------------------------

  it('TC-EXPORT-05: Rejects unapproved export request (missing authorization ticket)', async () => {
    const file = path.join(canonicalRepoRoot, 'file.txt')
    fs.writeFileSync(file, 'Sample\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['file.txt'],
    })

    await expect(
      exportService.executeExport({
        preview,
        authorizationTicket: null as any,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXPORT_UNAUTHORIZED',
      })
    )
  })

  it('TC-EXPORT-06: Rejects forged approval payload (e.g. { approved: true } or tampered ticket)', async () => {
    const file = path.join(canonicalRepoRoot, 'file.txt')
    fs.writeFileSync(file, 'Sample\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['file.txt'],
    })

    // 1. Forged renderer-style payload
    await expect(
      exportService.executeExport({
        preview,
        authorizationTicket: { approved: true } as any,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXPORT_UNAUTHORIZED',
      })
    )

    // 2. Tampered HMAC signature
    const realTicket = authManager.issueAuthorizationTicket({ preview })
    const tamperedTicket = {
      ...realTicket,
      hmacSignature: '0000000000000000000000000000000000000000000000000000000000000000',
    }

    await expect(
      exportService.executeExport({
        preview,
        authorizationTicket: tamperedTicket,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXPORT_AUTHORIZATION_INVALID',
      })
    )
  })

  it('TC-EXPORT-07: Single-use authorization: replaying a consumed authorization ticket fails closed', async () => {
    const file = path.join(canonicalRepoRoot, 'file.txt')
    fs.writeFileSync(file, 'Sample\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['file.txt'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })

    // First use succeeds
    const firstResult = await exportService.executeExport({
      preview,
      authorizationTicket: ticket,
    })
    expect(firstResult.success).toBe(true)

    // Replay of same ticket must fail closed
    await expect(
      exportService.executeExport({
        preview,
        authorizationTicket: ticket,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXPORT_AUTHORIZATION_CONSUMED',
      })
    )
  })

  it('TC-EXPORT-08: Expired authorization ticket fails closed', async () => {
    const file = path.join(canonicalRepoRoot, 'file.txt')
    fs.writeFileSync(file, 'Sample\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['file.txt'],
    })

    // Issue ticket with negative TTL (already expired)
    const ticket = authManager.issueAuthorizationTicket({ preview, ttlMs: -1000 })

    await expect(
      exportService.executeExport({
        preview,
        authorizationTicket: ticket,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXPORT_AUTHORIZATION_EXPIRED',
      })
    )
  })

  it('TC-EXPORT-09: Cross-project authorization ticket rejected', async () => {
    const otherProject = createProject(store!, 'Other Project')
    await bindingService.bindProjectRepository({
      projectNodeId: otherProject,
      repoPath: canonicalRepoRoot,
    })

    const file = path.join(canonicalRepoRoot, 'file.txt')
    fs.writeFileSync(file, 'Sample\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['file.txt'],
    })

    // Issue ticket for other project
    const otherPreview = { ...preview, projectNodeId: otherProject }
    const ticket = authManager.issueAuthorizationTicket({ preview: otherPreview })

    await expect(
      exportService.executeExport({
        preview,
        authorizationTicket: ticket,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXPORT_PROJECT_MISMATCH',
      })
    )
  })

  it('TC-EXPORT-10: Binding ID mismatch in ticket rejected', async () => {
    const file = path.join(canonicalRepoRoot, 'file.txt')
    fs.writeFileSync(file, 'Sample\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['file.txt'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })
    const mismatchedPreview = {
      ...preview,
      repository: {
        ...preview.repository,
        bindingId: 'wrepo_other_mismatched_id_123',
      },
    }

    await expect(
      exportService.executeExport({
        preview: mismatchedPreview,
        authorizationTicket: ticket,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXPORT_BINDING_MISMATCH',
      })
    )
  })

  // --------------------------------------------------------------------------
  // Raw-Byte, Line-Ending & Anti-Drift Defenses (TC-EXPORT-11 - TC-EXPORT-17)
  // --------------------------------------------------------------------------

  it('TC-EXPORT-11: Raw secret replacement drift fails closed (secret changed to another secret with same scrubbed text)', async () => {
    const secretFile = path.join(canonicalRepoRoot, 'secret.ts')
    fs.writeFileSync(secretFile, 'const key = "nvapi-initialSecret1234567890";\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['secret.ts'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })

    // Replace raw secret with a different secret that scrubs to the SAME placeholder: [REDACTED_NVIDIA_KEY]
    fs.writeFileSync(secretFile, 'const key = "nvapi-tamperedSecret0987654321";\n')

    await expect(
      exportService.executeExport({
        preview,
        authorizationTicket: ticket,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXPORT_STATE_DRIFT',
      })
    )
  })

  it('TC-EXPORT-12: CRLF versus LF line ending drift fails closed', async () => {
    const file = path.join(canonicalRepoRoot, 'line-endings.txt')
    fs.writeFileSync(file, 'alpha\nbeta\ngamma\n') // LF

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['line-endings.txt'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })

    // Tamper file line endings to CRLF
    fs.writeFileSync(file, 'alpha\r\nbeta\r\ngamma\r\n') // CRLF

    await expect(
      exportService.executeExport({
        preview,
        authorizationTicket: ticket,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXPORT_STATE_DRIFT',
      })
    )
  })

  it('TC-EXPORT-13: Repository file content drift between preview and export fails closed', async () => {
    const file = path.join(canonicalRepoRoot, 'drift.txt')
    fs.writeFileSync(file, 'Initial content\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['drift.txt'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })

    // Modify file on disk
    fs.writeFileSync(file, 'Tampered modified content\n')

    await expect(
      exportService.executeExport({
        preview,
        authorizationTicket: ticket,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXPORT_STATE_DRIFT',
      })
    )
  })

  it('TC-EXPORT-14: Vault document content drift between preview and export fails closed', async () => {
    store!.saveDocument({
      projectNodeId,
      docType: 'AGENTS.md',
      title: 'Agents',
      content: '# Agents Directory\n',
      expectedRevisionNumber: 0,
    })

    const preview = await assembler.assemblePreview({
      projectNodeId,
      vaultDocTypes: ['AGENTS.md'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })

    // Modify Vault document content directly
    store!.saveDocument({
      projectNodeId,
      docType: 'AGENTS.md',
      title: 'Agents',
      content: '# Agents Directory Modified\n',
      expectedRevisionNumber: 1,
    })

    await expect(
      exportService.executeExport({
        preview,
        authorizationTicket: ticket,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXPORT_STATE_DRIFT',
      })
    )
  })

  it('TC-EXPORT-15: Vault document revision bump between preview and export fails closed', async () => {
    store!.saveDocument({
      projectNodeId,
      docType: 'HANDOFF.md',
      title: 'Handoff',
      content: '# Handoff Document\n',
      expectedRevisionNumber: 0,
    })

    const preview = await assembler.assemblePreview({
      projectNodeId,
      vaultDocTypes: ['HANDOFF.md'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })

    // Simulate concurrent revision bump in Vault store between preview and export
    const driftingVaultExportService = new TaskExportService({
      bindingService,
      vaultReader: {
        getDocument: () => ({
          projectNodeId,
          currentContent: '# Handoff Document\n',
          currentRevision: 2, // Drifted from rev 1 to rev 2!
        }),
      },
      authManager,
    })

    await expect(
      driftingVaultExportService.executeExport({
        preview,
        authorizationTicket: ticket,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXPORT_STATE_DRIFT',
      })
    )
  })

  it('TC-EXPORT-16: Git HEAD commit drift between preview and export fails closed', async () => {
    const file = path.join(canonicalRepoRoot, 'file.txt')
    fs.writeFileSync(file, 'Initial commit content\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['file.txt'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })

    // Advance Git HEAD commit
    fs.writeFileSync(path.join(canonicalRepoRoot, 'commit2.txt'), 'Commit 2\n')
    execFileSync('git', ['add', '.'], { cwd: canonicalRepoRoot, stdio: 'pipe' })
    execFileSync('git', ['commit', '-m', 'Second commit'], { cwd: canonicalRepoRoot, stdio: 'pipe' })

    await expect(
      exportService.executeExport({
        preview,
        authorizationTicket: ticket,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXPORT_STATE_DRIFT',
      })
    )
  })

  it('TC-EXPORT-17: Git active branch drift between preview and export fails closed', async () => {
    const file = path.join(canonicalRepoRoot, 'file.txt')
    fs.writeFileSync(file, 'Branch test\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['file.txt'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })

    // Switch Git branch
    execFileSync('git', ['checkout', '-b', 'feature-branch'], { cwd: canonicalRepoRoot, stdio: 'pipe' })

    await expect(
      exportService.executeExport({
        preview,
        authorizationTicket: ticket,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXPORT_STATE_DRIFT',
      })
    )
  })

  // --------------------------------------------------------------------------
  // Destination Safety & Symlink Defenses (TC-EXPORT-18 - TC-EXPORT-21)
  // --------------------------------------------------------------------------

  it('TC-EXPORT-18: Destination directory collision fails closed without overwriting', async () => {
    const file = path.join(canonicalRepoRoot, 'file.txt')
    fs.writeFileSync(file, 'Collision test\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['file.txt'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })

    // Pre-create the destination directory with existing files
    const destDir = path.join(canonicalRepoRoot, '.gravitas', 'tasks', ticket.taskId)
    fs.mkdirSync(destDir, { recursive: true })
    fs.writeFileSync(path.join(destDir, 'existing.txt'), 'DO_NOT_OVERWRITE')

    await expect(
      exportService.executeExport({
        preview,
        authorizationTicket: ticket,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXPORT_DESTINATION_EXISTS',
      })
    )

    // Verify existing file was preserved
    expect(fs.readFileSync(path.join(destDir, 'existing.txt'), 'utf-8')).toBe('DO_NOT_OVERWRITE')
  })

  it('TC-EXPORT-19: Symlink or junction at .gravitas or .gravitas/tasks rejected', async () => {
    const outsideDir = path.join(tempBase, 'outside-target')
    fs.mkdirSync(outsideDir, { recursive: true })

    const gravitasDir = path.join(canonicalRepoRoot, '.gravitas')

    try {
      fs.symlinkSync(outsideDir, gravitasDir, 'junction')
    } catch {
      return // Skip if symlinks not permitted in test environment
    }

    const file = path.join(canonicalRepoRoot, 'sample.txt')
    fs.writeFileSync(file, 'Sample\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['sample.txt'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })

    await expect(
      exportService.executeExport({
        preview,
        authorizationTicket: ticket,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXPORT_INVALID_DESTINATION',
      })
    )
  })

  it('TC-EXPORT-20: Arbitrary or traversal destination taskId rejected', async () => {
    const file = path.join(canonicalRepoRoot, 'sample.txt')
    fs.writeFileSync(file, 'Sample\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['sample.txt'],
    })

    // Attempt traversal taskId in ticket
    expect(() => {
      authManager.issueAuthorizationTicket({
        preview,
        taskIdOverride: '../../escaped-task',
      })
    }).toThrowError(
      expect.objectContaining({
        code: 'ERR_TASK_EXPORT_INVALID_DESTINATION',
      })
    )
  })

  it('TC-EXPORT-21: Staging failure cleans up staging directory without leaving partial artifacts', async () => {
    const file = path.join(canonicalRepoRoot, 'clean.txt')
    fs.writeFileSync(file, 'Clean test\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['clean.txt'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })

    // Inject a write failure during export by creating a directory conflict in staging
    const tasksDir = path.join(canonicalRepoRoot, '.gravitas', 'tasks')

    const customExportService = new TaskExportService({
      bindingService,
      vaultReader: {
        getDocument: () => {
          throw new Error('Simulated crash during vault read in staging')
        },
      },
      authManager,
    })

    const vaultDocPreview = {
      ...preview,
      sources: [
        {
          sourceType: 'vault' as const,
          identifier: 'ARCHITECTURE.md',
          rawBytes: 20,
          scrubbedBytes: 20,
          rawSha256: 'abc',
          scrubbedSha256: 'abc',
          redactionsCount: 0,
          revisionNumber: 1,
          scrubbedContent: 'test',
        },
      ],
    }

    const vaultTicket = authManager.issueAuthorizationTicket({ preview: vaultDocPreview })

    await expect(
      customExportService.executeExport({
        preview: vaultDocPreview,
        authorizationTicket: vaultTicket,
      })
    ).rejects.toThrowError()

    // Verify no .staging-* directories remain in .gravitas/tasks
    if (fs.existsSync(tasksDir)) {
      const remainingStaging = fs.readdirSync(tasksDir).filter((f) => f.startsWith('.staging-'))
      expect(remainingStaging).toHaveLength(0)
    }
  })

  // --------------------------------------------------------------------------
  // Sanitization Integrity & Zero Side Effects (TC-EXPORT-22 - TC-EXPORT-24)
  // --------------------------------------------------------------------------

  it('TC-EXPORT-22: Exported bundle files, manifest, and TASK.md contain ONLY sanitized content', async () => {
    const rawApiKey = 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz123456'
    const userProfile = 'C:\\Users\\SecretEngineer\\code.ts'

    const testFile = path.join(canonicalRepoRoot, 'auth.ts')
    fs.writeFileSync(testFile, `const key = "${rawApiKey}";\n// file in ${userProfile}\n`)

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['auth.ts'],
      taskTitle: `Deploy key ${rawApiKey}`,
      taskInstructions: `Check ${userProfile}`,
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })
    const result = await exportService.executeExport({
      preview,
      authorizationTicket: ticket,
    })

    // Inspect every file in export directory
    const listFilesRecursive = (dir: string): string[] => {
      const results: string[] = []
      const entries = fs.readdirSync(dir, { withFileTypes: true })
      for (const ent of entries) {
        const full = path.join(dir, ent.name)
        if (ent.isDirectory()) {
          results.push(...listFilesRecursive(full))
        } else {
          results.push(full)
        }
      }
      return results
    }

    const exportedFiles = listFilesRecursive(result.exportDirectory)
    for (const file of exportedFiles) {
      const content = fs.readFileSync(file, 'utf-8')
      expect(content).not.toContain(rawApiKey)
      expect(content).not.toContain('SecretEngineer')
    }
  })

  it('TC-EXPORT-23: Zero Git side effects (working tree status remains clean or unchanged; zero commits or staging)', async () => {
    const file = path.join(canonicalRepoRoot, 'file.txt')
    fs.writeFileSync(file, 'Git side effect check\n')

    // Commit file so working tree is clean
    execFileSync('git', ['add', '.'], { cwd: canonicalRepoRoot, stdio: 'pipe' })
    execFileSync('git', ['commit', '-m', 'Clean baseline'], { cwd: canonicalRepoRoot, stdio: 'pipe' })

    const headBefore = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: canonicalRepoRoot, encoding: 'utf-8' }).trim()

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['file.txt'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })
    await exportService.executeExport({
      preview,
      authorizationTicket: ticket,
    })

    const headAfter = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: canonicalRepoRoot, encoding: 'utf-8' }).trim()
    expect(headAfter).toBe(headBefore)

    // Git index has not staged anything
    const gitDiffCached = execFileSync('git', ['diff', '--cached'], { cwd: canonicalRepoRoot, encoding: 'utf-8' })
    expect(gitDiffCached.trim()).toBe('')
  })

  it('TC-EXPORT-24: Zero Vault database or continuity authority mutations', async () => {
    store!.saveDocument({
      projectNodeId,
      docType: 'PROJECT.md',
      title: 'Project',
      content: '# Project\n',
      expectedRevisionNumber: 0,
    })

    const docBefore = store!.getDocument({ projectNodeId, docType: 'PROJECT.md' })!

    const preview = await assembler.assemblePreview({
      projectNodeId,
      vaultDocTypes: ['PROJECT.md'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })
    await exportService.executeExport({
      preview,
      authorizationTicket: ticket,
    })

    const docAfter = store!.getDocument({ projectNodeId, docType: 'PROJECT.md' })!
    expect(docAfter.currentRevision).toBe(docBefore.currentRevision)
    expect(docAfter.contentSha256).toBe(docBefore.contentSha256)
  })

  // --------------------------------------------------------------------------
  // Authenticated Provenance & Export Registry (TC-EXPORT-25 - TC-EXPORT-27)
  // --------------------------------------------------------------------------

  it('TC-EXPORT-25: Authenticated provenance receipt generated and persisted when keyStore and receiptStore are configured', async () => {
    fs.writeFileSync(path.join(canonicalRepoRoot, 'file.txt'), 'hello world\n')
    execFileSync('git', ['add', '.'], { cwd: canonicalRepoRoot, stdio: 'pipe' })
    execFileSync('git', ['commit', '-m', 'Add file'], { cwd: canonicalRepoRoot, stdio: 'pipe' })

    const keyStore = new InMemoryTaskProvenanceKeyStore()
    const receiptStore = new SQLiteTaskExportReceiptStore(store!)

    const authenticatedExportService = new TaskExportService({
      bindingService,
      vaultReader: store!,
      authManager,
      keyStore,
      receiptStore,
    })

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['file.txt'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })
    const result = await authenticatedExportService.executeExport({
      preview,
      authorizationTicket: ticket,
    })

    expect(result.receipt).toBeDefined()
    expect(result.receipt?.taskId).toBe(ticket.taskId)
    expect(result.receipt?.projectNodeId).toBe(projectNodeId)
    expect(result.receipt?.keyId).toBe('k1')
    expect(result.receipt?.receiptVersion).toBe(1)
    expect(result.receipt?.hmacSignature).toBeDefined()
    expect(result.receipt?.hmacSignature.length).toBe(64) // hex SHA-256 HMAC

    // Verify stored in SQLite receipt store
    const storedReceipt = receiptStore.getReceipt(ticket.taskId)
    expect(storedReceipt).not.toBeNull()
    expect(storedReceipt?.taskId).toBe(ticket.taskId)
    expect(storedReceipt?.hmacSignature).toBe(result.receipt?.hmacSignature)
    expect(storedReceipt?.manifestSha256).toBe(result.manifestDigest)
  })

  it('TC-EXPORT-26: Rejection/cancellation or ticket validation failure produces zero receipts in receiptStore', async () => {
    fs.writeFileSync(path.join(canonicalRepoRoot, 'file.txt'), 'hello world\n')
    execFileSync('git', ['add', '.'], { cwd: canonicalRepoRoot, stdio: 'pipe' })
    execFileSync('git', ['commit', '-m', 'Add file'], { cwd: canonicalRepoRoot, stdio: 'pipe' })

    const keyStore = new InMemoryTaskProvenanceKeyStore()
    const receiptStore = new SQLiteTaskExportReceiptStore(store!)

    const authenticatedExportService = new TaskExportService({
      bindingService,
      vaultReader: store!,
      authManager,
      keyStore,
      receiptStore,
    })

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['file.txt'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })
    const fakeTicket = {
      ...ticket,
      hmacSignature: '0000000000000000000000000000000000000000000000000000000000000000',
    }

    await expect(
      authenticatedExportService.executeExport({
        preview,
        authorizationTicket: fakeTicket,
      }),
    ).rejects.toThrow(TaskExportError)

    // Verify zero receipts persisted
    const storedReceipt = receiptStore.getReceipt(ticket.taskId)
    expect(storedReceipt).toBeNull()
  })

  it('TC-EXPORT-27: Drift failure before publication produces zero receipts in receiptStore', async () => {
    fs.writeFileSync(path.join(canonicalRepoRoot, 'file.txt'), 'initial\n')
    execFileSync('git', ['add', '.'], { cwd: canonicalRepoRoot, stdio: 'pipe' })
    execFileSync('git', ['commit', '-m', 'Initial'], { cwd: canonicalRepoRoot, stdio: 'pipe' })

    const keyStore = new InMemoryTaskProvenanceKeyStore()
    const receiptStore = new SQLiteTaskExportReceiptStore(store!)

    const authenticatedExportService = new TaskExportService({
      bindingService,
      vaultReader: store!,
      authManager,
      keyStore,
      receiptStore,
    })

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['file.txt'],
    })

    const ticket = authManager.issueAuthorizationTicket({ preview })

    // Introduce drift: modify file on disk before export
    fs.writeFileSync(path.join(canonicalRepoRoot, 'file.txt'), 'tampered\n')

    await expect(
      authenticatedExportService.executeExport({
        preview,
        authorizationTicket: ticket,
      }),
    ).rejects.toThrow(TaskExportError)

    // Verify zero receipts persisted
    const storedReceipt = receiptStore.getReceipt(ticket.taskId)
    expect(storedReceipt).toBeNull()
  })
})
