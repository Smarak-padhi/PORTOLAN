import * as fs from 'node:fs'
import * as path from 'node:path'
import * as crypto from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { DatabaseSync } from 'node:sqlite'
import type { IdeasVaultStore } from './assistant/ideasVault.js'

const execFileAsync = promisify(execFile)

export type RepositoryBindingErrorCode =
  | 'ERR_PROJECT_NOT_FOUND'
  | 'ERR_PROJECT_NOT_BOUND'
  | 'ERR_REPOSITORY_PATH_INVALID'
  | 'ERR_REPOSITORY_UNSAFE_PATH'
  | 'ERR_REPOSITORY_NOT_GIT'
  | 'ERR_REPOSITORY_IDENTITY_MISMATCH'
  | 'ERR_REPOSITORY_BINDING_CONFLICT'
  | 'ERR_REPOSITORY_VALIDATION_FAILED'
  | 'ERR_CONTINUITY_STATE_UNVERIFIED'
  | 'ERR_CONFIRMATION_DENIED'

export interface RepositoryBindingErrorDetails {
  readonly code: RepositoryBindingErrorCode
  readonly message: string
  readonly projectNodeId?: string
  readonly repoPath?: string
  readonly canonicalRoot?: string
  readonly details?: Record<string, unknown>
}

export class RepositoryBindingError extends Error {
  readonly code: RepositoryBindingErrorCode
  readonly details: RepositoryBindingErrorDetails

  constructor(details: RepositoryBindingErrorDetails) {
    super(details.message)
    this.name = 'RepositoryBindingError'
    this.code = details.code
    this.details = details
  }
}

export interface WorkspaceRepositoryBinding {
  readonly id: string
  readonly projectNodeId: string
  readonly repoPath: string
  readonly canonicalRoot: string
  readonly gitCommonDir: string
  readonly initialHeadSha: string
  readonly activeBranch: string
  readonly boundAt: string
  readonly lastSyncedAt: string
}

export interface ValidatedRepoContext {
  readonly bindingId: string
  readonly projectNodeId: string
  readonly repoPath: string
  readonly canonicalRoot: string
  readonly gitCommonDir: string
  readonly initialHeadSha: string
  readonly activeBranch: string
  readonly currentHeadSha: string
  readonly isClean?: boolean | undefined
}

export interface ValidatedPathResult {
  readonly rawPath: string
  readonly resolvedPath: string
  readonly canonicalPath: string
}

export interface GitIdentityResult {
  readonly canonicalRoot: string
  readonly gitCommonDir: string
  readonly headSha: string
  readonly activeBranch: string
  readonly isBare: boolean
  readonly isClean: boolean
  readonly isWorktree: boolean
}

export interface ValidatedCandidateRepo {
  readonly pathResult: ValidatedPathResult
  readonly gitIdentity: GitIdentityResult
}

export interface RevalidationResult {
  readonly status: 'BOUND' | 'STALE' | 'INVALID'
  readonly binding: WorkspaceRepositoryBinding
  readonly currentBranch?: string
  readonly currentHeadSha?: string
  readonly isClean?: boolean
  readonly reasons?: readonly string[]
}

export interface PathValidationOptions {
  readonly protectedHostRoots?: readonly string[]
}

export interface GitExecutionOptions {
  readonly timeoutMs?: number
}

export interface RepositoryBindingServiceOptions {
  readonly protectedHostRoots?: readonly string[]
  readonly gitTimeoutMs?: number
}

export interface BindRepositoryInput {
  readonly projectNodeId: string
  readonly repoPath: string
}

export interface WorkspaceRepositoryStatusResult {
  readonly bound: boolean
  readonly projectNodeId: string
  readonly status?: 'BOUND' | 'STALE' | 'INVALID' | 'UNBOUND' | undefined
  readonly repoPath?: string | undefined
  readonly canonicalRoot?: string | undefined
  readonly activeBranch?: string | undefined
  readonly headSha?: string | undefined
  readonly isClean?: boolean | undefined
  readonly warnings: readonly string[]
  readonly error?: string | undefined
}

export interface RelinkRepositoryResult {
  readonly success: boolean
  readonly projectNodeId: string
  readonly previousRepoPath?: string | undefined
  readonly newRepoPath?: string | undefined
  readonly canonicalRoot?: string | undefined
  readonly canceled?: boolean | undefined
  readonly blocked?: boolean | undefined
  readonly code?: string | undefined
  readonly message?: string | undefined
}

export interface UnbindRepositoryResult {
  readonly success: boolean
  readonly projectNodeId: string
  readonly previousRepoPath?: string | undefined
  readonly canceled?: boolean | undefined
  readonly blocked?: boolean | undefined
  readonly code?: string | undefined
  readonly message?: string | undefined
}

/**
 * Validates a candidate repository directory path on Windows and POSIX.
 * Enforces multi-layer security constraints:
 * - Rejects empty/whitespace and NUL bytes
 * - Rejects UNC network paths (\\server\share, //server/share)
 * - Rejects Windows device namespaces (\\?\, \\.\)
 * - Rejects non-absolute or drive-relative paths (C:foo, \foo)
 * - Rejects DOS reserved device names (CON, NUL, AUX, PRN, COM1-9, LPT1-9)
 * - Rejects nonexistent directories, regular files, and symlinks/junctions
 * - Rejects ancestor directory symlinks/junctions
 * - Rejects protected host repository and its ancestors/descendants
 */
