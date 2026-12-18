/**
 * GRAVITAS V1-F-01 / V1-F-02 — Local Ideas Vault & Unified Knowledge Hub
 *
 * Offline-first, zero-cloud persistent SQLite storage using GRAVITAS persistence patterns:
 * - Single canonical writer owned by KernelHost
 * - WAL mode with BEGIN IMMEDIATE transactions
 * - Parameterized SQL queries
 * - Organized collections: IDEA, STUDY_NOTE, PROJECT, PLAN_TASK
 * - Study subjects and topic-based organization
 * - Tasks with completion status and optional due dates
 * - Bidirectional links between related ideas, study notes, projects, and tasks
 * - Local Markdown import/export (with Obsidian-compatible YAML frontmatter & WikiLinks)
 * - Preserves original user wording/transcript verbatim even when generating/editing summaries
 * - Requires explicit confirmation before deleting any item
 */

import { DatabaseSync } from 'node:sqlite'
import * as path from 'node:path'
import * as fs from 'node:fs'
import { randomUUID, createHash } from 'node:crypto'

export type IdeaPersistenceStatus = 'PERSISTED' | 'PENDING_SAVE' | 'ERROR'

export type KnowledgeCollection = 'IDEA' | 'STUDY_NOTE' | 'PROJECT' | 'PLAN_TASK'

export type KnowledgeTaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE'

export type WorkspaceCollection = 'SUBJECT' | 'PROJECT'

export type WorkspaceNodeType =
  | 'FOLDER'
  | 'NOTE'
  | 'DOCUMENT'
  | 'FILE_REF'
  | 'QUIZ'
  | 'FLASHCARD_DECK'
  | 'TASK_LIST'

export const CANONICAL_VAULT_DOC_TYPES = [
  'PROJECT.md',
  'ARCHITECTURE.md',
  'DECISIONS.md',
  'PROGRESS.md',
  'NEXT_STEPS.md',
  'AGENTS.md',
  'HANDOFF.md',
] as const

export type CanonicalVaultDocType = (typeof CANONICAL_VAULT_DOC_TYPES)[number]

export const MAX_VAULT_CONTENT_BYTES = 2 * 1024 * 1024 // 2,097,152 bytes (2 MiB)

export type VaultAuthorType = 'OWNER' | 'AI_ACCEPTED' | 'SYSTEM_IMPORT'
export type VaultLastModifiedBy = 'OWNER' | 'AI_SUGGESTION_ACCEPTED' | 'IMPORT'

export interface VaultDocumentRecord {
  readonly id: string
  readonly projectNodeId: string
  readonly docType: CanonicalVaultDocType
  readonly title: string
  readonly currentContent: string
  readonly currentRevision: number
  readonly contentSha256: string
  readonly lastModifiedBy: VaultLastModifiedBy
  readonly createdAt: string
  readonly updatedAt: string
}

export interface VaultRevisionRecord {
  readonly revisionId: string
  readonly documentId: string
  readonly projectNodeId: string
  readonly revisionNumber: number
  readonly content: string
  readonly contentSha256: string
  readonly diffFromPrevious: string | null
  readonly changeSummary: string | null
  readonly authorType: VaultAuthorType
  readonly authorIdentity?: string | null
  readonly authorId?: string | null
  readonly createdAt: string
}

export interface SaveDocumentInput {
  readonly projectNodeId: string
  readonly docType: CanonicalVaultDocType
  readonly content: string
  readonly expectedRevisionNumber: number | null
  readonly authorType?: VaultAuthorType
  readonly authorIdentity?: string
  readonly authorId?: string | null
  readonly changeSummary?: string
}

export interface GetDocumentInput {
  readonly projectNodeId: string
  readonly docType: CanonicalVaultDocType
}

export interface ListDocumentsInput {
  readonly projectNodeId: string
}

export interface ListRevisionsInput {
  readonly projectNodeId: string
  readonly documentId: string
  readonly limit?: number
  readonly offset?: number
}

export interface GetRevisionInput {
  readonly projectNodeId: string
  readonly revisionId: string
}

export interface RestoreRevisionInput {
  readonly projectNodeId: string
  readonly documentId: string
  readonly sourceRevisionNumber: number
  readonly expectedCurrentRevisionNumber: number
  readonly reason?: string
  readonly authorIdentity?: string
}

export interface ProjectMemoryVaultServiceContract {
  saveDocument(input: SaveDocumentInput): Promise<VaultDocumentRecord>
  getDocument(input: GetDocumentInput): Promise<VaultDocumentRecord | null>
  listDocuments(input: ListDocumentsInput): Promise<readonly VaultDocumentRecord[]>
  listRevisions(input: ListRevisionsInput): Promise<readonly VaultRevisionRecord[]>
  getRevision(input: GetRevisionInput): Promise<VaultRevisionRecord | null>
  restoreRevision(input: RestoreRevisionInput): Promise<VaultDocumentRecord>
}

export type VaultErrorCode =
  | 'INVALID_PROJECT_NODE'
  | 'ARCHIVED_PROJECT'
  | 'CROSS_PROJECT_ACCESS_DENIED'
  | 'UNSUPPORTED_DOCUMENT_TYPE'
  | 'CONTENT_TOO_LARGE'
  | 'STALE_REVISION_CONFLICT'
  | 'DOCUMENT_NOT_FOUND'
  | 'REVISION_NOT_FOUND'
  | 'TRANSACTION_FAILED'
  | 'INVALID_INPUT'
  | 'RECEIPT_CONFLICT'
  | 'RECEIPT_NOT_FOUND'

export interface VaultErrorDetails {
  readonly code: VaultErrorCode
  readonly message: string
  readonly projectNodeId?: string
  readonly docType?: string
  readonly documentId?: string
  readonly revisionId?: string
  readonly expectedRevisionNumber?: number | null
  readonly actualRevisionNumber?: number
  readonly currentRevision?: number
  readonly expectedRevision?: number
  readonly actualSha256?: string
  readonly maxAllowedBytes?: number
  readonly actualBytes?: number
  readonly taskId?: string
}

export class VaultError extends Error {
  readonly code: VaultErrorCode
  readonly details: VaultErrorDetails

  constructor(details: VaultErrorDetails) {
    super(details.message)
    this.name = 'VaultError'
    this.code = details.code
    this.details = details
  }
}

export function isCanonicalVaultDocType(value: unknown): value is CanonicalVaultDocType {
  return typeof value === 'string' && (CANONICAL_VAULT_DOC_TYPES as readonly string[]).includes(value)
}

export function assertCanonicalVaultDocType(value: unknown): asserts value is CanonicalVaultDocType {
  if (!isCanonicalVaultDocType(value)) {
    throw new VaultError({
      code: 'UNSUPPORTED_DOCUMENT_TYPE',
      message: `Unsupported canonical document type: "${String(value)}". Must be one of: ${CANONICAL_VAULT_DOC_TYPES.join(', ')}`,
      docType: String(value),
    })
  }
}

export function normalizeAndValidateContent(content: string): {
  normalizedContent: string
  contentSha256: string
  byteLength: number
} {
  if (typeof content !== 'string') {
    throw new VaultError({
      code: 'CONTENT_TOO_LARGE',
      message: 'Document content must be a string.',
    })
  }
  const normalizedContent = content.replace(/\r\n/g, '\n')
  const byteLength = Buffer.byteLength(normalizedContent, 'utf-8')
  if (byteLength > MAX_VAULT_CONTENT_BYTES) {
    throw new VaultError({
      code: 'CONTENT_TOO_LARGE',
      message: `Document content size (${byteLength} bytes) exceeds maximum permitted limit (${MAX_VAULT_CONTENT_BYTES} bytes / 2 MiB).`,
      maxAllowedBytes: MAX_VAULT_CONTENT_BYTES,
      actualBytes: byteLength,
    })
  }
  const contentSha256 = createHash('sha256').update(normalizedContent, 'utf-8').digest('hex')
  return { normalizedContent, contentSha256, byteLength }
}

export function generateLineDiff(
  oldText: string,
  newText: string,
  fileName = 'document'
): string | null {
  if (oldText === newText) return null
  const oldLines = oldText.split('\n')
  const newLines = newText.split('\n')

  if (oldLines.length > 5000 || newLines.length > 5000) {
    return `--- a/${fileName}\n+++ b/${fileName}\n@@ -1,${oldLines.length} +1,${newLines.length} @@\n[Large file content modified]`
  }

  const diffChunks: string[] = [`--- a/${fileName}`, `+++ b/${fileName}`]
  let start = 0
  while (start < oldLines.length && start < newLines.length && oldLines[start] === newLines[start]) {
    start++
  }

  let oldEnd = oldLines.length - 1
  let newEnd = newLines.length - 1
  while (oldEnd >= start && newEnd >= start && oldLines[oldEnd] === newLines[newEnd]) {
    oldEnd--
    newEnd--
  }

  const contextBefore = Math.max(0, start - 2)
  const contextAfterOld = Math.min(oldLines.length, oldEnd + 3)
  const contextAfterNew = Math.min(newLines.length, newEnd + 3)

  const hunkOldCount = contextAfterOld - contextBefore
  const hunkNewCount = contextAfterNew - contextBefore

  diffChunks.push(`@@ -${contextBefore + 1},${hunkOldCount} +${contextBefore + 1},${hunkNewCount} @@`)

  for (let i = contextBefore; i < start; i++) {
    diffChunks.push(` ${oldLines[i]}`)
  }
  for (let i = start; i <= oldEnd; i++) {
    diffChunks.push(`-${oldLines[i]}`)
  }
  for (let i = start; i <= newEnd; i++) {
    diffChunks.push(`+${newLines[i]}`)
  }
  for (let i = oldEnd + 1; i < contextAfterOld; i++) {
    diffChunks.push(` ${oldLines[i]}`)
  }

  return diffChunks.join('\n')
}

export class VaultTransactionRunner {
  private isTransactionActive = false
  private isConnectionPoisoned = false
  private poisonedReason: string | null = null

  public execute<T>(db: DatabaseSync, work: () => T): T {
    if (this.isConnectionPoisoned) {
      throw new VaultError({
        code: 'TRANSACTION_FAILED',
        message: `Database connection is in a poisoned state due to a previous unrecoverable transaction failure: ${this.poisonedReason || 'Unknown failure'}. Shared connection requires KernelHost recovery or supervisory restart.`,
      })
    }

    if (this.isTransactionActive) {
      throw new VaultError({
        code: 'TRANSACTION_FAILED',
        message: 'Accidental nested transaction detected; a write transaction is already active.',
      })
    }

    try {
      db.exec('BEGIN IMMEDIATE TRANSACTION;')
    } catch (beginErr) {
      throw new VaultError({
        code: 'TRANSACTION_FAILED',
        message: `Failed to begin write transaction: ${beginErr instanceof Error ? beginErr.message : String(beginErr)}`,
      })
    }

    this.isTransactionActive = true

    let result: T
    try {
      result = work()
    } catch (workErr) {
      this.safeRollback(db, workErr)
      throw workErr
    }

    try {
      db.exec('COMMIT;')
      this.isTransactionActive = false
      return result
    } catch (commitErr) {
      this.safeRollback(db, commitErr)
      throw commitErr
    }
  }

  private safeRollback(db: DatabaseSync, cause: unknown): void {
    try {
      db.exec('ROLLBACK;')
      this.isTransactionActive = false
    } catch (rollbackErr) {
      const rollbackMsg = rollbackErr instanceof Error ? rollbackErr.message : String(rollbackErr)
      if (rollbackMsg.includes('no transaction is active')) {
        this.isTransactionActive = false
        return
      }

      this.isConnectionPoisoned = true
      this.isTransactionActive = false
      this.poisonedReason = rollbackMsg

      console.error(
        '[CRITICAL] [IdeasVaultStore] Shared SQLite connection poisoned due to unrecoverable rollback failure. ' +
        'Emergency connection retirement triggered fail-closed. Shared connection requires KernelHost recovery or supervisory restart.',
        { cause, rollbackMsg }
      )

      try {
        db.close()
      } catch {
        // Suppress secondary error during emergency close
      }

      throw new VaultError({
        code: 'TRANSACTION_FAILED',
        message: `Fatal transaction failure: Operation failed (${cause instanceof Error ? cause.message : String(cause)}) and ROLLBACK also failed (${rollbackMsg}). Shared database connection has been retired fail-closed; KernelHost restart required.`,
      })
    }
  }

  public isPoisoned(): boolean {
    return this.isConnectionPoisoned
  }

  public isInTransaction(): boolean {
    return this.isTransactionActive
  }

  public _poisonForTesting(reason = 'Simulated test fault'): void {
    this.isConnectionPoisoned = true
    this.poisonedReason = reason
  }
}


export interface WorkspaceNode {
  readonly id: string
  readonly collection: WorkspaceCollection
  readonly parentId: string | null
  readonly nodeType: WorkspaceNodeType
  readonly title: string
  readonly content: string
  readonly metadata: Record<string, unknown>
  readonly isArchived: boolean
  readonly sortOrder: number
  readonly createdAt: string
  readonly updatedAt: string
}

export interface CreateWorkspaceNodeInput {
  readonly id?: string | undefined
  readonly collection: WorkspaceCollection
  readonly parentId?: string | null | undefined
  readonly nodeType: WorkspaceNodeType
  readonly title: string
  readonly content?: string | undefined
  readonly metadata?: Record<string, unknown> | undefined
  readonly sortOrder?: number | undefined
}

export interface UpdateWorkspaceNodeInput {
  readonly id: string
  readonly title?: string | undefined
  readonly content?: string | undefined
  readonly metadata?: Record<string, unknown> | undefined
  readonly sortOrder?: number | undefined
  readonly isArchived?: boolean | undefined
}

export interface DeleteWorkspaceNodeResult {
  readonly deleted: boolean
  readonly id: string
  readonly message: string
}

export interface WorkspaceFileReference {
  readonly id: string
  readonly nodeId: string
  readonly targetPath: string
  readonly displayName: string
  readonly fileSizeBytes: number | null
  readonly isDirectory: boolean
  readonly mimeHint: string | null
  readonly existsOnDisk: boolean
  readonly lastVerifiedAt: string
  readonly createdAt: string
  readonly updatedAt: string
}

export interface LinkFileReferenceInput {
  readonly collection: WorkspaceCollection
  readonly parentId?: string | null | undefined
  readonly targetPath: string
  readonly displayName?: string | undefined
}

export interface LinkFileReferenceResult {
  readonly node: WorkspaceNode
  readonly reference: WorkspaceFileReference
}

export interface RelinkFileReferenceInput {
  readonly nodeId: string
  readonly newPath: string
}

export interface VerifiedWorkspaceContext {
  readonly verified: boolean
  readonly nodeId: string
  readonly collectionType: WorkspaceCollection
  readonly collectionName: string
  readonly documentTitle: string
  readonly nodeType: WorkspaceNodeType
  readonly persistedContent: string
  readonly verifiedAt: string
}

