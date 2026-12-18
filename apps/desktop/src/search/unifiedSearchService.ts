/**
 * Portolan — Unified Offline Search Service
 *
 * Implements Phase 4: Single unified offline search across:
 * - Courses (codes, titles, departments)
 * - Documents (titles, paths, metadata)
 * - Personal Study Notes (titles, content, subjects, tags)
 * - Assignment Milestones (titles, descriptions, criteria)
 * - Extracted Chunks & Citations (FTS5 full text)
 *
 * 100% local, zero cloud dependencies, zero vector embeddings.
 */

import type { DatabaseSync } from 'node:sqlite'
import { DSA_PROBLEMS, ROLE_CATALOGUE, reciprocalRankFusion } from '@portolan/domain'
import { sanitizeFts5Query } from '../ingestion/ingestionStorage.js'
import { VectorSearchService, type EmbeddingProvider } from './vectorSearchService.js'

export type UnifiedResultType =
  | 'course'
  | 'document'
  | 'note'
  | 'milestone'
  | 'citation'
  | 'project'
  | 'dsa'
  | 'opportunity'
  | 'career'
  | 'memory'

export interface UnifiedSearchItem {
  readonly id: string
  readonly type: UnifiedResultType
  readonly title: string
  readonly subtitle?: string
  readonly snippet?: string
  readonly entityRef?: string
  readonly sensitivity?: 'PUBLIC_SAFE' | 'LOCAL_ONLY' | 'SENSITIVE'
  readonly courseId?: string
  readonly courseCode?: string
  readonly documentId?: string
  readonly pageNumber?: number
  readonly sourcePath?: string
  readonly tags?: readonly string[]
  readonly score: number
}

export type SearchCategoryFilter =
  | 'ALL'
  | 'COURSES'
  | 'DOCUMENTS'
  | 'NOTES'
  | 'MILESTONES'
  | 'CITATIONS'
  | 'PROJECTS'
  | 'DSA'
  | 'OPPORTUNITIES'
  | 'CAREER'
  | 'MEMORIES'

export interface UnifiedSearchQuery {
  readonly query: string
  readonly category?: SearchCategoryFilter
  readonly limit?: number
  readonly limitPerCategory?: number
}

export interface UnifiedSearchResult {
  readonly query: string
  readonly items: readonly UnifiedSearchItem[]
  readonly breakdown: Record<UnifiedResultType, number>
  readonly totalMatches: number
  readonly executionTimeMs: number
}

export class UnifiedSearchService {
  private readonly db: DatabaseSync
  private vectorService: VectorSearchService | null = null

  public constructor(db: DatabaseSync, options?: { vectorDimensions?: number; enableVec?: boolean }) {
    this.db = db
    if (options?.enableVec) {
      this.vectorService = new VectorSearchService(db, {
        dimensions: options.vectorDimensions,
        enableVec: true,
      })
    }
  }

  public getVectorService(dimensions = 768): VectorSearchService {
    if (!this.vectorService) {
      this.vectorService = new VectorSearchService(this.db, { dimensions, enableVec: true })
    }
    return this.vectorService
  }