export function validateCandidateRepoPath(
  candidatePath: string,
  options?: PathValidationOptions
): ValidatedPathResult {
  if (typeof candidatePath !== 'string') {
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_PATH_INVALID',
      message: 'Candidate repository path must be a string',
      repoPath: String(candidatePath),
    })
  }

  const trimmed = candidatePath.trim()
  if (trimmed.length === 0) {
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_PATH_INVALID',
      message: 'Candidate repository path cannot be empty or whitespace',
      repoPath: candidatePath,
    })
  }

  if (trimmed.includes('\0')) {
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_PATH_INVALID',
      message: 'Candidate repository path cannot contain NUL bytes',
      repoPath: candidatePath,
    })
  }

  // Layer 2: Reject Windows UNC & Network Paths
  if (trimmed.startsWith('\\\\') || trimmed.startsWith('//')) {
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_UNSAFE_PATH',
      message: 'UNC network paths are strictly forbidden',
      repoPath: candidatePath,
    })
  }

  // Layer 3: Reject Windows Device Namespaces (\\?\ and \\.\)
  if (/^[\\/]{2}[?.][\\/]/.test(trimmed)) {
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_UNSAFE_PATH',
      message: 'Windows device namespaces (\\\\?\\ and \\\\.\\) are strictly forbidden',
      repoPath: candidatePath,
    })
  }

  // Layer 4: Reject Relative & Drive-Relative Paths
  if (!path.isAbsolute(trimmed)) {
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_PATH_INVALID',
      message: 'Candidate repository path must be an absolute path',
      repoPath: candidatePath,
    })
  }

  // Windows drive-letter checking (e.g. C:foo without slash is drive-relative)
  if (/^[a-zA-Z]:/.test(trimmed) && !/^[a-zA-Z]:[\\/]/.test(trimmed)) {
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_PATH_INVALID',
      message: 'Drive-relative paths without a root slash are forbidden',
      repoPath: candidatePath,
    })
  }

  // If on Windows, enforce drive-letter root (not rooted without drive e.g. \foo)
  if (process.platform === 'win32' && !/^[a-zA-Z]:[\\/]/.test(trimmed)) {
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_PATH_INVALID',
      message: 'Candidate repository path on Windows must include a drive letter',
      repoPath: candidatePath,
    })
  }

  // Layer 5: Reject DOS Reserved Device Names in any path component
  const segments = trimmed.split(/[\\/]+/)
  const dosDevicePattern = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\..*)?$/i
  for (const seg of segments) {
    if (dosDevicePattern.test(seg)) {
      throw new RepositoryBindingError({
        code: 'ERR_REPOSITORY_UNSAFE_PATH',
        message: `Reserved DOS device name "${seg}" is strictly forbidden`,
        repoPath: candidatePath,
      })
    }
  }

  // Layer 6: Filesystem Existence & Type Checks
  const resolved = path.resolve(trimmed)
  if (!fs.existsSync(resolved)) {
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_PATH_INVALID',
      message: `Directory does not exist: ${resolved}`,
      repoPath: candidatePath,
    })
  }

  let lstat: fs.Stats
  try {
    lstat = fs.lstatSync(resolved)
  } catch (err: any) {
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_PATH_INVALID',
      message: `Failed to inspect target path: ${err.message}`,
      repoPath: candidatePath,
    })
  }

  if (lstat.isSymbolicLink()) {
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_UNSAFE_PATH',
      message: 'Symbolic links and junctions are forbidden for repository roots',
      repoPath: candidatePath,
    })
  }

  if (!lstat.isDirectory()) {
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_PATH_INVALID',
      message: `Target path must be a directory, not a file: ${resolved}`,
      repoPath: candidatePath,
    })
  }

  // Layer 7: Ancestor Reparse-Point / Junction Inspection
  let currentAncestor = path.dirname(resolved)
  while (currentAncestor && currentAncestor !== path.dirname(currentAncestor)) {
    if (fs.existsSync(currentAncestor)) {
      try {
        const ancestorStat = fs.lstatSync(currentAncestor)
        if (ancestorStat.isSymbolicLink()) {
          throw new RepositoryBindingError({
            code: 'ERR_REPOSITORY_UNSAFE_PATH',
            message: `Ancestor directory "${currentAncestor}" is a symbolic link or junction`,
            repoPath: candidatePath,
          })
        }
      } catch (err: any) {
        if (err instanceof RepositoryBindingError) throw err
      }
    }
    currentAncestor = path.dirname(currentAncestor)
  }

  // Layer 8: Native Canonicalization
  let canonical: string
  try {
    canonical = fs.realpathSync.native ? fs.realpathSync.native(resolved) : fs.realpathSync(resolved)
  } catch (err: any) {
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_PATH_INVALID',
      message: `Failed to canonicalize path: ${err.message}`,
      repoPath: candidatePath,
    })
  }

  // Layer 9: Protected Host Repository Defense
  const hostRoots: string[] = []
  if (options?.protectedHostRoots && options.protectedHostRoots.length > 0) {
    for (const r of options.protectedHostRoots) {
      if (r && typeof r === 'string') {
        try {
          hostRoots.push(fs.realpathSync.native ? fs.realpathSync.native(r) : fs.realpathSync(r))
        } catch {
          hostRoots.push(path.resolve(r))
        }
      }
    }
  } else {
    try {
      hostRoots.push(fs.realpathSync(process.cwd()))
    } catch {}
    try {
      hostRoots.push(fs.realpathSync(path.resolve(__dirname, '../../../..')))
    } catch {}
  }

  const canonicalLower = canonical.toLowerCase()
  for (const host of hostRoots) {
    const hostLower = host.toLowerCase()
    // Exact match
    if (canonicalLower === hostLower) {
      throw new RepositoryBindingError({
        code: 'ERR_REPOSITORY_UNSAFE_PATH',
        message: 'Cannot bind to protected GRAVITAS host repository',
        repoPath: candidatePath,
        canonicalRoot: canonical,
      })
    }
    // Candidate inside host repository
    const relInside = path.relative(hostLower, canonicalLower)
    if (!relInside.startsWith('..') && !path.isAbsolute(relInside) && relInside !== '') {
      throw new RepositoryBindingError({
        code: 'ERR_REPOSITORY_UNSAFE_PATH',
        message: 'Cannot bind inside protected GRAVITAS host repository',
        repoPath: candidatePath,
        canonicalRoot: canonical,
      })
    }
    // Candidate is an ancestor/parent containing host repository
    const relParent = path.relative(canonicalLower, hostLower)
    if (!relParent.startsWith('..') && !path.isAbsolute(relParent) && relParent !== '') {
      throw new RepositoryBindingError({
        code: 'ERR_REPOSITORY_UNSAFE_PATH',
        message: 'Cannot bind to parent directory containing protected GRAVITAS host repository',
        repoPath: candidatePath,
        canonicalRoot: canonical,
      })
    }
  }

  return {
    rawPath: candidatePath,
    resolvedPath: resolved,
    canonicalPath: canonical,
  }
}