export interface IdeaRecord {
  readonly id: string
  readonly collection: KnowledgeCollection
  readonly title: string
  readonly originalText: string
  readonly summary: string | null
  readonly createdAt: string
  readonly updatedAt: string
  readonly category: string
  readonly tags: readonly string[]
  readonly persistenceStatus: IdeaPersistenceStatus
  readonly subject: string | null
  readonly topic: string | null
  readonly taskStatus: KnowledgeTaskStatus | null
  readonly completed: boolean
  readonly dueDate: string | null
  readonly completedAt: string | null
  readonly projectId: string | null
  readonly linkedItemIds: readonly string[]
}

export type KnowledgeItemRecord = IdeaRecord

export interface KnowledgeLinkRecord {
  readonly linkId: string
  readonly sourceId: string
  readonly targetId: string
  readonly relationship: string
  readonly createdAt: string
}

export interface StudySubjectSummary {
  readonly subject: string
  readonly code?: string | undefined
  readonly name?: string | undefined
  readonly credits?: number | undefined
  readonly topics: readonly string[]
  readonly noteCount: number
  readonly taskCount: number
  readonly assignmentCount?: number | undefined
}

export interface SaveIdeaInput {
  readonly id?: string | undefined
  readonly collection?: KnowledgeCollection | undefined
  readonly title?: string | undefined
  readonly originalText: string
  readonly summary?: string | null | undefined
  readonly category?: string | undefined
  readonly tags?: readonly string[] | undefined
  readonly subject?: string | null | undefined
  readonly topic?: string | null | undefined
  readonly taskStatus?: KnowledgeTaskStatus | null | undefined
  readonly completed?: boolean | undefined
  readonly dueDate?: string | null | undefined
  readonly projectId?: string | null | undefined
  readonly linkedItemIds?: readonly string[] | undefined
}

export interface UpdateIdeaInput {
  readonly id: string
  readonly collection?: KnowledgeCollection | undefined
  readonly title?: string | undefined
  readonly originalText?: string | undefined
  readonly summary?: string | null | undefined
  readonly category?: string | undefined
  readonly tags?: readonly string[] | undefined
  readonly subject?: string | null | undefined
  readonly topic?: string | null | undefined
  readonly taskStatus?: KnowledgeTaskStatus | null | undefined
  readonly completed?: boolean | undefined
  readonly dueDate?: string | null | undefined
  readonly projectId?: string | null | undefined
  readonly linkedItemIds?: readonly string[] | undefined
}

export interface KnowledgeFilterInput {
  readonly collection?: KnowledgeCollection | undefined
  readonly subject?: string | undefined
  readonly topic?: string | undefined
  readonly category?: string | undefined
  readonly tag?: string | undefined
  readonly unfinishedTasksOnly?: boolean | undefined
  readonly projectId?: string | undefined
  readonly query?: string | undefined
}

export interface DeleteIdeaResult {
  readonly deleted: boolean
  readonly id: string
  readonly message: string
}

export interface MarkdownExportResult {
  readonly exportedCount: number
  readonly exportDirectory: string
  readonly filePaths: readonly string[]
}

export interface DatabaseBackupResult {
  readonly success: boolean
  readonly backupPath: string
  readonly manifestPath: string
  readonly bytesWritten: number
  readonly sha256: string
  readonly timestamp: string
  readonly tableCounts: Record<string, number>
  readonly integrityCheck: string
}

export interface DatabaseRestoreResult {
  readonly success: boolean
  readonly targetPath: string
  readonly restoredAt: string
  readonly bytesRestored: number
  readonly sha256: string
  readonly tableCounts: Record<string, number>
  readonly integrityCheck: string
}

export const IDEAS_VAULT_DDL = `
CREATE TABLE IF NOT EXISTS ideas_vault (
  id TEXT PRIMARY KEY,
  collection TEXT NOT NULL DEFAULT 'IDEA' CHECK (collection IN ('IDEA', 'STUDY_NOTE', 'PROJECT', 'PLAN_TASK')),
  title TEXT NOT NULL,
  original_text TEXT NOT NULL,
  summary TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  tags_json TEXT NOT NULL DEFAULT '[]',
  persistence_status TEXT NOT NULL CHECK (persistence_status IN ('PERSISTED', 'PENDING_SAVE', 'ERROR')),
  subject TEXT,
  topic TEXT,
  task_status TEXT CHECK (task_status IS NULL OR task_status IN ('TODO', 'IN_PROGRESS', 'DONE')),
  completed INTEGER NOT NULL DEFAULT 0,
  due_date TEXT,
  completed_at TEXT,
  project_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_ideas_vault_updated ON ideas_vault(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_ideas_vault_category ON ideas_vault(category);

CREATE TABLE IF NOT EXISTS knowledge_links (
  link_id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  relationship TEXT NOT NULL DEFAULT 'related',
  created_at TEXT NOT NULL,
  UNIQUE(source_id, target_id)
);

CREATE INDEX IF NOT EXISTS idx_knowledge_links_source ON knowledge_links(source_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_links_target ON knowledge_links(target_id);

CREATE TABLE IF NOT EXISTS assistant_capabilities (
  capability_id TEXT PRIMARY KEY,
  capability_name TEXT NOT NULL,
  supported_actions_json TEXT NOT NULL DEFAULT '[]',
  required_permissions_json TEXT NOT NULL DEFAULT '[]',
  test_coverage_json TEXT NOT NULL DEFAULT '{}',
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assistant_feedback (
  feedback_id TEXT PRIMARY KEY,
  capability_id TEXT NOT NULL,
  rating TEXT NOT NULL CHECK (rating IN ('POSITIVE', 'NEGATIVE')),
  comment TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_assistant_feedback_cap ON assistant_feedback(capability_id);

CREATE TABLE IF NOT EXISTS assistant_improvement_proposals (
  proposal_id TEXT PRIMARY KEY,
  capability_id TEXT NOT NULL,
  trigger_command TEXT NOT NULL,
  failure_reason TEXT NOT NULL,
  suggested_improvement TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PROPOSED_AWAITING_HUMAN_REVIEW', 'REVIEWED', 'DISMISSED')),
  auto_applied INTEGER NOT NULL DEFAULT 0 CHECK (auto_applied = 0),
  modified_source_code INTEGER NOT NULL DEFAULT 0 CHECK (modified_source_code = 0),
  installed_tools INTEGER NOT NULL DEFAULT 0 CHECK (installed_tools = 0),
  granted_permissions INTEGER NOT NULL DEFAULT 0 CHECK (granted_permissions = 0),
  deployed_updates INTEGER NOT NULL DEFAULT 0 CHECK (deployed_updates = 0),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_assistant_proposals_cap ON assistant_improvement_proposals(capability_id);

CREATE TABLE IF NOT EXISTS workspace_nodes (
  id TEXT PRIMARY KEY,
  collection TEXT NOT NULL CHECK (collection IN ('SUBJECT', 'PROJECT')),
  parent_id TEXT REFERENCES workspace_nodes(id) ON DELETE CASCADE,
  node_type TEXT NOT NULL CHECK (node_type IN ('FOLDER', 'NOTE', 'DOCUMENT', 'FILE_REF', 'QUIZ', 'FLASHCARD_DECK', 'TASK_LIST')),
  title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_workspace_nodes_collection ON workspace_nodes(collection);
CREATE INDEX IF NOT EXISTS idx_workspace_nodes_parent ON workspace_nodes(parent_id);
CREATE INDEX IF NOT EXISTS idx_workspace_nodes_archived ON workspace_nodes(is_archived);
CREATE INDEX IF NOT EXISTS idx_workspace_nodes_updated ON workspace_nodes(updated_at DESC);

CREATE TABLE IF NOT EXISTS workspace_file_references (
  id TEXT PRIMARY KEY,
  node_id TEXT NOT NULL REFERENCES workspace_nodes(id) ON DELETE CASCADE,
  target_path TEXT NOT NULL,
  display_name TEXT NOT NULL,
  file_size_bytes INTEGER,
  is_directory INTEGER NOT NULL DEFAULT 0 CHECK (is_directory IN (0, 1)),
  mime_hint TEXT,
  exists_on_disk INTEGER NOT NULL DEFAULT 1 CHECK (exists_on_disk IN (0, 1)),
  last_verified_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_workspace_file_refs_node ON workspace_file_references(node_id);
CREATE INDEX IF NOT EXISTS idx_workspace_file_refs_target ON workspace_file_references(target_path);

CREATE TABLE IF NOT EXISTS project_vault_documents (
  id TEXT PRIMARY KEY,
  project_node_id TEXT NOT NULL REFERENCES workspace_nodes(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL CHECK (doc_type IN (
    'PROJECT.md', 'ARCHITECTURE.md', 'DECISIONS.md', 'PROGRESS.md',
    'NEXT_STEPS.md', 'AGENTS.md', 'HANDOFF.md'
  )),
  title TEXT NOT NULL DEFAULT '',
  current_content TEXT NOT NULL DEFAULT '',
  current_revision INTEGER NOT NULL DEFAULT 0 CHECK (current_revision >= 0),
  content_sha256 TEXT NOT NULL DEFAULT '',
  last_modified_by TEXT NOT NULL DEFAULT 'OWNER' CHECK (last_modified_by IN ('OWNER', 'AI_SUGGESTION_ACCEPTED', 'IMPORT')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(project_node_id, doc_type),
  UNIQUE(id, project_node_id)
);

CREATE INDEX IF NOT EXISTS idx_vault_docs_project ON project_vault_documents(project_node_id);

CREATE TABLE IF NOT EXISTS project_vault_revisions (
  revision_id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL,
  project_node_id TEXT NOT NULL,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  content TEXT NOT NULL,
  content_sha256 TEXT NOT NULL,
  diff_from_previous TEXT,
  change_summary TEXT NOT NULL DEFAULT '',
  author_type TEXT NOT NULL DEFAULT 'OWNER' CHECK (author_type IN ('OWNER', 'AI_ACCEPTED', 'SYSTEM_IMPORT')),
  author_identity TEXT NOT NULL DEFAULT 'OWNER',
  created_at TEXT NOT NULL,
  UNIQUE(document_id, revision_number),
  FOREIGN KEY (document_id, project_node_id)
    REFERENCES project_vault_documents(id, project_node_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_vault_revs_doc ON project_vault_revisions(document_id, revision_number DESC);
CREATE INDEX IF NOT EXISTS idx_vault_revs_project ON project_vault_revisions(project_node_id);

CREATE TABLE IF NOT EXISTS workspace_repositories (
  id TEXT PRIMARY KEY,
  project_node_id TEXT NOT NULL UNIQUE REFERENCES workspace_nodes(id) ON DELETE CASCADE,
  repo_path TEXT NOT NULL,
  canonical_root TEXT NOT NULL,
  git_common_dir TEXT NOT NULL,
  initial_head_sha TEXT NOT NULL,
  active_branch TEXT NOT NULL,
  bound_at TEXT NOT NULL,
  last_synced_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_workspace_repos_project ON workspace_repositories(project_node_id);
CREATE INDEX IF NOT EXISTS idx_workspace_repos_canonical ON workspace_repositories(canonical_root);

CREATE TABLE IF NOT EXISTS task_export_receipts (
  task_id TEXT PRIMARY KEY,
  project_node_id TEXT NOT NULL REFERENCES workspace_nodes(id) ON DELETE CASCADE,
  binding_id TEXT NOT NULL,
  manifest_sha256 TEXT NOT NULL,
  base_commit_sha TEXT NOT NULL,
  key_id TEXT NOT NULL,
  hmac_signature TEXT NOT NULL,
  receipt_version INTEGER NOT NULL DEFAULT 1 CHECK (receipt_version >= 1),
  exported_at TEXT NOT NULL,
  confirmed_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_task_receipts_project ON task_export_receipts(project_node_id);
CREATE INDEX IF NOT EXISTS idx_task_receipts_manifest ON task_export_receipts(manifest_sha256);
`

/**
 * Resolves natural-language relative date expressions ("today", "tomorrow", "next week", "in N days", or YYYY-MM-DD)
 * into a deterministic ISO date string (YYYY-MM-DD).
 */
export function resolveDueDateExpression(
  rawDue: string | null | undefined,
  referenceDate: Date = new Date()
): string | null {
  if (!rawDue || typeof rawDue !== 'string') return null
  const cleaned = rawDue.trim().toLowerCase().replace(/[.!?]+$/, '').trim()
  if (!cleaned) return null

  const formatIsoDate = (d: Date): string => {
    const year = d.getFullYear()
    const month = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    return cleaned
  }

  const base = new Date(referenceDate.getTime())
  if (cleaned === 'today' || cleaned === 'tonight') {
    return formatIsoDate(base)
  }
  if (cleaned === 'tomorrow') {
    base.setDate(base.getDate() + 1)
    return formatIsoDate(base)
  }
  if (cleaned === 'next week') {
    base.setDate(base.getDate() + 7)
    return formatIsoDate(base)
  }
  const inDaysMatch = cleaned.match(/^in\s+(\d+)\s+days?$/)
  if (inDaysMatch && inDaysMatch[1]) {
    const days = Math.min(Math.max(Number(inDaysMatch[1]) || 1, 1), 3650)
    base.setDate(base.getDate() + days)
    return formatIsoDate(base)
  }

  return rawDue.trim().slice(0, 64)
}

/**
 * Generates a deterministic title from the user's raw text without calling any external model.
 */
export function deriveIdeaTitle(originalText: string): string {
  const cleaned = originalText
    .replace(/^(?:save\s+(?:this\s+)?idea\s*[:\-]?\s*)/i, '')
    .replace(/^(?:add\s+(?:these\s+)?notes?\s+to\s+[a-z0-9\s_-]+\s*[:\-]?\s*)/i, '')
    .replace(/^(?:remind\s+me\s+to\s+)/i, '')
    .trim()
    .replace(/[.!?]+$/, '')
    .trim()

  if (!cleaned) {
    return 'Untitled Idea'
  }

  const words = cleaned.split(/\s+/)
  const slice = words.slice(0, 8).join(' ')
  const capitalized = slice.charAt(0).toUpperCase() + slice.slice(1)
  return words.length > 8 ? `${capitalized}...` : capitalized
}

/**
 * Generates a deterministic cleaned-up summary while keeping the original text untouched.
 */
export function deriveIdeaSummary(originalText: string): string {
  const body = originalText
    .replace(/^(?:save\s+(?:this\s+)?idea\s*[:\-]?\s*)/i, '')
    .trim()

  if (!body) {
    return 'Captured offline idea.'
  }

  const normalized = body.charAt(0).toUpperCase() + body.slice(1)
  return normalized.endsWith('.') ? `Summary: ${normalized}` : `Summary: ${normalized}.`
}

/**
 * Extracts deterministic tags and category from item text offline.
 */
