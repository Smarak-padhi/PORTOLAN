/**
 * Portolan — Recent Learning Activity & Resume Workflow Service
 *
 * Implements Phase 5: Restrained, non-hallucinatory resume tracking:
 * - Recently opened documents (preserving last-read page).
 * - Recently edited or visited personal study notes.
 * - Recently visited courses.
 * - Recently visited knowledge-map places.
 * - Incomplete assignment milestones from verified plan records.
 *
 * 100% truthful, non-destructive, persistent in SQLite.
 */

import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'

export type ActivityType = 'DOCUMENT' | 'NOTE' | 'COURSE' | 'MAP_PLACE' | 'ASSIGNMENT' | 'SESSION'

export interface RecentActivityItem {
  readonly id: string
  readonly activityType: ActivityType
  readonly entityId: string
  readonly title: string
  readonly subtitle?: string | null
  readonly courseId?: string | null
  readonly pageNumber?: number | null
  readonly metadataJson?: string
  readonly timestamp: string
}

export interface RecordActivityInput {
  readonly activityType: ActivityType
  readonly entityId: string
  readonly title: string
  readonly subtitle?: string
  readonly courseId?: string
  readonly pageNumber?: number
  readonly metadata?: Record<string, unknown>
}

export interface IncompleteMilestoneSummary {
  readonly planId: string
  readonly assignmentTitle: string
  readonly milestoneId: string
  readonly milestoneTitle: string
  readonly targetDate?: string
  readonly documentId: string
  readonly courseId?: string
}

export interface ResumeLearningContext {
  readonly hasResumeState: boolean
  readonly lastSession?: {
    readonly sessionId: string
    readonly title: string
    readonly courseId?: string
    readonly mode?: string
  } | null
  readonly lastDocument?: {
    readonly documentId: string
    readonly title: string
    readonly pageNumber: number
    readonly courseId?: string
  } | null
  readonly lastCourse?: {
    readonly courseId: string
    readonly title: string
    readonly code?: string
  } | null
  readonly lastNote?: {
    readonly noteId: string
    readonly title: string
    readonly subject?: string
  } | null
  readonly lastMapPlace?: {
    readonly placeId: string
    readonly title: string
  } | null
  readonly incompleteMilestones: readonly IncompleteMilestoneSummary[]
  readonly recentActivities: readonly RecentActivityItem[]
}

