/**
 * Gravitas Desktop — Task Context Assembly Engine (M3-C1)
 *
 * Implements Mode A (Task Inception & Read-Only Context Assembly):
 * - Owner-selected canonical Vault documents (strictly read-only)
 * - Owner-selected repository-relative file paths (strictly bounded containment)
 * - 4-pass secret scrubbing across all content and metadata
 * - 500 KiB per-file and 2 MiB aggregate size ceiling enforcement
 * - Cryptographic TOCTOU anti-drift verification (stateToken, previewNonce, sourceDigest)
 * - Strictly zero filesystem writes (preview only; export deferred to M3-C2)
 */

import { createHash, randomBytes } from 'node:crypto'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { sanitizeOutput } from './main/continuity.js'
import {
  CANONICAL_VAULT_DOC_TYPES,
  type CanonicalVaultDocType,
  type ValidatedRepoContext,
} from './types.js'

// ============================================================================
// Resource Budgets & Constants (M3-S0 Frozen Contracts)
// ============================================================================

export const MAX_SINGLE_FILE_BYTES = 500 * 1024 // 500 KiB (512,000 bytes)
export const MAX_AGGREGATE_CONTENT_BYTES = 2 * 1024 * 1024 // 2 MiB (2,097,152 bytes)
export const MAX_SELECTED_FILES = 50
export const MAX_SELECTED_VAULT_DOCS = 7
export const MAX_TASK_TITLE_CHARS = 500
export const MAX_TASK_INSTRUCTIONS_CHARS = 10000
export const MAX_PATH_LENGTH = 1024

export const TASK_CONTEXT_SCHEMA_VERSION = 'gravitas.task-context-preview.v1' as const
export const TASK_CONTEXT_REDACTION_POLICY_VERSION = 'gravitas.redaction.v1' as const

export const DEFAULT_FORBIDDEN_FILE_PATTERNS = [
  /^\.env(?:\..+)?$/i,
  /^\.git(?:[\\/].*)?$/i,
  /^\.ssh(?:[\\/].*)?$/i,
  /^\.gravitas[\\/](?:handoffs|tasks)(?:[\\/].*)?$/i,
  /^node_modules(?:[\\/].*)?$/i,
  /\.(?:key|pem|db|sqlite[0-9]*)$/i,
]

// ============================================================================
// Error Contract
// ============================================================================

export type TaskContextErrorCode =
  | 'ERR_PROJECT_NOT_BOUND'
  | 'ERR_REPOSITORY_IDENTITY_MISMATCH'
  | 'ERR_CONTEXT_SOURCE_INVALID'
  | 'ERR_CONTEXT_SOURCE_OUTSIDE_REPO'
  | 'ERR_CONTEXT_SOURCE_TOO_LARGE'
  | 'ERR_CONTEXT_TOTAL_TOO_LARGE'
  | 'ERR_CONTEXT_BINARY_SOURCE'
  | 'ERR_CONTEXT_REDACTION_FAILED'
  | 'ERR_CONTEXT_STATE_DRIFT'
  | 'ERR_CONTEXT_PROJECT_MISMATCH'

export class TaskContextError extends Error {
  public readonly code: TaskContextErrorCode
  public readonly projectNodeId?: string | undefined
  public readonly sourceIdentifier?: string | undefined

  constructor(options: {
    code: TaskContextErrorCode
    message: string
    projectNodeId?: string | undefined
    sourceIdentifier?: string | undefined
  }) {
    // Sanitize error message to prevent leaking credentials or host profile paths
    const safeMessage = sanitizeOutput(options.message)
    super(safeMessage)
    this.name = 'TaskContextError'
    this.code = options.code
    this.projectNodeId = options.projectNodeId
    this.sourceIdentifier = options.sourceIdentifier ? sanitizeOutput(options.sourceIdentifier) : undefined
    Object.setPrototypeOf(this, TaskContextError.prototype)
  }
}

// ============================================================================
// Interfaces & Types
// ============================================================================

export interface RedactionCategoryCounts {
  readonly apiKeys: number
  readonly tokensJwt: number
  readonly dbUrls: number
  readonly userProfiles: number
}

export interface RedactionSummary {
  readonly totalRedactions: number
  readonly categories: RedactionCategoryCounts
}

export interface TaskContextSourceDescriptor {
  readonly sourceType: 'vault' | 'repository'
  readonly identifier: string
  readonly rawBytes: number
  readonly scrubbedBytes: number
  readonly rawSha256: string
  readonly scrubbedSha256: string
  readonly redactionsCount: number
  readonly revisionNumber?: number | undefined
  readonly scrubbedContent: string
}

export interface AssembleTaskContextInput {
  readonly projectNodeId: string
  readonly vaultDocTypes?: readonly (CanonicalVaultDocType | string)[] | undefined
  readonly repositoryRelativePaths?: readonly string[] | undefined
  readonly taskTitle?: string | undefined
  readonly taskInstructions?: string | undefined
}