export function deriveIdeaTagsAndCategory(
  originalText: string,
  collection: KnowledgeCollection = 'IDEA',
  subject?: string | null
): { category: string; tags: string[] } {
  const lower = originalText.toLowerCase()
  const tags = new Set<string>()

  const keywordMap: ReadonlyArray<readonly [RegExp, string]> = [
    [/\b(?:ai|llm|model|agent|assistant|ml)\b/, 'ai'],
    [/\b(?:study|learn|course|exam|school|education|revise|chapter|lecture)\b/, 'education'],
    [/\b(?:plan|planner|schedule|calendar|todo|task|remind|deadline)\b/, 'planning'],
    [/\b(?:free|open-source|offline|local)\b/, 'free-local'],
    [/\b(?:app|desktop|web|mobile|ui|tool)\b/, 'product'],
    [/\b(?:code|dev|git|repo|typescript|rust|python)\b/, 'engineering'],
    [/\b(?:physics|quantum|mechanics|thermodynamics|kinematics|optics)\b/, 'physics'],
    [/\b(?:math|calculus|algebra|geometry|statistics)\b/, 'mathematics'],
    [/\b(?:chemistry|biology|science)\b/, 'science'],
  ]

  for (const [rx, tag] of keywordMap) {
    if (rx.test(lower)) {
      tags.add(tag)
    }
  }

  if (subject && subject.trim()) {
    tags.add(subject.trim().toLowerCase().replace(/\s+/g, '-'))
  }

  if (collection === 'STUDY_NOTE') {
    tags.add('study-note')
  } else if (collection === 'PROJECT') {
    tags.add('project')
  } else if (collection === 'PLAN_TASK') {
    tags.add('task')
  } else if (tags.size === 0) {
    tags.add('idea')
  }

  let category = 'general'
  if (collection === 'STUDY_NOTE') {
    category = 'study'
  } else if (collection === 'PROJECT') {
    category = 'project'
  } else if (collection === 'PLAN_TASK') {
    category = 'planning'
  } else if (tags.has('education') || tags.has('planning')) {
    category = 'productivity'
  } else if (tags.has('ai') || tags.has('engineering')) {
    category = 'technology'
  } else if (tags.has('product')) {
    category = 'product'
  }

  return {
    category,
    tags: Array.from(tags),
  }
}

export class IdeasVaultStore {
  private readonly db: DatabaseSync
  private readonly dbPath: string
  private readonly dataRoot: string
  private readonly isExternalDb: boolean
  private closed = false
  private readonly txRunner = new VaultTransactionRunner()

  public constructor(dataRoot: string, externalDb?: DatabaseSync) {
    this.dataRoot = path.resolve(dataRoot)
    if (!fs.existsSync(this.dataRoot)) {
      fs.mkdirSync(this.dataRoot, { recursive: true })
    }
    this.dbPath = path.join(this.dataRoot, 'ideas-vault.db')
    if (externalDb) {
      this.db = externalDb
      this.isExternalDb = true
    } else {
      this.db = new DatabaseSync(this.dbPath)
      this.isExternalDb = false
      this.configurePragmas()
    }
    this.initializeSchema()
  }

  public getDatabase(): DatabaseSync {
    return this.db
  }

  public getDatabasePath(): string {
    return this.dbPath
  }

  public getTransactionRunner(): VaultTransactionRunner {
    return this.txRunner
  }

  private configurePragmas(): void {
    this.db.exec('PRAGMA journal_mode = WAL;')
    this.db.exec('PRAGMA synchronous = NORMAL;')
    this.db.exec('PRAGMA foreign_keys = ON;')
    this.db.exec('PRAGMA busy_timeout = 5000;')
  }

