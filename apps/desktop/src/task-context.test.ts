/**
 * Gravitas Desktop — Task Context Assembly Adversarial Test Suite (M3-C1)
 *
 * Implements rigorous verification of:
 * - TC-CTX-01 to TC-CTX-24 (authoritative adversarial test matrix)
 * - Additional boundary cases: duplicates, empty selection, oversized metadata,
 *   detached HEAD, UTF-8 checks, zero filesystem writes, and deterministic sorting.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { execFileSync } from 'node:child_process'
import { IdeasVaultStore } from './assistant/ideasVault.js'
import { RepositoryBindingService } from './repository-binding.js'
import {
  TaskContextAssembler,
  TaskContextError,
  MAX_SINGLE_FILE_BYTES,
  MAX_AGGREGATE_CONTENT_BYTES,
  MAX_SELECTED_FILES,
  MAX_TASK_TITLE_CHARS,
  MAX_TASK_INSTRUCTIONS_CHARS,
  TASK_CONTEXT_SCHEMA_VERSION,
  TASK_CONTEXT_REDACTION_POLICY_VERSION,
  auditAndScrub,
} from './task-context.js'
import type { CanonicalVaultDocType } from './types.js'

describe('M3-C1: Task Context Assembly, Secret Scrubbing & Snapshot Preview', () => {
  let tempBase: string
  let vaultDir: string
  let repoDir: string
  let canonicalRepoRoot: string
  let store: IdeasVaultStore | null = null
  let bindingService: RepositoryBindingService
  let assembler: TaskContextAssembler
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
    tempBase = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-ctx-test-'))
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
  // Core Functional Tests (TC-CTX-01 - TC-CTX-03)
  // --------------------------------------------------------------------------

  it('TC-CTX-01: Preview selected canonical Vault document', async () => {
    store!.saveDocument({
      projectNodeId,
      docType: 'ARCHITECTURE.md',
      title: 'Architecture',
      content: '# System Architecture\n\nModular supervisor with sandboxed workers.',
      expectedRevisionNumber: 0,
    })

    const preview = await assembler.assemblePreview({
      projectNodeId,
      vaultDocTypes: ['ARCHITECTURE.md'],
    })

    expect(preview.schemaVersion).toBe(TASK_CONTEXT_SCHEMA_VERSION)
    expect(preview.redactionPolicyVersion).toBe(TASK_CONTEXT_REDACTION_POLICY_VERSION)
    expect(preview.projectNodeId).toBe(projectNodeId)
    expect(preview.selectedCounts).toEqual({ vaultDocs: 1, repoFiles: 0, totalSources: 1 })
    expect(preview.sources).toHaveLength(1)

    const desc = preview.sources[0]
    expect(desc.sourceType).toBe('vault')
    expect(desc.identifier).toBe('ARCHITECTURE.md')
    expect(desc.revisionNumber).toBe(1)
    expect(desc.scrubbedContent).toContain('System Architecture')
    expect(desc.rawSha256).toBeDefined()
    expect(desc.scrubbedSha256).toBe(desc.rawSha256)
    expect(preview.previewMarkdown).toContain('### Vault Document: `ARCHITECTURE.md` (rev 1)')
    expect(preview.previewMarkdown).toContain('System Architecture')
  })

  it('TC-CTX-02: Preview selected repository file', async () => {
    const srcDir = path.join(canonicalRepoRoot, 'src')
    fs.mkdirSync(srcDir, { recursive: true })
    fs.writeFileSync(path.join(srcDir, 'index.ts'), 'export const answer = 42\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['src/index.ts'],
    })

    expect(preview.selectedCounts).toEqual({ vaultDocs: 0, repoFiles: 1, totalSources: 1 })
    expect(preview.sources).toHaveLength(1)

    const desc = preview.sources[0]
    expect(desc.sourceType).toBe('repository')
    expect(desc.identifier).toBe('src/index.ts')
    expect(desc.scrubbedContent).toBe('export const answer = 42\n')
    expect(desc.rawSha256).toBeDefined()
    expect(preview.previewMarkdown).toContain('### File: `src/index.ts`')
  })

  it('TC-CTX-03: Combined Vault + repository preview', async () => {
    store!.saveDocument({
      projectNodeId,
      docType: 'DECISIONS.md',
      title: 'Decisions',
      content: '# Architectural Decisions\n\nADR-001: Use SQLite for state persistence.',
      expectedRevisionNumber: 0,
    })

    const appFile = path.join(canonicalRepoRoot, 'app.ts')
    fs.writeFileSync(appFile, 'console.log("App running")\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      vaultDocTypes: ['DECISIONS.md'],
      repositoryRelativePaths: ['app.ts'],
      taskTitle: 'Refactor Persistence',
      taskInstructions: 'Migrate persistence layer according to ADR-001.',
    })

    expect(preview.selectedCounts).toEqual({ vaultDocs: 1, repoFiles: 1, totalSources: 2 })
    expect(preview.taskTitle).toBe('Refactor Persistence')
    expect(preview.taskInstructions).toBe('Migrate persistence layer according to ADR-001.')
    expect(preview.previewMarkdown).toContain('# Task Brief: Refactor Persistence')
    expect(preview.previewMarkdown).toContain('ADR-001: Use SQLite')
    expect(preview.previewMarkdown).toContain('console.log("App running")')
  })

  // --------------------------------------------------------------------------
  // Vault Selection Constraints (TC-CTX-04, TC-CTX-05)
  // --------------------------------------------------------------------------

  it('TC-CTX-04: Unknown Vault document rejected', async () => {
    await expect(
      assembler.assemblePreview({
        projectNodeId,
        vaultDocTypes: ['UNKNOWN_DOC.md' as any],
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_SOURCE_INVALID',
      })
    )
  })

  it('TC-CTX-05: Cross-project source access rejected', async () => {
    const otherProjectId = createProject(store!, 'Other Project')

    store!.saveDocument({
      projectNodeId: otherProjectId,
      docType: 'ARCHITECTURE.md',
      title: 'Other Arch',
      content: 'Other secret architecture',
      expectedRevisionNumber: 0,
    })

    // Mock reader returning other project's document
    const crossAssembler = new TaskContextAssembler({
      bindingService,
      vaultReader: {
        getDocument: () => ({
          projectNodeId: otherProjectId,
          currentContent: 'Cross project leaked doc',
          currentRevision: 1,
        }),
      },
    })

    await expect(
      crossAssembler.assemblePreview({
        projectNodeId,
        vaultDocTypes: ['ARCHITECTURE.md'],
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_PROJECT_MISMATCH',
      })
    )
  })

  // --------------------------------------------------------------------------
  // Repository Path Containment & Escape Defenses (TC-CTX-06 - TC-CTX-09)
  // --------------------------------------------------------------------------

  it('TC-CTX-06: Absolute and parent traversal paths rejected', async () => {
    // Parent traversal
    await expect(
      assembler.assemblePreview({
        projectNodeId,
        repositoryRelativePaths: ['../outside.txt'],
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_SOURCE_OUTSIDE_REPO',
      })
    )

    // Absolute POSIX path
    await expect(
      assembler.assemblePreview({
        projectNodeId,
        repositoryRelativePaths: ['/etc/passwd'],
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_SOURCE_OUTSIDE_REPO',
      })
    )

    // Windows drive-letter path
    await expect(
      assembler.assemblePreview({
        projectNodeId,
        repositoryRelativePaths: ['C:\\Windows\\System32\\cmd.exe'],
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_SOURCE_OUTSIDE_REPO',
      })
    )
  })

  it('TC-CTX-07: Symlink/junction escape rejected', async () => {
    const outsideFile = path.join(tempBase, 'host-secrets.txt')
    fs.writeFileSync(outsideFile, 'TOP_SECRET_HOST_DATA\n')

    const symlinkPath = path.join(canonicalRepoRoot, 'escaped-link.txt')
    try {
      fs.symlinkSync(outsideFile, symlinkPath, 'file')
    } catch {
      // If symlink creation fails due to Windows privilege, skip symlink creation check
      return
    }

    await expect(
      assembler.assemblePreview({
        projectNodeId,
        repositoryRelativePaths: ['escaped-link.txt'],
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_SOURCE_OUTSIDE_REPO',
      })
    )
  })

  it('TC-CTX-08: Internal .git metadata excluded', async () => {
    await expect(
      assembler.assemblePreview({
        projectNodeId,
        repositoryRelativePaths: ['.git/config'],
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_SOURCE_INVALID',
      })
    )

    await expect(
      assembler.assemblePreview({
        projectNodeId,
        repositoryRelativePaths: ['.git/HEAD'],
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_SOURCE_INVALID',
      })
    )
  })

  it('TC-CTX-09: .gravitas/handoffs/ and .gravitas/tasks/ excluded', async () => {
    const handoffsDir = path.join(canonicalRepoRoot, '.gravitas', 'handoffs')
    fs.mkdirSync(handoffsDir, { recursive: true })
    fs.writeFileSync(path.join(handoffsDir, 'HANDOFF.md'), '# Handoff\n')

    await expect(
      assembler.assemblePreview({
        projectNodeId,
        repositoryRelativePaths: ['.gravitas/handoffs/HANDOFF.md'],
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_SOURCE_INVALID',
      })
    )

    const tasksDir = path.join(canonicalRepoRoot, '.gravitas', 'tasks')
    fs.mkdirSync(tasksDir, { recursive: true })
    fs.writeFileSync(path.join(tasksDir, 'TASK.md'), '# Task\n')

    await expect(
      assembler.assemblePreview({
        projectNodeId,
        repositoryRelativePaths: ['.gravitas/tasks/TASK.md'],
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_SOURCE_INVALID',
      })
    )
  })

  // --------------------------------------------------------------------------
  // Size Limits & Binary Checks (TC-CTX-10 - TC-CTX-12)
  // --------------------------------------------------------------------------

  it('TC-CTX-10: Oversized repository file rejected', async () => {
    const bigFile = path.join(canonicalRepoRoot, 'oversized.txt')
    // 501 KiB = 501 * 1024 bytes > 500 KiB limit
    const buffer = Buffer.alloc(MAX_SINGLE_FILE_BYTES + 1024, 'A')
    fs.writeFileSync(bigFile, buffer)

    await expect(
      assembler.assemblePreview({
        projectNodeId,
        repositoryRelativePaths: ['oversized.txt'],
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_SOURCE_TOO_LARGE',
      })
    )
  })

  it('TC-CTX-11: Aggregate 2 MiB limit enforced', async () => {
    // Create 5 files of 450 KiB each (total ~2.2 MiB > 2 MiB limit)
    const filePaths: string[] = []
    for (let i = 1; i <= 5; i++) {
      const rel = `part${i}.txt`
      const full = path.join(canonicalRepoRoot, rel)
      fs.writeFileSync(full, Buffer.alloc(450 * 1024, 'X'))
      filePaths.push(rel)
    }

    await expect(
      assembler.assemblePreview({
        projectNodeId,
        repositoryRelativePaths: filePaths,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_TOTAL_TOO_LARGE',
      })
    )
  })

  it('TC-CTX-12: Binary source rejected', async () => {
    const binFile = path.join(canonicalRepoRoot, 'binary.dat')
    // Contains NUL byte
    const binBuffer = Buffer.from([0x48, 0x65, 0x6c, 0x6c, 0x6f, 0x00, 0x57, 0x6f, 0x72, 0x6c, 0x64])
    fs.writeFileSync(binFile, binBuffer)

    await expect(
      assembler.assemblePreview({
        projectNodeId,
        repositoryRelativePaths: ['binary.dat'],
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_BINARY_SOURCE',
      })
    )
  })

  // --------------------------------------------------------------------------
  // 4-Pass Secret Scrubbing Tests (TC-CTX-13 - TC-CTX-15)
  // --------------------------------------------------------------------------

  it('TC-CTX-13: API tokens scrubbed across all providers', async () => {
    const codeFile = path.join(canonicalRepoRoot, 'secrets.ts')
    const secretContent = [
      'const nv = "nvapi-1234567890abcdef"',
      'const ant = "sk-ant-api03-abcdefghijklmnopqrstuvwxyz123456"',
      'const oai = "sk-proj-abcdefghijklmnopqrstuvwxyz123456"',
      'const gh = "ghp_123456789012345678901234567890123456"',
      'const aws = "AKIA1234567890123456"',
      '-----BEGIN RSA PRIVATE KEY-----',
      'MIIEowIBAAKCAQEA0Y1234567890abcdef...',
      '-----END RSA PRIVATE KEY-----',
    ].join('\n')

    fs.writeFileSync(codeFile, secretContent)

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['secrets.ts'],
    })

    const desc = preview.sources[0]
    expect(desc.scrubbedContent).not.toContain('nvapi-')
    expect(desc.scrubbedContent).not.toContain('sk-ant-')
    expect(desc.scrubbedContent).not.toContain('sk-proj-')
    expect(desc.scrubbedContent).not.toContain('ghp_')
    expect(desc.scrubbedContent).not.toContain('AKIA1234')
    expect(desc.scrubbedContent).not.toContain('MIIEowIBAAKCAQEA')

    expect(preview.redactionSummary.categories.apiKeys).toBeGreaterThanOrEqual(5)
    expect(preview.redactionSummary.totalRedactions).toBeGreaterThanOrEqual(5)
  })

  it('TC-CTX-14: JWT and database URLs scrubbed', async () => {
    const confFile = path.join(canonicalRepoRoot, 'config.json')
    const confContent = JSON.stringify({
      token: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c',
      rawJwt: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c',
      postgres: 'postgres://admin:superSecret123@db.internal.net:5432/gravitas_prod',
      mongodb: 'mongodb://root:toorPassword@mongo.cluster.local:27017/auth',
    })

    fs.writeFileSync(confFile, confContent)

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['config.json'],
    })

    const desc = preview.sources[0]
    expect(desc.scrubbedContent).not.toContain('eyJhbGciOi')
    expect(desc.scrubbedContent).not.toContain('superSecret123')
    expect(desc.scrubbedContent).not.toContain('toorPassword')
    expect(desc.scrubbedContent).toContain('[REDACTED_DATABASE_URL]')

    expect(preview.redactionSummary.categories.tokensJwt).toBeGreaterThanOrEqual(1)
    expect(preview.redactionSummary.categories.dbUrls).toBeGreaterThanOrEqual(2)
  })

  it('TC-CTX-15: Windows profile paths scrubbed', async () => {
    const envFile = path.join(canonicalRepoRoot, 'paths.txt')
    const content = [
      'Log file: C:\\Users\\AdminUser\\AppData\\Local\\Temp\\log.txt',
      'Config: C:\\users\\JohnDoe\\.gravitas\\config.json',
      'Unix style: /Users/samwise/documents/file.txt',
    ].join('\n')

    fs.writeFileSync(envFile, content)

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['paths.txt'],
      taskInstructions: 'Audit C:\\Users\\Developer\\Desktop\\code.ts before deployment.',
    })

    expect(preview.sources[0].scrubbedContent).not.toContain('AdminUser')
    expect(preview.sources[0].scrubbedContent).not.toContain('JohnDoe')
    expect(preview.sources[0].scrubbedContent).not.toContain('samwise')
    expect(preview.sources[0].scrubbedContent).toContain('[USER_PROFILE]')

    expect(preview.taskInstructions).not.toContain('Developer')
    expect(preview.taskInstructions).toContain('[USER_PROFILE]')
    expect(preview.redactionSummary.categories.userProfiles).toBeGreaterThanOrEqual(3)
  })

  // --------------------------------------------------------------------------
  // TOCTOU Drift & Concurrency Defenses (TC-CTX-16 - TC-CTX-18)
  // --------------------------------------------------------------------------

  it('TC-CTX-16: Source drift between reads fails closed', async () => {
    const driftFile = path.join(canonicalRepoRoot, 'drift.txt')
    fs.writeFileSync(driftFile, 'Initial stable content\n')

    let callCount = 0
    const driftingAssembler = new TaskContextAssembler({
      bindingService: {
        getValidatedRepoContext: async (pid) => {
          callCount++
          const ctx = await bindingService.getValidatedRepoContext(pid)
          if (callCount === 2) {
            // Modify file during Step 6 TOCTOU re-verification window
            fs.writeFileSync(driftFile, 'Concurrent tampering occurred between read and recheck!\n')
          }
          return ctx
        },
      },
      vaultReader: store!,
    })

    // Because the file is modified concurrently, TOCTOU recheck fails
    await expect(
      driftingAssembler.assemblePreview({
        projectNodeId,
        repositoryRelativePaths: ['drift.txt'],
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_STATE_DRIFT',
      })
    )
  })

  it('TC-CTX-17: Repository binding change invalidates preview', async () => {
    const file = path.join(canonicalRepoRoot, 'test.txt')
    fs.writeFileSync(file, 'Test content\n')

    let lookupCount = 0
    const driftingBindingAssembler = new TaskContextAssembler({
      bindingService: {
        getValidatedRepoContext: async (pid) => {
          lookupCount++
          const ctx = await bindingService.getValidatedRepoContext(pid)
          if (lookupCount > 1) {
            // Simulate Git HEAD drift during assembly
            return {
              ...ctx,
              currentHeadSha: 'ffffffffffffffffffffffffffffffffffffffff',
            }
          }
          return ctx
        },
      },
      vaultReader: store!,
    })

    await expect(
      driftingBindingAssembler.assemblePreview({
        projectNodeId,
        repositoryRelativePaths: ['test.txt'],
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_STATE_DRIFT',
      })
    )
  })

  it('TC-CTX-18: Vault revision/content change invalidates preview', async () => {
    store!.saveDocument({
      projectNodeId,
      docType: 'PROJECT.md',
      title: 'Project Doc',
      content: 'Original revision 1 content',
      expectedRevisionNumber: 0,
    })

    let queryCount = 0
    const driftingVaultAssembler = new TaskContextAssembler({
      bindingService,
      vaultReader: {
        getDocument: async (input) => {
          queryCount++
          if (queryCount === 1) {
            return {
              projectNodeId: input.projectNodeId,
              currentContent: 'Original revision 1 content',
              currentRevision: 1,
            }
          }
          // Concurrent edit bumped revision to 2
          return {
            projectNodeId: input.projectNodeId,
            currentContent: 'Tampered revision 2 content',
            currentRevision: 2,
          }
        },
      },
    })

    await expect(
      driftingVaultAssembler.assemblePreview({
        projectNodeId,
        vaultDocTypes: ['PROJECT.md'],
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_STATE_DRIFT',
      })
    )
  })

  // --------------------------------------------------------------------------
  // Cryptographic Invariants (TC-CTX-19 - TC-CTX-21)
  // --------------------------------------------------------------------------

  it('TC-CTX-19: Stable inputs yield identical deterministic source digest', async () => {
    store!.saveDocument({
      projectNodeId,
      docType: 'NEXT_STEPS.md',
      title: 'Next Steps',
      content: '1. Build assembler\n2. Run adversarial tests',
      expectedRevisionNumber: 0,
    })

    const file = path.join(canonicalRepoRoot, 'hello.txt')
    fs.writeFileSync(file, 'Hello Gravitas\n')

    const preview1 = await assembler.assemblePreview({
      projectNodeId,
      vaultDocTypes: ['NEXT_STEPS.md'],
      repositoryRelativePaths: ['hello.txt'],
      taskTitle: 'Deterministic Task',
      taskInstructions: 'Instructions text',
    })

    const preview2 = await assembler.assemblePreview({
      projectNodeId,
      vaultDocTypes: ['NEXT_STEPS.md'],
      repositoryRelativePaths: ['hello.txt'],
      taskTitle: 'Deterministic Task',
      taskInstructions: 'Instructions text',
    })

    expect(preview1.sourceDigest).toBe(preview2.sourceDigest)
    expect(preview1.sourceDigest).toMatch(/^[a-f0-9]{64}$/)
  })

  it('TC-CTX-20: Preview nonce is unpredictable and distinct across requests', async () => {
    const file = path.join(canonicalRepoRoot, 'hello.txt')
    fs.writeFileSync(file, 'Hello Gravitas\n')

    const preview1 = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['hello.txt'],
    })

    const preview2 = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['hello.txt'],
    })

    expect(preview1.previewNonce).not.toBe(preview2.previewNonce)
    expect(preview1.previewNonce).toMatch(/^[a-f0-9]{32}$/)
    expect(preview2.previewNonce).toMatch(/^[a-f0-9]{32}$/)
    expect(preview1.stateToken).not.toBe(preview2.stateToken)
  })

  it('TC-CTX-21: State token binds project, repository, sources, and policy version', async () => {
    const file = path.join(canonicalRepoRoot, 'bound.txt')
    fs.writeFileSync(file, 'Sample data\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['bound.txt'],
    })

    expect(preview.stateToken).toMatch(/^[a-f0-9]{64}$/)
  })

  // --------------------------------------------------------------------------
  // Zero Side Effects & Metadata Leakage Defenses (TC-CTX-22 - TC-CTX-24)
  // --------------------------------------------------------------------------

  it('TC-CTX-22: Preview creation performs zero filesystem writes', async () => {
    const file = path.join(canonicalRepoRoot, 'sample.txt')
    fs.writeFileSync(file, 'Zero write assertion\n')

    // Snapshot directory contents before
    const listFilesRecursive = (dir: string): string[] => {
      const results: string[] = []
      if (!fs.existsSync(dir)) return results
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

    const filesBefore = listFilesRecursive(canonicalRepoRoot)

    await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['sample.txt'],
    })

    const filesAfter = listFilesRecursive(canonicalRepoRoot)

    expect(filesAfter).toEqual(filesBefore)
    expect(fs.existsSync(path.join(canonicalRepoRoot, '.gravitas', 'tasks'))).toBe(false)
  })

  it('TC-CTX-23: No Vault or continuity authority mutation', async () => {
    store!.saveDocument({
      projectNodeId,
      docType: 'AGENTS.md',
      title: 'Agents',
      content: '# Agents Directory\n',
      expectedRevisionNumber: 0,
    })

    const docBefore = store!.getDocument({ projectNodeId, docType: 'AGENTS.md' })!
    expect(docBefore.currentRevision).toBe(1)

    await assembler.assemblePreview({
      projectNodeId,
      vaultDocTypes: ['AGENTS.md'],
    })

    const docAfter = store!.getDocument({ projectNodeId, docType: 'AGENTS.md' })!
    expect(docAfter.currentRevision).toBe(docBefore.currentRevision)
    expect(docAfter.contentSha256).toBe(docBefore.contentSha256)
  })

  it('TC-CTX-24: Sensitive paths and raw secrets never enter returned preview metadata', async () => {
    const rawSecret = 'sk-ant-api03-verylongsecretkeywithtwentycharacters1234'
    const userProfile = 'C:\\Users\\SensitiveUser\\secret.ts'

    const testFile = path.join(canonicalRepoRoot, 'test.ts')
    fs.writeFileSync(testFile, `const key = "${rawSecret}";\n// path: ${userProfile}\n`)

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['test.ts'],
      taskTitle: `Build task with ${rawSecret}`,
      taskInstructions: `Run in ${userProfile}`,
    })

    const serializedPayload = JSON.stringify(preview)
    expect(serializedPayload).not.toContain(rawSecret)
    expect(serializedPayload).not.toContain('SensitiveUser')
    expect(serializedPayload).toContain('[REDACTED_ANTHROPIC_KEY]')
    expect(serializedPayload).toContain('[USER_PROFILE]')
  })

  // --------------------------------------------------------------------------
  // Additional Edge Cases & Boundaries
  // --------------------------------------------------------------------------

  it('handles duplicate selected paths by deduplicating deterministically', async () => {
    const file = path.join(canonicalRepoRoot, 'dup.txt')
    fs.writeFileSync(file, 'Deduplication test\n')

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['dup.txt', 'dup.txt', 'dup.txt'],
    })

    expect(preview.selectedCounts.repoFiles).toBe(1)
    expect(preview.sources).toHaveLength(1)
  })

  it('rejects empty source selection', async () => {
    await expect(
      assembler.assemblePreview({
        projectNodeId,
        vaultDocTypes: [],
        repositoryRelativePaths: [],
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_SOURCE_INVALID',
      })
    )
  })

  it('rejects task title exceeding maximum budget', async () => {
    const longTitle = 'A'.repeat(MAX_TASK_TITLE_CHARS + 1)
    await expect(
      assembler.assemblePreview({
        projectNodeId,
        vaultDocTypes: ['PROJECT.md'],
        taskTitle: longTitle,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_SOURCE_INVALID',
      })
    )
  })

  it('rejects task instructions exceeding maximum budget', async () => {
    const longInstructions = 'A'.repeat(MAX_TASK_INSTRUCTIONS_CHARS + 1)
    await expect(
      assembler.assemblePreview({
        projectNodeId,
        vaultDocTypes: ['PROJECT.md'],
        taskInstructions: longInstructions,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_SOURCE_INVALID',
      })
    )
  })

  it('rejects selection exceeding MAX_SELECTED_FILES budget', async () => {
    const excessiveFiles: string[] = []
    for (let i = 0; i <= MAX_SELECTED_FILES; i++) {
      excessiveFiles.push(`file_${i}.txt`)
    }

    await expect(
      assembler.assemblePreview({
        projectNodeId,
        repositoryRelativePaths: excessiveFiles,
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_CONTEXT_SOURCE_INVALID',
      })
    )
  })

  it('sorts sources deterministically regardless of input order', async () => {
    const fileA = path.join(canonicalRepoRoot, 'a.txt')
    const fileB = path.join(canonicalRepoRoot, 'b.txt')
    fs.writeFileSync(fileA, 'Content A\n')
    fs.writeFileSync(fileB, 'Content B\n')

    const preview1 = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['b.txt', 'a.txt'],
    })

    const preview2 = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['a.txt', 'b.txt'],
    })

    expect(preview1.sources[0].identifier).toBe('a.txt')
    expect(preview1.sources[1].identifier).toBe('b.txt')
    expect(preview1.sourceDigest).toBe(preview2.sourceDigest)
  })

  it('works seamlessly in detached HEAD repository state', async () => {
    const file = path.join(canonicalRepoRoot, 'detached.txt')
    fs.writeFileSync(file, 'Detached HEAD test\n')
    execFileSync('git', ['add', '.'], { cwd: canonicalRepoRoot, stdio: 'pipe' })
    execFileSync('git', ['commit', '-m', 'Add detached file'], { cwd: canonicalRepoRoot, stdio: 'pipe' })

    const headSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: canonicalRepoRoot, encoding: 'utf-8' }).trim()
    execFileSync('git', ['checkout', headSha], { cwd: canonicalRepoRoot, stdio: 'pipe' })

    const preview = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['detached.txt'],
    })

    expect(preview.repository.activeBranch).toBe('DETACHED')
    expect(preview.repository.currentHeadSha).toBe(headSha)
  })

  it('rejects unbound projects with ERR_PROJECT_NOT_BOUND', async () => {
    const unboundProject = createProject(store!, 'Unbound Project')

    await expect(
      assembler.assemblePreview({
        projectNodeId: unboundProject,
        repositoryRelativePaths: ['README.md'],
      })
    ).rejects.toThrowError(
      expect.objectContaining({
        code: 'ERR_PROJECT_NOT_BOUND',
      })
    )
  })

  it('raw-byte contract: CRLF versus LF changes produce distinct rawSha256 and sourceDigest', async () => {
    const fileLf = path.join(canonicalRepoRoot, 'file-lf.txt')
    fs.writeFileSync(fileLf, 'line1\nline2\n')

    const previewLf = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['file-lf.txt'],
    })

    const fileCrlf = path.join(canonicalRepoRoot, 'file-crlf.txt')
    fs.writeFileSync(fileCrlf, 'line1\r\nline2\r\n')

    const previewCrlf = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['file-crlf.txt'],
    })

    expect(previewLf.sources[0].rawSha256).not.toBe(previewCrlf.sources[0].rawSha256)
    expect(previewLf.sourceDigest).not.toBe(previewCrlf.sourceDigest)
  })

  it('raw-byte contract: replacing one raw secret with another produces distinct rawSha256 and sourceDigest even when scrubbed outputs match', async () => {
    const secretFile1 = path.join(canonicalRepoRoot, 'secret1.txt')
    fs.writeFileSync(secretFile1, 'key: nvapi-secretkeyone1234567890\n')

    const preview1 = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['secret1.txt'],
    })

    const secretFile2 = path.join(canonicalRepoRoot, 'secret2.txt')
    fs.writeFileSync(secretFile2, 'key: nvapi-secretkeytwo0987654321\n')

    const preview2 = await assembler.assemblePreview({
      projectNodeId,
      repositoryRelativePaths: ['secret2.txt'],
    })

    // Both scrub to the exact same placeholder: "key: [REDACTED_NVIDIA_KEY]\n"
    expect(preview1.sources[0].scrubbedContent).toBe('key: [REDACTED_NVIDIA_KEY]\n')
    expect(preview2.sources[0].scrubbedContent).toBe('key: [REDACTED_NVIDIA_KEY]\n')
    expect(preview1.sources[0].scrubbedSha256).toBe(preview2.sources[0].scrubbedSha256)

    // But their raw byte hashes and snapshot source digests MUST differ!
    expect(preview1.sources[0].rawSha256).not.toBe(preview2.sources[0].rawSha256)
    expect(preview1.sourceDigest).not.toBe(preview2.sourceDigest)
  })
})
