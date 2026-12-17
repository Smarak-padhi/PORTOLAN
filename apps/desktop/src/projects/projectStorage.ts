/**
 * Portolan Project Studio — Profile-Scoped SQLite Persistence
 *
 * Additive tables inside the active profile's SQLite database.
 * Zero separate incompatible profiles or data stores.
 */

import type { DatabaseSync } from 'node:sqlite'
import type {
  ArchitectureDecisionRecord,
  DefenseAssessment,
  DesignMentorSession,
  StudioProjectRecord,
  RepoIndexSummary,
} from '@portolan/domain'

export const PROJECT_STUDIO_SCHEMA_DDL = `
  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    discipline TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    status TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_activity_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status, updated_at DESC);

  CREATE TABLE IF NOT EXISTS project_adrs (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    title TEXT NOT NULL,
    status TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_project_adrs_project ON project_adrs(project_id, updated_at DESC);

  CREATE TABLE IF NOT EXISTS project_mentor_sessions (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_project_mentor_project ON project_mentor_sessions(project_id, updated_at DESC);

  CREATE TABLE IF NOT EXISTS project_repo_indexes (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL UNIQUE,
    repo_path TEXT NOT NULL,
    is_stale INTEGER NOT NULL DEFAULT 0,
    payload_json TEXT NOT NULL,
    indexed_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS project_defense_assessments (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    topic TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    assessed_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_project_defense_project ON project_defense_assessments(project_id, assessed_at DESC);

  CREATE TABLE IF NOT EXISTS project_portfolio_notes (
    project_id TEXT PRIMARY KEY,
    notes TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`

export class SqliteProjectStorage {
  constructor(private readonly db: DatabaseSync) {
    this.db.exec(PROJECT_STUDIO_SCHEMA_DDL)
  }

  public saveProject(project: StudioProjectRecord): StudioProjectRecord {
    this.db
      .prepare(
        `INSERT INTO projects (id, title, discipline, difficulty, status, payload_json, created_at, updated_at, last_activity_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           discipline = excluded.discipline,
           difficulty = excluded.difficulty,
           status = excluded.status,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at,
           last_activity_at = excluded.last_activity_at`
      )
      .run(
        project.id,
        project.title,
        project.discipline,
        project.difficulty,
        project.status,
        JSON.stringify(project),
        project.createdAt,
        project.updatedAt,
        project.lastActivityAt
      )
    return project
  }

  public getProject(projectId: string): StudioProjectRecord | null {
    const row = this.db
      .prepare(`SELECT payload_json FROM projects WHERE id = ?`)
      .get(projectId) as { payload_json: string } | undefined
    return row ? (JSON.parse(row.payload_json) as StudioProjectRecord) : null
  }

  public listProjects(): StudioProjectRecord[] {
    const rows = this.db
      .prepare(`SELECT payload_json FROM projects ORDER BY updated_at DESC`)
      .all() as { payload_json: string }[]
    return rows.map((r) => JSON.parse(r.payload_json) as StudioProjectRecord)
  }

  public deleteProject(projectId: string): boolean {
    const res = this.db.prepare(`DELETE FROM projects WHERE id = ?`).run(projectId)
    this.db.prepare(`DELETE FROM project_adrs WHERE project_id = ?`).run(projectId)
    this.db.prepare(`DELETE FROM project_mentor_sessions WHERE project_id = ?`).run(projectId)
    this.db.prepare(`DELETE FROM project_repo_indexes WHERE project_id = ?`).run(projectId)
    this.db.prepare(`DELETE FROM project_defense_assessments WHERE project_id = ?`).run(projectId)
    this.db.prepare(`DELETE FROM project_portfolio_notes WHERE project_id = ?`).run(projectId)
    return Number(res.changes ?? 0) > 0
  }

  // ── ADRs ──────────────────────────────────────────────────────────────────

  public saveAdr(adr: ArchitectureDecisionRecord): ArchitectureDecisionRecord {
    this.db
      .prepare(
        `INSERT INTO project_adrs (id, project_id, title, status, payload_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           status = excluded.status,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`
      )
      .run(
        adr.id,
        adr.projectId,
        adr.title,
        adr.status,
        JSON.stringify(adr),
        adr.createdAt,
        adr.updatedAt
      )
    return adr
  }