  private initializeSchema(): void {
    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      this.db.exec(IDEAS_VAULT_DDL)
      this.migrateExistingColumnsIfNeeded()
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_ideas_vault_collection ON ideas_vault(collection);')
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_ideas_vault_subject ON ideas_vault(subject);')
      this.db.exec('CREATE INDEX IF NOT EXISTS idx_ideas_vault_completed ON ideas_vault(completed);')
      this.db.exec('COMMIT;')
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }
  }

  private migrateExistingColumnsIfNeeded(): void {
    const columns = this.db.prepare('PRAGMA table_info(ideas_vault);').all() as Array<{ name?: string }>
    const existingNames = new Set(columns.map((c) => String(c.name)))

    const migrations: ReadonlyArray<readonly [string, string]> = [
      ['collection', "ALTER TABLE ideas_vault ADD COLUMN collection TEXT NOT NULL DEFAULT 'IDEA';"],
      ['subject', 'ALTER TABLE ideas_vault ADD COLUMN subject TEXT;'],
      ['topic', 'ALTER TABLE ideas_vault ADD COLUMN topic TEXT;'],
      ['task_status', 'ALTER TABLE ideas_vault ADD COLUMN task_status TEXT;'],
      ['completed', 'ALTER TABLE ideas_vault ADD COLUMN completed INTEGER NOT NULL DEFAULT 0;'],
      ['due_date', 'ALTER TABLE ideas_vault ADD COLUMN due_date TEXT;'],
      ['completed_at', 'ALTER TABLE ideas_vault ADD COLUMN completed_at TEXT;'],
      ['project_id', 'ALTER TABLE ideas_vault ADD COLUMN project_id TEXT;'],
    ]

    for (const [colName, sql] of migrations) {
      if (!existingNames.has(colName)) {
        this.db.exec(sql)
      }
    }
  }

  private assertOpen(): void {
    if (this.closed) {
      throw new Error('IdeasVaultStore is closed')
    }
    if (this.txRunner.isPoisoned()) {
      throw new VaultError({
        code: 'TRANSACTION_FAILED',
        message: 'IdeasVaultStore database connection is in a poisoned state due to an unrecoverable transaction failure. Shared connection requires KernelHost recovery or supervisory restart.',
      })
    }
  }

  public saveIdea(input: SaveIdeaInput): IdeaRecord {
    this.assertOpen()
    if (!input || typeof input.originalText !== 'string' || input.originalText.trim().length === 0) {
      throw new Error('Idea originalText must be a non-empty string')
    }
    if (input.originalText.length > 32768) {
      throw new Error('Idea originalText exceeds maximum length (32768 characters)')
    }

    const collection: KnowledgeCollection = input.collection ?? 'IDEA'
    const originalText = input.originalText.trim()
    const prefixMap: Readonly<Record<KnowledgeCollection, string>> = {
      IDEA: 'idea',
      STUDY_NOTE: 'note',
      PROJECT: 'proj',
      PLAN_TASK: 'task',
    }
    const id =
      input.id && input.id.trim().length > 0
        ? input.id.trim()
        : `${prefixMap[collection]}_${randomUUID()}`

    const now = new Date().toISOString()
    const subject =
      input.subject !== undefined && input.subject !== null && input.subject.trim().length > 0
        ? input.subject.trim().slice(0, 128)
        : null
    const topic =
      input.topic !== undefined && input.topic !== null && input.topic.trim().length > 0
        ? input.topic.trim().slice(0, 128)
        : null

    const derivedMeta = deriveIdeaTagsAndCategory(originalText, collection, subject)

    const title =
      input.title && input.title.trim().length > 0
        ? input.title.trim().slice(0, 256)
        : deriveIdeaTitle(originalText)

    const summary =
      input.summary !== undefined
        ? input.summary === null
          ? null
          : input.summary.trim().slice(0, 8192)
        : deriveIdeaSummary(originalText)

    const category =
      input.category && input.category.trim().length > 0
        ? input.category.trim().slice(0, 64)
        : derivedMeta.category

    const tags =
      input.tags && input.tags.length > 0
        ? Array.from(new Set(input.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))).slice(0, 24)
        : derivedMeta.tags

    const completed = Boolean(input.completed)
    const taskStatus: KnowledgeTaskStatus | null =
      collection === 'PLAN_TASK'
        ? input.taskStatus ?? (completed ? 'DONE' : 'TODO')
        : input.taskStatus ?? null
    const dueDate = resolveDueDateExpression(input.dueDate)
    const completedAt = completed ? now : null
    const projectId =
      input.projectId !== undefined && input.projectId !== null && input.projectId.trim().length > 0
        ? input.projectId.trim()
        : null

    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      const stmt = this.db.prepare(`
        INSERT INTO ideas_vault (
          id, collection, title, original_text, summary, created_at, updated_at,
          category, tags_json, persistence_status, subject, topic, task_status,
          completed, due_date, completed_at, project_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
      `)
      stmt.run(
        id,
        collection,
        title,
        originalText,
        summary,
        now,
        now,
        category,
        JSON.stringify(tags),
        'PERSISTED',
        subject,
        topic,
        taskStatus,
        completed ? 1 : 0,
        dueDate,
        completedAt,
        projectId
      )

      if (input.linkedItemIds && input.linkedItemIds.length > 0) {
        for (const targetId of input.linkedItemIds) {
          if (targetId && targetId.trim() && targetId.trim() !== id) {
            this.insertLinkRowInternal(id, targetId.trim(), 'related', now)
          }
        }
      }

      if (projectId && projectId !== id) {
        this.insertLinkRowInternal(id, projectId, 'belongs_to_project', now)
      }

      this.db.exec('COMMIT;')
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }

    return this.getIdea(id)!
  }

  public saveStudyNote(input: {
    readonly id?: string | undefined
    readonly title?: string | undefined
    readonly originalText: string
    readonly summary?: string | null | undefined
    readonly subject: string
    readonly topic?: string | null | undefined
    readonly category?: string | undefined
    readonly tags?: readonly string[] | undefined
    readonly projectId?: string | null | undefined
    readonly linkedItemIds?: readonly string[] | undefined
  }): IdeaRecord {
    const cleanSubject = (input.subject || 'General Studies').trim()
    return this.saveIdea({
      ...input,
      collection: 'STUDY_NOTE',
      subject: cleanSubject,
      category: input.category ?? 'study',
    })
  }

  public createProject(input: {
    readonly id?: string | undefined
    readonly title: string
    readonly originalText?: string | undefined
    readonly summary?: string | null | undefined
    readonly category?: string | undefined
    readonly tags?: readonly string[] | undefined
    readonly subject?: string | null | undefined
    readonly linkedItemIds?: readonly string[] | undefined
  }): IdeaRecord {
    const cleanTitle = input.title.trim()
    if (!cleanTitle) {
      throw new Error('Project title must be a non-empty string')
    }
    const originalText =
      input.originalText && input.originalText.trim().length > 0
        ? input.originalText.trim()
        : `Project: ${cleanTitle}`

    return this.saveIdea({
      ...input,
      collection: 'PROJECT',
      title: cleanTitle,
      originalText,
      category: input.category ?? 'project',
    })
  }

  public createTask(input: {
    readonly id?: string | undefined
    readonly title?: string | undefined
    readonly originalText: string
    readonly summary?: string | null | undefined
    readonly dueDate?: string | null | undefined
    readonly completed?: boolean | undefined
    readonly taskStatus?: KnowledgeTaskStatus | undefined
    readonly subject?: string | null | undefined
    readonly topic?: string | null | undefined
    readonly projectId?: string | null | undefined
    readonly category?: string | undefined
    readonly tags?: readonly string[] | undefined
    readonly linkedItemIds?: readonly string[] | undefined
  }): IdeaRecord {
    return this.saveIdea({
      ...input,
      collection: 'PLAN_TASK',
      category: input.category ?? 'planning',
      completed: Boolean(input.completed),
      taskStatus: input.taskStatus ?? (input.completed ? 'DONE' : 'TODO'),
    })
  }

  public setTaskCompletion(id: string, completed: boolean): IdeaRecord {
    this.assertOpen()
    const existing = this.getIdea(id)
    if (!existing) {
      throw new Error(`Item not found: ${id}`)
    }
    return this.updateIdea({
      id: existing.id,
      completed,
      taskStatus: completed ? 'DONE' : 'TODO',
    })
  }

  public getIdea(id: string): IdeaRecord | null {
    this.assertOpen()
    if (!id || typeof id !== 'string') return null
    const row = this.db
      .prepare('SELECT * FROM ideas_vault WHERE id = ?;')
      .get(id.trim()) as Record<string, unknown> | undefined
    if (!row) return null
    return this.mapRowToIdea(row)
  }

  public listIdeas(): readonly IdeaRecord[] {
    this.assertOpen()
    const rows = this.db
      .prepare('SELECT * FROM ideas_vault ORDER BY updated_at DESC, created_at DESC;')
      .all() as Record<string, unknown>[]
    return rows.map((r) => this.mapRowToIdea(r))
  }

  public listItems(filter?: KnowledgeFilterInput): readonly IdeaRecord[] {
    this.assertOpen()
    let items = this.listIdeas()
    if (!filter) return items

    if (filter.collection) {
      items = items.filter((item) => item.collection === filter.collection)
    }
    if (filter.subject && filter.subject.trim()) {
      const subLower = filter.subject.trim().toLowerCase()
      items = items.filter(
        (item) =>
          (item.subject && (item.subject.toLowerCase() === subLower || item.subject.toLowerCase().includes(subLower) || subLower.includes(item.subject.toLowerCase()))) ||
          item.tags.includes(subLower) ||
          item.title.toLowerCase().includes(subLower)
      )
    }
    if (filter.topic && filter.topic.trim()) {
      const topLower = filter.topic.trim().toLowerCase()
      items = items.filter(
        (item) =>
          (item.topic && item.topic.toLowerCase().includes(topLower)) ||
          item.title.toLowerCase().includes(topLower) ||
          item.originalText.toLowerCase().includes(topLower)
      )
    }
    if (filter.category && filter.category.trim()) {
      const catLower = filter.category.trim().toLowerCase()
      items = items.filter((item) => item.category.toLowerCase() === catLower)
    }
    if (filter.tag && filter.tag.trim()) {
      const tagLower = filter.tag.trim().toLowerCase().replace(/^#/, '')
      items = items.filter((item) => item.tags.includes(tagLower))
    }
    if (filter.unfinishedTasksOnly) {
      items = items.filter(
        (item) => item.collection === 'PLAN_TASK' && !item.completed && item.taskStatus !== 'DONE'
      )
    }
    if (filter.projectId && filter.projectId.trim()) {
      const pid = filter.projectId.trim()
      items = items.filter(
        (item) => item.projectId === pid || item.linkedItemIds.includes(pid)
      )
    }
    if (filter.query && filter.query.trim()) {
      const matchedIds = new Set(this.searchIdeas(filter.query).map((i) => i.id))
      items = items.filter((item) => matchedIds.has(item.id))
    }

    return items
  }

  public listUnfinishedTasks(): readonly IdeaRecord[] {
    return this.listItems({ unfinishedTasksOnly: true })
  }

  public listSubjects(): readonly StudySubjectSummary[] {
    this.assertOpen()
    const items = this.listIdeas()
    const map = new Map<
      string,
      {
        display: string
        code?: string
        name?: string
        credits?: number
        topics: Set<string>
        noteCount: number
        taskCount: number
        assignmentCount: number
      }
    >()

    // 1. Check if semester_subjects table exists in the database
    try {
      const hasSemesterTable = this.db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='semester_subjects';")
        .get() as { name: string } | undefined
      if (hasSemesterTable) {
        const rows = this.db
          .prepare('SELECT * FROM semester_subjects ORDER BY code ASC;')
          .all() as Array<{ code: string; name: string; credits?: number }>
        for (const r of rows) {
          const key = r.code.toLowerCase()
          map.set(key, {
            display: r.name && r.name !== r.code ? `${r.code} — ${r.name}` : r.code,
            code: r.code,
            name: r.name,
            credits: r.credits ?? 4,
            topics: new Set<string>(),
            noteCount: 0,
            taskCount: 0,
            assignmentCount: 0,
          })
        }
      }
    } catch {}

    // 2. Count study assignments per subject if study_assignments table exists
    try {
      const hasAssignmentsTable = this.db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='study_assignments';")
        .get() as { name: string } | undefined
      if (hasAssignmentsTable) {
        const asgnRows = this.db
          .prepare('SELECT subject_code, COUNT(*) as count FROM study_assignments GROUP BY subject_code;')
          .all() as Array<{ subject_code: string; count: number }>
        for (const ar of asgnRows) {
          const key = ar.subject_code.toLowerCase()
          const entry = map.get(key)
          if (entry) {
            entry.assignmentCount = Number(ar.count)
          }
        }
      }
    } catch {}

    // 3. Count section entries in subject_section_entries table if present
    try {
      const hasEntriesTable = this.db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='subject_section_entries';")
        .get() as { name: string } | undefined
      if (hasEntriesTable) {
        const entries = this.db
          .prepare('SELECT subject_code, bucket, COUNT(*) as count FROM subject_section_entries GROUP BY subject_code, bucket;')
          .all() as Array<{ subject_code: string; bucket: string; count: number }>
        for (const ent of entries) {
          const key = ent.subject_code.toLowerCase()
          const entry = map.get(key)
          if (entry) {
            if (ent.bucket === 'NOTES') entry.noteCount += Number(ent.count)
            else if (ent.bucket === 'REVISION_TASKS') entry.taskCount += Number(ent.count)
            else if (ent.bucket === 'ASSIGNMENTS') entry.assignmentCount += Number(ent.count)
          }
        }
      }
    } catch {}

    // 4. Incorporate all items in ideas_vault
    for (const item of items) {
      if (!item.subject) continue
      const rawKey = item.subject.toLowerCase()
      let entry = map.get(rawKey)
      if (!entry) {
        for (const [, v] of map.entries()) {
          if ((v.code && v.code.toLowerCase() === rawKey) || (v.name && v.name.toLowerCase() === rawKey)) {
            entry = v
            break
          }
        }
      }
      if (!entry) {
        entry = {
          display: item.subject,
          code: item.subject,
          name: item.subject,
          credits: 4,
          topics: new Set<string>(),
          noteCount: 0,
          taskCount: 0,
          assignmentCount: 0,
        }
        map.set(rawKey, entry)
      }
      if (item.topic) {
        entry.topics.add(item.topic)
      }
      if (item.collection === 'STUDY_NOTE') {
        entry.noteCount++
      } else if (item.collection === 'PLAN_TASK') {
        entry.taskCount++
      }
    }

    return Array.from(map.values()).map((e) => ({
      subject: e.display,
      code: e.code,
      name: e.name,
      credits: e.credits,
      topics: Array.from(e.topics),
      noteCount: e.noteCount,
      taskCount: e.taskCount,
      assignmentCount: e.assignmentCount,
    }))
  }

  public searchIdeas(query: string): readonly IdeaRecord[] {
    this.assertOpen()
    const trimmed = (query || '').trim().toLowerCase()
    if (!trimmed) {
      return this.listIdeas()
    }

    const all = this.listIdeas()
    const stopWords = new Set([
      'my',
      'the',
      'a',
      'an',
      'for',
      'idea',
      'ideas',
      'note',
      'notes',
      'project',
      'projects',
      'task',
      'tasks',
      'plan',
      'plans',
      'find',
      'search',
      'show',
      'in',
      'about',
      'on',
    ])
    const tokens = trimmed
      .replace(/[^\w\s-]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 0 && !stopWords.has(t))

    return all.filter((idea) => {
      const haystack = [
        idea.title,
        idea.originalText,
        idea.summary ?? '',
        idea.category,
        idea.subject ?? '',
        idea.topic ?? '',
        idea.collection,
        ...idea.tags,
      ]
        .join(' ')
        .toLowerCase()

      if (haystack.includes(trimmed)) {
        return true
      }
      if (tokens.length === 0) {
        return true
      }
      return tokens.every((tok) => haystack.includes(tok))
    })
  }

  /**
   * Finds an item by exact ID or by best-matching title/search query.
   */
  public findItemByTitleOrId(queryOrId: string): IdeaRecord | null {
    this.assertOpen()
    const trimmed = (queryOrId || '').trim()
    if (!trimmed) return null

    const byId = this.getIdea(trimmed)
    if (byId) return byId

    const lower = trimmed.toLowerCase()
    const all = this.listIdeas()
    const exactTitle = all.find((item) => item.title.toLowerCase() === lower)
    if (exactTitle) return exactTitle

    const partialTitle = all.find(
      (item) =>
        item.title.toLowerCase().includes(lower) ||
        item.originalText.toLowerCase().includes(lower)
    )
    if (partialTitle) return partialTitle

    const searched = this.searchIdeas(trimmed)
    return searched[0] ?? null
  }

  /**
   * Creates a persistent link between two Knowledge Hub items.
   */
  public linkItems(
    sourceId: string,
    targetId: string,
    relationship: string = 'related'
  ): KnowledgeLinkRecord {
    this.assertOpen()
    const src = this.getIdea(sourceId)
    const tgt = this.getIdea(targetId)
    if (!src) {
      throw new Error(`Source item not found: ${sourceId}`)
    }
    if (!tgt) {
      throw new Error(`Target item not found: ${targetId}`)
    }
    if (src.id === tgt.id) {
      throw new Error('Cannot link an item to itself')
    }

    const now = new Date().toISOString()
    let linkRecord: KnowledgeLinkRecord
    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      linkRecord = this.insertLinkRowInternal(src.id, tgt.id, relationship, now)
      this.db.exec('COMMIT;')
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }
    return linkRecord
  }

  public unlinkItems(sourceId: string, targetId: string): boolean {
    this.assertOpen()
    const s = (sourceId || '').trim()
    const t = (targetId || '').trim()
    if (!s || !t) return false

    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      const res = this.db
        .prepare(
          'DELETE FROM knowledge_links WHERE (source_id = ? AND target_id = ?) OR (source_id = ? AND target_id = ?);'
        )
        .run(s, t, t, s)
      this.db.exec('COMMIT;')
      return Number(res.changes ?? 0) > 0
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }
  }

  public getLinkedItems(itemId: string): readonly IdeaRecord[] {
    this.assertOpen()
    const existing = this.getIdea(itemId)
    if (!existing) return []
    const items: IdeaRecord[] = []
    for (const linkedId of existing.linkedItemIds) {
      const found = this.getIdea(linkedId)
      if (found) items.push(found)
    }
    return items
  }

  public listLinksForItem(itemId: string): readonly KnowledgeLinkRecord[] {
    this.assertOpen()
    const cleanId = (itemId || '').trim()
    if (!cleanId) return []
    const rows = this.db
      .prepare(
        'SELECT * FROM knowledge_links WHERE source_id = ? OR target_id = ? ORDER BY created_at DESC;'
      )
      .all(cleanId, cleanId) as Record<string, unknown>[]
    return rows.map((r) => ({
      linkId: String(r['link_id']),
      sourceId: String(r['source_id']),
      targetId: String(r['target_id']),
      relationship: String(r['relationship'] ?? 'related'),
      createdAt: String(r['created_at']),
    }))
  }

  private insertLinkRowInternal(
    sourceId: string,
    targetId: string,
    relationship: string,
    now: string
  ): KnowledgeLinkRecord {
    const existing = this.db
      .prepare(
        'SELECT * FROM knowledge_links WHERE (source_id = ? AND target_id = ?) OR (source_id = ? AND target_id = ?);'
      )
      .get(sourceId, targetId, targetId, sourceId) as Record<string, unknown> | undefined

    if (existing) {
      return {
        linkId: String(existing['link_id']),
        sourceId: String(existing['source_id']),
        targetId: String(existing['target_id']),
        relationship: String(existing['relationship']),
        createdAt: String(existing['created_at']),
      }
    }

    const linkId = `link_${randomUUID()}`
    const rel = (relationship || 'related').trim().slice(0, 64)
    this.db
      .prepare(`
        INSERT INTO knowledge_links (link_id, source_id, target_id, relationship, created_at)
        VALUES (?, ?, ?, ?, ?);
      `)
      .run(linkId, sourceId, targetId, rel, now)

    return {
      linkId,
      sourceId,
      targetId,
      relationship: rel,
      createdAt: now,
    }
  }

  /**
   * Updates an item's fields (title, summary, category, tags, subject, topic, taskStatus, completed, dueDate, links)
   * while strictly preserving originalText verbatim.
   */
  public updateIdea(input: UpdateIdeaInput): IdeaRecord {
    this.assertOpen()
    if (!input || typeof input.id !== 'string' || input.id.trim().length === 0) {
      throw new Error('Idea id is required for update')
    }

    const existing = this.getIdea(input.id)
    if (!existing) {
      throw new Error(`Idea not found: ${input.id}`)
    }

    const updatedOriginalText =
      input.originalText !== undefined && input.originalText.trim().length > 0
        ? input.originalText.trim()
        : existing.originalText

    const updatedCollection: KnowledgeCollection = input.collection ?? existing.collection

    const updatedTitle =
      input.title !== undefined && input.title.trim().length > 0
        ? input.title.trim().slice(0, 256)
        : existing.title

    const updatedSummary =
      input.summary !== undefined
        ? input.summary === null
          ? null
          : input.summary.trim().slice(0, 8192)
        : existing.summary

    const updatedCategory =
      input.category !== undefined && input.category.trim().length > 0
        ? input.category.trim().slice(0, 64)
        : existing.category

    const updatedTags =
      input.tags !== undefined
        ? Array.from(new Set(input.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))).slice(0, 24)
        : existing.tags

    const updatedSubject =
      input.subject !== undefined
        ? input.subject === null || input.subject.trim().length === 0
          ? null
          : input.subject.trim().slice(0, 128)
        : existing.subject

    const updatedTopic =
      input.topic !== undefined
        ? input.topic === null || input.topic.trim().length === 0
          ? null
          : input.topic.trim().slice(0, 128)
        : existing.topic

    const updatedCompleted =
      input.completed !== undefined ? Boolean(input.completed) : existing.completed

    const updatedTaskStatus: KnowledgeTaskStatus | null =
      input.taskStatus !== undefined
        ? input.taskStatus
        : input.completed !== undefined
          ? updatedCompleted
            ? 'DONE'
            : 'TODO'
          : existing.taskStatus

    const updatedDueDate =
      input.dueDate !== undefined
        ? input.dueDate === null || input.dueDate.trim().length === 0
          ? null
          : resolveDueDateExpression(input.dueDate)
        : existing.dueDate

    const updatedProjectId =
      input.projectId !== undefined
        ? input.projectId === null || input.projectId.trim().length === 0
          ? null
          : input.projectId.trim()
        : existing.projectId

    const updatedAt = new Date().toISOString()
    const updatedCompletedAt = updatedCompleted
      ? existing.completedAt ?? updatedAt
      : null

    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      const stmt = this.db.prepare(`
        UPDATE ideas_vault
        SET collection = ?, title = ?, original_text = ?, summary = ?, category = ?, tags_json = ?,
            subject = ?, topic = ?, task_status = ?, completed = ?, due_date = ?,
            completed_at = ?, project_id = ?, updated_at = ?
        WHERE id = ?;
      `)
      stmt.run(
        updatedCollection,
        updatedTitle,
        updatedOriginalText,
        updatedSummary,
        updatedCategory,
        JSON.stringify(updatedTags),
        updatedSubject,
        updatedTopic,
        updatedTaskStatus,
        updatedCompleted ? 1 : 0,
        updatedDueDate,
        updatedCompletedAt,
        updatedProjectId,
        updatedAt,
        existing.id
      )

      if (input.linkedItemIds !== undefined) {
        this.db
          .prepare('DELETE FROM knowledge_links WHERE source_id = ? OR target_id = ?;')
          .run(existing.id, existing.id)
        for (const targetId of input.linkedItemIds) {
          if (targetId && targetId.trim() && targetId.trim() !== existing.id) {
            this.insertLinkRowInternal(existing.id, targetId.trim(), 'related', updatedAt)
          }
        }
      }

      this.db.exec('COMMIT;')
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }

    return this.getIdea(existing.id)!
  }

  /**
   * Deletes an item ONLY when explicit user confirmation is provided (confirmed === true).
   */
  public deleteIdea(id: string, confirmed: boolean): DeleteIdeaResult {
    this.assertOpen()
    if (!id || typeof id !== 'string' || id.trim().length === 0) {
      throw new Error('Idea id is required')
    }
    if (confirmed !== true) {
      throw new Error('Deletion requires explicit user confirmation (confirmed === true)')
    }

    const existing = this.getIdea(id)
    if (!existing) {
      return {
        deleted: false,
        id: id.trim(),
        message: `Idea ${id.trim()} not found.`,
      }
    }

    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      this.db
        .prepare('DELETE FROM knowledge_links WHERE source_id = ? OR target_id = ?;')
        .run(existing.id, existing.id)
      this.db.prepare('DELETE FROM ideas_vault WHERE id = ?;').run(existing.id)
      this.db.exec('COMMIT;')
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }

    return {
      deleted: true,
      id: existing.id,
      message: `Idea "${existing.title}" deleted after confirmation.`,
    }
  }

  // ─── Markdown Portability (Export & Import) ────────────────────────────────

  /**
   * Formats a single Knowledge Hub item as a clean, Obsidian-compatible Markdown document
   * with YAML frontmatter, verbatim original transcript preservation, and [[WikiLinks]].
   */
  public exportItemToMarkdown(id: string): string {
    this.assertOpen()
    const item = this.getIdea(id)
    if (!item) {
      throw new Error(`Item not found: ${id}`)
    }

    const linkedItems = this.getLinkedItems(item.id)
    const lines: string[] = [
      '---',
      `id: "${item.id}"`,
      `collection: "${item.collection}"`,
      `title: ${JSON.stringify(item.title)}`,
      `category: ${JSON.stringify(item.category)}`,
      `tags: ${JSON.stringify(item.tags)}`,
      `created_at: "${item.createdAt}"`,
      `updated_at: "${item.updatedAt}"`,
    ]

    if (item.subject) lines.push(`subject: ${JSON.stringify(item.subject)}`)
    if (item.topic) lines.push(`topic: ${JSON.stringify(item.topic)}`)
    if (item.taskStatus) lines.push(`task_status: "${item.taskStatus}"`)
    if (item.collection === 'PLAN_TASK') lines.push(`completed: ${item.completed ? 'true' : 'false'}`)
    if (item.dueDate) lines.push(`due_date: "${item.dueDate}"`)
    if (item.projectId) lines.push(`project_id: "${item.projectId}"`)
    if (item.linkedItemIds.length > 0) {
      lines.push(`linked_ids: ${JSON.stringify(item.linkedItemIds)}`)
    }
    lines.push('---', '')
    lines.push(`# ${item.title}`, '')

    if (item.collection === 'PLAN_TASK') {
      const checkbox = item.completed ? '[x]' : '[ ]'
      const dueSuffix = item.dueDate ? ` (Due: ${item.dueDate})` : ''
      lines.push(`- ${checkbox} **Task Status:** ${item.taskStatus ?? 'TODO'}${dueSuffix}`, '')
    }

    if (item.subject || item.topic) {
      lines.push(
        `**Subject:** ${item.subject ?? 'General'}${item.topic ? ` | **Topic:** ${item.topic}` : ''}`,
        ''
      )
    }

    lines.push('## Original Transcript / Wording', '')
    lines.push(item.originalText, '')

    if (item.summary) {
      lines.push('## Summary & Notes', '')
      lines.push(item.summary, '')
    }

    if (linkedItems.length > 0) {
      lines.push('## Linked Knowledge Items', '')
      for (const linked of linkedItems) {
        lines.push(`- [[${linked.title}]] (\`${linked.id}\` · ${linked.collection})`)
      }
      lines.push('')
    }

    return lines.join('\n')
  }

  /**
   * Exports all items in the Knowledge Hub to an organized local Markdown directory tree
   * (`ideas/`, `study-notes/`, `projects/`, `tasks/`).
   */
  public exportAllToMarkdownDirectory(targetDirectory?: string): MarkdownExportResult {
    this.assertOpen()
    const exportDir = targetDirectory
      ? path.resolve(targetDirectory)
      : path.join(this.dataRoot, 'knowledge-hub-markdown')

    const folderMap: Readonly<Record<KnowledgeCollection, string>> = {
      IDEA: 'ideas',
      STUDY_NOTE: 'study-notes',
      PROJECT: 'projects',
      PLAN_TASK: 'tasks',
    }

    const items = this.listIdeas()
    const filePaths: string[] = []

    for (const folder of Object.values(folderMap)) {
      fs.mkdirSync(path.join(exportDir, folder), { recursive: true })
    }

    for (const item of items) {
      const folder = folderMap[item.collection] ?? 'ideas'
      const safeSlug = item.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48) || 'item'
      const fileName = `${safeSlug}-${item.id.slice(-8)}.md`
      const fullPath = path.join(exportDir, folder, fileName)
      const md = this.exportItemToMarkdown(item.id)
      fs.writeFileSync(fullPath, md, 'utf8')
      filePaths.push(fullPath)
    }

    return {
      exportedCount: filePaths.length,
      exportDirectory: exportDir,
      filePaths,
    }
  }

  /**
   * Creates a verifiable, transactional SQLite snapshot backup using VACUUM INTO,
   * accompanied by a tamper-evident SHA-256 metadata manifest.
   */
  public backupDatabase(targetDirectory?: string): DatabaseBackupResult {
    this.assertOpen()
    const backupDir = targetDirectory ? path.resolve(targetDirectory) : path.join(this.dataRoot, 'backups')
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true })
    }

    const timestamp = new Date().toISOString()
    const safeDateStr = timestamp.replace(/[:.]/g, '-').slice(0, 19)
    const backupFileName = `portolan-backup-${safeDateStr}.db`
    const backupPath = path.join(backupDir, backupFileName)

    // Flush any pending WAL frames safely
    try {
      this.db.exec('PRAGMA wal_checkpoint(PASSIVE);')
    } catch {
      // ignore
    }

    // SQLite VACUUM INTO creates an unfragmented, standalone, non-WAL DB file
    this.db.prepare('VACUUM INTO ?').run(backupPath)

    const fileBuffer = fs.readFileSync(backupPath)
    const sha256 = createHash('sha256').update(fileBuffer).digest('hex')
    const bytesWritten = fileBuffer.length

    // Verify backup integrity
    const backupDb = new DatabaseSync(backupPath)
    let integrityCheck = 'ok'
    const tableCounts: Record<string, number> = {}
    try {
      const integrityRow = backupDb.prepare('PRAGMA integrity_check;').get() as any
      integrityCheck = integrityRow ? (Object.values(integrityRow)[0] as string) : 'ok'

      const tables = backupDb
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';")
        .all() as Array<{ name: string }>
      for (const t of tables) {
        try {
          const countRow = backupDb.prepare(`SELECT count(*) as count FROM "${t.name}"`).get() as any
          tableCounts[t.name] = Number(countRow?.count ?? 0)
        } catch {
          // skip
        }
      }
    } finally {
      backupDb.close()
    }

    const manifest = {
      version: 1,
      timestamp,
      backupFileName,
      sha256,
      bytesWritten,
      integrityCheck,
      tableCounts,
    }

    const manifestPath = path.join(backupDir, `portolan-backup-${safeDateStr}-manifest.json`)
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8')

    return {
      success: true,
      backupPath,
      manifestPath,
      bytesWritten,
      sha256,
      timestamp,
      tableCounts,
      integrityCheck,
    }
  }

  /**
   * Safely restores a Portolan SQLite database from a backup file into the target data root,
   * verifying integrity and (optionally) the cryptographic SHA-256 manifest.
   */
  public static restoreDatabase(
    backupPath: string,
    targetDataRoot: string,
    options?: { verifyManifest?: boolean; manifestPath?: string }
  ): DatabaseRestoreResult {
    const resolvedBackup = path.resolve(backupPath)
    if (!fs.existsSync(resolvedBackup)) {
      throw new Error(`Backup file does not exist: ${resolvedBackup}`)
    }

    const resolvedTargetRoot = path.resolve(targetDataRoot)
    if (!fs.existsSync(resolvedTargetRoot)) {
      fs.mkdirSync(resolvedTargetRoot, { recursive: true })
    }

    const fileBuffer = fs.readFileSync(resolvedBackup)
    const actualSha256 = createHash('sha256').update(fileBuffer).digest('hex')

    let expectedSha256: string | null = null
    const manifestFile = options?.manifestPath || resolvedBackup.replace(/\.db$/, '-manifest.json')
    if (fs.existsSync(manifestFile)) {
      try {
        const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf-8'))
        expectedSha256 = manifest.sha256 || null
      } catch {
        // manifest corrupt or unreadable
      }
    }

    if (options?.verifyManifest && expectedSha256 && expectedSha256 !== actualSha256) {
      throw new Error(`Backup manifest SHA-256 mismatch! Expected ${expectedSha256}, got ${actualSha256}`)
    }

    // Verify backup integrity before restoring
    const backupDb = new DatabaseSync(resolvedBackup)
    let integrityCheck = 'ok'
    const tableCounts: Record<string, number> = {}
    try {
      const integrityRow = backupDb.prepare('PRAGMA integrity_check;').get() as any
      integrityCheck = integrityRow ? (Object.values(integrityRow)[0] as string) : 'ok'
      if (integrityCheck !== 'ok') {
        throw new Error(`Backup file failed SQLite integrity check: ${integrityCheck}`)
      }
      const tables = backupDb
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';")
        .all() as Array<{ name: string }>
      for (const t of tables) {
        try {
          const countRow = backupDb.prepare(`SELECT count(*) as count FROM "${t.name}"`).get() as any
          tableCounts[t.name] = Number(countRow?.count ?? 0)
        } catch {
          // skip
        }
      }
    } finally {
      backupDb.close()
    }

    const targetDbPath = path.join(resolvedTargetRoot, 'ideas-vault.db')
    const targetWal = path.join(resolvedTargetRoot, 'ideas-vault.db-wal')
    const targetShm = path.join(resolvedTargetRoot, 'ideas-vault.db-shm')

    if (fs.existsSync(targetWal)) {
      try {
        fs.unlinkSync(targetWal)
      } catch {
        // ignore
      }
    }
    if (fs.existsSync(targetShm)) {
      try {
        fs.unlinkSync(targetShm)
      } catch {
        // ignore
      }
    }

    fs.copyFileSync(resolvedBackup, targetDbPath)

    return {
      success: true,
      targetPath: targetDbPath,
      restoredAt: new Date().toISOString(),
      bytesRestored: fileBuffer.length,
      sha256: actualSha256,
      tableCounts,
      integrityCheck,
    }
  }

  /**
   * Imports a Markdown note (with or without YAML frontmatter) into the local Knowledge Hub,
   * preserving its original transcript/content and metadata.
   */
  public importFromMarkdown(markdownContent: string): IdeaRecord {
    this.assertOpen()
    if (!markdownContent || typeof markdownContent !== 'string' || !markdownContent.trim()) {
      throw new Error('Markdown content must be a non-empty string')
    }

    const normalized = markdownContent.replace(/\r\n/g, '\n').trim()
    let frontmatterBlock = ''
    let bodyBlock = normalized

    if (normalized.startsWith('---\n')) {
      const endIdx = normalized.indexOf('\n---\n', 4)
      if (endIdx !== -1) {
        frontmatterBlock = normalized.slice(4, endIdx)
        bodyBlock = normalized.slice(endIdx + 5).trim()
      }
    }

    const meta: Record<string, string> = {}
    for (const line of frontmatterBlock.split('\n')) {
      const sep = line.indexOf(':')
      if (sep !== -1) {
        const key = line.slice(0, sep).trim()
        const val = line.slice(sep + 1).trim()
        meta[key] = val
      }
    }

    const unquote = (v?: string): string | undefined => {
      if (!v) return undefined
      try {
        const parsed = JSON.parse(v)
        if (typeof parsed === 'string') return parsed
      } catch {}
      return v.replace(/^["']|["']$/g, '').trim()
    }

    const parseStringArray = (v?: string): string[] | undefined => {
      if (!v) return undefined
      try {
        const parsed = JSON.parse(v)
        if (Array.isArray(parsed)) return parsed.map((x) => String(x))
      } catch {}
      return v
        .replace(/^\[|\]$/g, '')
        .split(',')
        .map((s) => s.replace(/^["']|["']$/g, '').trim())
        .filter(Boolean)
    }

    const validCollections: readonly KnowledgeCollection[] = ['IDEA', 'STUDY_NOTE', 'PROJECT', 'PLAN_TASK']
    const rawCollection = unquote(meta['collection']) as KnowledgeCollection | undefined
    const collection: KnowledgeCollection =
      rawCollection && validCollections.includes(rawCollection) ? rawCollection : 'STUDY_NOTE'

    // Extract original transcript section if exported by GRAVITAS, otherwise use the markdown body
    let originalText = bodyBlock
    let summary: string | null | undefined = undefined

    const origMarker = '## Original Transcript / Wording\n'
    const sumMarker = '## Summary & Notes\n'
    const linkMarker = '## Linked Knowledge Items\n'

    const origIdx = bodyBlock.indexOf(origMarker)
    if (origIdx !== -1) {
      const afterOrig = bodyBlock.slice(origIdx + origMarker.length)
      const nextHeadingIdx = afterOrig.search(/\n##\s+/)
      originalText = (nextHeadingIdx !== -1 ? afterOrig.slice(0, nextHeadingIdx) : afterOrig).trim()
    } else {
      // Strip top H1 if present to get clean body
      originalText = bodyBlock.replace(/^#\s+.+\n+/, '').trim() || bodyBlock
    }

    const sumIdx = bodyBlock.indexOf(sumMarker)
    if (sumIdx !== -1) {
      const afterSum = bodyBlock.slice(sumIdx + sumMarker.length)
      const linkIdx = afterSum.indexOf(linkMarker)
      summary = (linkIdx !== -1 ? afterSum.slice(0, linkIdx) : afterSum).trim()
    }

    const headingMatch = bodyBlock.match(/^#\s+(.+)$/m)
    const title = unquote(meta['title']) || (headingMatch?.[1]?.trim() ?? deriveIdeaTitle(originalText))
    const subject = unquote(meta['subject']) ?? null
    const topic = unquote(meta['topic']) ?? null
    const category = unquote(meta['category'])
    const tags = parseStringArray(meta['tags'])
    const linkedItemIds = parseStringArray(meta['linked_ids'])
    const dueDate = unquote(meta['due_date']) ?? null
    const completed = unquote(meta['completed']) === 'true'
    const rawTaskStatus = unquote(meta['task_status']) as KnowledgeTaskStatus | undefined

    return this.saveIdea({
      collection,
      title,
      originalText,
      summary,
      category,
      tags,
      subject,
      topic,
      dueDate,
      completed,
      taskStatus: rawTaskStatus,
      linkedItemIds,
    })
  }

  public close(): void {
    if (!this.closed) {
      this.closed = true
      if (!this.isExternalDb) {
        try {
          this.db.close()
        } catch {
          // Ignore close errors during shutdown
        }
      }
    }
  }

  public createWorkspaceNode(input: CreateWorkspaceNodeInput): WorkspaceNode {
    this.assertOpen()
    if (!input || typeof input.title !== 'string' || input.title.trim().length === 0) {
      throw new Error('WorkspaceNode title must be a non-empty string')
    }
    if (input.title.length > 256) {
      throw new Error('WorkspaceNode title exceeds maximum length (256 characters)')
    }
    if (input.collection !== 'SUBJECT' && input.collection !== 'PROJECT') {
      throw new Error(`Invalid workspace collection "${String(input.collection)}". Must be 'SUBJECT' or 'PROJECT'.`)
    }
    const validNodeTypes: readonly WorkspaceNodeType[] = [
      'FOLDER',
      'NOTE',
      'DOCUMENT',
      'FILE_REF',
      'QUIZ',
      'FLASHCARD_DECK',
      'TASK_LIST',
    ]
    if (!validNodeTypes.includes(input.nodeType)) {
      throw new Error(`Invalid workspace node type "${String(input.nodeType)}"`)
    }

    if (input.parentId) {
      const parent = this.getWorkspaceNode(input.parentId)
      if (!parent) {
        throw new Error(`Parent node "${input.parentId}" not found`)
      }
      if (parent.collection !== input.collection) {
        throw new Error(
          `Parent and child must belong to the same collection (${parent.collection} vs ${input.collection})`
        )
      }
      if (parent.nodeType !== 'FOLDER') {
        throw new Error(`Only FOLDER nodes can have children. Parent "${parent.title}" is of type ${parent.nodeType}.`)
      }
    }

    const id = input.id && input.id.trim().length > 0 ? input.id.trim() : `wn_${randomUUID()}`
    const now = new Date().toISOString()
    const content = input.content ?? ''
    const metadataJson = JSON.stringify(input.metadata ?? {})
    const sortOrder = typeof input.sortOrder === 'number' ? input.sortOrder : 0

    this.db.prepare(`
      INSERT INTO workspace_nodes (
        id, collection, parent_id, node_type, title, content, metadata_json, is_archived, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?);
    `).run(
      id,
      input.collection,
      input.parentId ?? null,
      input.nodeType,
      input.title.trim(),
      content,
      metadataJson,
      sortOrder,
      now,
      now
    )

    const created = this.getWorkspaceNode(id)
    if (!created) {
      throw new Error(`Failed to retrieve newly created workspace node "${id}"`)
    }
    return created
  }

  public getWorkspaceNode(id: string): WorkspaceNode | null {
    this.assertOpen()
    if (!id || typeof id !== 'string') return null
    const row = this.db
      .prepare('SELECT * FROM workspace_nodes WHERE id = ?;')
      .get(id) as Record<string, unknown> | undefined
    return row ? this.mapRowToWorkspaceNode(row) : null
  }

  public listWorkspaceNodes(
    collection?: WorkspaceCollection,
    includeArchived = false
  ): readonly WorkspaceNode[] {
    this.assertOpen()
    let rows: Array<Record<string, unknown>>
    if (collection) {
      if (includeArchived) {
        rows = this.db
          .prepare(
            'SELECT * FROM workspace_nodes WHERE collection = ? ORDER BY sort_order ASC, title COLLATE NOCASE ASC, created_at ASC;'
          )
          .all(collection) as Array<Record<string, unknown>>
      } else {
        rows = this.db
          .prepare(
            'SELECT * FROM workspace_nodes WHERE collection = ? AND is_archived = 0 ORDER BY sort_order ASC, title COLLATE NOCASE ASC, created_at ASC;'
          )
          .all(collection) as Array<Record<string, unknown>>
      }
    } else {
      if (includeArchived) {
        rows = this.db
          .prepare(
            'SELECT * FROM workspace_nodes ORDER BY sort_order ASC, title COLLATE NOCASE ASC, created_at ASC;'
          )
          .all() as Array<Record<string, unknown>>
      } else {
        rows = this.db
          .prepare(
            'SELECT * FROM workspace_nodes WHERE is_archived = 0 ORDER BY sort_order ASC, title COLLATE NOCASE ASC, created_at ASC;'
          )
          .all() as Array<Record<string, unknown>>
      }
    }
    return rows.map((r) => this.mapRowToWorkspaceNode(r))
  }

  public updateWorkspaceNode(input: UpdateWorkspaceNodeInput): WorkspaceNode {
    this.assertOpen()
    if (!input || !input.id) {
      throw new Error('WorkspaceNode ID is required for update')
    }
    const existing = this.getWorkspaceNode(input.id)
    if (!existing) {
      throw new Error(`Workspace node "${input.id}" not found`)
    }

    let title = existing.title
    if (input.title !== undefined) {
      if (typeof input.title !== 'string' || input.title.trim().length === 0) {
        throw new Error('WorkspaceNode title must be a non-empty string')
      }
      title = input.title.trim()
    }

    const content = input.content !== undefined ? input.content : existing.content
    const metadataJson =
      input.metadata !== undefined ? JSON.stringify(input.metadata) : JSON.stringify(existing.metadata)
    const sortOrder = typeof input.sortOrder === 'number' ? input.sortOrder : existing.sortOrder
    const isArchived =
      typeof input.isArchived === 'boolean' ? (input.isArchived ? 1 : 0) : existing.isArchived ? 1 : 0
    const now = new Date().toISOString()

    this.db.prepare(`
      UPDATE workspace_nodes
      SET title = ?, content = ?, metadata_json = ?, sort_order = ?, is_archived = ?, updated_at = ?
      WHERE id = ?;
    `).run(title, content, metadataJson, sortOrder, isArchived, now, input.id)

    return this.getWorkspaceNode(input.id)!
  }

  public moveWorkspaceNode(id: string, newParentId: string | null): WorkspaceNode {
    this.assertOpen()
    const node = this.getWorkspaceNode(id)
    if (!node) {
      throw new Error(`Workspace node "${id}" not found`)
    }

    if (newParentId === id) {
      throw new Error('Cannot move a node to be its own parent')
    }

    if (newParentId !== null) {
      const parent = this.getWorkspaceNode(newParentId)
      if (!parent) {
        throw new Error(`Parent node "${newParentId}" not found`)
      }
      if (parent.collection !== node.collection) {
        throw new Error(
          `Cannot move node across collections (source: ${node.collection}, destination: ${parent.collection})`
        )
      }
      if (parent.nodeType !== 'FOLDER') {
        throw new Error(`Destination parent must be of type FOLDER, but is ${parent.nodeType}`)
      }

      // Cycle detection: walk ancestor chain from newParentId up to root
      let currId: string | null = newParentId
      const visited = new Set<string>()
      while (currId) {
        if (currId === id) {
          throw new Error('Cannot move a node beneath its own descendant (cycle detected)')
        }
        if (visited.has(currId)) {
          break
        }
        visited.add(currId)
        const ancestor = this.db
          .prepare('SELECT parent_id FROM workspace_nodes WHERE id = ?;')
          .get(currId) as { parent_id?: string | null } | undefined
        currId = ancestor?.parent_id ? String(ancestor.parent_id) : null
      }

      // Memory Vault invariant guard: Canonical project roots with attached Vault documents cannot be reparented
      if (node.collection === 'PROJECT' && node.nodeType === 'FOLDER' && node.parentId === null) {
        const docCountRow = this.db
          .prepare('SELECT COUNT(*) as count FROM project_vault_documents WHERE project_node_id = ?;')
          .get(id) as { count?: number } | undefined
        if (docCountRow && Number(docCountRow.count) > 0) {
          throw new VaultError({
            code: 'INVALID_PROJECT_NODE',
            message: `Cannot reparent canonical project root "${node.title}" (${id}) beneath another folder because it has ${docCountRow.count} attached Project Memory Vault document(s). Memory Vault documents must remain anchored to top-level canonical project roots.`,
            projectNodeId: id,
          })
        }
      }
    }

    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      const now = new Date().toISOString()
      this.db
        .prepare('UPDATE workspace_nodes SET parent_id = ?, updated_at = ? WHERE id = ?;')
        .run(newParentId, now, id)
      this.db.exec('COMMIT;')
      return this.getWorkspaceNode(id)!
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }
  }

  public archiveWorkspaceNode(id: string, archived = true): WorkspaceNode {
    this.assertOpen()
    const node = this.getWorkspaceNode(id)
    if (!node) {
      throw new Error(`Workspace node "${id}" not found`)
    }

    // Collect all descendant IDs to archive whole subtree consistently
    const idsToUpdate = [id]
    const queue = [id]
    while (queue.length > 0) {
      const parent = queue.shift()!
      const children = this.db
        .prepare('SELECT id FROM workspace_nodes WHERE parent_id = ?;')
        .all(parent) as Array<{ id?: unknown }>
      for (const child of children) {
        const childId = String(child.id ?? '')
        if (childId) {
          idsToUpdate.push(childId)
          queue.push(childId)
        }
      }
    }

    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      const now = new Date().toISOString()
      const val = archived ? 1 : 0
      const stmt = this.db.prepare('UPDATE workspace_nodes SET is_archived = ?, updated_at = ? WHERE id = ?;')
      for (const targetId of idsToUpdate) {
        stmt.run(val, now, targetId)
      }
      this.db.exec('COMMIT;')
      return this.getWorkspaceNode(id)!
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }
  }

  public deleteWorkspaceNode(id: string, confirmed: boolean): DeleteWorkspaceNodeResult {
    this.assertOpen()
    if (!confirmed) {
      throw new Error(`Destructive deletion of workspace node "${id}" requires explicit confirmation (confirmed: true)`)
    }

    const node = this.getWorkspaceNode(id)
    if (!node) {
      throw new Error(`Workspace node "${id}" not found`)
    }

    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      // PRAGMA foreign_keys = ON; will cascade delete child rows in workspace_nodes and workspace_file_references.
      // INVARIANT: NEVER delete or modify any host filesystem directories or files referenced in metadata.
      this.db.prepare('DELETE FROM workspace_nodes WHERE id = ?;').run(id)
      this.db.exec('COMMIT;')

      return {
        deleted: true,
        id,
        message: `Safely deleted workspace node "${node.title}" and its database records without touching host filesystem.`,
      }
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }
  }

  public createFileReference(input: LinkFileReferenceInput): LinkFileReferenceResult {
    this.assertOpen()
    if (!input || typeof input.targetPath !== 'string' || !input.targetPath.trim()) {
      throw new Error('File reference requires a non-empty targetPath')
    }
    if (input.targetPath.includes('\0')) {
      throw new Error('Invalid path: targetPath must not contain null characters')
    }

    const normalizedPath = path.resolve(path.normalize(input.targetPath.trim()))
    let existsOnDisk = false
    let isDirectory = false
    let fileSizeBytes: number | null = null
    let mimeHint: string | null = null

    try {
      if (fs.existsSync(normalizedPath)) {
        existsOnDisk = true
        const st = fs.statSync(normalizedPath)
        isDirectory = st.isDirectory()
        fileSizeBytes = isDirectory ? null : st.size
        const ext = path.extname(normalizedPath).toLowerCase()
        mimeHint = ext || (isDirectory ? 'directory' : 'file')
      } else {
        existsOnDisk = false
        const ext = path.extname(normalizedPath).toLowerCase()
        mimeHint = ext || 'unknown'
      }
    } catch {
      existsOnDisk = false
    }

    const displayName = input.displayName && input.displayName.trim()
      ? input.displayName.trim()
      : path.basename(normalizedPath) || normalizedPath

    const nodeId = `wn_${randomUUID()}`
    const refId = `wfr_${randomUUID()}`
    const now = new Date().toISOString()
    const metadata = {
      targetPath: normalizedPath,
      isDirectory,
      fileSizeBytes,
      existsOnDisk,
      mimeHint,
    }

    if (input.parentId) {
      const parent = this.getWorkspaceNode(input.parentId)
      if (!parent) {
        throw new Error(`Parent node "${input.parentId}" not found`)
      }
      if (parent.collection !== input.collection) {
        throw new Error(`Parent node collection (${parent.collection}) must match child collection (${input.collection})`)
      }
      if (parent.nodeType !== 'FOLDER') {
        throw new Error(`Parent node must be a FOLDER (received ${parent.nodeType})`)
      }
    }

    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      this.db
        .prepare(`
          INSERT INTO workspace_nodes (
            id, collection, parent_id, node_type, title, content, metadata_json, is_archived, sort_order, created_at, updated_at
          ) VALUES (?, ?, ?, 'FILE_REF', ?, '', ?, 0, 0, ?, ?);
        `)
        .run(nodeId, input.collection, input.parentId ?? null, displayName, JSON.stringify(metadata), now, now)

      this.db
        .prepare(`
          INSERT INTO workspace_file_references (
            id, node_id, target_path, display_name, file_size_bytes, is_directory, mime_hint, exists_on_disk, last_verified_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
        `)
        .run(
          refId,
          nodeId,
          normalizedPath,
          displayName,
          fileSizeBytes,
          isDirectory ? 1 : 0,
          mimeHint,
          existsOnDisk ? 1 : 0,
          now,
          now,
          now
        )

      this.db.exec('COMMIT;')
      return {
        node: this.getWorkspaceNode(nodeId)!,
        reference: this.getFileReference(nodeId)!,
      }
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }
  }

  public getFileReference(nodeId: string): WorkspaceFileReference | null {
    this.assertOpen()
    const row = this.db
      .prepare('SELECT * FROM workspace_file_references WHERE node_id = ?;')
      .get(nodeId) as Record<string, unknown> | undefined
    return row ? this.mapRowToFileReference(row) : null
  }

  public verifyFileReference(nodeId: string): WorkspaceFileReference | null {
    this.assertOpen()
    const ref = this.getFileReference(nodeId)
    if (!ref) return null

    let existsOnDisk = false
    let fileSizeBytes: number | null = ref.fileSizeBytes
    let isDirectory = ref.isDirectory

    try {
      if (fs.existsSync(ref.targetPath)) {
        existsOnDisk = true
        const st = fs.statSync(ref.targetPath)
        isDirectory = st.isDirectory()
        fileSizeBytes = isDirectory ? null : st.size
      } else {
        existsOnDisk = false
      }
    } catch {
      existsOnDisk = false
    }

    const now = new Date().toISOString()
    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      this.db
        .prepare(`
          UPDATE workspace_file_references
          SET exists_on_disk = ?, file_size_bytes = ?, is_directory = ?, last_verified_at = ?, updated_at = ?
          WHERE node_id = ?;
        `)
        .run(existsOnDisk ? 1 : 0, fileSizeBytes, isDirectory ? 1 : 0, now, now, nodeId)

      const node = this.getWorkspaceNode(nodeId)
      if (node) {
        const metadata = { ...node.metadata, existsOnDisk, fileSizeBytes, isDirectory }
        this.db
          .prepare('UPDATE workspace_nodes SET metadata_json = ?, updated_at = ? WHERE id = ?;')
          .run(JSON.stringify(metadata), now, nodeId)
      }
      this.db.exec('COMMIT;')
      return this.getFileReference(nodeId)
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }
  }

  public relinkFileReference(nodeId: string, newPath: string): WorkspaceFileReference {
    this.assertOpen()
    if (!newPath || typeof newPath !== 'string' || !newPath.trim()) {
      throw new Error('Relinking requires a non-empty newPath')
    }
    if (newPath.includes('\0')) {
      throw new Error('Invalid path: newPath must not contain null characters')
    }

    const ref = this.getFileReference(nodeId)
    if (!ref) {
      throw new Error(`File reference for node "${nodeId}" not found`)
    }

    const normalizedPath = path.resolve(path.normalize(newPath.trim()))
    let existsOnDisk = false
    let isDirectory = false
    let fileSizeBytes: number | null = null
    let mimeHint: string | null = null

    try {
      if (fs.existsSync(normalizedPath)) {
        existsOnDisk = true
        const st = fs.statSync(normalizedPath)
        isDirectory = st.isDirectory()
        fileSizeBytes = isDirectory ? null : st.size
        const ext = path.extname(normalizedPath).toLowerCase()
        mimeHint = ext || (isDirectory ? 'directory' : 'file')
      } else {
        existsOnDisk = false
        const ext = path.extname(normalizedPath).toLowerCase()
        mimeHint = ext || 'unknown'
      }
    } catch {
      existsOnDisk = false
    }

    const newDisplayName = path.basename(normalizedPath) || normalizedPath
    const now = new Date().toISOString()

    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      this.db
        .prepare(`
          UPDATE workspace_file_references
          SET target_path = ?, display_name = ?, file_size_bytes = ?, is_directory = ?, mime_hint = ?, exists_on_disk = ?, last_verified_at = ?, updated_at = ?
          WHERE node_id = ?;
        `)
        .run(
          normalizedPath,
          newDisplayName,
          fileSizeBytes,
          isDirectory ? 1 : 0,
          mimeHint,
          existsOnDisk ? 1 : 0,
          now,
          now,
          nodeId
        )

      const node = this.getWorkspaceNode(nodeId)
      if (node) {
        const metadata = {
          ...node.metadata,
          targetPath: normalizedPath,
          isDirectory,
          fileSizeBytes,
          existsOnDisk,
          mimeHint,
        }
        this.db
          .prepare('UPDATE workspace_nodes SET title = ?, metadata_json = ?, updated_at = ? WHERE id = ?;')
          .run(newDisplayName, JSON.stringify(metadata), now, nodeId)
      }

      this.db.exec('COMMIT;')
      return this.getFileReference(nodeId)!
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }
  }

  public resolveWorkspaceContext(nodeId: string): VerifiedWorkspaceContext | null {
    this.assertOpen()
    if (!nodeId || typeof nodeId !== 'string' || !nodeId.trim()) {
      return null
    }

    const node = this.getWorkspaceNode(nodeId.trim())
    if (!node || node.isArchived) {
      return null
    }

    let collectionName = node.collection === 'SUBJECT' ? 'Academic Subjects' : 'Engineering Projects'
    if (node.parentId) {
      const parent = this.getWorkspaceNode(node.parentId)
      if (parent) {
        collectionName = parent.title
      }
    }

    return {
      verified: true,
      nodeId: node.id,
      collectionType: node.collection,
      collectionName,
      documentTitle: node.title,
      nodeType: node.nodeType,
      persistedContent: node.content,
      verifiedAt: new Date().toISOString(),
    }
  }

  private mapRowToFileReference(row: Record<string, unknown>): WorkspaceFileReference {
    return {
      id: String(row['id']),
      nodeId: String(row['node_id']),
      targetPath: String(row['target_path']),
      displayName: String(row['display_name']),
      fileSizeBytes:
        row['file_size_bytes'] !== null && row['file_size_bytes'] !== undefined
          ? Number(row['file_size_bytes'])
          : null,
      isDirectory: Number(row['is_directory'] ?? 0) === 1,
      mimeHint:
        row['mime_hint'] !== null && row['mime_hint'] !== undefined
          ? String(row['mime_hint'])
          : null,
      existsOnDisk: Number(row['exists_on_disk'] ?? 1) === 1,
      lastVerifiedAt: String(row['last_verified_at']),
      createdAt: String(row['created_at']),
      updatedAt: String(row['updated_at']),
    }
  }

  private mapRowToWorkspaceNode(row: Record<string, unknown>): WorkspaceNode {
    let metadata: Record<string, unknown> = {}
    try {
      const raw = JSON.parse(String(row['metadata_json'] ?? '{}'))
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        metadata = raw as Record<string, unknown>
      }
    } catch {
      metadata = {}
    }

    return {
      id: String(row['id']),
      collection: String(row['collection']) as WorkspaceCollection,
      parentId: row['parent_id'] !== null && row['parent_id'] !== undefined ? String(row['parent_id']) : null,
      nodeType: String(row['node_type']) as WorkspaceNodeType,
      title: String(row['title']),
      content: String(row['content'] ?? ''),
      metadata,
      isArchived: Number(row['is_archived'] ?? 0) === 1,
      sortOrder: Number(row['sort_order'] ?? 0),
      createdAt: String(row['created_at']),
      updatedAt: String(row['updated_at']),
    }
  }

  private mapRowToIdea(row: Record<string, unknown>): IdeaRecord {
    let parsedTags: string[] = []
    try {
      const raw = JSON.parse(String(row['tags_json'] ?? '[]'))
      if (Array.isArray(raw)) {
        parsedTags = raw.map((x) => String(x))
      }
    } catch {
      parsedTags = []
    }

    const id = String(row['id'])
    const linkRows = this.db
      .prepare('SELECT source_id, target_id FROM knowledge_links WHERE source_id = ? OR target_id = ?;')
      .all(id, id) as Array<{ source_id?: unknown; target_id?: unknown }>
    const linkedSet = new Set<string>()
    for (const lr of linkRows) {
      const s = String(lr.source_id ?? '')
      const t = String(lr.target_id ?? '')
      if (s && s !== id) linkedSet.add(s)
      if (t && t !== id) linkedSet.add(t)
    }

    const rawCollection = String(row['collection'] ?? 'IDEA') as KnowledgeCollection
    const collection: KnowledgeCollection = ['IDEA', 'STUDY_NOTE', 'PROJECT', 'PLAN_TASK'].includes(rawCollection)
      ? rawCollection
      : 'IDEA'

    const completed = Number(row['completed'] ?? 0) === 1
    const rawTaskStatus = row['task_status'] ? (String(row['task_status']) as KnowledgeTaskStatus) : null

    return {
      id,
      collection,
      title: String(row['title']),
      originalText: String(row['original_text']),
      summary: row['summary'] !== null && row['summary'] !== undefined ? String(row['summary']) : null,
      createdAt: String(row['created_at']),
      updatedAt: String(row['updated_at']),
      category: String(row['category'] ?? 'general'),
      tags: parsedTags,
      persistenceStatus: (row['persistence_status'] as IdeaPersistenceStatus) || 'PERSISTED',
      subject: row['subject'] !== null && row['subject'] !== undefined ? String(row['subject']) : null,
      topic: row['topic'] !== null && row['topic'] !== undefined ? String(row['topic']) : null,
      taskStatus: rawTaskStatus,
      completed,
      dueDate: row['due_date'] !== null && row['due_date'] !== undefined ? String(row['due_date']) : null,
      completedAt:
        row['completed_at'] !== null && row['completed_at'] !== undefined
          ? String(row['completed_at'])
          : null,
      projectId:
        row['project_id'] !== null && row['project_id'] !== undefined ? String(row['project_id']) : null,
      linkedItemIds: Array.from(linkedSet),
    }
  }

  // =========================================================================
  // PROJECT MEMORY VAULT METHODS (M1-A2)
  // =========================================================================

  public validateCanonicalProjectRoot(
    projectNodeId: string,
    operationType: 'READ' | 'WRITE'
  ): ValidatedProjectRoot {
    this.assertOpen()
    if (!projectNodeId || typeof projectNodeId !== 'string' || projectNodeId.trim().length === 0) {
      throw new VaultError({
        code: 'INVALID_PROJECT_NODE',
        message: 'Project node ID must be a non-empty string.',
        projectNodeId: String(projectNodeId),
      })
    }

    const trimmedId = projectNodeId.trim()
    const node = this.getWorkspaceNode(trimmedId)
    if (!node) {
      throw new VaultError({
        code: 'INVALID_PROJECT_NODE',
        message: `Project node "${trimmedId}" not found.`,
        projectNodeId: trimmedId,
      })
    }

    if (node.collection !== 'PROJECT') {
      throw new VaultError({
        code: 'INVALID_PROJECT_NODE',
        message: `Node "${trimmedId}" belongs to collection "${node.collection}", not "PROJECT".`,
        projectNodeId: trimmedId,
      })
    }

    if (node.nodeType !== 'FOLDER') {
      throw new VaultError({
        code: 'INVALID_PROJECT_NODE',
        message: `Node "${trimmedId}" is of type "${node.nodeType}", but canonical projects must be "FOLDER".`,
        projectNodeId: trimmedId,
      })
    }

    if (node.parentId !== null) {
      throw new VaultError({
        code: 'INVALID_PROJECT_NODE',
        message: `Node "${trimmedId}" is a nested subfolder (parent: "${node.parentId}"). Memory Vault documents can only be anchored to top-level canonical project roots where parent_id is null.`,
        projectNodeId: trimmedId,
      })
    }

    if (node.isArchived && operationType === 'WRITE') {
      throw new VaultError({
        code: 'ARCHIVED_PROJECT',
        message: `Cannot modify Vault documents in archived project "${node.title}" (${trimmedId}). Project must be unarchived before editing.`,
        projectNodeId: trimmedId,
      })
    }

    return {
      id: node.id,
      title: node.title,
      isArchived: node.isArchived,
    }
  }

  public saveDocument(input: SaveDocumentInput): VaultDocumentRecord {
    this.assertOpen()
    if (!input) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'saveDocument requires an input object.',
      })
    }

    assertCanonicalVaultDocType(input.docType)

    const effectiveExpectedRev = input.expectedRevisionNumber ?? 0
    if (
      typeof effectiveExpectedRev !== 'number' ||
      !Number.isInteger(effectiveExpectedRev) ||
      effectiveExpectedRev < 0
    ) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: `expectedRevisionNumber must be a non-negative integer or null, received: ${input.expectedRevisionNumber}`,
        projectNodeId: input.projectNodeId,
        docType: input.docType,
      })
    }

    const { normalizedContent, contentSha256 } = normalizeAndValidateContent(input.content)

    const authorType: VaultAuthorType = input.authorType ?? 'OWNER'
    const authorId = input.authorId ?? input.authorIdentity ?? null
    const changeSummary = input.changeSummary ?? null

    const lastModifiedBy: VaultLastModifiedBy =
      authorType === 'AI_ACCEPTED'
        ? 'AI_SUGGESTION_ACCEPTED'
        : authorType === 'SYSTEM_IMPORT'
          ? 'IMPORT'
          : 'OWNER'

    return this.txRunner.execute(this.db, () => {
      // Validate canonical project-root eligibility inside the write transaction
      this.validateCanonicalProjectRoot(input.projectNodeId, 'WRITE')

      const existingRow = this.db
        .prepare('SELECT * FROM project_vault_documents WHERE project_node_id = ? AND doc_type = ?;')
        .get(input.projectNodeId, input.docType) as Record<string, unknown> | undefined

      // Concurrency check precedes no-op detection
      if (existingRow) {
        const currentRev = Number(existingRow['current_revision'])
        if (effectiveExpectedRev !== currentRev) {
          throw new VaultError({
            code: 'STALE_REVISION_CONFLICT',
            message: `Stale revision conflict: expected revision ${effectiveExpectedRev}, but current revision is ${currentRev}.`,
            projectNodeId: input.projectNodeId,
            docType: input.docType,
            currentRevision: currentRev,
            expectedRevision: effectiveExpectedRev,
            expectedRevisionNumber: effectiveExpectedRev,
            actualRevisionNumber: currentRev,
          })
        }

        // Unchanged content check (No-Op)
        if (String(existingRow['content_sha256']) === contentSha256) {
          return this.mapRowToVaultDocument(existingRow)
        }

        const nextRevision = currentRev + 1
        const revisionId = `rev_${randomUUID()}`
        const now = new Date().toISOString()
        const diffFromPrev = generateLineDiff(String(existingRow['current_content']), normalizedContent)

        // Insert new revision
        this.db
          .prepare(
            `INSERT INTO project_vault_revisions (
              revision_id, document_id, project_node_id, revision_number,
              content, content_sha256, diff_from_previous,
              change_summary, author_type, author_identity, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`
          )
          .run(
            revisionId,
            String(existingRow['id']),
            input.projectNodeId,
            nextRevision,
            normalizedContent,
            contentSha256,
            diffFromPrev,
            changeSummary ?? '',
            authorType,
            authorId ?? 'OWNER',
            now
          )

        // Update canonical document row
        this.db
          .prepare(
            `UPDATE project_vault_documents
             SET current_content = ?,
                 current_revision = ?,
                 content_sha256 = ?,
                 last_modified_by = ?,
                 updated_at = ?
             WHERE id = ?;`
          )
          .run(
            normalizedContent,
            nextRevision,
            contentSha256,
            lastModifiedBy,
            now,
            String(existingRow['id'])
          )

        const updatedRow = this.db
          .prepare('SELECT * FROM project_vault_documents WHERE id = ?;')
          .get(String(existingRow['id'])) as Record<string, unknown>

        return this.mapRowToVaultDocument(updatedRow)
      } else {
        // Document does not exist yet. Expected revision must be 0.
        if (effectiveExpectedRev !== 0) {
          throw new VaultError({
            code: 'STALE_REVISION_CONFLICT',
            message: `Stale revision conflict: expected revision ${effectiveExpectedRev}, but document does not exist (expected 0).`,
            projectNodeId: input.projectNodeId,
            docType: input.docType,
            currentRevision: 0,
            expectedRevision: effectiveExpectedRev,
            expectedRevisionNumber: effectiveExpectedRev,
            actualRevisionNumber: 0,
          })
        }

        const documentId = `doc_${randomUUID()}`
        const revisionId = `rev_${randomUUID()}`
        const now = new Date().toISOString()

        // Step 1: Insert document row first (current_revision = 0) to satisfy foreign key constraint
        this.db
          .prepare(
            `INSERT INTO project_vault_documents (
              id, project_node_id, doc_type, title,
              current_content, current_revision, content_sha256,
              last_modified_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?);`
          )
          .run(
            documentId,
            input.projectNodeId,
            input.docType,
            input.docType,
            normalizedContent,
            contentSha256,
            lastModifiedBy,
            now,
            now
          )

        // Step 2: Insert initial revision 1 (diff_from_previous = null)
        this.db
          .prepare(
            `INSERT INTO project_vault_revisions (
              revision_id, document_id, project_node_id, revision_number,
              content, content_sha256, diff_from_previous,
              change_summary, author_type, author_identity, created_at
            ) VALUES (?, ?, ?, 1, ?, ?, NULL, ?, ?, ?, ?);`
          )
          .run(
            revisionId,
            documentId,
            input.projectNodeId,
            normalizedContent,
            contentSha256,
            changeSummary ?? 'Initial document creation',
            authorType,
            authorId ?? 'OWNER',
            now
          )

        // Step 3: Advance canonical document row to revision 1
        this.db
          .prepare('UPDATE project_vault_documents SET current_revision = 1 WHERE id = ?;')
          .run(documentId)

        const createdRow = this.db
          .prepare('SELECT * FROM project_vault_documents WHERE id = ?;')
          .get(documentId) as Record<string, unknown>

        return this.mapRowToVaultDocument(createdRow)
      }
    })
  }

  public getDocument(input: GetDocumentInput): VaultDocumentRecord | null {
    this.assertOpen()
    if (!input) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'getDocument requires an input object.',
      })
    }
    this.validateCanonicalProjectRoot(input.projectNodeId, 'READ')
    assertCanonicalVaultDocType(input.docType)

    const row = this.db
      .prepare('SELECT * FROM project_vault_documents WHERE project_node_id = ? AND doc_type = ?;')
      .get(input.projectNodeId, input.docType) as Record<string, unknown> | undefined

    return row ? this.mapRowToVaultDocument(row) : null
  }

  public listDocuments(input: ListDocumentsInput): readonly VaultDocumentRecord[] {
    this.assertOpen()
    if (!input) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'listDocuments requires an input object.',
      })
    }
    this.validateCanonicalProjectRoot(input.projectNodeId, 'READ')

    const rows = this.db
      .prepare('SELECT * FROM project_vault_documents WHERE project_node_id = ? ORDER BY doc_type ASC;')
      .all(input.projectNodeId) as Array<Record<string, unknown>>

    return rows.map((r) => this.mapRowToVaultDocument(r))
  }

  public listRevisions(input: ListRevisionsInput): readonly VaultRevisionRecord[] {
    this.assertOpen()
    if (!input || !input.documentId) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'listRevisions requires a documentId and projectNodeId.',
      })
    }
    this.validateCanonicalProjectRoot(input.projectNodeId, 'READ')

    // Document scoping check: Document must exist in projectNodeId
    const docRow = this.db
      .prepare('SELECT id FROM project_vault_documents WHERE id = ? AND project_node_id = ?;')
      .get(input.documentId, input.projectNodeId) as { id?: string } | undefined

    if (!docRow) {
      // Non-disclosing error policy: Return DOCUMENT_NOT_FOUND regardless of whether doc exists in another project
      throw new VaultError({
        code: 'DOCUMENT_NOT_FOUND',
        message: `Document "${input.documentId}" not found in project "${input.projectNodeId}".`,
        projectNodeId: input.projectNodeId,
        documentId: input.documentId,
      })
    }

    const limit = typeof input.limit === 'number' && input.limit > 0 ? input.limit : 100
    const offset = typeof input.offset === 'number' && input.offset >= 0 ? input.offset : 0

    const rows = this.db
      .prepare(
        `SELECT * FROM project_vault_revisions
         WHERE document_id = ? AND project_node_id = ?
         ORDER BY revision_number DESC
         LIMIT ? OFFSET ?;`
      )
      .all(input.documentId, input.projectNodeId, limit, offset) as Array<Record<string, unknown>>

    return rows.map((r) => this.mapRowToVaultRevision(r))
  }

  public getRevision(input: GetRevisionInput): VaultRevisionRecord | null {
    this.assertOpen()
    if (!input || !input.revisionId) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'getRevision requires a revisionId and projectNodeId.',
      })
    }
    this.validateCanonicalProjectRoot(input.projectNodeId, 'READ')

    // Query scoped strictly to (revision_id, project_node_id)
    const row = this.db
      .prepare('SELECT * FROM project_vault_revisions WHERE revision_id = ? AND project_node_id = ?;')
      .get(input.revisionId, input.projectNodeId) as Record<string, unknown> | undefined

    return row ? this.mapRowToVaultRevision(row) : null
  }

  public restoreRevision(input: RestoreRevisionInput): VaultDocumentRecord {
    this.assertOpen()
    if (!input || !input.documentId) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'restoreRevision requires an input object with documentId and projectNodeId.',
      })
    }

    return this.txRunner.execute(this.db, () => {
      // Validate canonical project-root eligibility inside the write transaction
      this.validateCanonicalProjectRoot(input.projectNodeId, 'WRITE')

      // Scoped document lookup
      const existingDoc = this.db
        .prepare('SELECT * FROM project_vault_documents WHERE id = ? AND project_node_id = ?;')
        .get(input.documentId, input.projectNodeId) as Record<string, unknown> | undefined

      if (!existingDoc) {
        throw new VaultError({
          code: 'DOCUMENT_NOT_FOUND',
          message: `Document "${input.documentId}" not found in project "${input.projectNodeId}".`,
          projectNodeId: input.projectNodeId,
          documentId: input.documentId,
        })
      }

      const currentRevision = Number(existingDoc['current_revision'])
      if (input.expectedCurrentRevisionNumber !== currentRevision) {
        throw new VaultError({
          code: 'STALE_REVISION_CONFLICT',
          message: `Stale revision conflict during restore: expected current revision ${input.expectedCurrentRevisionNumber}, but current revision is ${currentRevision}.`,
          projectNodeId: input.projectNodeId,
          docType: existingDoc['doc_type'] as CanonicalVaultDocType,
          currentRevision,
          expectedRevision: input.expectedCurrentRevisionNumber,
        })
      }

      // Lookup target revision to restore
      const targetRev = this.db
        .prepare(
          'SELECT * FROM project_vault_revisions WHERE document_id = ? AND project_node_id = ? AND revision_number = ?;'
        )
        .get(input.documentId, input.projectNodeId, input.sourceRevisionNumber) as
        | Record<string, unknown>
        | undefined

      if (!targetRev) {
        throw new VaultError({
          code: 'REVISION_NOT_FOUND',
          message: `Source revision number ${input.sourceRevisionNumber} not found for document "${input.documentId}".`,
          projectNodeId: input.projectNodeId,
          documentId: input.documentId,
        })
      }

      const restoredContent = String(targetRev['content'])
      const restoredSha256 = String(targetRev['content_sha256'])
      const nextRevision = currentRevision + 1
      const now = new Date().toISOString()
      const revisionId = `rev_${randomUUID()}`
      const diffFromPrev = generateLineDiff(String(existingDoc['current_content']), restoredContent)
      const changeSummary = input.reason
        ? `Restored from revision ${input.sourceRevisionNumber}: ${input.reason}`
        : `Restored from revision ${input.sourceRevisionNumber}`

      // Insert new revision
      this.db
        .prepare(
          `INSERT INTO project_vault_revisions (
            revision_id, document_id, project_node_id, revision_number,
            content, content_sha256, diff_from_previous,
            change_summary, author_type, author_identity, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OWNER', ?, ?);`
        )
        .run(
          revisionId,
          input.documentId,
          input.projectNodeId,
          nextRevision,
          restoredContent,
          restoredSha256,
          diffFromPrev,
          changeSummary,
          input.authorIdentity ?? 'OWNER',
          now
        )

      // Update canonical document
      this.db
        .prepare(
          `UPDATE project_vault_documents
           SET current_content = ?,
               current_revision = ?,
               content_sha256 = ?,
               last_modified_by = 'OWNER',
               updated_at = ?
           WHERE id = ?;`
        )
        .run(restoredContent, nextRevision, restoredSha256, now, input.documentId)

      const updatedDoc = this.db
        .prepare('SELECT * FROM project_vault_documents WHERE id = ?;')
        .get(input.documentId) as Record<string, unknown>

      return this.mapRowToVaultDocument(updatedDoc)
    })
  }

  private mapRowToVaultDocument(row: Record<string, unknown>): VaultDocumentRecord {
    return {
      id: String(row['id']),
      projectNodeId: String(row['project_node_id']),
      docType: String(row['doc_type']) as CanonicalVaultDocType,
      title: String(row['title']),
      currentContent: String(row['current_content']),
      currentRevision: Number(row['current_revision']),
      contentSha256: String(row['content_sha256']),
      lastModifiedBy: String(row['last_modified_by']) as VaultLastModifiedBy,
      createdAt: String(row['created_at']),
      updatedAt: String(row['updated_at']),
    }
  }

  private mapRowToVaultRevision(row: Record<string, unknown>): VaultRevisionRecord {
    const authorIdentity =
      row['author_identity'] !== null && row['author_identity'] !== undefined
        ? String(row['author_identity'])
        : 'OWNER'
    return {
      revisionId: String(row['revision_id']),
      documentId: String(row['document_id']),
      projectNodeId: String(row['project_node_id']),
      revisionNumber: Number(row['revision_number']),
      content: String(row['content']),
      contentSha256: String(row['content_sha256']),
      diffFromPrevious:
        row['diff_from_previous'] !== null && row['diff_from_previous'] !== undefined
          ? String(row['diff_from_previous'])
          : null,
      authorType: String(row['author_type']) as VaultAuthorType,
      authorIdentity,
      authorId: authorIdentity,
      changeSummary:
        row['change_summary'] !== null && row['change_summary'] !== undefined
          ? String(row['change_summary'])
          : null,
      createdAt: String(row['created_at']),
    }
  }

  public saveTaskExportReceipt(receipt: TaskExportReceiptRecord): void {
    this.assertOpen()
    if (!receipt || typeof receipt !== 'object') {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'Receipt must be a valid object.',
      })
    }
    if (!receipt.taskId || typeof receipt.taskId !== 'string' || !receipt.taskId.trim()) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'Receipt taskId is required.',
      })
    }
    if (!receipt.projectNodeId || typeof receipt.projectNodeId !== 'string' || !receipt.projectNodeId.trim()) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'Receipt projectNodeId is required.',
      })
    }
    if (!receipt.manifestSha256 || typeof receipt.manifestSha256 !== 'string' || !receipt.manifestSha256.trim()) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'Receipt manifestSha256 is required.',
      })
    }
    if (!receipt.baseCommitSha || typeof receipt.baseCommitSha !== 'string' || !receipt.baseCommitSha.trim()) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'Receipt baseCommitSha is required.',
      })
    }
    if (!receipt.keyId || typeof receipt.keyId !== 'string' || !receipt.keyId.trim()) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'Receipt keyId is required.',
      })
    }
    if (!receipt.hmacSignature || typeof receipt.hmacSignature !== 'string' || !receipt.hmacSignature.trim()) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'Receipt hmacSignature is required.',
      })
    }

    const stmt = this.db.prepare(`
      INSERT INTO task_export_receipts (
        task_id, project_node_id, binding_id, manifest_sha256,
        base_commit_sha, key_id, hmac_signature, receipt_version,
        exported_at, confirmed_at, revoked_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
    `)

    try {
      stmt.run(
        receipt.taskId.trim(),
        receipt.projectNodeId.trim(),
        receipt.bindingId.trim(),
        receipt.manifestSha256.trim().toLowerCase(),
        receipt.baseCommitSha.trim().toLowerCase(),
        receipt.keyId.trim(),
        receipt.hmacSignature.trim(),
        receipt.receiptVersion ?? 1,
        receipt.exportedAt,
        receipt.confirmedAt,
        receipt.revokedAt ?? null
      )
    } catch (err: any) {
      if (err?.code === 'SQLITE_CONSTRAINT_PRIMARYKEY' || err?.message?.includes('UNIQUE constraint failed')) {
        throw new VaultError({
          code: 'RECEIPT_CONFLICT',
          message: `Task export receipt for "${receipt.taskId}" already exists. Overwrite prohibited.`,
          taskId: receipt.taskId,
        })
      }
      if (err?.code === 'SQLITE_CONSTRAINT_FOREIGNKEY' || err?.message?.includes('FOREIGN KEY constraint failed')) {
        throw new VaultError({
          code: 'INVALID_PROJECT_NODE',
          message: `Project node "${receipt.projectNodeId}" does not exist in workspace.`,
          projectNodeId: receipt.projectNodeId,
          taskId: receipt.taskId,
        })
      }
      throw new VaultError({
        code: 'TRANSACTION_FAILED',
        message: `Failed to save task export receipt: ${err?.message ?? 'unknown database error'}`,
        taskId: receipt.taskId,
      })
    }
  }

  public getTaskExportReceipt(taskId: string): TaskExportReceiptRecord | null {
    this.assertOpen()
    if (!taskId || typeof taskId !== 'string' || !taskId.trim()) return null
    const stmt = this.db.prepare(`
      SELECT task_id, project_node_id, binding_id, manifest_sha256,
             base_commit_sha, key_id, hmac_signature, receipt_version,
             exported_at, confirmed_at, revoked_at
      FROM task_export_receipts
      WHERE task_id = ?;
    `)
    const row = stmt.get(taskId.trim()) as any
    if (!row) return null

    return {
      taskId: String(row.task_id),
      projectNodeId: String(row.project_node_id),
      bindingId: String(row.binding_id),
      manifestSha256: String(row.manifest_sha256),
      baseCommitSha: String(row.base_commit_sha),
      keyId: String(row.key_id),
      hmacSignature: String(row.hmac_signature),
      receiptVersion: Number(row.receipt_version),
      exportedAt: String(row.exported_at),
      confirmedAt: String(row.confirmed_at),
      revokedAt: row.revoked_at !== null && row.revoked_at !== undefined ? String(row.revoked_at) : null,
    }
  }

  public getTaskExportReceiptByManifest(manifestSha256: string): TaskExportReceiptRecord | null {
    this.assertOpen()
    if (!manifestSha256 || typeof manifestSha256 !== 'string' || !manifestSha256.trim()) return null
    const stmt = this.db.prepare(`
      SELECT task_id, project_node_id, binding_id, manifest_sha256,
             base_commit_sha, key_id, hmac_signature, receipt_version,
             exported_at, confirmed_at, revoked_at
      FROM task_export_receipts
      WHERE manifest_sha256 = ?;
    `)
    const row = stmt.get(manifestSha256.trim().toLowerCase()) as any
    if (!row) return null

    return {
      taskId: String(row.task_id),
      projectNodeId: String(row.project_node_id),
      bindingId: String(row.binding_id),
      manifestSha256: String(row.manifest_sha256),
      baseCommitSha: String(row.base_commit_sha),
      keyId: String(row.key_id),
      hmacSignature: String(row.hmac_signature),
      receiptVersion: Number(row.receipt_version),
      exportedAt: String(row.exported_at),
      confirmedAt: String(row.confirmed_at),
      revokedAt: row.revoked_at !== null && row.revoked_at !== undefined ? String(row.revoked_at) : null,
    }
  }

  public revokeTaskExportReceipt(taskId: string, revokedAt?: string): void {
    this.assertOpen()
    if (!taskId || typeof taskId !== 'string' || !taskId.trim()) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'taskId is required to revoke receipt.',
      })
    }
    const timestamp = revokedAt ?? new Date().toISOString()
    const stmt = this.db.prepare(`
      UPDATE task_export_receipts
      SET revoked_at = ?
      WHERE task_id = ? AND revoked_at IS NULL;
    `)
    const info = stmt.run(timestamp, taskId.trim())
    if (Number(info.changes) === 0) {
      const existing = this.getTaskExportReceipt(taskId.trim())
      if (!existing) {
        throw new VaultError({
          code: 'RECEIPT_NOT_FOUND',
          message: `Receipt for task "${taskId}" not found.`,
          taskId,
        })
      }
      // Already revoked is an idempotent success
    }
  }
}