/**
 * Runs a read-only Git command with argument arrays, bounded timeout, and maxBuffer.
 * Enforces:
 * - No shell: true
 * - No remote or mutating commands
 * - Explicit error translation for missing git (ENOENT) and timeouts
 */
async function runGit(
  args: readonly string[],
  cwd: string,
  timeoutMs = 5000
): Promise<{ stdout: string; stderr: string }> {
  try {
    return await execFileAsync('git', args, {
      cwd,
      timeout: timeoutMs,
      maxBuffer: 1024 * 1024,
      windowsHide: true,
    })
  } catch (err: any) {
    if (err.code === 'ENOENT') {
      throw new RepositoryBindingError({
        code: 'ERR_REPOSITORY_VALIDATION_FAILED',
        message: 'Git executable not found in PATH',
      })
    }
    if (err.killed || err.code === 'ETIMEDOUT') {
      throw new RepositoryBindingError({
        code: 'ERR_REPOSITORY_VALIDATION_FAILED',
        message: 'Git operation timed out',
      })
    }
    throw err
  }
}

/**
 * Inspects Git repository identity and integrity for a validated canonical root.
 * Validates:
 * - .git existence (.git directory for main repo or .git file for linked worktree)
 * - Not a bare repository
 * - Canonical root matches Git show-toplevel
 * - Resolves Git common directory
 * - Captures initial HEAD SHA and active branch (or unborn/detached state)
 * - Captures working tree clean status
 */
export async function inspectGitIdentity(
  canonicalRoot: string,
  options?: GitExecutionOptions
): Promise<GitIdentityResult> {
  const timeout = options?.timeoutMs ?? 5000

  // 1. Working tree top-level verification (also verifies if path is inside any Git repo)
  let showTopLevelCanonical: string
  try {
    const { stdout } = await runGit(['-C', canonicalRoot, 'rev-parse', '--show-toplevel'], canonicalRoot, timeout)
    const rawTop = stdout.trim()
    showTopLevelCanonical = fs.realpathSync(rawTop)
  } catch (err: any) {
    if (err instanceof RepositoryBindingError) throw err
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_NOT_GIT',
      message: `Failed to query Git top-level directory or directory is not a Git repository: ${err.message}`,
      canonicalRoot,
    })
  }

  if (showTopLevelCanonical.toLowerCase() !== canonicalRoot.toLowerCase()) {
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_PATH_INVALID',
      message: `Selected path is a subdirectory of a Git repository (${showTopLevelCanonical}), not the repository root`,
      canonicalRoot,
    })
  }

  // 2. Direct .git presence at repository root
  const gitEntry = path.join(canonicalRoot, '.git')
  if (!fs.existsSync(gitEntry)) {
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_NOT_GIT',
      message: `Directory does not contain a .git entry: ${canonicalRoot}`,
      canonicalRoot,
    })
  }

  // 3. Bare repository check
  let isBare = false
  try {
    const { stdout } = await runGit(['-C', canonicalRoot, 'rev-parse', '--is-bare-repository'], canonicalRoot, timeout)
    isBare = stdout.trim() === 'true'
  } catch (err: any) {
    if (err instanceof RepositoryBindingError) throw err
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_NOT_GIT',
      message: `Failed to determine if repository is bare: ${err.message}`,
      canonicalRoot,
    })
  }

  if (isBare) {
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_NOT_GIT',
      message: 'Bare Git repositories are not supported; a working tree is required',
      canonicalRoot,
    })
  }

  // 3. Git common directory resolution
  let gitCommonDirCanonical: string
  try {
    const { stdout } = await runGit(['-C', canonicalRoot, 'rev-parse', '--git-common-dir'], canonicalRoot, timeout)
    const rawCommon = stdout.trim()
    const resolvedCommon = path.resolve(canonicalRoot, rawCommon)
    gitCommonDirCanonical = fs.realpathSync(resolvedCommon)
  } catch (err: any) {
    if (err instanceof RepositoryBindingError) throw err
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_NOT_GIT',
      message: `Failed to query Git common directory: ${err.message}`,
      canonicalRoot,
    })
  }

  // 4. Linked worktree check
  let isWorktree = false
  try {
    const stat = fs.statSync(gitEntry)
    isWorktree = stat.isFile()
  } catch {}

  // 5. Commit HEAD SHA
  let headSha = '0000000000000000000000000000000000000000'
  try {
    const { stdout } = await runGit(['-C', canonicalRoot, 'rev-parse', 'HEAD'], canonicalRoot, timeout)
    const trimmedSha = stdout.trim()
    if (/^[0-9a-f]{40}$/i.test(trimmedSha)) {
      headSha = trimmedSha
    }
  } catch {
    // Unborn HEAD on an initialized repository without commits
    headSha = '0000000000000000000000000000000000000000'
  }

  // 6. Active branch name
  let activeBranch = 'main'
  try {
    const { stdout } = await runGit(['-C', canonicalRoot, 'symbolic-ref', '--short', 'HEAD'], canonicalRoot, timeout)
    activeBranch = stdout.trim()
  } catch {
    // Could be detached HEAD or unborn branch
    try {
      const { stdout } = await runGit(['-C', canonicalRoot, 'rev-parse', '--abbrev-ref', 'HEAD'], canonicalRoot, timeout)
      const abbrev = stdout.trim()
      if (abbrev === 'HEAD') {
        activeBranch = 'DETACHED'
      } else if (abbrev.length > 0) {
        activeBranch = abbrev
      }
    } catch {
      activeBranch = 'UNBORN'
    }
  }

  // 7. Working tree cleanliness
  let isClean = true
  try {
    const { stdout } = await runGit(['-C', canonicalRoot, 'status', '--porcelain'], canonicalRoot, timeout)
    isClean = stdout.trim().length === 0
  } catch {
    isClean = false
  }

  return {
    canonicalRoot,
    gitCommonDir: gitCommonDirCanonical,
    headSha,
    activeBranch,
    isBare: false,
    isClean,
    isWorktree,
  }
}

