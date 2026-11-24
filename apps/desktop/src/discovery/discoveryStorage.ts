/**
 * Portolan — Discovery Storage & Persistence Engine
 *
 * Persists:
 * - Discovered academic topics with grounded source occurrences
 * - Explainable connection suggestions with review status lifecycle
 * - Cross-course relationship derivation
 *
 * Preserves SQLite compatibility, idempotent migrations, zero cloud calls.
 */

import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import type {
  DiscoveredTopic,
  TopicOccurrence,
  TopicCategory,
  ConnectionSuggestion,
  CreateSuggestionInput,
  ListSuggestionsFilter,
  SuggestionStatus,
  CrossCourseConcept,
  RelationshipOrigin,
  ReviewState,
} from './types.js'

export const DISCOVERY_SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS discovered_topics (
  id TEXT PRIMARY KEY,
  topic_name TEXT NOT NULL,
  normalized_name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'GENERAL',
  occurrence_count INTEGER NOT NULL DEFAULT 1,
  occurrences_json TEXT NOT NULL DEFAULT '[]',
  first_discovered_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_discovered_topics_norm ON discovered_topics(normalized_name);
CREATE INDEX IF NOT EXISTS idx_discovered_topics_cat ON discovered_topics(category);

CREATE TABLE IF NOT EXISTS connection_suggestions (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  source_type TEXT NOT NULL,
  target_type TEXT NOT NULL,
  source_title TEXT NOT NULL,
  target_title TEXT NOT NULL,
  source_course_id TEXT,
  target_course_id TEXT,
  suggested_relationship TEXT NOT NULL,
  explanation TEXT NOT NULL,
  shared_topics_json TEXT NOT NULL DEFAULT '[]',
  evidence_json TEXT NOT NULL DEFAULT '[]',
  confidence_score REAL NOT NULL DEFAULT 0.5,
  tier TEXT NOT NULL DEFAULT 'SUGGESTED',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'DISMISSED', 'SUPERSEDED')),
  origin TEXT NOT NULL DEFAULT 'SYSTEM_DERIVED',
  review_state TEXT NOT NULL DEFAULT 'PENDING' CHECK (review_state IN ('PENDING', 'ACCEPTED', 'DISMISSED')),
  created_at TEXT NOT NULL,
  reviewed_at TEXT,
  UNIQUE(source_id, target_id, suggested_relationship)
);