export interface TaskExportReceiptRecord {
  readonly taskId: string
  readonly projectNodeId: string
  readonly bindingId: string
  readonly manifestSha256: string
  readonly baseCommitSha: string
  readonly keyId: string
  readonly hmacSignature: string
  readonly receiptVersion: number
  readonly exportedAt: string
  readonly confirmedAt: string
  readonly revokedAt?: string | null | undefined
}

export interface ValidatedProjectRoot {
  readonly id: string
  readonly title: string
  readonly isArchived: boolean
}

export function validateCanonicalProjectRoot(
  store: IdeasVaultStore,
  projectNodeId: string,
  operationType: 'READ' | 'WRITE'
): ValidatedProjectRoot {
  return store.validateCanonicalProjectRoot(projectNodeId, operationType)
}

export class ProjectMemoryVaultService implements ProjectMemoryVaultServiceContract {
  public constructor(private readonly store: IdeasVaultStore) {}

  public async saveDocument(input: SaveDocumentInput): Promise<VaultDocumentRecord> {
    return this.store.saveDocument(input)
  }

  public async getDocument(input: GetDocumentInput): Promise<VaultDocumentRecord | null> {
    return this.store.getDocument(input)
  }

  public async listDocuments(input: ListDocumentsInput): Promise<readonly VaultDocumentRecord[]> {
    return this.store.listDocuments(input)
  }

  public async listRevisions(input: ListRevisionsInput): Promise<readonly VaultRevisionRecord[]> {
    return this.store.listRevisions(input)
  }

  public async getRevision(input: GetRevisionInput): Promise<VaultRevisionRecord | null> {
    return this.store.getRevision(input)
  }

  public async restoreRevision(input: RestoreRevisionInput): Promise<VaultDocumentRecord> {
    return this.store.restoreRevision(input)
  }
}

export const KnowledgeHubStore = IdeasVaultStore