  public listAdrs(projectId: string): ArchitectureDecisionRecord[] {
    const rows = this.db
      .prepare(`SELECT payload_json FROM project_adrs WHERE project_id = ? ORDER BY updated_at DESC`)
      .all(projectId) as { payload_json: string }[]
    return rows.map((r) => JSON.parse(r.payload_json) as ArchitectureDecisionRecord)
  }

  // ── Design Mentor Sessions ────────────────────────────────────────────────

  public saveMentorSession(session: DesignMentorSession): DesignMentorSession {
    this.db
      .prepare(
        `INSERT INTO project_mentor_sessions (id, project_id, payload_json, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`
      )
      .run(session.id, session.projectId, JSON.stringify(session), session.updatedAt)
    return session
  }

  public getMentorSession(sessionId: string): DesignMentorSession | null {
    const row = this.db
      .prepare(`SELECT payload_json FROM project_mentor_sessions WHERE id = ?`)
      .get(sessionId) as { payload_json: string } | undefined
    return row ? (JSON.parse(row.payload_json) as DesignMentorSession) : null
  }

  public listMentorSessions(projectId: string): DesignMentorSession[] {
    const rows = this.db
      .prepare(
        `SELECT payload_json FROM project_mentor_sessions WHERE project_id = ? ORDER BY updated_at DESC`
      )
      .all(projectId) as { payload_json: string }[]
    return rows.map((r) => JSON.parse(r.payload_json) as DesignMentorSession)
  }

  // ── Repository Index ──────────────────────────────────────────────────────

  public saveRepoIndex(index: RepoIndexSummary): RepoIndexSummary {
    this.db
      .prepare(
        `INSERT INTO project_repo_indexes (id, project_id, repo_path, is_stale, payload_json, indexed_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(project_id) DO UPDATE SET
           id = excluded.id,
           repo_path = excluded.repo_path,
           is_stale = excluded.is_stale,
           payload_json = excluded.payload_json,
           indexed_at = excluded.indexed_at`
      )
      .run(
        index.id,
        index.projectId,
        index.repoPath,
        index.isStale ? 1 : 0,
        JSON.stringify(index),
        index.indexedAt
      )
    return index
  }

  public getRepoIndex(projectId: string): RepoIndexSummary | null {
    const row = this.db
      .prepare(`SELECT payload_json FROM project_repo_indexes WHERE project_id = ?`)
      .get(projectId) as { payload_json: string } | undefined
    return row ? (JSON.parse(row.payload_json) as RepoIndexSummary) : null
  }

  public markRepoIndexStale(projectId: string, reason: string): RepoIndexSummary | null {
    const current = this.getRepoIndex(projectId)
    if (!current) return null
    const updated: RepoIndexSummary = {
      ...current,
      isStale: true,
      staleReason: reason,
    }
    return this.saveRepoIndex(updated)
  }

  // ── Defense Assessments ───────────────────────────────────────────────────

  public saveDefenseAssessment(assessment: DefenseAssessment): DefenseAssessment {
    this.db
      .prepare(
        `INSERT INTO project_defense_assessments (id, project_id, topic, payload_json, assessed_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           payload_json = excluded.payload_json,
           assessed_at = excluded.assessed_at`
      )
      .run(
        assessment.id,
        assessment.projectId,
        assessment.topic,
        JSON.stringify(assessment),
        assessment.assessedAt
      )
    return assessment
  }

  public listDefenseAssessments(projectId: string): DefenseAssessment[] {
    const rows = this.db
      .prepare(
        `SELECT payload_json FROM project_defense_assessments WHERE project_id = ? ORDER BY assessed_at DESC`
      )
      .all(projectId) as { payload_json: string }[]
    return rows.map((r) => JSON.parse(r.payload_json) as DefenseAssessment)
  }

  // ── Portfolio Notes ───────────────────────────────────────────────────────

  public savePortfolioNotes(projectId: string, notes: string): void {
    this.db
      .prepare(
        `INSERT INTO project_portfolio_notes (project_id, notes, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(project_id) DO UPDATE SET
           notes = excluded.notes,
           updated_at = excluded.updated_at`
      )
      .run(projectId, notes, new Date().toISOString())
  }

  public getPortfolioNotes(projectId: string): string | null {
    const row = this.db
      .prepare(`SELECT notes FROM project_portfolio_notes WHERE project_id = ?`)
      .get(projectId) as { notes: string } | undefined
    return row ? row.notes : null
  }
}