/**
 * Manages transactional repository binding persistence and inspection for IdeasVaultStore projects.
 */
export class RepositoryBindingService {
  private readonly db: DatabaseSync
  private readonly options?: RepositoryBindingServiceOptions

  constructor(
    private readonly vaultStore: IdeasVaultStore,
    options?: RepositoryBindingServiceOptions
  ) {
    this.db = vaultStore.getDatabase()
    this.options = options
  }

  /**
   * Validates a candidate repository path and inspects its Git identity without persisting.
   * Completely read-only with zero filesystem mutations.
   */
  public async validateCandidateRepo(candidatePath: string): Promise<ValidatedCandidateRepo> {
    const pathResult = validateCandidateRepoPath(candidatePath, {
      protectedHostRoots: this.options?.protectedHostRoots,
    })
    const gitIdentity = await inspectGitIdentity(pathResult.canonicalPath, {
      timeoutMs: this.options?.gitTimeoutMs,
    })
    return { pathResult, gitIdentity }
  }

  /**
   * Transactionally binds an existing Vault project to a validated local Git repository.
   * Enforces:
   * - Project node must exist
   * - Project must not already be bound (fails closed with ERR_REPOSITORY_BINDING_CONFLICT)
   * - Re-validates path and identity immediately before persistence
   * - Atomic insertion inside BEGIN IMMEDIATE TRANSACTION
   */
  public async bindProjectRepository(input: BindRepositoryInput): Promise<WorkspaceRepositoryBinding> {
    if (!input || typeof input.projectNodeId !== 'string' || input.projectNodeId.trim().length === 0) {
      throw new RepositoryBindingError({
        code: 'ERR_PROJECT_NOT_FOUND',
        message: 'projectNodeId must be a non-empty string',
        projectNodeId: input?.projectNodeId,
      })
    }

    const trimmedProjectId = input.projectNodeId.trim()

    // 1. Verify project node exists
    const projectNode = this.vaultStore.getWorkspaceNode(trimmedProjectId)
    if (!projectNode) {
      throw new RepositoryBindingError({
        code: 'ERR_PROJECT_NOT_FOUND',
        message: `Project node "${trimmedProjectId}" does not exist in workspace`,
        projectNodeId: trimmedProjectId,
      })
    }

    // 2. Verify project is not already bound
    const existing = this.getProjectRepositoryBinding(trimmedProjectId)
    if (existing) {
      throw new RepositoryBindingError({
        code: 'ERR_REPOSITORY_BINDING_CONFLICT',
        message: `Project "${trimmedProjectId}" is already bound to repository: ${existing.canonicalRoot}`,
        projectNodeId: trimmedProjectId,
        canonicalRoot: existing.canonicalRoot,
      })
    }

    // 3. Validate candidate path & Git identity
    const validated = await this.validateCandidateRepo(input.repoPath)

    // 4. Re-check path immediately before transaction to minimize TOCTOU window
    const recheckedPath = validateCandidateRepoPath(input.repoPath, {
      protectedHostRoots: this.options?.protectedHostRoots,
    })
    if (recheckedPath.canonicalPath.toLowerCase() !== validated.pathResult.canonicalPath.toLowerCase()) {
      throw new RepositoryBindingError({
        code: 'ERR_REPOSITORY_VALIDATION_FAILED',
        message: 'Path canonicalization drifted between validation and persistence',
        repoPath: input.repoPath,
      })
    }

    // 5. Transactional insert
    const txRunner = this.vaultStore.getTransactionRunner()
    const bindingId = `wrepo_${crypto.randomUUID()}`
    const now = new Date().toISOString()

    return txRunner.execute(this.db, () => {
      // Re-verify inside transaction to defeat concurrency races
      const insideExisting = this.db
        .prepare('SELECT id FROM workspace_repositories WHERE project_node_id = ?;')
        .get(trimmedProjectId) as { id?: string } | undefined

      if (insideExisting) {
        throw new RepositoryBindingError({
          code: 'ERR_REPOSITORY_BINDING_CONFLICT',
          message: `Project "${trimmedProjectId}" is already bound to a repository (concurrent conflict)`,
          projectNodeId: trimmedProjectId,
        })
      }

      const stmt = this.db.prepare(`
        INSERT INTO workspace_repositories (
          id, project_node_id, repo_path, canonical_root, git_common_dir,
          initial_head_sha, active_branch, bound_at, last_synced_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);
      `)

      stmt.run(
        bindingId,
        trimmedProjectId,
        input.repoPath,
        validated.pathResult.canonicalPath,
        validated.gitIdentity.gitCommonDir,
        validated.gitIdentity.headSha,
        validated.gitIdentity.activeBranch,
        now,
        now
      )

      return {
        id: bindingId,
        projectNodeId: trimmedProjectId,
        repoPath: input.repoPath,
        canonicalRoot: validated.pathResult.canonicalPath,
        gitCommonDir: validated.gitIdentity.gitCommonDir,
        initialHeadSha: validated.gitIdentity.headSha,
        activeBranch: validated.gitIdentity.activeBranch,
        boundAt: now,
        lastSyncedAt: now,
      }
    })
  }

