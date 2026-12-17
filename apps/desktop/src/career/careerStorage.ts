/**
 * Portolan Career — Profile-Scoped SQLite Persistence
 *
 * Additive tables inside the active profile's SQLite database.
 * Zero separate incompatible profiles or data stores.
 */

import type { DatabaseSync } from 'node:sqlite'
import type {
  CareerGoal,
  CareerRoadmap,
  InterviewSession,
  JobAlignment,
  ResumeClaim,
  ResumeVersion,
} from '@portolan/domain'

export interface SavedJobAlignmentRecord {
  readonly id: string
  readonly opportunityId?: string
  readonly roleTitle: string
  readonly companyName?: string
  readonly alignment: JobAlignment
  readonly createdAt: string
  readonly updatedAt: string
}

export interface SqlAttemptRecord {
  readonly id: string
  readonly exerciseId: string
  readonly studentSql: string
  readonly passed: boolean
  readonly rowCount: number
  readonly error?: string
  readonly attemptedAt: string
}

export const CAREER_SCHEMA_DDL = `
  CREATE TABLE IF NOT EXISTS career_goals (
    id TEXT PRIMARY KEY,
    target_role_id TEXT NOT NULL,
    status TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_career_goals_status ON career_goals(status, updated_at DESC);

  CREATE TABLE IF NOT EXISTS career_roadmaps (
    id TEXT PRIMARY KEY,
    goal_id TEXT NOT NULL,
    role_id TEXT NOT NULL,
    status TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    generated_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_career_roadmaps_status ON career_roadmaps(status, updated_at DESC);

  CREATE TABLE IF NOT EXISTS resume_claims (
    id TEXT PRIMARY KEY,
    section TEXT NOT NULL,
    provenance TEXT NOT NULL,
    verified_by_student INTEGER NOT NULL DEFAULT 0,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_resume_claims_section ON resume_claims(section, updated_at DESC);

  CREATE TABLE IF NOT EXISTS resume_versions (
    id TEXT PRIMARY KEY,
    version_number INTEGER NOT NULL,
    label TEXT NOT NULL,
    template_id TEXT NOT NULL,
    opportunity_id TEXT,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_resume_versions_num ON resume_versions(version_number DESC);

  CREATE TABLE IF NOT EXISTS job_alignments (
    id TEXT PRIMARY KEY,
    opportunity_id TEXT,
    role_title TEXT NOT NULL,
    company_name TEXT,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_job_alignments_updated ON job_alignments(updated_at DESC);

  CREATE TABLE IF NOT EXISTS interview_sessions (
    id TEXT PRIMARY KEY,
    role_id TEXT NOT NULL,
    mode TEXT NOT NULL,
    practice_mode TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    started_at TEXT NOT NULL,
    completed_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_interview_sessions_started ON interview_sessions(started_at DESC);

  CREATE TABLE IF NOT EXISTS sql_attempts (
    id TEXT PRIMARY KEY,
    exercise_id TEXT NOT NULL,
    passed INTEGER NOT NULL DEFAULT 0,
    payload_json TEXT NOT NULL,
    attempted_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_sql_attempts_exercise ON sql_attempts(exercise_id, attempted_at DESC);
`

export class SqliteCareerStorage {
  constructor(private readonly db: DatabaseSync) {
    this.db.exec(CAREER_SCHEMA_DDL)
  }

  // ── Career Goals ──────────────────────────────────────────────────────────

  public saveGoal(goal: CareerGoal): CareerGoal {
    this.db
      .prepare(
        `INSERT INTO career_goals (id, target_role_id, status, payload_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           target_role_id = excluded.target_role_id,
           status = excluded.status,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`
      )
      .run(
        goal.id,
        goal.targetRoleId,
        goal.status,
        JSON.stringify(goal),
        goal.createdAt,
        goal.updatedAt
      )
    return goal
  }

  public getGoal(goalId: string): CareerGoal | null {
    const row = this.db
      .prepare(`SELECT payload_json FROM career_goals WHERE id = ?`)
      .get(goalId) as { payload_json: string } | undefined
    return row ? (JSON.parse(row.payload_json) as CareerGoal) : null
  }