CREATE INDEX IF NOT EXISTS idx_conn_sugg_status ON connection_suggestions(status);
CREATE INDEX IF NOT EXISTS idx_conn_sugg_rev_state ON connection_suggestions(review_state);
CREATE INDEX IF NOT EXISTS idx_conn_sugg_origin ON connection_suggestions(origin);
CREATE INDEX IF NOT EXISTS idx_conn_sugg_source ON connection_suggestions(source_id);
CREATE INDEX IF NOT EXISTS idx_conn_sugg_target ON connection_suggestions(target_id);
`

export class DiscoveryStorage {
  private readonly db: DatabaseSync

  public constructor(db: DatabaseSync) {
    this.db = db
    this.initializeSchema()
  }

  private initializeSchema(): void {
    this.db.exec(DISCOVERY_SCHEMA_DDL)

    // Defensively migrate connection_suggestions with origin and review_state columns
    try {
      this.db.exec(`ALTER TABLE connection_suggestions ADD COLUMN origin TEXT DEFAULT 'SYSTEM_DERIVED';`)
    } catch {}
    try {
      this.db.exec(`ALTER TABLE connection_suggestions ADD COLUMN review_state TEXT DEFAULT 'PENDING';`)
    } catch {}

    // Defensively migrate knowledge_links table with origin, review_state, tier & evidence columns
    try {
      this.db.exec(`ALTER TABLE knowledge_links ADD COLUMN origin TEXT DEFAULT 'USER_AUTHORED';`)
    } catch {}
    try {
      this.db.exec(`ALTER TABLE knowledge_links ADD COLUMN review_state TEXT DEFAULT 'ACCEPTED';`)
    } catch {}
    try {
      this.db.exec(`ALTER TABLE knowledge_links ADD COLUMN tier TEXT DEFAULT 'USER_AUTHORED';`)
    } catch {}
    try {
      this.db.exec(`ALTER TABLE knowledge_links ADD COLUMN evidence_json TEXT DEFAULT '[]';`)
    } catch {}
    try {
      this.db.exec(`ALTER TABLE knowledge_links ADD COLUMN explanation TEXT;`)
    } catch {}

    // Backfill review_state and origin for connection_suggestions
    try {
      this.db.exec(`
        UPDATE connection_suggestions
        SET review_state = status
        WHERE (review_state IS NULL OR review_state = '') AND status IN ('PENDING', 'ACCEPTED', 'DISMISSED');

        UPDATE connection_suggestions
        SET origin = CASE
          WHEN tier = 'SOURCE_BACKED' THEN 'SOURCE_BACKED'
          WHEN tier = 'USER_AUTHORED' OR tier = 'USER_CREATED' THEN 'USER_AUTHORED'
          ELSE 'SYSTEM_DERIVED'
        END
        WHERE origin IS NULL OR origin = '';
      `)
    } catch {}

    // Backfill knowledge_links: accepted system suggestions remain SYSTEM_DERIVED
    try {
      this.db.exec(`
        UPDATE knowledge_links
        SET origin = 'SYSTEM_DERIVED', review_state = 'ACCEPTED', tier = 'SYSTEM_DERIVED'
        WHERE (source_id, target_id) IN (
          SELECT source_id, target_id FROM connection_suggestions WHERE status = 'ACCEPTED' OR review_state = 'ACCEPTED'
        );

        UPDATE knowledge_links
        SET origin = 'SOURCE_BACKED', review_state = 'ACCEPTED'
        WHERE tier = 'SOURCE_BACKED';

        UPDATE knowledge_links
        SET origin = 'USER_AUTHORED', review_state = 'ACCEPTED'
        WHERE origin IS NULL OR origin = '' OR origin = 'USER_CREATED';
      `)
    } catch {}
  }

  // ─── Topic Persistence ────────────────────────────────────────────────────────

  public upsertTopic(topic: {
    topicName: string
    normalizedName: string
    category: TopicCategory
    occurrences: readonly TopicOccurrence[]
  }): DiscoveredTopic {
    const now = new Date().toISOString()
    const existing = this.getTopic(topic.normalizedName)

    if (existing) {
      // Merge occurrences deduplicating by sourceId and pageNumber
      const mergedOccurrences = [...existing.occurrences]
      for (const occ of topic.occurrences) {
        const isDuplicate = mergedOccurrences.some(
          (o) =>
            o.sourceId === occ.sourceId &&
            o.pageNumber === occ.pageNumber &&
            o.sourceKind === occ.sourceKind
        )
        if (!isDuplicate) {
          mergedOccurrences.push(occ)
        }
      }

      this.db
        .prepare(`
          UPDATE discovered_topics
          SET occurrence_count = ?,
              occurrences_json = ?,
              last_seen_at = ?,
              category = CASE WHEN category = 'GENERAL' THEN ? ELSE category END
          WHERE id = ?;
        `)
        .run(
          mergedOccurrences.length,
          JSON.stringify(mergedOccurrences),
          now,
          topic.category,
          existing.id
        )

      return {
        id: existing.id,
        topicName: existing.topicName,
        normalizedName: existing.normalizedName,
        category: existing.category === 'GENERAL' ? topic.category : existing.category,
        occurrenceCount: mergedOccurrences.length,
        occurrences: mergedOccurrences,
        firstDiscoveredAt: existing.firstDiscoveredAt,
        lastSeenAt: now,
      }
    }

    const id = `topic_${randomUUID().replace(/-/g, '').slice(0, 16)}`
    this.db
      .prepare(`
        INSERT INTO discovered_topics (
          id, topic_name, normalized_name, category, occurrence_count,
          occurrences_json, first_discovered_at, last_seen_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);
      `)
      .run(
        id,
        topic.topicName,
        topic.normalizedName,
        topic.category,
        topic.occurrences.length,
        JSON.stringify(topic.occurrences),
        now,
        now
      )

    return {
      id,
      topicName: topic.topicName,
      normalizedName: topic.normalizedName,
      category: topic.category,
      occurrenceCount: topic.occurrences.length,
      occurrences: topic.occurrences,
      firstDiscoveredAt: now,
      lastSeenAt: now,
    }
  }

  public getTopic(normalizedName: string): DiscoveredTopic | null {
    const row = this.db
      .prepare('SELECT * FROM discovered_topics WHERE normalized_name = ?;')
      .get(normalizedName) as any

    if (!row) return null
    return this.mapTopicRow(row)
  }

  public listTopics(filter?: { category?: TopicCategory; limit?: number }): DiscoveredTopic[] {
    const limit = filter?.limit ?? 100
    let sql = 'SELECT * FROM discovered_topics'
    const params: any[] = []

    if (filter?.category) {
      sql += ' WHERE category = ?'
      params.push(filter.category)
    }

    sql += ' ORDER BY occurrence_count DESC, last_seen_at DESC LIMIT ?;'
    params.push(limit)

    const rows = this.db.prepare(sql).all(...params) as any[]
    return rows.map((r) => this.mapTopicRow(r))
  }

  // ─── Connection Suggestion Persistence ────────────────────────────────────────

  public saveSuggestion(input: CreateSuggestionInput): ConnectionSuggestion {
    const now = new Date().toISOString()
    const id = `sugg_${randomUUID().replace(/-/g, '').slice(0, 16)}`
    const confidence = input.confidenceScore ?? 0.75
    const origin: RelationshipOrigin =
      input.origin || (input.tier === 'SOURCE_BACKED' ? 'SOURCE_BACKED' : 'SYSTEM_DERIVED')
    const reviewState: ReviewState =
      input.reviewState ||
      (input.status === 'ACCEPTED' ? 'ACCEPTED' : input.status === 'DISMISSED' ? 'DISMISSED' : 'PENDING')
    const tier = input.tier ?? origin
    const sharedTopicsJson = JSON.stringify(input.sharedTopics || [])
    const evidenceJson = JSON.stringify(input.evidence || [])

    // Check if dismissed previously
    const existing = this.db
      .prepare(`
        SELECT id, status, review_state, origin FROM connection_suggestions
        WHERE source_id = ? AND target_id = ? AND suggested_relationship = ?;
      `)
      .get(input.sourceId, input.targetId, input.suggestedRelationship) as any

    if (existing) {
      const existingState = existing.review_state || existing.status
      // If already reviewed, preserve review status
      if (existingState === 'DISMISSED' || existingState === 'ACCEPTED') {
        return this.getSuggestion(existing.id)!
      }

      // Update pending record
      this.db
        .prepare(`
          UPDATE connection_suggestions
          SET explanation = ?,
              shared_topics_json = ?,
              evidence_json = ?,
              confidence_score = ?,
              origin = ?
          WHERE id = ?;
        `)
        .run(input.explanation, sharedTopicsJson, evidenceJson, confidence, origin, existing.id)

      return this.getSuggestion(existing.id)!
    }

    this.db
      .prepare(`
        INSERT INTO connection_suggestions (
          id, source_id, target_id, source_type, target_type,
          source_title, target_title, source_course_id, target_course_id,
          suggested_relationship, explanation, shared_topics_json,
          evidence_json, confidence_score, tier, status, origin, review_state, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
      `)
      .run(
        id,
        input.sourceId,
        input.targetId,
        input.sourceType,
        input.targetType,
        input.sourceTitle,
        input.targetTitle,
        input.sourceCourseId || null,
        input.targetCourseId || null,
        input.suggestedRelationship,
        input.explanation,
        sharedTopicsJson,
        evidenceJson,
        confidence,
        tier,
        reviewState,
        origin,
        reviewState,
        now
      )

    return {
      id,
      sourceId: input.sourceId,
      targetId: input.targetId,
      sourceType: input.sourceType,
      targetType: input.targetType,
      sourceTitle: input.sourceTitle,
      targetTitle: input.targetTitle,
      sourceCourseId: input.sourceCourseId || null,
      targetCourseId: input.targetCourseId || null,
      suggestedRelationship: input.suggestedRelationship,
      explanation: input.explanation,
      sharedTopics: input.sharedTopics || [],
      evidence: input.evidence || [],
      confidenceScore: confidence,
      origin,
      reviewState,
      tier,
      status: reviewState,
      createdAt: now,
      reviewedAt: null,
    }
  }

  public getSuggestion(id: string): ConnectionSuggestion | null {
    const row = this.db
      .prepare('SELECT * FROM connection_suggestions WHERE id = ?;')
      .get(id) as any

    if (!row) return null
    return this.mapSuggestionRow(row)
  }

  public listSuggestions(filter?: ListSuggestionsFilter): ConnectionSuggestion[] {
    const conditions: string[] = []
    const params: any[] = []

    const targetReviewState = filter?.reviewState || (filter?.status as ReviewState)
    if (targetReviewState) {
      conditions.push('(review_state = ? OR status = ?)')
      params.push(targetReviewState, targetReviewState)
    }

    if (filter?.origin) {
      conditions.push('origin = ?')
      params.push(filter.origin)
    }

    if (filter?.courseId) {
      conditions.push('(source_course_id = ? OR target_course_id = ?)')
      params.push(filter.courseId, filter.courseId)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
    const limit = filter?.limit ?? 50
    params.push(limit)

    const sql = `
      SELECT * FROM connection_suggestions
      ${whereClause}
      ORDER BY confidence_score DESC, created_at DESC
      LIMIT ?;
    `
    const rows = this.db.prepare(sql).all(...params) as any[]
    return rows.map((r) => this.mapSuggestionRow(r))
  }

  public acceptSuggestion(id: string, customRelationship?: string): {
    success: boolean
    linkId?: string
    error?: string
  } {
    const sugg = this.getSuggestion(id)
    if (!sugg) {
      return { success: false, error: `Suggestion not found: ${id}` }
    }

    const now = new Date().toISOString()
    const rel = customRelationship || sugg.suggestedRelationship
    const linkId = `link_${randomUUID().replace(/-/g, '').slice(0, 16)}`
    // CRITICAL: True origin is preserved (SYSTEM_DERIVED or SOURCE_BACKED); it is NOT user authored
    const trueOrigin = sugg.origin || 'SYSTEM_DERIVED'

    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      // 1. Mark suggestion as ACCEPTED
      this.db
        .prepare(`
          UPDATE connection_suggestions
          SET status = 'ACCEPTED',
              review_state = 'ACCEPTED',
              reviewed_at = ?
          WHERE id = ?;
        `)
        .run(now, id)

      // 2. Insert into permanent knowledge_links preserving true origin (SYSTEM_DERIVED) and review_state = ACCEPTED
      this.db
        .prepare(`
          INSERT INTO knowledge_links (
            link_id, source_id, target_id, relationship, created_at,
            origin, review_state, tier, evidence_json, explanation
          ) VALUES (?, ?, ?, ?, ?, ?, 'ACCEPTED', ?, ?, ?)
          ON CONFLICT(source_id, target_id) DO UPDATE SET
            relationship = excluded.relationship,
            origin = excluded.origin,
            review_state = 'ACCEPTED',
            tier = excluded.tier,
            evidence_json = excluded.evidence_json,
            explanation = excluded.explanation;
        `)
        .run(
          linkId,
          sugg.sourceId,
          sugg.targetId,
          rel,
          now,
          trueOrigin,
          trueOrigin,
          JSON.stringify(sugg.evidence),
          sugg.explanation
        )

      this.db.exec('COMMIT;')
      return { success: true, linkId }
    } catch (err) {
      this.db.exec('ROLLBACK;')
      return { success: false, error: (err as Error).message }
    }
  }

  public dismissSuggestion(id: string): { success: boolean; error?: string } {
    const sugg = this.getSuggestion(id)
    if (!sugg) {
      return { success: false, error: `Suggestion not found: ${id}` }
    }

    const now = new Date().toISOString()
    this.db
      .prepare(`
        UPDATE connection_suggestions
        SET status = 'DISMISSED',
            review_state = 'DISMISSED',
            reviewed_at = ?
        WHERE id = ?;
      `)
      .run(now, id)

    return { success: true }
  }

  public isSuggestionDismissed(sourceId: string, targetId: string, relationship?: string): boolean {
    let sql = `
      SELECT id FROM connection_suggestions
      WHERE source_id = ? AND target_id = ? AND (status = 'DISMISSED' OR review_state = 'DISMISSED')
    `
    const params = [sourceId, targetId]
    if (relationship) {
      sql += ' AND suggested_relationship = ?'
      params.push(relationship)
    }

    const row = this.db.prepare(sql).get(...params)
    return Boolean(row)
  }

  // ─── Cross-Course Discovery ───────────────────────────────────────────────────

  public getCrossCourseConcepts(): CrossCourseConcept[] {
    const allTopics = this.listTopics({ limit: 500 })
    const crossCourse: CrossCourseConcept[] = []

    for (const t of allTopics) {
      const courseIdSet = new Set<string>()
      const courseCodeSet = new Set<string>()
      let docCount = 0
      let noteCount = 0

      for (const occ of t.occurrences) {
        if (occ.courseId) {
          courseIdSet.add(occ.courseId)
        }
        if (occ.sourceKind === 'DOCUMENT') docCount++
        if (occ.sourceKind === 'NOTE') noteCount++
      }

      // Qualifies as a cross-course concept if it spans 2 or more distinct courses
      if (courseIdSet.size >= 2) {
        // Check if an explicit connection exists in knowledge_links
        const explicitLinkRow = this.db
          .prepare(`
            SELECT link_id FROM knowledge_links
            WHERE (source_id IN (${Array.from(courseIdSet).map(() => '?').join(',')}))
              AND (target_id IN (${Array.from(courseIdSet).map(() => '?').join(',')}))
            LIMIT 1;
          `)
          .get(...Array.from(courseIdSet), ...Array.from(courseIdSet))

        crossCourse.push({
          topicName: t.topicName,
          normalizedName: t.normalizedName,
          category: t.category,
          courseIds: Array.from(courseIdSet),
          courseCodes: Array.from(courseCodeSet),
          occurrences: t.occurrences,
          isExplicitLink: Boolean(explicitLinkRow),
          sharedDocumentCount: docCount,
          sharedNoteCount: noteCount,
        })
      }
    }

    return crossCourse.sort((a, b) => b.courseIds.length - a.courseIds.length)
  }

  // ─── Row Mappers ─────────────────────────────────────────────────────────────

  private mapTopicRow(r: any): DiscoveredTopic {
    let occurrences: TopicOccurrence[] = []
    try {
      occurrences = JSON.parse(r.occurrences_json || '[]')
    } catch {}

    return {
      id: String(r.id),
      topicName: String(r.topic_name),
      normalizedName: String(r.normalized_name),
      category: r.category as TopicCategory,
      occurrenceCount: Number(r.occurrence_count) || occurrences.length,
      occurrences,
      firstDiscoveredAt: String(r.first_discovered_at),
      lastSeenAt: String(r.last_seen_at),
    }
  }

  private mapSuggestionRow(r: any): ConnectionSuggestion {
    let sharedTopics: string[] = []
    let evidence: any[] = []
    try {
      sharedTopics = JSON.parse(r.shared_topics_json || '[]')
    } catch {}
    try {
      evidence = JSON.parse(r.evidence_json || '[]')
    } catch {}

    const origin: RelationshipOrigin =
      r.origin ||
      (r.tier === 'SOURCE_BACKED'
        ? 'SOURCE_BACKED'
        : r.tier === 'USER_AUTHORED' || r.tier === 'USER_CREATED'
        ? 'USER_AUTHORED'
        : 'SYSTEM_DERIVED')
    const reviewState: ReviewState =
      (r.review_state as ReviewState) ||
      (r.status === 'ACCEPTED' ? 'ACCEPTED' : r.status === 'DISMISSED' ? 'DISMISSED' : 'PENDING')

    return {
      id: String(r.id),
      sourceId: String(r.source_id),
      targetId: String(r.target_id),
      sourceType: r.source_type,
      targetType: r.target_type,
      sourceTitle: String(r.source_title),
      targetTitle: String(r.target_title),
      sourceCourseId: r.source_course_id ? String(r.source_course_id) : null,
      targetCourseId: r.target_course_id ? String(r.target_course_id) : null,
      suggestedRelationship: String(r.suggested_relationship),
      explanation: String(r.explanation),
      sharedTopics,
      evidence,
      confidenceScore: Number(r.confidence_score) || 0.5,
      origin,
      reviewState,
      tier: origin,
      status: reviewState,
      createdAt: String(r.created_at),
      reviewedAt: r.reviewed_at ? String(r.reviewed_at) : null,
    }
  }
}
