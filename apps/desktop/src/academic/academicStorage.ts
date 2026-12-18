import type { DatabaseSync } from 'node:sqlite'
import type {
  DiscoveredResourceItem,
  PyqPaper,
  PyqQuestion,
  UniversitySyllabus,
} from '@portolan/domain'

export interface ExamRescueConfigRecord {
  readonly enabled: boolean
  readonly paused: boolean
  readonly exams: readonly {
    readonly id: string
    readonly courseTitle: string
    readonly examDateIso: string
    readonly dailyBudgetMinutes: number
    readonly prerequisites?: readonly string[]
    readonly priorityWeight?: number
  }[]
  readonly updatedAt: string
}

export interface GoogleDriveConnectionState {
  readonly connected: boolean
  readonly scope: string
  readonly accountHint?: string
  readonly connectedAt?: string
  readonly revokedAt?: string
  readonly liveAuthorized: boolean
}

function normalizeLocationKey(location: string): string {
  return location.trim().replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
}

export class SqliteAcademicIntelligenceStorage {
  constructor(private readonly db: DatabaseSync) {
    this.ensureSchema()
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS academic_syllabi (
        id TEXT PRIMARY KEY,
        course_code TEXT NOT NULL,
        course_title TEXT NOT NULL,
        university TEXT,
        programme TEXT,
        semester TEXT,
        payload_json TEXT NOT NULL,
        parsed_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS academic_resources (
        id TEXT PRIMARY KEY,
        duplicate_key TEXT NOT NULL,
        source_kind TEXT NOT NULL,
        title TEXT NOT NULL,
        location TEXT NOT NULL,
        course_id TEXT,
        access_permission TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        discovered_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_academic_resources_dup
        ON academic_resources(duplicate_key);

      CREATE TABLE IF NOT EXISTS academic_google_drive_auth (
        id TEXT PRIMARY KEY,
        connected INTEGER NOT NULL,
        scope TEXT NOT NULL,
        account_hint TEXT,
        connected_at TEXT,
        revoked_at TEXT,
        live_authorized INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS academic_pyq_papers (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        course_code TEXT NOT NULL,
        exam_year TEXT,
        semester TEXT,
        source_ref TEXT NOT NULL,
        imported_at TEXT NOT NULL,
        payload_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS academic_exam_rescue (
        id TEXT PRIMARY KEY,
        enabled INTEGER NOT NULL,
        paused INTEGER NOT NULL,
        exams_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `)
  }

  saveSyllabus(syllabus: UniversitySyllabus): UniversitySyllabus {
    const existing = this.getSyllabus(syllabus.id)
    const now = new Date().toISOString()
    const record: UniversitySyllabus = {
      ...syllabus,
      parsedAt: existing?.parsedAt ?? syllabus.parsedAt ?? now,
    }
    this.db
      .prepare(
        `INSERT INTO academic_syllabi
          (id, course_code, course_title, university, programme, semester, payload_json, parsed_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           course_code = excluded.course_code,
           course_title = excluded.course_title,
           university = excluded.university,
           programme = excluded.programme,
           semester = excluded.semester,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`
      )
      .run(
        record.id,
        record.courseCode ?? '',
        record.courseTitle,
        record.university ?? null,
        record.programme ?? null,
        record.semester ?? null,
        JSON.stringify(record),
        record.parsedAt,
        now
      )
    return record
  }

  getSyllabus(id: string): UniversitySyllabus | null {
    const row = this.db
      .prepare('SELECT payload_json FROM academic_syllabi WHERE id = ?')
      .get(id) as { payload_json: string } | undefined
    return row ? (JSON.parse(row.payload_json) as UniversitySyllabus) : null
  }

  listSyllabi(): UniversitySyllabus[] {
    const rows = this.db
      .prepare('SELECT payload_json FROM academic_syllabi ORDER BY updated_at DESC')
      .all() as Array<{ payload_json: string }>
    return rows.map((r) => JSON.parse(r.payload_json) as UniversitySyllabus)
  }

  deleteSyllabus(id: string): boolean {
    const res = this.db.prepare('DELETE FROM academic_syllabi WHERE id = ?').run(id)
    return Number(res.changes) > 0
  }

  saveResource(item: DiscoveredResourceItem): DiscoveredResourceItem {
    const now = new Date().toISOString()
    const dupKey = item.contentHash
      ? `hash:${item.contentHash.trim().toLowerCase()}`
      : `loc:${normalizeLocationKey(item.location)}`

    const existing = this.db
      .prepare('SELECT id FROM academic_resources WHERE duplicate_key = ?')
      .get(dupKey) as { id: string } | undefined

    const stored: DiscoveredResourceItem = {
      ...item,
      id: existing?.id ?? item.id,
    }

    this.db
      .prepare(
        `INSERT INTO academic_resources
          (id, duplicate_key, source_kind, title, location, course_id, access_permission, payload_json, discovered_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           source_kind = excluded.source_kind,
           title = excluded.title,
           location = excluded.location,
           course_id = excluded.course_id,
           access_permission = excluded.access_permission,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`
      )
      .run(
        stored.id,
        dupKey,
        stored.sourceKind,
        stored.title,
        stored.location,
        stored.courseId ?? null,
        stored.accessPermission,
        JSON.stringify(stored),
        stored.discoveredAt,
        now
      )
    return stored
  }

  listResources(): DiscoveredResourceItem[] {
    const rows = this.db
      .prepare('SELECT payload_json FROM academic_resources ORDER BY updated_at DESC')
      .all() as Array<{ payload_json: string }>
    return rows.map((r) => JSON.parse(r.payload_json) as DiscoveredResourceItem)
  }

  deleteResource(id: string): boolean {
    const res = this.db.prepare('DELETE FROM academic_resources WHERE id = ?').run(id)
    return Number(res.changes) > 0
  }

  getGoogleDriveStatus(): GoogleDriveConnectionState {
    const row = this.db
      .prepare('SELECT * FROM academic_google_drive_auth WHERE id = ?')
      .get('default') as Record<string, unknown> | undefined
    if (!row) {
      return {
        connected: false,
        scope: 'https://www.googleapis.com/auth/drive.readonly',
        liveAuthorized: false,
      }
    }
    return {
      connected: Number(row.connected) === 1,
      scope: String(row.scope),
      accountHint: row.account_hint ? String(row.account_hint) : undefined,
      connectedAt: row.connected_at ? String(row.connected_at) : undefined,
      revokedAt: row.revoked_at ? String(row.revoked_at) : undefined,
      liveAuthorized: Number(row.live_authorized) === 1,
    }
  }

  saveGoogleDriveStatus(state: GoogleDriveConnectionState): GoogleDriveConnectionState {
    this.db
      .prepare(
        `INSERT INTO academic_google_drive_auth
          (id, connected, scope, account_hint, connected_at, revoked_at, live_authorized)
         VALUES ('default', ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           connected = excluded.connected,
           scope = excluded.scope,
           account_hint = excluded.account_hint,
           connected_at = excluded.connected_at,
           revoked_at = excluded.revoked_at,
           live_authorized = excluded.live_authorized`
      )
      .run(
        state.connected ? 1 : 0,
        state.scope,
        state.accountHint ?? null,
        state.connectedAt ?? null,
        state.revokedAt ?? null,
        state.liveAuthorized ? 1 : 0
      )
    return state
  }

  revokeGoogleDrive(): GoogleDriveConnectionState {
    const now = new Date().toISOString()
    return this.saveGoogleDriveStatus({
      connected: false,
      scope: 'https://www.googleapis.com/auth/drive.readonly',
      revokedAt: now,
      liveAuthorized: false,
    })
  }

  savePyqPaper(paper: PyqPaper): PyqPaper {
    this.db
      .prepare(
        `INSERT INTO academic_pyq_papers
          (id, title, course_code, exam_year, semester, source_ref, imported_at, payload_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           course_code = excluded.course_code,
           exam_year = excluded.exam_year,
           semester = excluded.semester,
           source_ref = excluded.source_ref,
           payload_json = excluded.payload_json`
      )
      .run(
        paper.id,
        paper.title,
        paper.courseCode,
        paper.examYear ?? null,
        paper.semester ?? null,
        paper.sourceRef,
        paper.importedAt,
        JSON.stringify(paper)
      )
    return paper
  }

  listPyqPapers(): PyqPaper[] {
    const rows = this.db
      .prepare('SELECT payload_json FROM academic_pyq_papers ORDER BY imported_at DESC')
      .all() as Array<{ payload_json: string }>
    return rows.map((r) => JSON.parse(r.payload_json) as PyqPaper)
  }

  correctPyqQuestion(
    paperId: string,
    questionId: string,
    patch: { readonly text?: string; readonly marks?: number | null; readonly unitNumber?: number | null; readonly unitTitle?: string }
  ): PyqPaper | null {
    const row = this.db
      .prepare('SELECT payload_json FROM academic_pyq_papers WHERE id = ?')
      .get(paperId) as { payload_json: string } | undefined
    if (!row) return null
    const paper = JSON.parse(row.payload_json) as PyqPaper
    const updatedQuestions: PyqQuestion[] = paper.questions.map((q) => {
      if (q.id !== questionId) return q
      return {
        ...q,
        ...(patch.text !== undefined ? { text: patch.text } : {}),
        ...(patch.marks !== undefined ? { marks: patch.marks } : {}),
        ...(patch.unitNumber !== undefined ? { unitNumber: patch.unitNumber } : {}),
        ...(patch.unitTitle !== undefined ? { unitTitle: patch.unitTitle } : {}),
        userCorrected: true,
      }
    })
    const updated: PyqPaper = { ...paper, questions: updatedQuestions }
    return this.savePyqPaper(updated)
  }

  deletePyqPaper(id: string): boolean {
    const res = this.db.prepare('DELETE FROM academic_pyq_papers WHERE id = ?').run(id)
    return Number(res.changes) > 0
  }

  getExamRescueConfig(): ExamRescueConfigRecord {
    const row = this.db
      .prepare('SELECT * FROM academic_exam_rescue WHERE id = ?')
      .get('default') as Record<string, unknown> | undefined
    if (!row) {
      return {
        enabled: false,
        paused: false,
        exams: [],
        updatedAt: new Date().toISOString(),
      }
    }
    return {
      enabled: Number(row.enabled) === 1,
      paused: Number(row.paused) === 1,
      exams: JSON.parse(String(row.exams_json || '[]')),
      updatedAt: String(row.updated_at),
    }
  }

  saveExamRescueConfig(input: {
    readonly enabled: boolean
    readonly paused?: boolean
    readonly exams: ExamRescueConfigRecord['exams']
  }): ExamRescueConfigRecord {
    const now = new Date().toISOString()
    const record: ExamRescueConfigRecord = {
      enabled: Boolean(input.enabled),
      paused: Boolean(input.paused),
      exams: input.exams,
      updatedAt: now,
    }
    this.db
      .prepare(
        `INSERT INTO academic_exam_rescue (id, enabled, paused, exams_json, updated_at)
         VALUES ('default', ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           enabled = excluded.enabled,
           paused = excluded.paused,
           exams_json = excluded.exams_json,
           updated_at = excluded.updated_at`
      )
      .run(record.enabled ? 1 : 0, record.paused ? 1 : 0, JSON.stringify(record.exams), now)
    return record
  }
}