  public listGoals(): CareerGoal[] {
    const rows = this.db
      .prepare(`SELECT payload_json FROM career_goals ORDER BY updated_at DESC`)
      .all() as { payload_json: string }[]
    return rows.map((r) => JSON.parse(r.payload_json) as CareerGoal)
  }

  public deleteGoal(goalId: string): boolean {
    const res = this.db.prepare(`DELETE FROM career_goals WHERE id = ?`).run(goalId)
    return Number(res.changes) > 0
  }

  // ── Career Roadmaps ───────────────────────────────────────────────────────

  public saveRoadmap(roadmap: CareerRoadmap): CareerRoadmap {
    this.db
      .prepare(
        `INSERT INTO career_roadmaps (id, goal_id, role_id, status, payload_json, generated_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           goal_id = excluded.goal_id,
           role_id = excluded.role_id,
           status = excluded.status,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`
      )
      .run(
        roadmap.id,
        roadmap.goalId,
        roadmap.roleId,
        roadmap.status,
        JSON.stringify(roadmap),
        roadmap.generatedAt,
        roadmap.updatedAt
      )
    return roadmap
  }

  public getRoadmap(roadmapId: string): CareerRoadmap | null {
    const row = this.db
      .prepare(`SELECT payload_json FROM career_roadmaps WHERE id = ?`)
      .get(roadmapId) as { payload_json: string } | undefined
    return row ? (JSON.parse(row.payload_json) as CareerRoadmap) : null
  }

  public listRoadmaps(): CareerRoadmap[] {
    const rows = this.db
      .prepare(`SELECT payload_json FROM career_roadmaps ORDER BY updated_at DESC`)
      .all() as { payload_json: string }[]
    return rows.map((r) => JSON.parse(r.payload_json) as CareerRoadmap)
  }

  // ── Resume Claims ─────────────────────────────────────────────────────────

  public saveClaim(claim: ResumeClaim): ResumeClaim {
    this.db
      .prepare(
        `INSERT INTO resume_claims (id, section, provenance, verified_by_student, payload_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           section = excluded.section,
           provenance = excluded.provenance,
           verified_by_student = excluded.verified_by_student,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`
      )
      .run(
        claim.id,
        claim.section,
        claim.provenance,
        claim.verifiedByStudent ? 1 : 0,
        JSON.stringify(claim),
        claim.createdAt,
        claim.updatedAt
      )
    return claim
  }

  public getClaim(claimId: string): ResumeClaim | null {
    const row = this.db
      .prepare(`SELECT payload_json FROM resume_claims WHERE id = ?`)
      .get(claimId) as { payload_json: string } | undefined
    return row ? (JSON.parse(row.payload_json) as ResumeClaim) : null
  }

  public listClaims(): ResumeClaim[] {
    const rows = this.db
      .prepare(`SELECT payload_json FROM resume_claims ORDER BY updated_at DESC`)
      .all() as { payload_json: string }[]
    return rows.map((r) => JSON.parse(r.payload_json) as ResumeClaim)
  }

  public deleteClaim(claimId: string): boolean {
    const res = this.db.prepare(`DELETE FROM resume_claims WHERE id = ?`).run(claimId)
    return Number(res.changes) > 0
  }

  // ── Resume Versions ───────────────────────────────────────────────────────

  public saveResumeVersion(version: ResumeVersion): ResumeVersion {
    this.db
      .prepare(
        `INSERT INTO resume_versions (id, version_number, label, template_id, opportunity_id, payload_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           version_number = excluded.version_number,
           label = excluded.label,
           template_id = excluded.template_id,
           opportunity_id = excluded.opportunity_id,
           payload_json = excluded.payload_json`
      )
      .run(
        version.id,
        version.versionNumber,
        version.label,
        version.templateId,
        version.opportunityId ?? null,
        JSON.stringify(version),
        version.createdAt
      )
    return version
  }

  public getResumeVersion(versionId: string): ResumeVersion | null {
    const row = this.db
      .prepare(`SELECT payload_json FROM resume_versions WHERE id = ?`)
      .get(versionId) as { payload_json: string } | undefined
    return row ? (JSON.parse(row.payload_json) as ResumeVersion) : null
  }