export interface TaskContextPreviewPayload {
  readonly schemaVersion: typeof TASK_CONTEXT_SCHEMA_VERSION
  readonly redactionPolicyVersion: typeof TASK_CONTEXT_REDACTION_POLICY_VERSION
  readonly projectNodeId: string
  readonly repository: {
    readonly bindingId: string
    readonly repoPath: string
    readonly canonicalRoot: string
    readonly activeBranch: string
    readonly currentHeadSha: string
  }
  readonly taskTitle: string
  readonly taskInstructions: string
  readonly sources: readonly TaskContextSourceDescriptor[]
  readonly selectedCounts: {
    readonly vaultDocs: number
    readonly repoFiles: number
    readonly totalSources: number
  }
  readonly previewMarkdown: string
  readonly redactionSummary: RedactionSummary
  readonly aggregateBytes: number
  readonly sourceDigest: string
  readonly stateToken: string
  readonly previewNonce: string
  readonly warnings: readonly string[]
  readonly assembledAt: string
}

export interface TaskContextVaultReader {
  getDocument(input: {
    projectNodeId: string
    docType: CanonicalVaultDocType
  }): Promise<{
    projectNodeId?: string | undefined
    currentContent: string
    currentRevision: number
  } | null> | {
    projectNodeId?: string | undefined
    currentContent: string
    currentRevision: number
  } | null
}

export interface TaskContextRepoBindingService {
  getValidatedRepoContext(projectNodeId: string): Promise<ValidatedRepoContext>
}

// ============================================================================
// Cryptographic & Redaction Helpers
// ============================================================================

export function sha256Digest(content: string | Buffer): string {
  if (typeof content === 'string') {
    // Normalize CRLF to LF to guarantee cross-platform digest consistency for scrubbed text
    const normalized = content.replace(/\r\n/g, '\n')
    return createHash('sha256').update(normalized, 'utf-8').digest('hex')
  }
  return createHash('sha256').update(content).digest('hex')
}

/**
 * Computes exact SHA-256 over raw binary bytes without line-ending normalization.
 * Used to preserve exact byte-for-byte identity across CRLF/LF and raw secrets.
 */
export function computeRawByteSha256(content: Buffer | string): string {
  const buf = typeof content === 'string' ? Buffer.from(content, 'utf-8') : content
  return createHash('sha256').update(buf).digest('hex')
}

/**
 * Executes the 4-pass secret scrubbing pipeline and counts matches per category.
 * Reuses the canonical M2 sanitizeOutput transformation from @gravitas/harnesses.
 */