  /**
   * Retrieves the repository binding for a project, or null if unbound.
   */
  public getProjectRepositoryBinding(projectNodeId: string): WorkspaceRepositoryBinding | null {
    if (!projectNodeId || typeof projectNodeId !== 'string') return null
    const row = this.db
      .prepare('SELECT * FROM workspace_repositories WHERE project_node_id = ?;')
      .get(projectNodeId.trim()) as Record<string, unknown> | undefined

    return row ? this.mapRowToBinding(row) : null
  }

  public getBinding(projectNodeId: string): WorkspaceRepositoryBinding | null {
    return this.getProjectRepositoryBinding(projectNodeId)
  }

  public async bindRepository(projectNodeId: string, repoPath: string): Promise<WorkspaceRepositoryBinding> {
    return this.bindProjectRepository({ projectNodeId, repoPath })
  }

  /**
   * Retrieves the repository binding for a project, throwing ERR_PROJECT_NOT_BOUND if unbound
   * or ERR_PROJECT_NOT_FOUND if the project node does not exist.
   */
  public getProjectBindingOrThrow(projectNodeId: string): WorkspaceRepositoryBinding {
    if (!projectNodeId || typeof projectNodeId !== 'string') {
      throw new RepositoryBindingError({
        code: 'ERR_PROJECT_NOT_FOUND',
        message: 'projectNodeId must be a non-empty string',
        projectNodeId: String(projectNodeId),
      })
    }

    const trimmed = projectNodeId.trim()
    const node = this.vaultStore.getWorkspaceNode(trimmed)
    if (!node) {
      throw new RepositoryBindingError({
        code: 'ERR_PROJECT_NOT_FOUND',
        message: `Project node "${trimmed}" does not exist in workspace`,
        projectNodeId: trimmed,
      })
    }

    const binding = this.getProjectRepositoryBinding(trimmed)
    if (!binding) {
      throw new RepositoryBindingError({
        code: 'ERR_PROJECT_NOT_BOUND',
        message: `Project "${trimmed}" has no bound Git repository`,
        projectNodeId: trimmed,
      })
    }

    return binding
  }

  /**
   * Lists all repository bindings ordered by bound_at ascending.
   */
  public listRepositoryBindings(): readonly WorkspaceRepositoryBinding[] {
    const rows = this.db
      .prepare('SELECT * FROM workspace_repositories ORDER BY bound_at ASC;')
      .all() as Array<Record<string, unknown>>

    return rows.map((r) => this.mapRowToBinding(r))
  }

