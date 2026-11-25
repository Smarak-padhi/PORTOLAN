/**
 * Portolan — Learning Session SQLite Storage Engine
 *
 * Implements persistent, ACID storage for Learning Sessions and their dialogue turns:
 * - Session metadata, entry point tracking, source references, and status.
 * - Dialogue turns with roles, help levels, grounding basis, and citations.
 * - Zero data loss upon restart, with clean cascade deletion.
 */

import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import type {
  LearningSessionRecord,
  LearningSessionMessageRecord,
  CreateSessionInput,
  UpdateSessionInput,
  LearningSessionStatus,
  LearningSessionMode,
  LearningSessionEntryPointType,
  GroundingBasis,
  SourceReference,
} from './sessionTypes.js'
import type { TutorHelpLevel, TutorCitation } from './types.js'

export const LEARNING_SESSION_SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS learning_sessions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  course_id TEXT,
  course_name TEXT,
  learning_objective TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'CONCEPT' 
    CHECK (mode IN ('CONCEPT', 'GUIDED_PROBLEM', 'DEBUG_CODE', 'EXAM_PREP', 'CONNECT_TOPICS')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' 
    CHECK (status IN ('ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED')),
  entry_point_type TEXT NOT NULL DEFAULT 'GENERAL'
    CHECK (entry_point_type IN ('COURSE', 'DOCUMENT', 'EXCERPT', 'TOPIC', 'NOTE', 'ASSIGNMENT', 'MILESTONE', 'MAP_PLACE', 'SEARCH', 'GENERAL')),
  entry_point_id TEXT,
  entry_point_title TEXT,
  source_references_json TEXT NOT NULL DEFAULT '[]',
  saved_note_ids_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_activity_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_learning_sessions_status ON learning_sessions(status);
CREATE INDEX IF NOT EXISTS idx_learning_sessions_course ON learning_sessions(course_id);
CREATE INDEX IF NOT EXISTS idx_learning_sessions_activity ON learning_sessions(last_activity_at DESC);

CREATE TABLE IF NOT EXISTS learning_session_messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES learning_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('student', 'tutor', 'system_transition')),
  content TEXT NOT NULL,
  help_level TEXT CHECK (help_level IN ('NUDGE', 'CONCEPT_STRATEGY', 'DEEP_HELP') OR help_level IS NULL),
  grounding_basis TEXT DEFAULT 'MIXED' 
    CHECK (grounding_basis IN ('SOURCE_GROUNDED', 'GENERAL_KNOWLEDGE', 'MIXED', 'INSUFFICIENT_CONTEXT')),
  citations_json TEXT NOT NULL DEFAULT '[]',
  anchor_info TEXT,
  timestamp TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_session_msgs_session ON learning_session_messages(session_id, timestamp ASC);