export function auditAndScrub(text: string): {
  scrubbedText: string
  summary: RedactionSummary
} {
  if (!text) {
    return {
      scrubbedText: '',
      summary: {
        totalRedactions: 0,
        categories: { apiKeys: 0, tokensJwt: 0, dbUrls: 0, userProfiles: 0 },
      },
    }
  }

  try {
    // Count occurrences per category before sanitization
    // Pass 1: API keys & credentials
    const pass1Regexes = [
      /nvapi-[A-Za-z0-9_\-]{10,}/gi,
      /sk-ant-[A-Za-z0-9_-]{20,}/gi,
      /sk-[A-Za-z0-9_-]{20,}/gi,
      /(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/gi,
      /AKIA[0-9A-Z]{16}/g,
      /-----BEGIN [A-Z ]+ PRIVATE KEY-----[\s\S]*?-----END [A-Z ]+ PRIVATE KEY-----/g,
    ]
    let apiKeysCount = 0
    for (const r of pass1Regexes) {
      const matches = text.match(r)
      if (matches) apiKeysCount += matches.length
    }

    // Pass 2: Bearer & JWT
    const pass2Regexes = [
      /Bearer\s+([A-Za-z0-9_\-\.]+)/gi,
      /eyJ[A-Za-z0-9-_]{10,}\.eyJ[A-Za-z0-9-_]{10,}\.[A-Za-z0-9-_.]+/gi,
    ]
    let tokensJwtCount = 0
    for (const r of pass2Regexes) {
      const matches = text.match(r)
      if (matches) tokensJwtCount += matches.length
    }

    // Pass 3: Basic auth in URLs & Database URLs
    const pass3Regexes = [
      /(https?:\/\/)([^@\s/]+)@/g,
      /(?:postgres|postgresql|mysql|mongodb|redis|sqlite):\/\/[^\s"'`]+/gi,
    ]
    let dbUrlsCount = 0
    for (const r of pass3Regexes) {
      const matches = text.match(r)
      if (matches) dbUrlsCount += matches.length
    }

    // Pass 4: Windows & POSIX User Profile paths
    const pass4Regexes = [
      /[A-Za-z]:\\(?:Users|users)\\[^\\/\r\n\t"']+/gi,
      /(?:[A-Za-z]:)?\/(?:Users|users)\/[^\\/\r\n\t"']+/gi,
    ]
    let userProfilesCount = 0
    for (const r of pass4Regexes) {
      const matches = text.match(r)
      if (matches) userProfilesCount += matches.length
    }

    // Transform content using the authoritative 4-pass scrubber
    const scrubbedText = sanitizeOutput(text)

    const totalRedactions = apiKeysCount + tokensJwtCount + dbUrlsCount + userProfilesCount

    return {
      scrubbedText,
      summary: {
        totalRedactions,
        categories: {
          apiKeys: apiKeysCount,
          tokensJwt: tokensJwtCount,
          dbUrls: dbUrlsCount,
          userProfiles: userProfilesCount,
        },
      },
    }
  } catch (err: any) {
    throw new TaskContextError({
      code: 'ERR_CONTEXT_REDACTION_FAILED',
      message: `Secret redaction pipeline failed: ${err?.message ?? 'unknown error'}`,
    })
  }
}

// ============================================================================
// TaskContextAssembler Implementation
// ============================================================================

export class TaskContextAssembler {
  private readonly bindingService: TaskContextRepoBindingService
  private readonly vaultReader: TaskContextVaultReader

  constructor(dependencies: {
    bindingService: TaskContextRepoBindingService
    vaultReader: TaskContextVaultReader
  }) {
    if (!dependencies.bindingService) {
      throw new Error('TaskContextAssembler requires a valid bindingService')
    }
    if (!dependencies.vaultReader) {
      throw new Error('TaskContextAssembler requires a valid vaultReader')
    }
    this.bindingService = dependencies.bindingService
    this.vaultReader = dependencies.vaultReader
  }

  /**
   * Assembles a strictly read-only, scrubbed, snapshot-bound Task Context Preview.
   * Performs ZERO filesystem writes or state mutations.
   */
  public async assemblePreview(input: AssembleTaskContextInput): Promise<TaskContextPreviewPayload> {
    const assembledAt = new Date().toISOString()

    // ------------------------------------------------------------------------
    // Step 1: Input Validation & Boundary Checks
    // ------------------------------------------------------------------------
    if (!input || typeof input !== 'object') {
      throw new TaskContextError({
        code: 'ERR_CONTEXT_SOURCE_INVALID',
        message: 'Context assembly input must be a non-null object.',
      })
    }

    if (!input.projectNodeId || typeof input.projectNodeId !== 'string' || input.projectNodeId.trim().length === 0) {
      throw new TaskContextError({
        code: 'ERR_CONTEXT_SOURCE_INVALID',
        message: 'Context assembly requires a valid, non-empty projectNodeId.',
      })
    }
    const projectNodeId = input.projectNodeId.trim()

    // Task Title validation
    let rawTitle = ''
    if (input.taskTitle !== undefined) {
      if (typeof input.taskTitle !== 'string') {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_INVALID',
          message: 'taskTitle must be a string.',
          projectNodeId,
        })
      }
      if (input.taskTitle.length > MAX_TASK_TITLE_CHARS) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_INVALID',
          message: `taskTitle exceeds maximum budget of ${MAX_TASK_TITLE_CHARS} characters.`,
          projectNodeId,
        })
      }
      rawTitle = input.taskTitle
    }

    // Task Instructions validation
    let rawInstructions = ''
    if (input.taskInstructions !== undefined) {
      if (typeof input.taskInstructions !== 'string') {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_INVALID',
          message: 'taskInstructions must be a string.',
          projectNodeId,
        })
      }
      if (input.taskInstructions.length > MAX_TASK_INSTRUCTIONS_CHARS) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_INVALID',
          message: `taskInstructions exceeds maximum budget of ${MAX_TASK_INSTRUCTIONS_CHARS} characters.`,
          projectNodeId,
        })
      }
      rawInstructions = input.taskInstructions
    }

    // Vault Document Selections validation
    const rawVaultSelections = input.vaultDocTypes ?? []
    if (!Array.isArray(rawVaultSelections)) {
      throw new TaskContextError({
        code: 'ERR_CONTEXT_SOURCE_INVALID',
        message: 'vaultDocTypes must be an array of canonical document names.',
        projectNodeId,
      })
    }

    if (rawVaultSelections.length > MAX_SELECTED_VAULT_DOCS) {
      throw new TaskContextError({
        code: 'ERR_CONTEXT_SOURCE_INVALID',
        message: `Too many Vault documents selected: ${rawVaultSelections.length} exceeds maximum budget of ${MAX_SELECTED_VAULT_DOCS}.`,
        projectNodeId,
      })
    }

    // Deduplicate Vault document selections while preserving order
    const selectedVaultDocs: CanonicalVaultDocType[] = []
    const seenVaultDocs = new Set<string>()
    for (const doc of rawVaultSelections) {
      if (typeof doc !== 'string' || !CANONICAL_VAULT_DOC_TYPES.includes(doc as CanonicalVaultDocType)) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_INVALID',
          message: `Invalid Vault document name: "${String(doc)}". Only the 7 canonical document types are permitted.`,
          projectNodeId,
          sourceIdentifier: String(doc),
        })
      }
      if (!seenVaultDocs.has(doc)) {
        seenVaultDocs.add(doc)
        selectedVaultDocs.push(doc as CanonicalVaultDocType)
      }
    }

    // Repository File Selections validation
    const rawRepoSelections = input.repositoryRelativePaths ?? []
    if (!Array.isArray(rawRepoSelections)) {
      throw new TaskContextError({
        code: 'ERR_CONTEXT_SOURCE_INVALID',
        message: 'repositoryRelativePaths must be an array of repository-relative paths.',
        projectNodeId,
      })
    }

    if (rawRepoSelections.length > MAX_SELECTED_FILES) {
      throw new TaskContextError({
        code: 'ERR_CONTEXT_SOURCE_INVALID',
        message: `Too many repository files selected: ${rawRepoSelections.length} exceeds maximum budget of ${MAX_SELECTED_FILES}.`,
        projectNodeId,
      })
    }

    // Deduplicate repo relative paths
    const selectedRepoPaths: string[] = []
    const seenRepoPaths = new Set<string>()
    for (const rawPath of rawRepoSelections) {
      if (typeof rawPath !== 'string') {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_INVALID',
          message: 'Selected repository path must be a string.',
          projectNodeId,
        })
      }
      const trimmed = rawPath.trim()
      if (trimmed.length === 0) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_INVALID',
          message: 'Selected repository path cannot be empty or whitespace-only.',
          projectNodeId,
        })
      }
      if (trimmed.length > MAX_PATH_LENGTH) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_INVALID',
          message: `Selected repository path exceeds maximum length of ${MAX_PATH_LENGTH} characters.`,
          projectNodeId,
        })
      }

      // Basic path hygiene
      if (trimmed.includes('\0')) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_INVALID',
          message: 'Path contains prohibited NUL byte.',
          projectNodeId,
        })
      }

      // Standardize forward slashes for internal tracking
      const normalizedPath = trimmed.replace(/\\/g, '/')
      if (!seenRepoPaths.has(normalizedPath)) {
        seenRepoPaths.add(normalizedPath)
        selectedRepoPaths.push(normalizedPath)
      }
    }

    // Empty Selection Guard
    if (selectedVaultDocs.length === 0 && selectedRepoPaths.length === 0) {
      throw new TaskContextError({
        code: 'ERR_CONTEXT_SOURCE_INVALID',
        message: 'Context assembly requires at least one selected Vault document or repository file.',
        projectNodeId,
      })
    }

    // ------------------------------------------------------------------------
    // Step 2: Scrub Task Metadata (Title & Instructions)
    // ------------------------------------------------------------------------
    const titleAudit = auditAndScrub(rawTitle)
    const instructionsAudit = auditAndScrub(rawInstructions)

    let totalApiKeys = titleAudit.summary.categories.apiKeys + instructionsAudit.summary.categories.apiKeys
    let totalTokensJwt = titleAudit.summary.categories.tokensJwt + instructionsAudit.summary.categories.tokensJwt
    let totalDbUrls = titleAudit.summary.categories.dbUrls + instructionsAudit.summary.categories.dbUrls
    let totalUserProfiles = titleAudit.summary.categories.userProfiles + instructionsAudit.summary.categories.userProfiles

    // ------------------------------------------------------------------------
    // Step 3: Resolve Validated Repository Context
    // ------------------------------------------------------------------------
    let initialRepoContext: ValidatedRepoContext
    try {
      initialRepoContext = await this.bindingService.getValidatedRepoContext(projectNodeId)
    } catch (err: any) {
      if (err instanceof TaskContextError) {
        throw err
      }
      if (err?.code === 'ERR_PROJECT_NOT_BOUND') {
        throw new TaskContextError({
          code: 'ERR_PROJECT_NOT_BOUND',
          message: `Project "${projectNodeId}" is not bound to a workspace repository.`,
          projectNodeId,
        })
      }
      if (err?.code === 'ERR_REPOSITORY_IDENTITY_MISMATCH') {
        throw new TaskContextError({
          code: 'ERR_REPOSITORY_IDENTITY_MISMATCH',
          message: `Bound repository identity mismatch for project "${projectNodeId}": ${err.message}`,
          projectNodeId,
        })
      }
      throw new TaskContextError({
        code: 'ERR_REPOSITORY_IDENTITY_MISMATCH',
        message: `Failed to validate repository binding: ${err?.message ?? 'unknown binding error'}`,
        projectNodeId,
      })
    }

    const canonicalRoot = initialRepoContext.canonicalRoot
    const descriptors: TaskContextSourceDescriptor[] = []
    const warnings: string[] = []
    let totalAggregateBytes = 0

    // Add instructions and title byte sizes to running aggregate budget
    totalAggregateBytes += Buffer.byteLength(titleAudit.scrubbedText, 'utf-8')
    totalAggregateBytes += Buffer.byteLength(instructionsAudit.scrubbedText, 'utf-8')

    // ------------------------------------------------------------------------
    // Step 4: Vault Document Ingestion & 4-Pass Scrubbing
    // ------------------------------------------------------------------------
    // Sort documents canonically for deterministic ordering
    const sortedVaultDocs = [...selectedVaultDocs].sort()

    for (const docType of sortedVaultDocs) {
      let record: { projectNodeId?: string | undefined; currentContent: string; currentRevision: number } | null = null
      try {
        record = await this.vaultReader.getDocument({
          projectNodeId,
          docType,
        })
      } catch (err: any) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_INVALID',
          message: `Failed to retrieve Vault document "${docType}": ${err?.message ?? 'query error'}`,
          projectNodeId,
          sourceIdentifier: docType,
        })
      }

      if (!record || typeof record.currentContent !== 'string') {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_INVALID',
          message: `Selected Vault document "${docType}" does not exist in project vault.`,
          projectNodeId,
          sourceIdentifier: docType,
        })
      }

      if (record.projectNodeId && record.projectNodeId !== projectNodeId) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_PROJECT_MISMATCH',
          message: `Vault document "${docType}" belongs to another project ("${record.projectNodeId}"). Cross-project access denied.`,
          projectNodeId,
          sourceIdentifier: docType,
        })
      }

      const rawContent = record.currentContent
      if (rawContent.length === 0) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_INVALID',
          message: `Selected Vault document "${docType}" is empty. Missing or empty documents cannot be previewed.`,
          projectNodeId,
          sourceIdentifier: docType,
        })
      }

      const rawSha256 = computeRawByteSha256(rawContent)
      const rawBytes = Buffer.byteLength(rawContent, 'utf-8')

      // Preflight size check
      if (rawBytes > MAX_SINGLE_FILE_BYTES) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_TOO_LARGE',
          message: `Vault document "${docType}" raw size (${rawBytes} bytes) exceeds single file limit (${MAX_SINGLE_FILE_BYTES} bytes).`,
          projectNodeId,
          sourceIdentifier: docType,
        })
      }

      // Scrub Vault document content
      const { scrubbedText, summary } = auditAndScrub(rawContent)
      const scrubbedSha256 = sha256Digest(scrubbedText)
      const scrubbedBytes = Buffer.byteLength(scrubbedText, 'utf-8')

      if (scrubbedBytes > MAX_SINGLE_FILE_BYTES) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_TOO_LARGE',
          message: `Vault document "${docType}" scrubbed size (${scrubbedBytes} bytes) exceeds single file limit (${MAX_SINGLE_FILE_BYTES} bytes).`,
          projectNodeId,
          sourceIdentifier: docType,
        })
      }

      totalApiKeys += summary.categories.apiKeys
      totalTokensJwt += summary.categories.tokensJwt
      totalDbUrls += summary.categories.dbUrls
      totalUserProfiles += summary.categories.userProfiles

      totalAggregateBytes += scrubbedBytes
      if (totalAggregateBytes > MAX_AGGREGATE_CONTENT_BYTES) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_TOTAL_TOO_LARGE',
          message: `Aggregate preview content (${totalAggregateBytes} bytes) exceeds total budget of ${MAX_AGGREGATE_CONTENT_BYTES} bytes.`,
          projectNodeId,
        })
      }

      descriptors.push({
        sourceType: 'vault',
        identifier: docType,
        rawBytes,
        scrubbedBytes,
        rawSha256,
        scrubbedSha256,
        redactionsCount: summary.totalRedactions,
        revisionNumber: record.currentRevision,
        scrubbedContent: scrubbedText,
      })
    }

    // ------------------------------------------------------------------------
    // Step 5: Repository File Ingestion & Hardened Containment Validation
    // ------------------------------------------------------------------------
    // Sort repository paths for deterministic ordering
    const sortedRepoPaths = [...selectedRepoPaths].sort()

    for (const relPath of sortedRepoPaths) {
      // 1. Prohibit absolute paths, drive letters, and UNC device prefixes
      if (
        path.isAbsolute(relPath) ||
        /^[A-Za-z]:/i.test(relPath) ||
        relPath.startsWith('/') ||
        relPath.startsWith('\\') ||
        relPath.startsWith('//') ||
        relPath.startsWith('\\\\')
      ) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_OUTSIDE_REPO',
          message: `Prohibited absolute or drive path: "${relPath}". Only repository-relative paths are permitted.`,
          projectNodeId,
          sourceIdentifier: relPath,
        })
      }

      // 2. Prohibit parent directory traversal ("..")
      const pathSegments = relPath.split('/')
      if (pathSegments.some((seg) => seg === '..')) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_OUTSIDE_REPO',
          message: `Prohibited parent directory traversal ("..") in path: "${relPath}".`,
          projectNodeId,
          sourceIdentifier: relPath,
        })
      }

      // 3. Prohibit sensitive and internal paths (.git, .gravitas, .env, secrets)
      for (const pattern of DEFAULT_FORBIDDEN_FILE_PATTERNS) {
        if (pattern.test(relPath) || pathSegments.some((seg) => pattern.test(seg))) {
          throw new TaskContextError({
            code: 'ERR_CONTEXT_SOURCE_INVALID',
            message: `Selected path "${relPath}" matches protected or sensitive file pattern. Access prohibited.`,
            projectNodeId,
            sourceIdentifier: relPath,
          })
        }
      }

      // 4. Resolve full path within canonical repository root
      const fullPath = path.resolve(canonicalRoot, ...pathSegments)

      // Verify path containment
      const relToRoot = path.relative(canonicalRoot, fullPath)
      if (relToRoot.startsWith('..') || path.isAbsolute(relToRoot)) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_OUTSIDE_REPO',
          message: `Target path "${relPath}" escapes canonical repository boundary.`,
          projectNodeId,
          sourceIdentifier: relPath,
        })
      }

      // 5. Inspect file metadata (must exist, must be regular file, must NOT be symlink or junction)
      let lstatResult: fs.Stats
      try {
        lstatResult = fs.lstatSync(fullPath)
      } catch (err: any) {
        if (err?.code === 'ENOENT') {
          throw new TaskContextError({
            code: 'ERR_CONTEXT_SOURCE_INVALID',
            message: `Selected repository file does not exist: "${relPath}".`,
            projectNodeId,
            sourceIdentifier: relPath,
          })
        }
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_INVALID',
          message: `Failed to inspect file "${relPath}": ${err?.message ?? 'unknown error'}`,
          projectNodeId,
          sourceIdentifier: relPath,
        })
      }

      if (lstatResult.isSymbolicLink()) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_OUTSIDE_REPO',
          message: `Symlinks and junctions are strictly prohibited: "${relPath}".`,
          projectNodeId,
          sourceIdentifier: relPath,
        })
      }

      if (!lstatResult.isFile()) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_INVALID',
          message: `Target is not a regular file: "${relPath}". Directories cannot be selected as context files.`,
          projectNodeId,
          sourceIdentifier: relPath,
        })
      }

      // Canonical realpath containment check (NTFS reparse points / subfolder symlink escapes)
      let realCanonicalPath: string
      try {
        realCanonicalPath = fs.realpathSync(fullPath)
      } catch (err: any) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_OUTSIDE_REPO',
          message: `Failed to resolve realpath for "${relPath}": ${err?.message ?? 'unknown error'}`,
          projectNodeId,
          sourceIdentifier: relPath,
        })
      }

      const realRelToRoot = path.relative(canonicalRoot, realCanonicalPath)
      if (realRelToRoot.startsWith('..') || path.isAbsolute(realRelToRoot)) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_OUTSIDE_REPO',
          message: `Realpath for "${relPath}" resolves outside canonical repository root.`,
          projectNodeId,
          sourceIdentifier: relPath,
        })
      }

      // 6. Size Preflight Check (fail fast before reading)
      if (lstatResult.size > MAX_SINGLE_FILE_BYTES) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_TOO_LARGE',
          message: `Repository file "${relPath}" size (${lstatResult.size} bytes) exceeds maximum ceiling of ${MAX_SINGLE_FILE_BYTES} bytes.`,
          projectNodeId,
          sourceIdentifier: relPath,
        })
      }

      // 7. Bounded File Read (Read at most MAX_SINGLE_FILE_BYTES + 1 to detect race expansion)
      let fileBuffer: Buffer
      let fd: number | null = null
      try {
        fd = fs.openSync(fullPath, 'r')
        const readBuf = Buffer.alloc(MAX_SINGLE_FILE_BYTES + 1)
        const bytesRead = fs.readSync(fd, readBuf, 0, MAX_SINGLE_FILE_BYTES + 1, 0)

        if (bytesRead > MAX_SINGLE_FILE_BYTES) {
          throw new TaskContextError({
            code: 'ERR_CONTEXT_SOURCE_TOO_LARGE',
            message: `Repository file "${relPath}" expanded past limit during read (${bytesRead} bytes).`,
            projectNodeId,
            sourceIdentifier: relPath,
          })
        }

        fileBuffer = readBuf.subarray(0, bytesRead)
      } catch (err: any) {
        if (err instanceof TaskContextError) {
          throw err
        }
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_INVALID',
          message: `Failed to read file "${relPath}": ${err?.message ?? 'read error'}`,
          projectNodeId,
          sourceIdentifier: relPath,
        })
      } finally {
        if (fd !== null) {
          try {
            fs.closeSync(fd)
          } catch {}
        }
      }

      // 8. Binary Content Detection
      // Check for NUL byte (0x00)
      if (fileBuffer.includes(0x00)) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_BINARY_SOURCE',
          message: `Repository file "${relPath}" contains binary data or NUL bytes. Binary files cannot be included in task context.`,
          projectNodeId,
          sourceIdentifier: relPath,
        })
      }

      const rawContent = fileBuffer.toString('utf-8')
      const rawBytes = fileBuffer.byteLength
      const rawSha256 = computeRawByteSha256(fileBuffer)

      // 9. Secret Scrubbing & Size Verification
      const { scrubbedText, summary } = auditAndScrub(rawContent)
      const scrubbedSha256 = sha256Digest(scrubbedText)
      const scrubbedBytes = Buffer.byteLength(scrubbedText, 'utf-8')

      if (scrubbedBytes > MAX_SINGLE_FILE_BYTES) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_SOURCE_TOO_LARGE',
          message: `Repository file "${relPath}" scrubbed content exceeds ${MAX_SINGLE_FILE_BYTES} bytes.`,
          projectNodeId,
          sourceIdentifier: relPath,
        })
      }

      totalApiKeys += summary.categories.apiKeys
      totalTokensJwt += summary.categories.tokensJwt
      totalDbUrls += summary.categories.dbUrls
      totalUserProfiles += summary.categories.userProfiles

      totalAggregateBytes += scrubbedBytes
      if (totalAggregateBytes > MAX_AGGREGATE_CONTENT_BYTES) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_TOTAL_TOO_LARGE',
          message: `Aggregate preview content (${totalAggregateBytes} bytes) exceeds total budget of ${MAX_AGGREGATE_CONTENT_BYTES} bytes.`,
          projectNodeId,
        })
      }

      descriptors.push({
        sourceType: 'repository',
        identifier: relPath,
        rawBytes,
        scrubbedBytes,
        rawSha256,
        scrubbedSha256,
        redactionsCount: summary.totalRedactions,
        scrubbedContent: scrubbedText,
      })
    }

    // ------------------------------------------------------------------------
    // Step 6: TOCTOU & Source Drift Re-Verification
    // ------------------------------------------------------------------------
    // Re-verify repository binding to detect project-switch or repository drift
    let recheckRepoContext: ValidatedRepoContext
    try {
      recheckRepoContext = await this.bindingService.getValidatedRepoContext(projectNodeId)
    } catch (err: any) {
      throw new TaskContextError({
        code: 'ERR_CONTEXT_STATE_DRIFT',
        message: `Repository binding drifted or became invalid during preview assembly: ${err?.message ?? 'binding error'}`,
        projectNodeId,
      })
    }

    if (
      recheckRepoContext.canonicalRoot !== initialRepoContext.canonicalRoot ||
      recheckRepoContext.currentHeadSha !== initialRepoContext.currentHeadSha ||
      recheckRepoContext.activeBranch !== initialRepoContext.activeBranch
    ) {
      throw new TaskContextError({
        code: 'ERR_CONTEXT_STATE_DRIFT',
        message: 'Git repository state drifted during context assembly (HEAD commit or branch changed).',
        projectNodeId,
      })
    }

    // Re-verify Vault documents (detect concurrent edits or revision bumps)
    for (const desc of descriptors.filter((d) => d.sourceType === 'vault')) {
      let recheckRecord: { projectNodeId?: string | undefined; currentContent: string; currentRevision: number } | null = null
      try {
        recheckRecord = await this.vaultReader.getDocument({
          projectNodeId,
          docType: desc.identifier as CanonicalVaultDocType,
        })
      } catch (err: any) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_STATE_DRIFT',
          message: `Failed to re-verify Vault document "${desc.identifier}": ${err?.message ?? 'drift error'}`,
          projectNodeId,
          sourceIdentifier: desc.identifier,
        })
      }

      if (!recheckRecord || recheckRecord.currentRevision !== desc.revisionNumber) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_STATE_DRIFT',
          message: `Vault document "${desc.identifier}" revision drifted from r${desc.revisionNumber} to r${recheckRecord?.currentRevision ?? 'none'}.`,
          projectNodeId,
          sourceIdentifier: desc.identifier,
        })
      }

      const recheckSha = computeRawByteSha256(recheckRecord.currentContent)
      if (recheckSha !== desc.rawSha256) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_STATE_DRIFT',
          message: `Vault document "${desc.identifier}" content modified concurrently during context assembly.`,
          projectNodeId,
          sourceIdentifier: desc.identifier,
        })
      }
    }

    // Re-verify repository files (detect concurrent modifications or deletions)
    for (const desc of descriptors.filter((d) => d.sourceType === 'repository')) {
      const fullPath = path.resolve(canonicalRoot, ...desc.identifier.split('/'))
      let stat: fs.Stats
      try {
        stat = fs.lstatSync(fullPath)
      } catch {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_STATE_DRIFT',
          message: `Repository file "${desc.identifier}" was deleted or made inaccessible during assembly.`,
          projectNodeId,
          sourceIdentifier: desc.identifier,
        })
      }

      if (stat.isSymbolicLink() || !stat.isFile() || stat.size !== desc.rawBytes) {
        throw new TaskContextError({
          code: 'ERR_CONTEXT_STATE_DRIFT',
          message: `Repository file "${desc.identifier}" attributes or size changed concurrently.`,
          projectNodeId,
          sourceIdentifier: desc.identifier,
        })
      }

      try {
        const recheckBuffer = fs.readFileSync(fullPath)
        const recheckSha = computeRawByteSha256(recheckBuffer)
        if (recheckSha !== desc.rawSha256) {
          throw new TaskContextError({
            code: 'ERR_CONTEXT_STATE_DRIFT',
            message: `Repository file "${desc.identifier}" content modified concurrently during assembly.`,
            projectNodeId,
            sourceIdentifier: desc.identifier,
          })
        }
      } catch (err: any) {
        if (err instanceof TaskContextError) throw err
        throw new TaskContextError({
          code: 'ERR_CONTEXT_STATE_DRIFT',
          message: `Failed to recheck repository file "${desc.identifier}": ${err?.message ?? 'read error'}`,
          projectNodeId,
          sourceIdentifier: desc.identifier,
        })
      }
    }

    // ------------------------------------------------------------------------
    // Step 7: Cryptographic Deterministic Snapshot Digest & Preview Nonce
    // ------------------------------------------------------------------------
    const previewNonce = randomBytes(16).toString('hex')

    // Deterministic payload serialization
    const canonicalSnapshotPayload = {
      schemaVersion: TASK_CONTEXT_SCHEMA_VERSION,
      redactionPolicyVersion: TASK_CONTEXT_REDACTION_POLICY_VERSION,
      projectNodeId,
      repository: {
        bindingId: initialRepoContext.bindingId,
        canonicalRoot: initialRepoContext.canonicalRoot,
        activeBranch: initialRepoContext.activeBranch,
        currentHeadSha: initialRepoContext.currentHeadSha,
      },
      taskTitle: titleAudit.scrubbedText,
      taskInstructions: instructionsAudit.scrubbedText,
      sources: descriptors.map((d) => ({
        sourceType: d.sourceType,
        identifier: d.identifier,
        rawSha256: d.rawSha256,
        scrubbedSha256: d.scrubbedSha256,
        rawBytes: d.rawBytes,
        scrubbedBytes: d.scrubbedBytes,
        ...(d.revisionNumber !== undefined ? { revisionNumber: d.revisionNumber } : {}),
      })),
    }

    const canonicalJson = JSON.stringify(canonicalSnapshotPayload)
    const sourceDigest = createHash('sha256').update(canonicalJson, 'utf-8').digest('hex')

    // Bind stateToken to source digest, preview nonce, HEAD commit, and project ID
    const stateToken = createHash('sha256')
      .update(
        `${sourceDigest}:${previewNonce}:${initialRepoContext.currentHeadSha}:${projectNodeId}:${TASK_CONTEXT_REDACTION_POLICY_VERSION}`,
        'utf-8'
      )
      .digest('hex')

    // ------------------------------------------------------------------------
    // Step 8: Synthesize Scrubbed Preview Markdown
    // ------------------------------------------------------------------------
    const previewMarkdown = this.formatPreviewMarkdown({
      title: titleAudit.scrubbedText,
      instructions: instructionsAudit.scrubbedText,
      projectNodeId,
      branch: initialRepoContext.activeBranch,
      headSha: initialRepoContext.currentHeadSha,
      descriptors,
      sourceDigest,
      stateToken,
      previewNonce,
      assembledAt,
    })

    const redactionSummary: RedactionSummary = {
      totalRedactions: totalApiKeys + totalTokensJwt + totalDbUrls + totalUserProfiles,
      categories: {
        apiKeys: totalApiKeys,
        tokensJwt: totalTokensJwt,
        dbUrls: totalDbUrls,
        userProfiles: totalUserProfiles,
      },
    }

    const vaultDocsCount = descriptors.filter((d) => d.sourceType === 'vault').length
    const repoFilesCount = descriptors.filter((d) => d.sourceType === 'repository').length

    return {
      schemaVersion: TASK_CONTEXT_SCHEMA_VERSION,
      redactionPolicyVersion: TASK_CONTEXT_REDACTION_POLICY_VERSION,
      projectNodeId,
      repository: {
        bindingId: initialRepoContext.bindingId,
        repoPath: initialRepoContext.repoPath,
        canonicalRoot: initialRepoContext.canonicalRoot,
        activeBranch: initialRepoContext.activeBranch,
        currentHeadSha: initialRepoContext.currentHeadSha,
      },
      taskTitle: titleAudit.scrubbedText,
      taskInstructions: instructionsAudit.scrubbedText,
      sources: descriptors,
      selectedCounts: {
        vaultDocs: vaultDocsCount,
        repoFiles: repoFilesCount,
        totalSources: descriptors.length,
      },
      previewMarkdown,
      redactionSummary,
      aggregateBytes: totalAggregateBytes,
      sourceDigest,
      stateToken,
      previewNonce,
      warnings,
      assembledAt,
    }
  }

  /**
   * Generates formatted markdown for the Task Brief preview.
   * Never exposes raw unsanitized text or unredacted paths.
   */
  private formatPreviewMarkdown(params: {
    title: string
    instructions: string
    projectNodeId: string
    branch: string
    headSha: string
    descriptors: readonly TaskContextSourceDescriptor[]
    sourceDigest: string
    stateToken: string
    previewNonce: string
    assembledAt: string
  }): string {
    const lines: string[] = []
    const displayTitle = params.title || 'Untitled Task Context'

    lines.push(`# Task Brief: ${displayTitle}`)
    lines.push('')
    lines.push(`**Project:** \`${params.projectNodeId}\`  `)
    lines.push(`**Repository State:** Branch \`${params.branch}\` at commit \`${params.headSha.slice(0, 10)}\`  `)
    lines.push(`**Generated:** ${params.assembledAt}`)
    lines.push('')

    if (params.instructions) {
      lines.push('## Objectives & Instructions')
      lines.push('')
      lines.push(params.instructions)
      lines.push('')
    }

    const vaultSources = params.descriptors.filter((d) => d.sourceType === 'vault')
    if (vaultSources.length > 0) {
      lines.push('## Project Memory Vault Context')
      lines.push('')
      for (const doc of vaultSources) {
        lines.push(`### Vault Document: \`${doc.identifier}\` (rev ${doc.revisionNumber ?? 1})`)
        lines.push(`*Digest: \`${doc.scrubbedSha256.slice(0, 12)}...\` | Bytes: ${doc.scrubbedBytes}*`)
        lines.push('')
        lines.push('```markdown')
        lines.push(doc.scrubbedContent)
        lines.push('```')
        lines.push('')
      }
    }

    const repoSources = params.descriptors.filter((d) => d.sourceType === 'repository')
    if (repoSources.length > 0) {
      lines.push('## Bound Repository Files')
      lines.push('')
      for (const file of repoSources) {
        lines.push(`### File: \`${file.identifier}\``)
        lines.push(`*Digest: \`${file.scrubbedSha256.slice(0, 12)}...\` | Bytes: ${file.scrubbedBytes}*`)
        lines.push('')
        lines.push('```')
        lines.push(file.scrubbedContent)
        lines.push('```')
        lines.push('')
      }
    }

    lines.push('---')
    lines.push('## Cryptographic Preview Identity')
    lines.push(`- **Snapshot Digest:** \`${params.sourceDigest}\``)
    lines.push(`- **State Token:** \`${params.stateToken}\``)
    lines.push(`- **Preview Nonce:** \`${params.previewNonce}\``)
    lines.push('')

    return lines.join('\n')
  }
}
