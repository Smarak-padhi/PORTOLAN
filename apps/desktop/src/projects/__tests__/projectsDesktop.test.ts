import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { SqliteProjectStorage } from '../projectStorage.js'
import { checkRepoIndexStaleness, scanRepositoryReadOnly } from '../repoIntelligence.js'
import { SqliteEvidenceStorage } from '../../companion/evidenceStorage.js'
import { UnifiedSearchService } from '../../search/unifiedSearchService.js'
import { registerProjectIpcHandlers } from '../../main/ipc/projectIpc.js'
import {
  STARTER_PROJECT_CATALOGUE,
  createProjectPlanFromDossier,
} from '@portolan/domain'

describe('Phase 4 Desktop — Repo Intelligence, Storage, Profile Isolation & IPC', () => {
  let tmpRoot: string

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-p4-'))
  })

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  })

  it('Slice D: read-only repo scanner extracts facts, excludes secrets/node_modules, blocks symlink escapes, and detects staleness', () => {
    const repoDir = path.join(tmpRoot, 'sample-repo')
    const outsideDir = path.join(tmpRoot, 'outside-secret')
    fs.mkdirSync(path.join(repoDir, 'src'), { recursive: true })
    fs.mkdirSync(path.join(repoDir, 'node_modules', 'evil-pkg'), { recursive: true })
    fs.mkdirSync(path.join(repoDir, '.git', 'refs', 'heads'), { recursive: true })
    fs.mkdirSync(outsideDir, { recursive: true })

    fs.writeFileSync(
      path.join(repoDir, 'package.json'),
      JSON.stringify({ name: 'sample', dependencies: { vitest: '^5.0.0' } })
    )
    fs.writeFileSync(
      path.join(repoDir, 'src', 'index.ts'),
      'export function bootApp() {\n  return 42\n}\n'
    )
    fs.writeFileSync(path.join(repoDir, 'src', 'index.test.ts'), 'export const t = 1\n')
    fs.writeFileSync(path.join(repoDir, '.env'), 'API_KEY=supersecret123\n')
    fs.writeFileSync(path.join(repoDir, 'private.pem'), '---SECRET KEY---\n')
    fs.writeFileSync(path.join(repoDir, 'node_modules', 'evil-pkg', 'index.js'), 'console.log(1)\n')
    fs.writeFileSync(path.join(repoDir, '.git', 'HEAD'), 'ref: refs/heads/main\n')
    fs.writeFileSync(path.join(repoDir, '.git', 'refs', 'heads', 'main'), 'abcdef1234567890\n')

    fs.writeFileSync(path.join(outsideDir, 'leak.ts'), 'export const secret = "leaked"\n')
    const linkPath = path.join(repoDir, 'src', 'escape-link')
    try {
      fs.symlinkSync(outsideDir, linkPath, process.platform === 'win32' ? 'junction' : 'dir')
    } catch {
      // Ignore if symlink creation is restricted in environment
    }

    const index = scanRepositoryReadOnly('proj-1', repoDir)
    expect(index.stats.filesSkippedSecret).toBe(2) // .env and private.pem
    expect(index.frameworks.some((f) => f.name === 'Vitest' && f.confidence === 'VERIFIED_FACT')).toBe(true)
    expect(index.symbols.some((s) => s.name === 'bootApp')).toBe(true)
    expect(index.tests).toContain('src/index.test.ts')
    expect(index.gitMetadata?.isGitRepo).toBe(true)
    expect(index.gitMetadata?.branch).toBe('main')
    expect(index.gitMetadata?.headCommit).toBe('abcdef123456')
    expect(index.symbols.some((s) => s.name === 'secret')).toBe(false)

    // Cancellation test
    const ac = new AbortController()
    ac.abort()
    expect(() => scanRepositoryReadOnly('proj-1', repoDir, { signal: ac.signal })).toThrow(
      /REPO_SCAN_CANCELLED/
    )

    // Staleness check after modifying package.json
    const staleBefore = checkRepoIndexStaleness(index)
    expect(staleBefore.isStale).toBe(false)

    const future = new Date(Date.now() + 5000)
    fs.utimesSync(path.join(repoDir, 'package.json'), future, future)
    const staleAfter = checkRepoIndexStaleness(index)
    expect(staleAfter.isStale).toBe(true)
  })

  it('Profile isolation & additive migration: separate profile DBs do not leak project records', () => {
    const dbA = new DatabaseSync(':memory:')
    const dbB = new DatabaseSync(':memory:')
    const storeA = new SqliteProjectStorage(dbA)
    const storeB = new SqliteProjectStorage(dbB)

    const proj = createProjectPlanFromDossier({
      id: 'proj-iso-1',
      dossier: STARTER_PROJECT_CATALOGUE[0],
      variation: 'LEARNING',
    })
    storeA.saveProject(proj)

    expect(storeA.listProjects().length).toBe(1)
    expect(storeB.listProjects().length).toBe(0)
    expect(storeB.getProject('proj-iso-1')).toBeNull()
  })

  it('IPC integration: enforces assertSender and executes full Project Studio flow with Evidence Engine', async () => {
    const db = new DatabaseSync(':memory:')
    const projectStore = new SqliteProjectStorage(db)
    const evidenceStore = new SqliteEvidenceStorage(db)
    const handlers = new Map<string, (event: any, ...args: any[]) => Promise<any> | any>()

    let allowSender = false
    registerProjectIpcHandlers({
      handle: (ch, fn) => handlers.set(ch, fn),
      validateSender: () =>
        allowSender
          ? { valid: true }
          : { valid: false, code: 'UNAUTHORIZED_SENDER', message: 'Blocked' },
      winGetter: () => ({ id: 1 } as any),
      companionWinGetter: () => null,
      projectStorageGetter: () => projectStore,
      evidenceStorageGetter: () => evidenceStore,
    })

    // Unauthorized sender rejected
    await expect(handlers.get('portolan:projects:list')!({})).rejects.toThrow(/UNAUTHORIZED_SENDER/)

    allowSender = true
    const created = await handlers.get('portolan:projects:create-from-dossier')!(
      {},
      { dossierId: STARTER_PROJECT_CATALOGUE[0].id, variation: 'PORTFOLIO' }
    )
    expect(created.id).toBeTruthy()

    const mentor = await handlers.get('portolan:projects:mentor-start')!(
      {},
      {
        projectId: created.id,
        mode: 'MENTORSHIP',
        problemStatement: created.problemSummary,
        discipline: created.discipline,
      }
    )
    const advanced = await handlers.get('portolan:projects:mentor-advance')!(
      {},
      {
        sessionId: mentor.id,
        chosenApproachId: mentor.viableApproaches[0].id,
        studentRationale: 'Local SQLite fits single-user constraints.',
        finalizeAdr: true,
      }
    )
    expect(advanced.adr).toBeTruthy()

    const completed = await handlers.get('portolan:projects:complete-milestone')!(
      {},
      {
        projectId: created.id,
        milestoneId: created.milestones[0].id,
        evidenceRef: 'commit-1234',
        manualVerificationConfirmed: true,
        aiAssistedOnly: false,
      }
    )
    expect(completed.milestones[0].status).toBe('DONE')

    const qs = await handlers.get('portolan:projects:defense-questions')!(
      {},
      { projectId: created.id }
    )
    const assessment = await handlers.get('portolan:projects:defense-assess')!(
      {},
      {
        projectId: created.id,
        questionId: qs[0].id,
        responseText:
          'We chose this deterministic graph architecture because students need offline cycle detection with clear invariants. The trade-off is single-writer SQLite concurrency, which we mitigate via WAL transactions in the storage module and explicit table constraints. We validate all edges in our test suite before commit, though very large cyclic graphs remain a scalability risk.',
      }
    )
    expect(assessment.overallVerdict).toBe('STRONG')

    const abilities = await evidenceStore.listAbilities()
    expect(abilities.some((a) => a.evidenceLevel === 'APPLIED_UNFAMILIAR' && a.sourceKind === 'PROJECT')).toBe(true)
    expect(abilities.some((a) => a.evidenceLevel === 'EXPLAINED' && a.sourceKind === 'PROJECT')).toBe(true)

    const portfolio = await handlers.get('portolan:projects:portfolio-get')!(
      {},
      { projectId: created.id }
    )
    expect(portfolio.verifiedMilestonesCompleted).toBe(1)
    expect(portfolio.adrCount).toBe(1)

    // ADR revision, Retrospective, Unified Search, and Project Delete
    const revisedAdr = await handlers.get('portolan:projects:adr-revise')!(
      {},
      {
        projectId: created.id,
        adrId: advanced.adr.id,
        newApproach: 'Sharded SQLite WAL',
        trigger: '10x concurrency spike',
        reasoning: 'Reduces write lock contention.',
      }
    )
    expect(revisedAdr.revisionHistory.length).toBeGreaterThanOrEqual(1)

    const withRetro = await handlers.get('portolan:projects:record-retrospective')!(
      {},
      {
        projectId: created.id,
        whatWorked: 'Offline tests',
        whatBroke: 'Initial lock timeout',
        architecturalLessons: 'Use WAL mode',
        nextTimeChange: 'Benchmark earlier',
      }
    )
    expect(withRetro.retrospective?.architecturalLessons).toBe('Use WAL mode')

    const searchSvc = new UnifiedSearchService(db)
    const projSearch = searchSvc.search(created.title.split(' ')[0])
    expect(projSearch.items.some((i) => i.type === 'project')).toBe(true)
    const adrSearch = searchSvc.search('Sharded SQLite WAL')
    expect(adrSearch.items.some((i) => i.type === 'project' && i.title.startsWith('ADR:'))).toBe(true)

    const delRes = await handlers.get('portolan:projects:delete')!({}, { projectId: created.id })
    expect(delRes.deleted).toBe(true)
    expect(projectStore.getProject(created.id)).toBeNull()
  })

  it('Slice D hardening: excludes case-variant dirs, .ssh/.aws, id_ecdsa, and detects staleness without manifests', () => {
    const repoDir = path.join(tmpRoot, 'minimal-py-repo')
    fs.mkdirSync(path.join(repoDir, 'lib'), { recursive: true })
    fs.mkdirSync(path.join(repoDir, 'Node_Modules', 'pkg'), { recursive: true })
    fs.mkdirSync(path.join(repoDir, '.ssh'), { recursive: true })
    fs.mkdirSync(path.join(repoDir, '.aws'), { recursive: true })

    fs.writeFileSync(path.join(repoDir, 'lib', 'math.py'), 'def add(a, b):\n    return a + b\n')
    fs.writeFileSync(path.join(repoDir, 'Node_Modules', 'pkg', 'evil.js'), 'console.log(1)\n')
    fs.writeFileSync(path.join(repoDir, '.ssh', 'config'), 'Host *\n')
    fs.writeFileSync(path.join(repoDir, '.aws', 'credentials'), 'secret\n')
    fs.writeFileSync(path.join(repoDir, 'id_ecdsa'), 'PRIVATE KEY\n')
    fs.writeFileSync(path.join(repoDir, 'service-account-prod.json'), '{"private_key":"x"}\n')

    const idx = scanRepositoryReadOnly('proj-py', repoDir)
    expect(idx.manifests.length).toBe(0)
    expect(idx.entryPoints.length).toBe(0)
    expect(idx.stats.filesScanned).toBe(1)
    expect(idx.stats.filesSkippedSecret).toBe(2)
    expect(checkRepoIndexStaleness(idx).isStale).toBe(false)

    const future = new Date(Date.now() + 5000)
    fs.utimesSync(path.join(repoDir, 'lib', 'math.py'), future, future)
    expect(checkRepoIndexStaleness(idx).isStale).toBe(true)
  })

  it('Mid-flight IPC cancellation & CODE_GEN_ASSISTED defense evidence capping', async () => {
    const db = new DatabaseSync(':memory:')
    const projectStore = new SqliteProjectStorage(db)
    const evidenceStore = new SqliteEvidenceStorage(db)
    const handlers = new Map<string, (event: any, ...args: any[]) => Promise<any> | any>()

    registerProjectIpcHandlers({
      handle: (ch, fn) => handlers.set(ch, fn),
      validateSender: () => ({ valid: true }),
      winGetter: () => ({ id: 1 } as any),
      companionWinGetter: () => null,
      projectStorageGetter: () => projectStore,
      evidenceStorageGetter: () => evidenceStore,
    })

    const assistedProj = await handlers.get('portolan:projects:create-from-dossier')!(
      {},
      { dossierId: STARTER_PROJECT_CATALOGUE[0].id, variation: 'LEARNING', provenance: 'CODE_GEN_ASSISTED' }
    )

    // Create 40 files so async scan yields to event loop at least 4 times
    const largeRepo = path.join(tmpRoot, 'large-repo')
    fs.mkdirSync(path.join(largeRepo, 'src'), { recursive: true })
    for (let i = 0; i < 40; i++) {
      fs.writeFileSync(path.join(largeRepo, 'src', `mod${i}.ts`), `export const v${i} = ${i}\n`)
    }

    const scanPromise = handlers.get('portolan:projects:repo-index')!(
      {},
      { projectId: assistedProj.id, repoPath: largeRepo }
    )
    // Cancel mid-flight while async scan is yielding
    const cancelRes = await handlers.get('portolan:projects:repo-cancel')!(
      {},
      { projectId: assistedProj.id }
    )
    expect(cancelRes.cancelled).toBe(true)
    await expect(scanPromise).rejects.toThrow(/REPO_SCAN_CANCELLED/)

    // CODE_GEN_ASSISTED project defense must cap evidence at ASSISTED even on STRONG verdict
    const qs = await handlers.get('portolan:projects:defense-questions')!(
      {},
      { projectId: assistedProj.id }
    )
    const assessment = await handlers.get('portolan:projects:defense-assess')!(
      {},
      {
        projectId: assistedProj.id,
        questionId: qs[0].id,
        responseText:
          'We chose this deterministic graph architecture because students need offline cycle detection with clear invariants. The trade-off is single-writer SQLite concurrency, which we mitigate via WAL transactions in the storage module and explicit table constraints. We validate all edges in our test suite before commit, though very large cyclic graphs remain a scalability risk.',
      }
    )
    expect(assessment.overallVerdict).toBe('STRONG')
    const abilities = await evidenceStore.listAbilities()
    const defAbility = abilities.find((a) => a.artifactRef === assessment.id)
    expect(defAbility).toBeTruthy()
    expect(defAbility?.evidenceLevel).toBe('GUIDED_SOLVED')
    expect(defAbility?.assistanceLevel).toBe(3)
  })
})