  public async searchHybrid(
    rawQuery: string | UnifiedSearchQuery,
    options?: {
      enableVector?: boolean
      embedder?: EmbeddingProvider
      dimensions?: number
      signal?: AbortSignal
      limitPerCategory?: number
    }
  ): Promise<UnifiedSearchResult & { readonly retrievalMode: 'fts5' | 'hybrid' }> {
    const start = performance.now()
    const base = this.search(rawQuery, options?.limitPerCategory ?? 8)
    if (!base.query || !options?.enableVector || !options?.embedder || options.signal?.aborted) {
      return { ...base, retrievalMode: 'fts5' }
    }

    try {
      const vecSvc = this.getVectorService(options.dimensions ?? 768)
      if (!vecSvc.isAvailable()) {
        return { ...base, retrievalMode: 'fts5' }
      }
      const [queryVec] = await options.embedder([base.query])
      if (!queryVec || options.signal?.aborted) {
        return { ...base, retrievalMode: 'fts5' }
      }
      const limit = options.limitPerCategory ?? 8
      const vecHits = vecSvc.searchByEmbedding(queryVec, limit, 1.22)
      if (vecHits.length === 0) {
        return { ...base, retrievalMode: 'fts5' }
      }

      const ftsCitations = base.items.filter((i) => i.type === 'citation')
      const ftsIds = ftsCitations.map((c) => c.id)
      const vecById = new Map(vecHits.map((v) => [v.chunkId, v]))
      const ftsById = new Map(ftsCitations.map((c) => [c.id, c]))
      const fused = reciprocalRankFusion(ftsIds, vecHits.map((v) => v.chunkId))

      const fusedCitations: UnifiedSearchItem[] = []
      for (const hit of fused.slice(0, limit)) {
        const ftsItem = ftsById.get(hit.id)
        const vecItem = vecById.get(hit.id)
        if (ftsItem) {
          fusedCitations.push({ ...ftsItem, score: hit.score })
        } else if (vecItem) {
          fusedCitations.push({
            id: vecItem.chunkId,
            type: 'citation',
            title: `Semantic Match (Page ${vecItem.pageNumber})`,
            subtitle: `Page ${vecItem.pageNumber} • Vector + RRF`,
            snippet: vecItem.content.slice(0, 140),
            entityRef: `document:${vecItem.documentId}#page=${vecItem.pageNumber}`,
            documentId: vecItem.documentId,
            courseId: vecItem.courseId,
            pageNumber: vecItem.pageNumber,
            score: hit.score,
          })
        }
      }

      const nonCitations = base.items.filter((i) => i.type !== 'citation')
      const combined = [...nonCitations, ...fusedCitations].sort((a, b) => b.score - a.score)
      const breakdown: Record<UnifiedResultType, number> = {
        course: combined.filter((it) => it.type === 'course').length,
        document: combined.filter((it) => it.type === 'document').length,
        note: combined.filter((it) => it.type === 'note').length,
        milestone: combined.filter((it) => it.type === 'milestone').length,
        citation: combined.filter((it) => it.type === 'citation').length,
        project: combined.filter((it) => it.type === 'project').length,
        dsa: combined.filter((it) => it.type === 'dsa').length,
        opportunity: combined.filter((it) => it.type === 'opportunity').length,
        career: combined.filter((it) => it.type === 'career').length,
        memory: combined.filter((it) => it.type === 'memory').length,
      }

      return {
        query: base.query,
        items: combined,
        breakdown,
        totalMatches: combined.length,
        executionTimeMs: Math.round((performance.now() - start) * 100) / 100,
        retrievalMode: 'hybrid',
      }
    } catch {
      return { ...base, retrievalMode: 'fts5' }
    }
  }