  public listResumeVersions(): ResumeVersion[] {
    const rows = this.db
      .prepare(`SELECT payload_json FROM resume_versions ORDER BY version_number DESC, created_at DESC`)
      .all() as { payload_json: string }[]
    return rows.map((r) => JSON.parse(r.payload_json) as ResumeVersion)
  }

  public getNextResumeVersionNumber(): number {
    const row = this.db
      .prepare(`SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM resume_versions`)
      .get() as { max_ver: number } | undefined
    return Number(row?.max_ver ?? 0) + 1
  }

  // ── Job Alignments ────────────────────────────────────────────────────────

  public saveJobAlignment(record: SavedJobAlignmentRecord): SavedJobAlignmentRecord {
    this.db
      .prepare(
        `INSERT INTO job_alignments (id, opportunity_id, role_title, company_name, payload_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           opportunity_id = excluded.opportunity_id,
           role_title = excluded.role_title,
           company_name = excluded.company_name,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`
      )
      .run(
        record.id,
        record.opportunityId ?? null,
        record.roleTitle,
        record.companyName ?? null,
        JSON.stringify(record),
        record.createdAt,
        record.updatedAt
      )
    return record
  }

  public listJobAlignments(): SavedJobAlignmentRecord[] {
    const rows = this.db
      .prepare(`SELECT payload_json FROM job_alignments ORDER BY updated_at DESC`)
      .all() as { payload_json: string }[]
    return rows.map((r) => JSON.parse(r.payload_json) as SavedJobAlignmentRecord)
  }

  // ── Interview Sessions ────────────────────────────────────────────────────

  public saveInterviewSession(session: InterviewSession): InterviewSession {
    this.db
      .prepare(
        `INSERT INTO interview_sessions (id, role_id, mode, practice_mode, payload_json, started_at, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           role_id = excluded.role_id,
           mode = excluded.mode,
           practice_mode = excluded.practice_mode,
           payload_json = excluded.payload_json,
           completed_at = excluded.completed_at`
      )
      .run(
        session.id,
        session.roleId,
        session.mode,
        session.practiceMode,
        JSON.stringify(session),
        session.startedAt,
        session.completedAt ?? null
      )
    return session
  }

  public getInterviewSession(sessionId: string): InterviewSession | null {
    const row = this.db
      .prepare(`SELECT payload_json FROM interview_sessions WHERE id = ?`)
      .get(sessionId) as { payload_json: string } | undefined
    return row ? (JSON.parse(row.payload_json) as InterviewSession) : null
  }

  public listInterviewSessions(): InterviewSession[] {
    const rows = this.db
      .prepare(`SELECT payload_json FROM interview_sessions ORDER BY started_at DESC`)
      .all() as { payload_json: string }[]
    return rows.map((r) => JSON.parse(r.payload_json) as InterviewSession)
  }

  // ── SQL Practice Attempts ─────────────────────────────────────────────────

  public recordSqlAttempt(attempt: SqlAttemptRecord): SqlAttemptRecord {
    this.db
      .prepare(
        `INSERT INTO sql_attempts (id, exercise_id, passed, payload_json, attempted_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           passed = excluded.passed,
           payload_json = excluded.payload_json,
           attempted_at = excluded.attempted_at`
      )
      .run(
        attempt.id,
        attempt.exerciseId,
        attempt.passed ? 1 : 0,
        JSON.stringify(attempt),
        attempt.attemptedAt
      )
    return attempt
  }

  public listSqlAttempts(exerciseId?: string): SqlAttemptRecord[] {
    if (exerciseId) {
      const rows = this.db
        .prepare(`SELECT payload_json FROM sql_attempts WHERE exercise_id = ? ORDER BY attempted_at DESC`)
        .all(exerciseId) as { payload_json: string }[]
      return rows.map((r) => JSON.parse(r.payload_json) as SqlAttemptRecord)
    }
    const rows = this.db
      .prepare(`SELECT payload_json FROM sql_attempts ORDER BY attempted_at DESC`)
      .all() as { payload_json: string }[]
    return rows.map((r) => JSON.parse(r.payload_json) as SqlAttemptRecord)
  }
}