`

export class LearningSessionStorage {
  private readonly db: DatabaseSync

  public constructor(db: DatabaseSync) {
    this.db = db
    this.initializeSchema()
  }

  private initializeSchema(): void {
    this.db.exec(LEARNING_SESSION_SCHEMA_DDL)
  }

  public createSession(input: CreateSessionInput): LearningSessionRecord {
    const id = `session_${randomUUID().replace(/-/g, '').slice(0, 16)}`
    const now = new Date().toISOString()
    const mode: LearningSessionMode = input.mode || 'CONCEPT'
    const entryType: LearningSessionEntryPointType = input.entryPointType || 'GENERAL'
    const sourceRefsJson = JSON.stringify(input.sourceReferences || [])
    const savedNotesJson = JSON.stringify([])

    this.db
      .prepare(`
        INSERT INTO learning_sessions (
          id, title, course_id, course_name, learning_objective,
          mode, status, entry_point_type, entry_point_id, entry_point_title,
          source_references_json, saved_note_ids_json,
          created_at, updated_at, last_activity_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?, ?, ?, ?, ?);
      `)
      .run(
        id,
        input.title.trim(),
        input.courseId || null,
        input.courseName || null,
        input.learningObjective.trim(),
        mode,
        entryType,
        input.entryPointId || null,
        input.entryPointTitle || null,
        sourceRefsJson,
        savedNotesJson,
        now,
        now,
        now
      )

    return {
      id,
      title: input.title.trim(),
      courseId: input.courseId || null,
      courseName: input.courseName || null,
      learningObjective: input.learningObjective.trim(),
      mode,
      status: 'ACTIVE',
      entryPointType: entryType,
      entryPointId: input.entryPointId || null,
      entryPointTitle: input.entryPointTitle || null,
      sourceReferences: input.sourceReferences || [],
      savedNoteIds: [],
      createdAt: now,
      updatedAt: now,
      lastActivityAt: now,
    }
  }

  public getSession(id: string): LearningSessionRecord | null {
    const row = this.db
      .prepare('SELECT * FROM learning_sessions WHERE id = ?;')
      .get(id) as any

    if (!row) return null
    return this.mapSessionRow(row)
  }

  public listSessions(filter?: {
    courseId?: string
    status?: LearningSessionStatus
    limit?: number
  }): LearningSessionRecord[] {
    const conditions: string[] = []
    const params: any[] = []

    if (filter?.courseId) {
      conditions.push('course_id = ?')
      params.push(filter.courseId)
    }

    if (filter?.status) {
      conditions.push('status = ?')
      params.push(filter.status)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
    const limit = filter?.limit ?? 50
    params.push(limit)

    const sql = `SELECT * FROM learning_sessions ${whereClause} ORDER BY last_activity_at DESC LIMIT ?;`
    const rows = this.db.prepare(sql).all(...params) as any[]

    return rows.map((r) => this.mapSessionRow(r))
  }

  public updateSession(id: string, input: UpdateSessionInput): LearningSessionRecord | null {
    const current = this.getSession(id)
    if (!current) return null

    const now = new Date().toISOString()
    const nextTitle = input.title !== undefined ? input.title.trim() : current.title
    const nextObjective = input.learningObjective !== undefined ? input.learningObjective.trim() : current.learningObjective
    const nextMode = input.mode !== undefined ? input.mode : current.mode
    const nextStatus = input.status !== undefined ? input.status : current.status
    const nextRefs = input.sourceReferences !== undefined ? input.sourceReferences : current.sourceReferences

    this.db
      .prepare(`
        UPDATE learning_sessions
        SET title = ?,
            learning_objective = ?,
            mode = ?,
            status = ?,
            source_references_json = ?,
            updated_at = ?,
            last_activity_at = ?
        WHERE id = ?;
      `)
      .run(
        nextTitle,
        nextObjective,
        nextMode,
        nextStatus,
        JSON.stringify(nextRefs),
        now,
        now,
        id
      )

    return this.getSession(id)
  }

  public deleteSession(id: string): boolean {
    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      this.db.prepare('DELETE FROM learning_session_messages WHERE session_id = ?;').run(id)
      const res = this.db.prepare('DELETE FROM learning_sessions WHERE id = ?;').run(id)
      this.db.exec('COMMIT;')
      return res.changes > 0
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }
  }

  public addMessage(
    sessionId: string,
    message: {
      readonly role: 'student' | 'tutor' | 'system_transition'
      readonly content: string
      readonly helpLevel?: TutorHelpLevel
      readonly groundingBasis?: GroundingBasis
      readonly citations?: readonly TutorCitation[]
      readonly anchorInfo?: string | null
      readonly timestamp?: string
    }
  ): LearningSessionMessageRecord {
    const msgId = `smsg_${randomUUID().replace(/-/g, '').slice(0, 16)}`
    const now = message.timestamp || new Date().toISOString()
    const basis: GroundingBasis = message.groundingBasis || 'MIXED'
    const citationsJson = JSON.stringify(message.citations || [])

    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      this.db
        .prepare(`
          INSERT INTO learning_session_messages (
            id, session_id, role, content, help_level, grounding_basis, citations_json, anchor_info, timestamp
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);
        `)
        .run(
          msgId,
          sessionId,
          message.role,
          message.content,
          message.helpLevel || null,
          basis,
          citationsJson,
          message.anchorInfo || null,
          now
        )

      // Update session's last_activity_at
      this.db
        .prepare('UPDATE learning_sessions SET last_activity_at = ?, updated_at = ? WHERE id = ?;')
        .run(now, now, sessionId)

      this.db.exec('COMMIT;')

      return {
        id: msgId,
        sessionId,
        role: message.role,
        content: message.content,
        helpLevel: message.helpLevel,
        groundingBasis: basis,
        citations: message.citations || [],
        anchorInfo: message.anchorInfo || null,
        timestamp: now,
      }
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }
  }

  public getMessages(sessionId: string): LearningSessionMessageRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM learning_session_messages WHERE session_id = ? ORDER BY timestamp ASC;')
      .all(sessionId) as any[]

    return rows.map((r) => this.mapMessageRow(r))
  }

  public linkSavedNote(sessionId: string, noteId: string): boolean {
    const session = this.getSession(sessionId)
    if (!session) return false

    if (session.savedNoteIds.includes(noteId)) {
      return true
    }

    const nextNoteIds = [...session.savedNoteIds, noteId]
    const now = new Date().toISOString()

    this.db
      .prepare('UPDATE learning_sessions SET saved_note_ids_json = ?, updated_at = ? WHERE id = ?;')
      .run(JSON.stringify(nextNoteIds), now, sessionId)

    return true
  }

  private mapSessionRow(row: any): LearningSessionRecord {
    let sourceReferences: SourceReference[] = []
    let savedNoteIds: string[] = []

    try {
      sourceReferences = JSON.parse(row.source_references_json || '[]')
    } catch {}

    try {
      savedNoteIds = JSON.parse(row.saved_note_ids_json || '[]')
    } catch {}

    return {
      id: String(row.id),
      title: String(row.title),
      courseId: row.course_id ? String(row.course_id) : null,
      courseName: row.course_name ? String(row.course_name) : null,
      learningObjective: String(row.learning_objective),
      mode: row.mode as LearningSessionMode,
      status: row.status as LearningSessionStatus,
      entryPointType: row.entry_point_type as LearningSessionEntryPointType,
      entryPointId: row.entry_point_id ? String(row.entry_point_id) : null,
      entryPointTitle: row.entry_point_title ? String(row.entry_point_title) : null,
      sourceReferences,
      savedNoteIds,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      lastActivityAt: String(row.last_activity_at),
    }
  }

  private mapMessageRow(row: any): LearningSessionMessageRecord {
    let citations: TutorCitation[] = []
    try {
      citations = JSON.parse(row.citations_json || '[]')
    } catch {}

    return {
      id: String(row.id),
      sessionId: String(row.session_id),
      role: row.role as 'student' | 'tutor' | 'system_transition',
      content: String(row.content),
      helpLevel: row.help_level ? (row.help_level as TutorHelpLevel) : undefined,
      groundingBasis: (row.grounding_basis as GroundingBasis) || 'MIXED',
      citations,
      anchorInfo: row.anchor_info ? String(row.anchor_info) : null,
      timestamp: String(row.timestamp),
    }
  }
}