  public search(rawQuery: string | UnifiedSearchQuery, limitPerCategory = 8): UnifiedSearchResult {
    const start = performance.now()
    const queryStr = typeof rawQuery === 'string' ? rawQuery : rawQuery?.query || ''
    const effectiveLimit = typeof rawQuery === 'object' && rawQuery.limitPerCategory ? rawQuery.limitPerCategory : limitPerCategory
    const query = queryStr.trim()

    if (!query) {
      return {
        query: '',
        items: [],
        breakdown: {
          course: 0,
          document: 0,
          note: 0,
          milestone: 0,
          citation: 0,
          project: 0,
          dsa: 0,
          opportunity: 0,
          career: 0,
          memory: 0,
        },
        totalMatches: 0,
        executionTimeMs: 0,
      }
    }

    const likePattern = `%${query}%`
    const items: UnifiedSearchItem[] = []

    // 1. Search Courses
    try {
      const courseRows = this.db
        .prepare(`
          SELECT id, code, title, term, department, folder_path
          FROM courses
          WHERE code LIKE ? OR title LIKE ? OR department LIKE ?
          LIMIT ?;
        `)
        .all(likePattern, likePattern, likePattern, effectiveLimit) as any[]

      for (const r of courseRows) {
        items.push({
          id: String(r.id),
          type: 'course',
          title: `${r.code}: ${r.title}`,
          subtitle: [r.term, r.department].filter(Boolean).join(' • '),
          courseId: String(r.id),
          courseCode: String(r.code),
          score: r.code.toLowerCase().includes(query.toLowerCase()) ? 1.0 : 0.8,
        })
      }
    } catch {
      // Table may not exist in minimal test context
    }

    // 2. Search Documents (course_documents & library_files)
    try {
      const docRows = this.db
        .prepare(`
          SELECT id, course_id, file_name, file_path, page_count, file_size_bytes
          FROM course_documents
          WHERE file_name LIKE ?
          LIMIT ?;
        `)
        .all(likePattern, effectiveLimit) as any[]

      for (const r of docRows) {
        items.push({
          id: String(r.id),
          type: 'document',
          title: String(r.file_name),
          subtitle: `${r.page_count ? `${r.page_count} pages` : 'Document'} • ${Math.round(r.file_size_bytes / 1024)} KB`,
          documentId: String(r.id),
          courseId: r.course_id ? String(r.course_id) : undefined,
          sourcePath: String(r.file_path),
          score: 0.9,
        })
      }
    } catch {}

    try {
      const libFileRows = this.db
        .prepare(`
          SELECT id, file_name, file_path, file_type, file_size_bytes
          FROM library_files
          WHERE file_name LIKE ?
          LIMIT ?;
        `)
        .all(likePattern, effectiveLimit) as any[]

      for (const r of libFileRows) {
        // Avoid duplicate IDs if already added from course_documents
        if (!items.some((it) => it.sourcePath === r.file_path)) {
          items.push({
            id: String(r.id),
            type: 'document',
            title: String(r.file_name),
            subtitle: `Library ${String(r.file_type).toUpperCase()} • ${Math.round(r.file_size_bytes / 1024)} KB`,
            documentId: String(r.id),
            sourcePath: String(r.file_path),
            score: 0.85,
          })
        }
      }
    } catch {}

    // 3. Search Personal Study Notes (ideas_vault where collection = 'STUDY_NOTE')
    try {
      const noteRows = this.db
        .prepare(`
          SELECT id, title, original_text, subject, topic, tags_json, updated_at
          FROM ideas_vault
          WHERE collection = 'STUDY_NOTE' AND (title LIKE ? OR original_text LIKE ? OR subject LIKE ? OR tags_json LIKE ?)
          LIMIT ?;
        `)
        .all(likePattern, likePattern, likePattern, likePattern, effectiveLimit) as any[]

      for (const r of noteRows) {
        const text = String(r.original_text || '')
        const idx = text.toLowerCase().indexOf(query.toLowerCase())
        let snippet = text.slice(0, 120)
        if (idx !== -1) {
          const startIdx = Math.max(0, idx - 40)
          snippet = `...${text.slice(startIdx, startIdx + 120)}...`
        }

        let tags: string[] = []
        try {
          tags = JSON.parse(r.tags_json || '[]')
        } catch {}

        items.push({
          id: String(r.id),
          type: 'note',
          title: String(r.title),
          subtitle: r.subject ? `Note • ${r.subject}` : 'Study Note',
          snippet,
          tags,
          score: r.title.toLowerCase().includes(query.toLowerCase()) ? 0.95 : 0.75,
        })
      }
    } catch {}

    // 4. Search Assignment Milestones (student_assignment_plans)
    try {
      const planRows = this.db
        .prepare(`
          SELECT id, document_id, course_id, title, plan_json
          FROM student_assignment_plans
          WHERE title LIKE ? OR plan_json LIKE ?
          LIMIT ?;
        `)
        .all(likePattern, likePattern, effectiveLimit) as any[]

      for (const r of planRows) {
        let plan: any = null
        try {
          plan = JSON.parse(r.plan_json)
        } catch {}

        // If title matched directly
        items.push({
          id: String(r.id),
          type: 'milestone',
          title: `Assignment: ${r.title}`,
          subtitle: plan?.courseCode ? `Course ${plan.courseCode}` : 'Assignment Plan',
          documentId: String(r.document_id),
          courseId: String(r.course_id),
          score: 0.8,
        })

        // Also check individual milestone items
        if (Array.isArray(plan?.milestones)) {
          for (const m of plan.milestones) {
            if (m.title?.toLowerCase().includes(query.toLowerCase()) || m.description?.toLowerCase().includes(query.toLowerCase())) {
              items.push({
                id: `ms_${m.id || Math.random().toString(36).slice(2, 8)}`,
                type: 'milestone',
                title: `Milestone: ${m.title}`,
                subtitle: `${r.title} • Target: ${m.targetDate || 'Pending'}`,
                snippet: m.description,
                documentId: String(r.document_id),
                courseId: String(r.course_id),
                score: 0.85,
              })
            }
          }
        }
      }
    } catch {}

    // 5. Search Extracted Chunks / Citations via FTS5
    try {
      const cleanFtsQuery = sanitizeFts5Query(query)
      if (cleanFtsQuery) {
        const chunkRows = this.db
          .prepare(`
            SELECT rowid, content, heading, page_number, document_id, course_id
            FROM document_chunks_fts
            WHERE document_chunks_fts MATCH ?
            LIMIT ?;
          `)
          .all(cleanFtsQuery, effectiveLimit) as any[]

        for (const r of chunkRows) {
          const content = String(r.content || '')
          const idx = content.toLowerCase().indexOf(query.toLowerCase())
          let snippet = content.slice(0, 140)
          if (idx !== -1) {
            const startIdx = Math.max(0, idx - 40)
            snippet = `...${content.slice(startIdx, startIdx + 140)}...`
          }

          items.push({
            id: `chunk_${r.rowid}`,
            type: 'citation',
            title: r.heading || `Source Excerpt (Page ${r.page_number})`,
            subtitle: `Page ${r.page_number} • Citation Evidence`,
            snippet,
            entityRef: `document:${String(r.document_id)}#page=${Number(r.page_number) || 1}`,
            documentId: String(r.document_id),
            courseId: r.course_id ? String(r.course_id) : undefined,
            pageNumber: Number(r.page_number) || 1,
            score: 0.7,
          })
        }
      }
    } catch {}

    // 6. Search Project Studio Projects & ADRs
    try {
      const projRows = this.db
        .prepare(`
          SELECT id, title, discipline, difficulty, status, payload_json
          FROM projects
          WHERE title LIKE ? OR discipline LIKE ? OR payload_json LIKE ?
          LIMIT ?;
        `)
        .all(likePattern, likePattern, likePattern, effectiveLimit) as any[]

      for (const r of projRows) {
        let problemSummary = ''
        try {
          const parsed = JSON.parse(String(r.payload_json || '{}'))
          problemSummary = String(parsed.problemSummary || '')
        } catch {}
        items.push({
          id: String(r.id),
          type: 'project',
          title: String(r.title),
          subtitle: `Project • ${r.discipline} • ${r.difficulty} [${r.status}]`,
          snippet: problemSummary.slice(0, 140) || undefined,
          entityRef: `project:${String(r.id)}`,
          score: String(r.title).toLowerCase().includes(query.toLowerCase()) ? 0.94 : 0.78,
        })
      }
    } catch {}

    try {
      const adrRows = this.db
        .prepare(`
          SELECT id, project_id, title, status, payload_json
          FROM project_adrs
          WHERE title LIKE ? OR payload_json LIKE ?
          LIMIT ?;
        `)
        .all(likePattern, likePattern, effectiveLimit) as any[]

      for (const r of adrRows) {
        let snippet = ''
        try {
          const parsed = JSON.parse(String(r.payload_json || '{}'))
          snippet = parsed.chosenApproach
            ? `Chosen: ${parsed.chosenApproach} — ${parsed.studentReasoning || ''}`
            : ''
        } catch {}
        items.push({
          id: String(r.id),
          type: 'project',
          title: `ADR: ${r.title}`,
          subtitle: `Architecture Decision [${r.status}]`,
          snippet: snippet.slice(0, 140) || undefined,
          entityRef: `adr:${String(r.id)}`,
          score: String(r.title).toLowerCase().includes(query.toLowerCase()) ? 0.9 : 0.74,
        })
      }
    } catch {}

    // 7. Search DSA Problems (domain catalogue) & DSA Attempts (SQLite)
    const lowerQuery = query.toLowerCase()
    const dsaMatches = DSA_PROBLEMS.filter((p) => {
      const hay = `${p.id} ${p.title} ${p.topicId} ${p.learningObjective} ${p.statement}`.toLowerCase()
      return hay.includes(lowerQuery)
    }).slice(0, effectiveLimit)

    for (const p of dsaMatches) {
      items.push({
        id: p.id,
        type: 'dsa',
        title: p.title,
        subtitle: `DSA • ${p.topicId} • ${p.difficulty}`,
        snippet: p.learningObjective.slice(0, 140),
        entityRef: `dsa:${p.id}`,
        score: p.title.toLowerCase().includes(lowerQuery) ? 0.92 : 0.76,
      })
    }

    try {
      const dsaAttemptRows = this.db
        .prepare(`
          SELECT id, problem_id, topic_id, passed, detected_mistakes_json, complexity_category
          FROM dsa_attempts
          WHERE problem_id LIKE ? OR topic_id LIKE ? OR detected_mistakes_json LIKE ? OR complexity_category LIKE ?
          ORDER BY attempted_at DESC
          LIMIT ?;
        `)
        .all(likePattern, likePattern, likePattern, likePattern, effectiveLimit) as any[]

      for (const r of dsaAttemptRows) {
        if (!items.some((it) => it.type === 'dsa' && it.id === String(r.problem_id))) {
          items.push({
            id: String(r.problem_id),
            type: 'dsa',
            title: `DSA Attempt: ${r.problem_id}`,
            subtitle: `Topic ${r.topic_id} • ${Number(r.passed) === 1 ? 'Passed' : 'Attempted'}`,
            snippet: r.complexity_category ? `Complexity: ${r.complexity_category}` : undefined,
            entityRef: `dsa:${String(r.problem_id)}`,
            score: 0.72,
          })
        }
      }
    } catch {}

    // 8. Search Radar Opportunities
    try {
      const oppRows = this.db
        .prepare(`
          SELECT id, title, kind, organizer, status, deadline_iso, payload_json
          FROM radar_opportunities
          WHERE title LIKE ? OR organizer LIKE ? OR kind LIKE ? OR payload_json LIKE ?
          ORDER BY updated_at DESC
          LIMIT ?;
        `)
        .all(likePattern, likePattern, likePattern, likePattern, effectiveLimit) as any[]

      for (const r of oppRows) {
        let summary = ''
        try {
          const parsed = JSON.parse(String(r.payload_json || '{}'))
          summary = String(parsed.summary || parsed.nextAction || '')
        } catch {}
        items.push({
          id: String(r.id),
          type: 'opportunity',
          title: String(r.title),
          subtitle: `Radar • ${r.kind} • ${r.organizer} [${r.status}]`,
          snippet: summary.slice(0, 140) || (r.deadline_iso ? `Deadline: ${r.deadline_iso}` : undefined),
          entityRef: `opportunity:${String(r.id)}`,
          score: String(r.title).toLowerCase().includes(lowerQuery) ? 0.91 : 0.77,
        })
      }
    } catch {}

    // 9. Search Career (ROLE_CATALOGUE + resume_versions + interview_sessions)
    const roleMatches = ROLE_CATALOGUE.filter((role) => {
      const skillsText = role.skillRequirements.map((s) => s.skillName).join(' ')
      const hay = `${role.id} ${role.title} ${role.domain} ${role.summary} ${skillsText}`.toLowerCase()
      return hay.includes(lowerQuery)
    }).slice(0, effectiveLimit)

    for (const role of roleMatches) {
      items.push({
        id: role.id,
        type: 'career',
        title: role.title,
        subtitle: `Career Role • ${role.domain}`,
        snippet: role.summary.slice(0, 140),
        entityRef: `career:role:${role.id}`,
        score: role.title.toLowerCase().includes(lowerQuery) ? 0.89 : 0.73,
      })
    }

    try {
      const resumeRows = this.db
        .prepare(`
          SELECT id, version_number, label, template_id, payload_json
          FROM resume_versions
          WHERE label LIKE ? OR payload_json LIKE ?
          ORDER BY version_number DESC
          LIMIT ?;
        `)
        .all(likePattern, likePattern, effectiveLimit) as any[]

      for (const r of resumeRows) {
        items.push({
          id: String(r.id),
          type: 'career',
          title: `Resume v${r.version_number}: ${r.label}`,
          subtitle: `Resume Version • ${r.template_id}`,
          entityRef: `career:resume:${String(r.id)}`,
          score: String(r.label).toLowerCase().includes(lowerQuery) ? 0.88 : 0.72,
        })
      }
    } catch {}

    try {
      const interviewRows = this.db
        .prepare(`
          SELECT id, role_id, mode, practice_mode, payload_json
          FROM interview_sessions
          WHERE role_id LIKE ? OR mode LIKE ? OR payload_json LIKE ?
          ORDER BY started_at DESC
          LIMIT ?;
        `)
        .all(likePattern, likePattern, likePattern, effectiveLimit) as any[]

      for (const r of interviewRows) {
        items.push({
          id: String(r.id),
          type: 'career',
          title: `Interview: ${r.role_id} (${r.mode})`,
          subtitle: `Interview Session • ${r.practice_mode}`,
          entityRef: `career:interview:${String(r.id)}`,
          score: 0.74,
        })
      }
    } catch {}

    // 10. Search Personal Memories (strictly excluding deleted, disabled, expired, and disabled categories)
    try {
      const nowIso = new Date().toISOString()
      const disabledCatRows = this.db
        .prepare(`SELECT category FROM personal_memory_category_prefs WHERE disabled = 1`)
        .all() as { category?: string }[]
      const disabledCategories = new Set(disabledCatRows.map((c) => String(c.category)))

      const memRows = this.db
        .prepare(`
          SELECT id, category, content, scope, sensitivity, verification_status, retention_policy, expires_at, updated_at
          FROM personal_memories
          WHERE deleted = 0
            AND disabled = 0
            AND verification_status != 'DISPUTED'
            AND (content LIKE ? OR category LIKE ? OR scope LIKE ?)
          ORDER BY updated_at DESC
          LIMIT ?;
        `)
        .all(likePattern, likePattern, likePattern, effectiveLimit * 2) as any[]

      let memAdded = 0
      for (const r of memRows) {
        if (memAdded >= effectiveLimit) break
        const category = String(r.category)
        if (disabledCategories.has(category)) continue
        if (
          String(r.retention_policy) === 'EXPIRING' &&
          r.expires_at != null &&
          String(r.expires_at) <= nowIso
        ) {
          continue
        }
        const content = String(r.content || '')
        const sensitivity =
          r.sensitivity === 'PUBLIC_SAFE' || r.sensitivity === 'SENSITIVE'
            ? (r.sensitivity as 'PUBLIC_SAFE' | 'SENSITIVE')
            : 'LOCAL_ONLY'
        items.push({
          id: String(r.id),
          type: 'memory',
          title: `Memory (${category})`,
          subtitle: `Personal Memory • Scope: ${r.scope}`,
          snippet: content.slice(0, 140),
          entityRef: `memory:${String(r.id)}`,
          sensitivity,
          score: 0.86,
        })
        memAdded += 1
      }
    } catch {}

    // Sort items by score descending
    items.sort((a, b) => b.score - a.score)

    const breakdown: Record<UnifiedResultType, number> = {
      course: items.filter((it) => it.type === 'course').length,
      document: items.filter((it) => it.type === 'document').length,
      note: items.filter((it) => it.type === 'note').length,
      milestone: items.filter((it) => it.type === 'milestone').length,
      citation: items.filter((it) => it.type === 'citation').length,
      project: items.filter((it) => it.type === 'project').length,
      dsa: items.filter((it) => it.type === 'dsa').length,
      opportunity: items.filter((it) => it.type === 'opportunity').length,
      career: items.filter((it) => it.type === 'career').length,
      memory: items.filter((it) => it.type === 'memory').length,
    }

    const requestedCategory = typeof rawQuery === 'object' && rawQuery.category ? rawQuery.category : 'ALL'
    let returnItems = items
    if (requestedCategory === 'COURSES') {
      returnItems = items.filter((it) => it.type === 'course')
    } else if (requestedCategory === 'DOCUMENTS') {
      returnItems = items.filter((it) => it.type === 'document')
    } else if (requestedCategory === 'NOTES') {
      returnItems = items.filter((it) => it.type === 'note')
    } else if (requestedCategory === 'MILESTONES') {
      returnItems = items.filter((it) => it.type === 'milestone')
    } else if (requestedCategory === 'CITATIONS') {
      returnItems = items.filter((it) => it.type === 'citation')
    } else if (requestedCategory === 'PROJECTS') {
      returnItems = items.filter((it) => it.type === 'project')
    } else if (requestedCategory === 'DSA') {
      returnItems = items.filter((it) => it.type === 'dsa')
    } else if (requestedCategory === 'OPPORTUNITIES') {
      returnItems = items.filter((it) => it.type === 'opportunity')
    } else if (requestedCategory === 'CAREER') {
      returnItems = items.filter((it) => it.type === 'career')
    } else if (requestedCategory === 'MEMORIES') {
      returnItems = items.filter((it) => it.type === 'memory')
    }

    const duration = performance.now() - start

    return {
      query,
      items: returnItems,
      breakdown,
      totalMatches: returnItems.length,
      executionTimeMs: Math.round(duration * 100) / 100,
    }
  }
}