  /**
   * Revalidates an existing project binding against the live filesystem and Git state.
   * Detects:
   * - Missing or deleted directories (INVALID)
   * - Non-directories or symlink conversions (INVALID)
   * - Missing .git metadata (INVALID)
   * - Git common directory mismatch (INVALID)
   * - Same-path repository replacement where the initial commit no longer exists in history (INVALID)
   * - Branch changes or dirty worktree (STALE)
   * - Untouched, clean repository (BOUND)
   * Updates last_synced_at timestamp on valid bindings.
   */
  public async revalidateBinding(projectNodeId: string): Promise<RevalidationResult> {
    const binding = this.getProjectBindingOrThrow(projectNodeId)
    const reasons: string[] = []

    // 1. Check directory existence on disk
    if (!fs.existsSync(binding.canonicalRoot)) {
      return {
        status: 'INVALID',
        binding,
        reasons: [`Repository directory does not exist: ${binding.canonicalRoot}`],
      }
    }

    // 2. Check if still directory and not a symlink/junction
    let stat: fs.Stats
    try {
      stat = fs.lstatSync(binding.canonicalRoot)
    } catch (err: any) {
      return {
        status: 'INVALID',
        binding,
        reasons: [`Failed to inspect directory: ${err.message}`],
      }
    }

    if (stat.isSymbolicLink()) {
      return {
        status: 'INVALID',
        binding,
        reasons: ['Repository root has been converted to a symbolic link or junction'],
      }
    }

    if (!stat.isDirectory()) {
      return {
        status: 'INVALID',
        binding,
        reasons: ['Target path is no longer a directory'],
      }
    }

    // 3. Check .git entry
    const gitEntry = path.join(binding.canonicalRoot, '.git')
    if (!fs.existsSync(gitEntry)) {
      return {
        status: 'INVALID',
        binding,
        reasons: ['.git metadata missing from repository root'],
      }
    }

    const timeout = this.options?.gitTimeoutMs ?? 5000

    // 4. Check Git common directory
    let currentCommonDirCanonical: string
    try {
      const { stdout } = await runGit(['-C', binding.canonicalRoot, 'rev-parse', '--git-common-dir'], binding.canonicalRoot, timeout)
      const resolvedCommon = path.resolve(binding.canonicalRoot, stdout.trim())
      currentCommonDirCanonical = fs.realpathSync(resolvedCommon)
    } catch (err: any) {
      return {
        status: 'INVALID',
        binding,
        reasons: [`Failed to query Git common directory: ${err.message}`],
      }
    }

    if (currentCommonDirCanonical.toLowerCase() !== binding.gitCommonDir.toLowerCase()) {
      return {
        status: 'INVALID',
        binding,
        reasons: [
          `Git common directory mismatch: expected ${binding.gitCommonDir}, found ${currentCommonDirCanonical}`,
        ],
      }
    }

    // 5. Same-Path Repository Replacement Detection
    // If the binding was established with a commit SHA, check that the initial commit exists in the repo
    if (binding.initialHeadSha && binding.initialHeadSha !== '0000000000000000000000000000000000000000') {
      try {
        await runGit(['-C', binding.canonicalRoot, 'cat-file', '-e', `${binding.initialHeadSha}^{commit}`], binding.canonicalRoot, timeout)
      } catch {
        return {
          status: 'INVALID',
          binding,
          reasons: [
            `Repository replacement detected: initial commit ${binding.initialHeadSha} does not exist in repository object database`,
          ],
        }
      }
    }

    // 6. Query current branch, HEAD, and dirty state
    let currentHeadSha = '0000000000000000000000000000000000000000'
    try {
      const { stdout } = await runGit(['-C', binding.canonicalRoot, 'rev-parse', 'HEAD'], binding.canonicalRoot, timeout)
      currentHeadSha = stdout.trim()
    } catch {}

    let currentBranch = binding.activeBranch
    try {
      const { stdout } = await runGit(['-C', binding.canonicalRoot, 'symbolic-ref', '--short', 'HEAD'], binding.canonicalRoot, timeout)
      currentBranch = stdout.trim()
    } catch {
      try {
        const { stdout } = await runGit(['-C', binding.canonicalRoot, 'rev-parse', '--abbrev-ref', 'HEAD'], binding.canonicalRoot, timeout)
        const abbrev = stdout.trim()
        if (abbrev === 'HEAD') currentBranch = 'DETACHED'
      } catch {}
    }

    let isClean = true
    try {
      const { stdout } = await runGit(['-C', binding.canonicalRoot, 'status', '--porcelain'], binding.canonicalRoot, timeout)
      isClean = stdout.trim().length === 0
    } catch {
      isClean = false
    }

    // Update last_synced_at
    const now = new Date().toISOString()
    try {
      this.db
        .prepare('UPDATE workspace_repositories SET last_synced_at = ? WHERE id = ?;')
        .run(now, binding.id)
    } catch {}

    const updatedBinding: WorkspaceRepositoryBinding = {
      ...binding,
      lastSyncedAt: now,
    }

    if (currentHeadSha !== binding.initialHeadSha) {
      reasons.push(`HEAD commit has moved from ${binding.initialHeadSha} to ${currentHeadSha}`)
    }
    if (currentBranch !== binding.activeBranch) {
      reasons.push(`Active branch changed from ${binding.activeBranch} to ${currentBranch}`)
    }
    if (!isClean) {
      reasons.push('Working tree has uncommitted modifications')
    }

    if (reasons.length > 0) {
      return {
        status: 'STALE',
        binding: updatedBinding,
        currentBranch,
        currentHeadSha,
        isClean,
        reasons,
      }
    }

    return {
      status: 'BOUND',
      binding: updatedBinding,
      currentBranch,
      currentHeadSha,
      isClean,
    }
  }

  /**
   * Resolves a trusted, validated repository context for a project.
   * Throws ERR_PROJECT_NOT_BOUND if unbound, or ERR_REPOSITORY_VALIDATION_FAILED /
   * ERR_REPOSITORY_IDENTITY_MISMATCH if revalidation fails.
   */
  public async getValidatedRepoContext(projectNodeId: string): Promise<ValidatedRepoContext> {
    const reval = await this.revalidateBinding(projectNodeId)
    if (reval.status === 'INVALID') {
      const isReplacement = reval.reasons?.some((r) => r.includes('Repository replacement detected'))
      throw new RepositoryBindingError({
        code: isReplacement ? 'ERR_REPOSITORY_IDENTITY_MISMATCH' : 'ERR_REPOSITORY_VALIDATION_FAILED',
        message: `Bound repository is invalid: ${(reval.reasons ?? []).join('; ')}`,
        projectNodeId,
        canonicalRoot: reval.binding.canonicalRoot,
      })
    }

    return {
      bindingId: reval.binding.id,
      projectNodeId: reval.binding.projectNodeId,
      repoPath: reval.binding.repoPath,
      canonicalRoot: reval.binding.canonicalRoot,
      gitCommonDir: reval.binding.gitCommonDir,
      initialHeadSha: reval.binding.initialHeadSha,
      activeBranch: reval.currentBranch ?? reval.binding.activeBranch,
      currentHeadSha: reval.currentHeadSha ?? reval.binding.initialHeadSha,
      isClean: reval.isClean,
    }
  }

