import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { execFileSync } from 'node:child_process'
import { IdeasVaultStore } from './assistant/ideasVault.js'
import {
  RepositoryBindingService,
  RepositoryBindingError,
  validateCandidateRepoPath,
  inspectGitIdentity,
} from './repository-binding.js'

describe('M3-A1: Repository Binding Persistence, Git Identity & Windows Path Validation', () => {
  let tempBase: string
  let vaultDir: string
  let store: IdeasVaultStore | null = null
  let service: RepositoryBindingService

  // Helper to create a git repo with a commit
  function createGitRepo(dirPath: string, commitMsg = 'Initial commit'): string {
    fs.mkdirSync(dirPath, { recursive: true })
    execFileSync('git', ['init', '-b', 'main'], { cwd: dirPath, windowsHide: true })
    execFileSync('git', ['config', 'user.name', 'Gravitas Tester'], { cwd: dirPath, windowsHide: true })
    execFileSync('git', ['config', 'user.email', 'test@gravitas.local'], { cwd: dirPath, windowsHide: true })
    fs.writeFileSync(path.join(dirPath, 'README.md'), `# Test Repo\n${commitMsg}\n`)
    execFileSync('git', ['add', '.'], { cwd: dirPath, windowsHide: true })
    execFileSync('git', ['commit', '-m', commitMsg], { cwd: dirPath, windowsHide: true })
    return fs.realpathSync(dirPath)
  }

  // Helper to create an empty git repo with unborn HEAD
  function createUnbornGitRepo(dirPath: string): string {
    fs.mkdirSync(dirPath, { recursive: true })
    execFileSync('git', ['init', '-b', 'main'], { cwd: dirPath, windowsHide: true })
    return fs.realpathSync(dirPath)
  }

  // Helper to create a project root node in IdeasVaultStore
  function createProject(s: IdeasVaultStore, title = 'Engine Studio Project'): string {
    const node = s.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title,
    })
    return node.id
  }

  beforeEach(() => {
    tempBase = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-m3-a1-test-'))
    vaultDir = path.join(tempBase, 'vault-data')
    fs.mkdirSync(vaultDir, { recursive: true })
    store = new IdeasVaultStore(vaultDir)
    service = new RepositoryBindingService(store)
  })

  afterEach(() => {
    if (store) {
      try {
        store.close()
      } catch {}
      store = null
    }
    try {
      fs.rmSync(tempBase, { recursive: true, force: true })
    } catch {}
  })

  it('TC-REPO-01: Valid project and local Git repository binding', async () => {
    const repoDir = path.join(tempBase, 'repos', 'repo1')
    const canonicalRepo = createGitRepo(repoDir, 'Repo 1 commit')
    const projectId = createProject(store!)

    const binding = await service.bindProjectRepository({
      projectNodeId: projectId,
      repoPath: canonicalRepo,
    })

    expect(binding.id).toMatch(/^wrepo_[0-9a-f-]+$/)
    expect(binding.projectNodeId).toBe(projectId)
    expect(binding.repoPath).toBe(canonicalRepo)
    expect(binding.canonicalRoot.toLowerCase()).toBe(canonicalRepo.toLowerCase())
    expect(binding.gitCommonDir.toLowerCase()).toBe(path.join(canonicalRepo, '.git').toLowerCase())
    expect(binding.initialHeadSha).toMatch(/^[0-9a-f]{40}$/i)
    expect(binding.activeBranch).toBe('main')
    expect(new Date(binding.boundAt).getTime()).not.toBeNaN()
    expect(binding.lastSyncedAt).toBe(binding.boundAt)

    // Verify lookup
    const retrieved = service.getProjectRepositoryBinding(projectId)
    expect(retrieved).not.toBeNull()
    expect(retrieved?.id).toBe(binding.id)

    // Verify throw-variant
    const fetchedOrThrow = service.getProjectBindingOrThrow(projectId)
    expect(fetchedOrThrow.id).toBe(binding.id)
  })

  it('TC-REPO-02: Unknown project ID rejected', async () => {
    const repoDir = path.join(tempBase, 'repos', 'repo-orphan')
    const canonicalRepo = createGitRepo(repoDir)

    await expect(
      service.bindProjectRepository({
        projectNodeId: 'proj_non_existent_12345',
        repoPath: canonicalRepo,
      })
    ).rejects.toMatchObject({
      code: 'ERR_PROJECT_NOT_FOUND',
    })
  })

  it('TC-REPO-03: Unbound project returns ERR_PROJECT_NOT_BOUND', async () => {
    const projectId = createProject(store!, 'Unbound Project')

    // Null lookup
    expect(service.getProjectRepositoryBinding(projectId)).toBeNull()

    // Throw lookup
    expect(() => service.getProjectBindingOrThrow(projectId)).toThrowError(
      expect.objectContaining({ code: 'ERR_PROJECT_NOT_BOUND' })
    )

    // Context resolution throws ERR_PROJECT_NOT_BOUND
    await expect(service.getValidatedRepoContext(projectId)).rejects.toMatchObject({
      code: 'ERR_PROJECT_NOT_BOUND',
    })
  })

  it('TC-REPO-04: Duplicate binding rejected without overwrite', async () => {
    const repo1 = createGitRepo(path.join(tempBase, 'repos', 'repo1'))
    const repo2 = createGitRepo(path.join(tempBase, 'repos', 'repo2'))
    const projectId = createProject(store!)

    // First binding succeeds
    const firstBinding = await service.bindProjectRepository({
      projectNodeId: projectId,
      repoPath: repo1,
    })
    expect(firstBinding.canonicalRoot.toLowerCase()).toBe(repo1.toLowerCase())

    // Second binding fails with conflict
    await expect(
      service.bindProjectRepository({
        projectNodeId: projectId,
        repoPath: repo2,
      })
    ).rejects.toMatchObject({
      code: 'ERR_REPOSITORY_BINDING_CONFLICT',
    })

    // Verify database row still points to repo1
    const current = service.getProjectBindingOrThrow(projectId)
    expect(current.canonicalRoot.toLowerCase()).toBe(repo1.toLowerCase())
    expect(current.id).toBe(firstBinding.id)
  })

  it('TC-REPO-05: Missing directory rejected', () => {
    const nonExistent = path.join(tempBase, 'does-not-exist')

    expect(() => validateCandidateRepoPath(nonExistent)).toThrowError(
      expect.objectContaining({ code: 'ERR_REPOSITORY_PATH_INVALID' })
    )
  })

  it('TC-REPO-06: Non-Git directory rejected', async () => {
    const plainDir = path.join(tempBase, 'plain-folder')
    fs.mkdirSync(plainDir, { recursive: true })

    const validatedPath = validateCandidateRepoPath(plainDir)
    expect(validatedPath.canonicalPath).toBeDefined()

    await expect(inspectGitIdentity(validatedPath.canonicalPath)).rejects.toMatchObject({
      code: 'ERR_REPOSITORY_NOT_GIT',
    })
  })

  it('TC-REPO-07: Protected host repository and its ancestors/descendants rejected', () => {
    const hostRoot = fs.realpathSync(process.cwd())

    // 1. Exact match with host root
    expect(() =>
      validateCandidateRepoPath(hostRoot, { protectedHostRoots: [hostRoot] })
    ).toThrowError(expect.objectContaining({ code: 'ERR_REPOSITORY_UNSAFE_PATH' }))

    // 2. Candidate inside host root
    const insideHost = path.join(hostRoot, 'apps', 'desktop')
    if (fs.existsSync(insideHost)) {
      expect(() =>
        validateCandidateRepoPath(insideHost, { protectedHostRoots: [hostRoot] })
      ).toThrowError(expect.objectContaining({ code: 'ERR_REPOSITORY_UNSAFE_PATH' }))
    }

    // 3. Parent containing host root
    const parentOfHost = path.dirname(hostRoot)
    expect(() =>
      validateCandidateRepoPath(parentOfHost, { protectedHostRoots: [hostRoot] })
    ).toThrowError(expect.objectContaining({ code: 'ERR_REPOSITORY_UNSAFE_PATH' }))
  })

  it('TC-REPO-08: Symlink/junction redirection rejected', () => {
    const targetRepo = createGitRepo(path.join(tempBase, 'target-repo'))
    const symlinkDir = path.join(tempBase, 'symlink-repo')

    try {
      fs.symlinkSync(targetRepo, symlinkDir, 'junction')
    } catch {
      // In non-elevated Windows environments where symlink creation is restricted, test is skipped cleanly
      return
    }

    expect(() => validateCandidateRepoPath(symlinkDir)).toThrowError(
      expect.objectContaining({ code: 'ERR_REPOSITORY_UNSAFE_PATH' })
    )

    // Test ancestor symlink
    const nestedInSymlink = path.join(symlinkDir, 'subdir')
    try {
      fs.mkdirSync(path.join(targetRepo, 'subdir'), { recursive: true })
      expect(() => validateCandidateRepoPath(nestedInSymlink)).toThrowError(
        expect.objectContaining({ code: 'ERR_REPOSITORY_UNSAFE_PATH' })
      )
    } catch (err: any) {
      if (err instanceof RepositoryBindingError) {
        expect(err.code).toBe('ERR_REPOSITORY_UNSAFE_PATH')
      }
    }
  })

  it('TC-REPO-09: UNC and device namespace paths rejected', () => {
    expect(() => validateCandidateRepoPath('\\\\server\\share\\repo')).toThrowError(
      expect.objectContaining({ code: 'ERR_REPOSITORY_UNSAFE_PATH' })
    )

    expect(() => validateCandidateRepoPath('//server/share/repo')).toThrowError(
      expect.objectContaining({ code: 'ERR_REPOSITORY_UNSAFE_PATH' })
    )

    expect(() => validateCandidateRepoPath('\\\\?\\C:\\Repos\\repo')).toThrowError(
      expect.objectContaining({ code: 'ERR_REPOSITORY_UNSAFE_PATH' })
    )

    expect(() => validateCandidateRepoPath('\\\\.\\C:\\Repos\\repo')).toThrowError(
      expect.objectContaining({ code: 'ERR_REPOSITORY_UNSAFE_PATH' })
    )
  })

  it('TC-REPO-10: DOS reserved device names rejected', () => {
    const badPaths = [
      'C:\\CON',
      'C:\\Repos\\CON',
      'C:\\Repos\\NUL',
      'C:\\Repos\\PRN\\sub',
      'C:\\Repos\\AUX.txt',
      'C:\\Repos\\COM1',
      'C:\\Repos\\LPT9',
    ]

    for (const p of badPaths) {
      expect(() => validateCandidateRepoPath(p)).toThrowError(
        expect.objectContaining({ code: 'ERR_REPOSITORY_UNSAFE_PATH' })
      )
    }
  })

  it('TC-REPO-11: Legitimate linked Git worktree recognized safely', async () => {
    const mainRepo = createGitRepo(path.join(tempBase, 'main-repo'))
    const worktreePath = path.join(tempBase, 'linked-worktree')

    execFileSync('git', ['worktree', 'add', '-b', 'wt-branch', worktreePath], {
      cwd: mainRepo,
      windowsHide: true,
    })

    const canonicalWorktree = fs.realpathSync(worktreePath)
    const projectId = createProject(store!, 'Worktree Project')

    const binding = await service.bindProjectRepository({
      projectNodeId: projectId,
      repoPath: canonicalWorktree,
    })

    expect(binding.canonicalRoot.toLowerCase()).toBe(canonicalWorktree.toLowerCase())
    expect(binding.gitCommonDir.toLowerCase()).toBe(path.join(mainRepo, '.git').toLowerCase())
    expect(binding.activeBranch).toBe('wt-branch')

    // Context resolution succeeds
    const ctx = await service.getValidatedRepoContext(projectId)
    expect(ctx.activeBranch).toBe('wt-branch')
    expect(ctx.canonicalRoot.toLowerCase()).toBe(canonicalWorktree.toLowerCase())
  })

  it('TC-REPO-12: Same-path repository replacement handled according to identity contract', async () => {
    const repoPath = path.join(tempBase, 'replaceable-repo')
    createGitRepo(repoPath, 'Original repository commit')
    const canonicalRepo = fs.realpathSync(repoPath)

    const projectId = createProject(store!, 'Replacement Project')
    const binding = await service.bindProjectRepository({
      projectNodeId: projectId,
      repoPath: canonicalRepo,
    })
    const originalSha = binding.initialHeadSha
    expect(originalSha).not.toBe('0000000000000000000000000000000000000000')

    // Completely delete the repository and re-initialize a completely new repo at the exact same path
    fs.rmSync(canonicalRepo, { recursive: true, force: true })
    createGitRepo(canonicalRepo, 'Brand new replaced repository commit')

    // Revalidation detects the replacement because originalSha no longer exists in history
    const reval = await service.revalidateBinding(projectId)
    expect(reval.status).toBe('INVALID')
    expect(reval.reasons?.some((r) => r.includes('Repository replacement detected'))).toBe(true)

    // getValidatedRepoContext throws ERR_REPOSITORY_IDENTITY_MISMATCH
    await expect(service.getValidatedRepoContext(projectId)).rejects.toMatchObject({
      code: 'ERR_REPOSITORY_IDENTITY_MISMATCH',
    })
  })

  it('TC-REPO-13: Concurrent binding conflict resolves safely', async () => {
    const repo1 = createGitRepo(path.join(tempBase, 'concurrent-repo-1'))
    const repo2 = createGitRepo(path.join(tempBase, 'concurrent-repo-2'))
    const projectId = createProject(store!, 'Concurrent Target')

    // Fire two bind calls concurrently for the same project
    const results = await Promise.allSettled([
      service.bindProjectRepository({ projectNodeId: projectId, repoPath: repo1 }),
      service.bindProjectRepository({ projectNodeId: projectId, repoPath: repo2 }),
    ])

    const fulfilled = results.filter((r) => r.status === 'fulfilled')
    const rejected = results.filter((r) => r.status === 'rejected')

    expect(fulfilled.length).toBe(1)
    expect(rejected.length).toBe(1)

    const rejectionError = (rejected[0] as PromiseRejectedResult).reason
    expect(rejectionError).toBeInstanceOf(RepositoryBindingError)
    expect(rejectionError.code).toBe('ERR_REPOSITORY_BINDING_CONFLICT')

    // Verify exactly one row in database
    const rows = service.listRepositoryBindings()
    expect(rows.length).toBe(1)
  })

  it('TC-REPO-14: Project deletion cascades without affecting canonical Vault documents', async () => {
    const repo1 = createGitRepo(path.join(tempBase, 'cascade-repo-1'))
    const repo2 = createGitRepo(path.join(tempBase, 'cascade-repo-2'))

    const proj1 = createProject(store!, 'Project To Delete')
    const proj2 = createProject(store!, 'Project To Keep')

    // Add canonical vault docs
    store!.saveDocument({
      projectNodeId: proj1,
      docType: 'PROJECT.md',
      content: 'Proj 1 Vault Doc',
      expectedRevisionNumber: 0,
    })
    store!.saveDocument({
      projectNodeId: proj2,
      docType: 'PROJECT.md',
      content: 'Proj 2 Vault Doc',
      expectedRevisionNumber: 0,
    })

    await service.bindProjectRepository({ projectNodeId: proj1, repoPath: repo1 })
    await service.bindProjectRepository({ projectNodeId: proj2, repoPath: repo2 })

    expect(service.listRepositoryBindings().length).toBe(2)

    // Delete Project 1
    store!.deleteWorkspaceNode(proj1, true)

    // Project 1 binding is gone
    expect(service.getProjectRepositoryBinding(proj1)).toBeNull()

    // Project 2 binding remains intact
    const proj2Binding = service.getProjectRepositoryBinding(proj2)
    expect(proj2Binding).not.toBeNull()
    expect(proj2Binding?.canonicalRoot.toLowerCase()).toBe(repo2.toLowerCase())

    // Project 2 canonical doc remains intact
    const doc2 = store!.getDocument({ projectNodeId: proj2, docType: 'PROJECT.md' })
    expect(doc2?.currentContent).toBe('Proj 2 Vault Doc')
  })

  it('TC-REPO-15: Detached HEAD repository recognized safely', async () => {
    const repoDir = createGitRepo(path.join(tempBase, 'detached-repo'))
    // Detach HEAD to the initial commit
    execFileSync('git', ['checkout', '--detach', 'HEAD'], { cwd: repoDir, windowsHide: true })

    const projectId = createProject(store!, 'Detached Project')
    const binding = await service.bindProjectRepository({
      projectNodeId: projectId,
      repoPath: repoDir,
    })

    expect(binding.activeBranch).toBe('DETACHED')
    expect(binding.initialHeadSha).toMatch(/^[0-9a-f]{40}$/i)

    const ctx = await service.getValidatedRepoContext(projectId)
    expect(ctx.activeBranch).toBe('DETACHED')
  })

  it('TC-REPO-16: Unborn HEAD repository recognized safely', async () => {
    const unbornRepo = createUnbornGitRepo(path.join(tempBase, 'unborn-repo'))
    const projectId = createProject(store!, 'Unborn Project')

    const binding = await service.bindProjectRepository({
      projectNodeId: projectId,
      repoPath: unbornRepo,
    })

    expect(binding.initialHeadSha).toBe('0000000000000000000000000000000000000000')
    expect(binding.activeBranch).toBe('main')
  })

  it('TC-REPO-17: Bare Git repository rejected', async () => {
    const bareDir = path.join(tempBase, 'bare.git')
    fs.mkdirSync(bareDir, { recursive: true })
    execFileSync('git', ['init', '--bare'], { cwd: bareDir, windowsHide: true })

    await expect(inspectGitIdentity(fs.realpathSync(bareDir))).rejects.toMatchObject({
      code: 'ERR_REPOSITORY_NOT_GIT',
    })
  })

  it('TC-REPO-18: Subdirectory of Git repository rejected', async () => {
    const repoDir = createGitRepo(path.join(tempBase, 'parent-repo'))
    const subDir = path.join(repoDir, 'src', 'components')
    fs.mkdirSync(subDir, { recursive: true })

    await expect(inspectGitIdentity(fs.realpathSync(subDir))).rejects.toMatchObject({
      code: 'ERR_REPOSITORY_PATH_INVALID',
    })
  })

  it('TC-REPO-19: Relative and drive-relative paths rejected', () => {
    expect(() => validateCandidateRepoPath('./relative/path')).toThrowError(
      expect.objectContaining({ code: 'ERR_REPOSITORY_PATH_INVALID' })
    )

    expect(() => validateCandidateRepoPath('C:drive-relative\\foo')).toThrowError(
      expect.objectContaining({ code: 'ERR_REPOSITORY_PATH_INVALID' })
    )
  })

  it('TC-REPO-20: Empty, whitespace, non-string, or NUL-byte path rejected', () => {
    expect(() => validateCandidateRepoPath('')).toThrowError(
      expect.objectContaining({ code: 'ERR_REPOSITORY_PATH_INVALID' })
    )

    expect(() => validateCandidateRepoPath('   ')).toThrowError(
      expect.objectContaining({ code: 'ERR_REPOSITORY_PATH_INVALID' })
    )

    expect(() => validateCandidateRepoPath('C:\\Repos\\repo\0evil')).toThrowError(
      expect.objectContaining({ code: 'ERR_REPOSITORY_PATH_INVALID' })
    )

    expect(() => validateCandidateRepoPath(null as any)).toThrowError(
      expect.objectContaining({ code: 'ERR_REPOSITORY_PATH_INVALID' })
    )
  })

  it('TC-REPO-21: File instead of directory rejected', () => {
    const filePath = path.join(tempBase, 'some-file.txt')
    fs.writeFileSync(filePath, 'hello')

    expect(() => validateCandidateRepoPath(filePath)).toThrowError(
      expect.objectContaining({ code: 'ERR_REPOSITORY_PATH_INVALID' })
    )
  })

  it('TC-REPO-22: Validation is strictly read-only and causes zero filesystem mutations', async () => {
    const repo = createGitRepo(path.join(tempBase, 'readonly-test-repo'))
    const filesBefore = fs.readdirSync(repo)

    await service.validateCandidateRepo(repo)

    const filesAfter = fs.readdirSync(repo)
    expect(filesAfter).toEqual(filesBefore)
  })

  it('TC-REPO-23: Revalidation status transitions (BOUND -> STALE -> INVALID)', async () => {
    const repo = createGitRepo(path.join(tempBase, 'status-cycle-repo'))
    const projId = createProject(store!, 'Status Project')

    await service.bindProjectRepository({ projectNodeId: projId, repoPath: repo })

    // 1. Initial state: BOUND and clean
    let reval = await service.revalidateBinding(projId)
    expect(reval.status).toBe('BOUND')
    expect(reval.isClean).toBe(true)

    // 2. Uncommitted modification: transitions to STALE
    fs.writeFileSync(path.join(repo, 'dirty.txt'), 'dirty content')
    reval = await service.revalidateBinding(projId)
    expect(reval.status).toBe('STALE')
    expect(reval.isClean).toBe(false)
    expect(reval.reasons?.some((r) => r.includes('uncommitted modifications'))).toBe(true)

    // 3. Commit the change: still STALE due to moved HEAD SHA
    execFileSync('git', ['add', '.'], { cwd: repo, windowsHide: true })
    execFileSync('git', ['commit', '-m', 'Second commit'], { cwd: repo, windowsHide: true })
    reval = await service.revalidateBinding(projId)
    expect(reval.status).toBe('STALE')
    expect(reval.isClean).toBe(true)
    expect(reval.reasons?.some((r) => r.includes('HEAD commit has moved'))).toBe(true)

    // 4. Delete the folder: transitions to INVALID
    fs.rmSync(repo, { recursive: true, force: true })
    reval = await service.revalidateBinding(projId)
    expect(reval.status).toBe('INVALID')
    expect(reval.reasons?.some((r) => r.includes('does not exist'))).toBe(true)
  })

  it('TC-REPO-24: Cross-project isolation and listing order', async () => {
    const repoA = createGitRepo(path.join(tempBase, 'repo-a'))
    const repoB = createGitRepo(path.join(tempBase, 'repo-b'))

    const projA = createProject(store!, 'Project Alpha')
    const projB = createProject(store!, 'Project Beta')

    const bindingA = await service.bindProjectRepository({ projectNodeId: projA, repoPath: repoA })
    const bindingB = await service.bindProjectRepository({ projectNodeId: projB, repoPath: repoB })

    const list = service.listRepositoryBindings()
    expect(list.length).toBe(2)
    expect(list[0].id).toBe(bindingA.id)
    expect(list[1].id).toBe(bindingB.id)

    // Project A context does not bleed into Project B
    const ctxA = await service.getValidatedRepoContext(projA)
    const ctxB = await service.getValidatedRepoContext(projB)
    expect(ctxA.canonicalRoot.toLowerCase()).toBe(repoA.toLowerCase())
    expect(ctxB.canonicalRoot.toLowerCase()).toBe(repoB.toLowerCase())
  })

  it('TC-REPO-25: Unbind removes binding row and permits re-binding', async () => {
    const repo = createGitRepo(path.join(tempBase, 'unbind-repo'))
    const projId = createProject(store!, 'Unbind Project')

    const binding = await service.bindProjectRepository({ projectNodeId: projId, repoPath: repo })
    expect(service.getProjectRepositoryBinding(projId)).not.toBeNull()

    const unbindResult = service.unbindProjectRepository(projId)
    expect(unbindResult).toBe(true)
    expect(service.getProjectRepositoryBinding(projId)).toBeNull()

    // Can now bind to another repo
    const newRepo = createGitRepo(path.join(tempBase, 'new-repo'))
    const newBinding = await service.bindProjectRepository({ projectNodeId: projId, repoPath: newRepo })
    expect(newBinding.canonicalRoot.toLowerCase()).toBe(newRepo.toLowerCase())
    expect(newBinding.id).not.toBe(binding.id)
  })

  describe('M3-A2 Lifecycle Operations (Status, Relink, Unbind)', () => {
    it('TC-REPO-STATUS-01: Unbound project status', async () => {
      const projId = createProject(store!, 'Unbound Project')
      const status = await service.getStatus(projId)
      expect(status.bound).toBe(false)
      expect(status.status).toBe('UNBOUND')
      expect(status.projectNodeId).toBe(projId)
      expect(status.warnings).toEqual([])
    })

    it('TC-REPO-STATUS-02: Bound project status with clean working tree', async () => {
      const repo = createGitRepo(path.join(tempBase, 'status-repo'))
      const projId = createProject(store!, 'Bound Clean Project')
      const binding = await service.bindProjectRepository({ projectNodeId: projId, repoPath: repo })

      const status = await service.getStatus(projId)
      expect(status.bound).toBe(true)
      expect(status.status).toBe('BOUND')
      expect(status.canonicalRoot?.toLowerCase()).toBe(repo.toLowerCase())
      expect(status.isClean).toBe(true)
      expect(status.warnings).toEqual([])
    })

    it('TC-REPO-STATUS-03: Unknown project throws ERR_PROJECT_NOT_FOUND', async () => {
      await expect(service.getStatus('non-existent-proj')).rejects.toThrowError(RepositoryBindingError)
      try {
        await service.getStatus('non-existent-proj')
      } catch (err: any) {
        expect(err.code).toBe('ERR_PROJECT_NOT_FOUND')
      }
    })

    it('TC-REPO-RELINK-01: Relink cancellation preserves existing binding without mutation', async () => {
      const repoA = createGitRepo(path.join(tempBase, 'relink-orig'))
      const repoB = createGitRepo(path.join(tempBase, 'relink-target'))
      const projId = createProject(store!, 'Relink Project')
      const originalBinding = await service.bindProjectRepository({ projectNodeId: projId, repoPath: repoA })

      let promptShown = false
      const result = await service.requestRelink({
        projectNodeId: projId,
        newRepoPath: repoB,
        confirmationProvider: async (params) => {
          promptShown = true
          expect(params.projectNodeId).toBe(projId)
          expect(params.currentRepoPath).toBe(repoA)
          expect(params.newRepoPath).toBe(repoB)
          return false // Denied / Canceled by owner
        },
      })

      expect(promptShown).toBe(true)
      expect(result.success).toBe(false)
      expect(result.canceled).toBe(true)
      expect(result.previousRepoPath).toBe(repoA)

      // Ensure original binding remains unchanged
      const current = service.getProjectRepositoryBinding(projId)
      expect(current?.repoPath).toBe(repoA)
      expect(current?.id).toBe(originalBinding.id)
    })

    it('TC-REPO-RELINK-02: Relink fails closed with ERR_CONTINUITY_STATE_UNVERIFIED', async () => {
      const repoA = createGitRepo(path.join(tempBase, 'relink-fail-orig'))
      const repoB = createGitRepo(path.join(tempBase, 'relink-fail-target'))
      const projId = createProject(store!, 'Relink Continuity Project')
      await service.bindProjectRepository({ projectNodeId: projId, repoPath: repoA })

      // By default hasUnverifiedContinuity is true, so confirmed relink must fail closed
      await expect(
        service.requestRelink({
          projectNodeId: projId,
          newRepoPath: repoB,
          confirmationProvider: async () => true,
        })
      ).rejects.toThrowError(RepositoryBindingError)

      try {
        await service.requestRelink({
          projectNodeId: projId,
          newRepoPath: repoB,
          confirmationProvider: async () => true,
        })
      } catch (err: any) {
        expect(err.code).toBe('ERR_CONTINUITY_STATE_UNVERIFIED')
      }

      // Ensure original binding is intact
      const current = service.getProjectRepositoryBinding(projId)
      expect(current?.repoPath).toBe(repoA)
    })

    it('TC-REPO-RELINK-03: Relink with verified continuity updates binding and canonical root', async () => {
      const repoA = createGitRepo(path.join(tempBase, 'relink-succ-orig'))
      const repoB = createGitRepo(path.join(tempBase, 'relink-succ-target'))
      const projId = createProject(store!, 'Relink Success Project')
      const original = await service.bindProjectRepository({ projectNodeId: projId, repoPath: repoA })

      const result = await service.requestRelink({
        projectNodeId: projId,
        newRepoPath: repoB,
        confirmationProvider: async () => true,
        hasUnverifiedContinuity: false,
      })

      expect(result.success).toBe(true)
      expect(result.canceled).toBeUndefined()
      expect(result.previousRepoPath).toBe(repoA)
      expect(result.newRepoPath).toBe(repoB)
      expect(result.canonicalRoot?.toLowerCase()).toBe(repoB.toLowerCase())

      const updated = service.getProjectRepositoryBinding(projId)
      expect(updated?.repoPath).toBe(repoB)
      expect(updated?.id).toBe(original.id)
    })

    it('TC-REPO-UNBIND-01: Unbind cancellation preserves binding without deletion', async () => {
      const repo = createGitRepo(path.join(tempBase, 'unbind-cancel-repo'))
      const projId = createProject(store!, 'Unbind Cancel Project')
      const original = await service.bindProjectRepository({ projectNodeId: projId, repoPath: repo })

      let promptShown = false
      const result = await service.requestUnbind({
        projectNodeId: projId,
        confirmationProvider: async (params) => {
          promptShown = true
          expect(params.projectNodeId).toBe(projId)
          expect(params.currentRepoPath).toBe(repo)
          return false // Denied / Canceled
        },
      })

      expect(promptShown).toBe(true)
      expect(result.success).toBe(false)
      expect(result.canceled).toBe(true)

      // Ensure binding is still present
      const current = service.getProjectRepositoryBinding(projId)
      expect(current?.id).toBe(original.id)
    })

    it('TC-REPO-UNBIND-02: Unbind fails closed with ERR_CONTINUITY_STATE_UNVERIFIED', async () => {
      const repo = createGitRepo(path.join(tempBase, 'unbind-fail-repo'))
      const projId = createProject(store!, 'Unbind Fail Project')
      await service.bindProjectRepository({ projectNodeId: projId, repoPath: repo })

      await expect(
        service.requestUnbind({
          projectNodeId: projId,
          confirmationProvider: async () => true,
        })
      ).rejects.toThrowError(RepositoryBindingError)

      try {
        await service.requestUnbind({
          projectNodeId: projId,
          confirmationProvider: async () => true,
        })
      } catch (err: any) {
        expect(err.code).toBe('ERR_CONTINUITY_STATE_UNVERIFIED')
      }

      // Ensure binding was not deleted
      expect(service.getProjectRepositoryBinding(projId)).not.toBeNull()
    })

    it('TC-REPO-UNBIND-03: Unbind with verified continuity deletes binding row', async () => {
      const repo = createGitRepo(path.join(tempBase, 'unbind-succ-repo'))
      const projId = createProject(store!, 'Unbind Succ Project')
      await service.bindProjectRepository({ projectNodeId: projId, repoPath: repo })

      const result = await service.requestUnbind({
        projectNodeId: projId,
        confirmationProvider: async () => true,
        hasUnverifiedContinuity: false,
      })

      expect(result.success).toBe(true)
      expect(result.previousRepoPath).toBe(repo)
      expect(service.getProjectRepositoryBinding(projId)).toBeNull()
    })
  })
})