export const RECENT_ACTIVITY_SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS recent_learning_activity (
  id TEXT PRIMARY KEY,
  activity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT,
  course_id TEXT,
  page_number INTEGER,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  timestamp TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_recent_activity_time ON recent_learning_activity(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_recent_activity_type ON recent_learning_activity(activity_type);
CREATE INDEX IF NOT EXISTS idx_recent_activity_entity ON recent_learning_activity(entity_id);
`

export class RecentActivityService {
  private readonly db: DatabaseSync

  public constructor(db: DatabaseSync) {
    this.db = db
    this.initializeSchema()
  }

  private initializeSchema(): void {
    this.db.exec(RECENT_ACTIVITY_SCHEMA_DDL)
  }

  /**
   * Records or updates a learning activity record.
   */
  public recordActivity(input: RecordActivityInput): RecentActivityItem {
    const now = new Date().toISOString()
    const metadataJson = JSON.stringify(input.metadata || {})

    // Check if an entry for this exact entity already exists
    const existing = this.db
      .prepare('SELECT id FROM recent_learning_activity WHERE entity_id = ? AND activity_type = ?;')
      .get(input.entityId, input.activityType) as { id?: string } | undefined

    if (existing?.id) {
      this.db
        .prepare(`
          UPDATE recent_learning_activity
          SET title = ?, subtitle = ?, course_id = ?, page_number = ?, metadata_json = ?, timestamp = ?
          WHERE id = ?;
        `)
        .run(
          input.title,
          input.subtitle || null,
          input.courseId || null,
          input.pageNumber || null,
          metadataJson,
          now,
          existing.id
        )

      return {
        id: existing.id,
        activityType: input.activityType,
        entityId: input.entityId,
        title: input.title,
        subtitle: input.subtitle || null,
        courseId: input.courseId || null,
        pageNumber: input.pageNumber || null,
        metadataJson,
        timestamp: now,
      }
    }

    const id = `act_${randomUUID().replace(/-/g, '').slice(0, 16)}`
    this.db
      .prepare(`
        INSERT INTO recent_learning_activity (id, activity_type, entity_id, title, subtitle, course_id, page_number, metadata_json, timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);
      `)
      .run(
        id,
        input.activityType,
        input.entityId,
        input.title,
        input.subtitle || null,
        input.courseId || null,
        input.pageNumber || null,
        metadataJson,
        now
      )

    return {
      id,
      activityType: input.activityType,
      entityId: input.entityId,
      title: input.title,
      subtitle: input.subtitle || null,
      courseId: input.courseId || null,
      pageNumber: input.pageNumber || null,
      metadataJson,
      timestamp: now,
    }
  }

  /**
   * Lists the most recent learning activities in reverse chronological order.
   */
  public listRecent(limit = 10): readonly RecentActivityItem[] {
    const rows = this.db
      .prepare('SELECT * FROM recent_learning_activity ORDER BY timestamp DESC LIMIT ?;')
      .all(limit) as any[]

    return rows.map((r) => ({
      id: String(r.id),
      activityType: r.activity_type as ActivityType,
      entityId: String(r.entity_id),
      title: String(r.title),
      subtitle: r.subtitle ? String(r.subtitle) : null,
      courseId: r.course_id ? String(r.course_id) : null,
      pageNumber: r.page_number !== null ? Number(r.page_number) : null,
      metadataJson: String(r.metadata_json || '{}'),
      timestamp: String(r.timestamp),
    }))
  }

  public listRecentActivity(limit = 10): readonly RecentActivityItem[] {
    return this.listRecent(limit)
  }

  /**
   * Assembles the holistic resume learning context from persistent SQLite records.
   */
  public getResumeContext(): ResumeLearningContext {
    const recent = this.listRecent(20)

    // Last document
    const lastDocItem = recent.find((r) => r.activityType === 'DOCUMENT')
    const lastDocument = lastDocItem
      ? {
          documentId: lastDocItem.entityId,
          title: lastDocItem.title,
          pageNumber: lastDocItem.pageNumber || 1,
          courseId: lastDocItem.courseId || undefined,
        }
      : null

    // Last course
    const lastCourseItem = recent.find((r) => r.activityType === 'COURSE')
    const lastCourse = lastCourseItem
      ? {
          courseId: lastCourseItem.entityId,
          title: lastCourseItem.title,
          code: lastCourseItem.subtitle || undefined,
        }
      : null

    // Last note
    const lastNoteItem = recent.find((r) => r.activityType === 'NOTE')
    const lastNote = lastNoteItem
      ? {
          noteId: lastNoteItem.entityId,
          title: lastNoteItem.title,
          subject: lastNoteItem.subtitle || undefined,
        }
      : null

    // Last map place
    const lastMapItem = recent.find((r) => r.activityType === 'MAP_PLACE')
    const lastMapPlace = lastMapItem
      ? {
          placeId: lastMapItem.entityId,
          title: lastMapItem.title,
        }
      : null

    // Last session
    const lastSessionItem = recent.find((r) => r.activityType === 'SESSION')
    const lastSession = lastSessionItem
      ? {
          sessionId: lastSessionItem.entityId,
          title: lastSessionItem.title,
          courseId: lastSessionItem.courseId || undefined,
          mode: lastSessionItem.subtitle || undefined,
        }
      : null

    // Incomplete assignment milestones from real student_assignment_plans
    const incompleteMilestones: IncompleteMilestoneSummary[] = []
    try {
      const planRows = this.db
        .prepare('SELECT id, document_id, course_id, title, plan_json FROM student_assignment_plans LIMIT 10;')
        .all() as any[]

      for (const row of planRows) {
        let plan: any = null
        try {
          plan = JSON.parse(row.plan_json)
        } catch {}

        if (Array.isArray(plan?.milestones)) {
          for (const m of plan.milestones) {
            // Milestone is incomplete if completed is not true
            if (!m.completed && m.status !== 'completed') {
              incompleteMilestones.push({
                planId: String(row.id),
                assignmentTitle: String(row.title),
                milestoneId: String(m.id || Math.random().toString(36).slice(2, 8)),
                milestoneTitle: String(m.title),
                targetDate: m.targetDate ? String(m.targetDate) : undefined,
                documentId: String(row.document_id),
                courseId: row.course_id ? String(row.course_id) : undefined,
              })
            }
          }
        }
      }
    } catch {}

    const hasResumeState = Boolean(
      lastSession || lastDocument || lastCourse || lastNote || lastMapPlace || incompleteMilestones.length > 0
    )

    return {
      hasResumeState,
      lastSession,
      lastDocument,
      lastCourse,
      lastNote,
      lastMapPlace,
      incompleteMilestones: incompleteMilestones.slice(0, 5),
      recentActivities: recent.slice(0, 10),
    }
  }
}