  /**
   * Unbinds a repository from a project.
   */
  public unbindProjectRepository(projectNodeId: string): boolean {
    if (!projectNodeId || typeof projectNodeId !== 'string') return false
    const info = this.db
      .prepare('DELETE FROM workspace_repositories WHERE project_node_id = ?;')
      .run(projectNodeId.trim())
    return (info.changes as number) > 0
  }

  /**
   * Retrieves high-level binding status and live health for a project.
   */
  public async getStatus(projectNodeId: string): Promise<WorkspaceRepositoryStatusResult> {
    if (!projectNodeId || typeof projectNodeId !== 'string') {
      throw new RepositoryBindingError({
        code: 'ERR_PROJECT_NOT_FOUND',
        message: 'projectNodeId must be a non-empty string',
        projectNodeId: String(projectNodeId),
      })
    }

    const trimmed = projectNodeId.trim()
    const node = this.vaultStore.getWorkspaceNode(trimmed)
    if (!node) {
      throw new RepositoryBindingError({
        code: 'ERR_PROJECT_NOT_FOUND',
        message: `Project node "${trimmed}" does not exist in workspace`,
        projectNodeId: trimmed,
      })
    }

    const binding = this.getProjectRepositoryBinding(trimmed)
    if (!binding) {
      return {
        bound: false,
        projectNodeId: trimmed,
        status: 'UNBOUND',
        warnings: [],
      }
    }

    const reval = await this.revalidateBinding(trimmed)
    return {
      bound: true,
      projectNodeId: trimmed,
      status: reval.status,
      repoPath: reval.binding.repoPath,
      canonicalRoot: reval.binding.canonicalRoot,
      activeBranch: reval.currentBranch ?? reval.binding.activeBranch,
      headSha: reval.currentHeadSha ?? reval.binding.initialHeadSha,
      isClean: reval.isClean ?? true,
      warnings: reval.reasons ?? [],
    }
  }

  /**
   * Requests a repository relink for an existing project.
   * Enforces:
   * - Project must exist and currently be bound
   * - Candidate new repository must be valid
   * - Native owner confirmation required (if confirmationProvider passed)
   * - Fails closed with ERR_CONTINUITY_STATE_UNVERIFIED if continuity cannot be verified
   * - Atomic Compare-and-Swap in SQLite
   */
  public async requestRelink(input: {
    projectNodeId: string
    newRepoPath: string
    confirmationProvider?: (params: { projectNodeId: string; currentRepoPath: string; newRepoPath: string }) => Promise<boolean>
    hasUnverifiedContinuity?: boolean
    continuityAssessor?: (projectNodeId: string) => Promise<{ isSafeForLifecycleChange: boolean; code?: string; reason?: string }>
  }): Promise<RelinkRepositoryResult> {
    if (!input || typeof input.projectNodeId !== 'string' || !input.projectNodeId.trim()) {
      throw new RepositoryBindingError({
        code: 'ERR_PROJECT_NOT_FOUND',
        message: 'projectNodeId must be a non-empty string',
      })
    }
    const trimmedProjectId = input.projectNodeId.trim()
    const currentBinding = this.getProjectBindingOrThrow(trimmedProjectId)

    // Pre-validate new repository candidate
    const validatedNew = await this.validateCandidateRepo(input.newRepoPath)

    // Native owner confirmation
    if (input.confirmationProvider) {
      const confirmed = await input.confirmationProvider({
        projectNodeId: trimmedProjectId,
        currentRepoPath: currentBinding.repoPath,
        newRepoPath: input.newRepoPath,
      })
      if (!confirmed) {
        return {
          success: false,
          projectNodeId: trimmedProjectId,
          previousRepoPath: currentBinding.repoPath,
          newRepoPath: input.newRepoPath,
          canceled: true,
        }
      }
    }

    // Check continuity assessor if provided
    if (input.continuityAssessor) {
      const assessment = await input.continuityAssessor(trimmedProjectId)
      if (!assessment.isSafeForLifecycleChange) {
        throw new RepositoryBindingError({
          code: (assessment.code as any) || 'ERR_CONTINUITY_STATE_UNVERIFIED',
          message: assessment.reason || 'Repository relink blocked: outstanding continuity detected for project',
          projectNodeId: trimmedProjectId,
        })
      }
    } else if (input.hasUnverifiedContinuity !== false) {
      // Fail closed if continuity state cannot be independently verified
      throw new RepositoryBindingError({
        code: 'ERR_CONTINUITY_STATE_UNVERIFIED',
        message: 'Repository relink blocked: project continuity state cannot be independently verified prior to M3-A3 scoping',
        projectNodeId: trimmedProjectId,
      })
    }

    // Atomic Compare-and-Swap in SQLite
    const txRunner = this.vaultStore.getTransactionRunner()
    const now = new Date().toISOString()
    return txRunner.execute(this.db, () => {
      const checkStmt = this.db.prepare('SELECT id FROM workspace_repositories WHERE project_node_id = ? AND id = ?;')
      const existing = checkStmt.get(trimmedProjectId, currentBinding.id) as { id?: string } | undefined
      if (!existing) {
        throw new RepositoryBindingError({
          code: 'ERR_REPOSITORY_BINDING_CONFLICT',
          message: 'Repository binding changed concurrently during relink operation',
          projectNodeId: trimmedProjectId,
        })
      }

      const updateStmt = this.db.prepare(`
        UPDATE workspace_repositories
        SET repo_path = ?, canonical_root = ?, git_common_dir = ?, initial_head_sha = ?, active_branch = ?, last_synced_at = ?
        WHERE project_node_id = ? AND id = ?;
      `)
      const info = updateStmt.run(
        input.newRepoPath,
        validatedNew.pathResult.canonicalPath,
        validatedNew.gitIdentity.gitCommonDir,
        validatedNew.gitIdentity.headSha,
        validatedNew.gitIdentity.activeBranch,
        now,
        trimmedProjectId,
        currentBinding.id
      )
      if ((info.changes as number) === 0) {
        throw new RepositoryBindingError({
          code: 'ERR_REPOSITORY_BINDING_CONFLICT',
          message: 'Failed to update binding: state was modified concurrently',
          projectNodeId: trimmedProjectId,
        })
      }

      return {
        success: true,
        projectNodeId: trimmedProjectId,
        previousRepoPath: currentBinding.repoPath,
        newRepoPath: input.newRepoPath,
        canonicalRoot: validatedNew.pathResult.canonicalPath,
      }
    })
  }

  /**
   * Requests an unbind operation for an existing project.
   * Enforces:
   * - Project must exist and currently be bound
   * - Native owner confirmation required (if confirmationProvider passed)
   * - Fails closed with ERR_CONTINUITY_STATE_UNVERIFIED if continuity cannot be verified
   * - Atomic Compare-and-Swap deletion in SQLite
   */
  public async requestUnbind(input: {
    projectNodeId: string
    confirmationProvider?: (params: { projectNodeId: string; currentRepoPath: string }) => Promise<boolean>
    hasUnverifiedContinuity?: boolean
    continuityAssessor?: (projectNodeId: string) => Promise<{ isSafeForLifecycleChange: boolean; code?: string; reason?: string }>
  }): Promise<UnbindRepositoryResult> {
    if (!input || typeof input.projectNodeId !== 'string' || !input.projectNodeId.trim()) {
      throw new RepositoryBindingError({
        code: 'ERR_PROJECT_NOT_FOUND',
        message: 'projectNodeId must be a non-empty string',
      })
    }
    const trimmedProjectId = input.projectNodeId.trim()
    const currentBinding = this.getProjectBindingOrThrow(trimmedProjectId)

    // Native owner confirmation
    if (input.confirmationProvider) {
      const confirmed = await input.confirmationProvider({
        projectNodeId: trimmedProjectId,
        currentRepoPath: currentBinding.repoPath,
      })
      if (!confirmed) {
        return {
          success: false,
          projectNodeId: trimmedProjectId,
          previousRepoPath: currentBinding.repoPath,
          canceled: true,
        }
      }
    }

    // Check continuity assessor if provided
    if (input.continuityAssessor) {
      const assessment = await input.continuityAssessor(trimmedProjectId)
      if (!assessment.isSafeForLifecycleChange) {
        throw new RepositoryBindingError({
          code: (assessment.code as any) || 'ERR_CONTINUITY_STATE_UNVERIFIED',
          message: assessment.reason || 'Repository unbind blocked: outstanding continuity detected for project',
          projectNodeId: trimmedProjectId,
        })
      }
    } else if (input.hasUnverifiedContinuity !== false) {
      // Fail closed if continuity state cannot be independently verified
      throw new RepositoryBindingError({
        code: 'ERR_CONTINUITY_STATE_UNVERIFIED',
        message: 'Repository unbind blocked: project continuity state cannot be independently verified prior to M3-A3 scoping',
        projectNodeId: trimmedProjectId,
      })
    }

    // Atomic Compare-and-Swap deletion in SQLite
    const txRunner = this.vaultStore.getTransactionRunner()
    return txRunner.execute(this.db, () => {
      const deleteStmt = this.db.prepare('DELETE FROM workspace_repositories WHERE project_node_id = ? AND id = ?;')
      const info = deleteStmt.run(trimmedProjectId, currentBinding.id)
      if ((info.changes as number) === 0) {
        throw new RepositoryBindingError({
          code: 'ERR_REPOSITORY_BINDING_CONFLICT',
          message: 'Failed to unbind: binding was modified or deleted concurrently',
          projectNodeId: trimmedProjectId,
        })
      }
      return {
        success: true,
        projectNodeId: trimmedProjectId,
        previousRepoPath: currentBinding.repoPath,
      }
    })
  }

  private mapRowToBinding(row: Record<string, unknown>): WorkspaceRepositoryBinding {
    return {
      id: String(row.id),
      projectNodeId: String(row.project_node_id),
      repoPath: String(row.repo_path),
      canonicalRoot: String(row.canonical_root),
      gitCommonDir: String(row.git_common_dir),
      initialHeadSha: String(row.initial_head_sha),
      activeBranch: String(row.active_branch),
      boundAt: String(row.bound_at),
      lastSyncedAt: String(row.last_synced_at),
    }
  }
}
