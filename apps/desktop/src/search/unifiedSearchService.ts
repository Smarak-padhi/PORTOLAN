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
import { reciprocalRankFusion } from '@portolan/domain'
import { sanitizeFts5Query } from '../ingestion/ingestionStorage.js'
import { VectorSearchService, type EmbeddingProvider } from './vectorSearchService.js'

export type UnifiedResultType = 'course' | 'document' | 'note' | 'milestone' | 'citation' | 'project'

export interface UnifiedSearchItem {
  readonly id: string
  readonly type: UnifiedResultType
  readonly title: string
  readonly subtitle?: string
  readonly snippet?: string
  readonly courseId?: string
  readonly courseCode?: string
  readonly documentId?: string
  readonly pageNumber?: number
  readonly sourcePath?: string
  readonly tags?: readonly string[]
  readonly score: number
}

export type SearchCategoryFilter = 'ALL' | 'COURSES' | 'DOCUMENTS' | 'NOTES' | 'MILESTONES' | 'CITATIONS' | 'PROJECTS'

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
      const vecHits = vecSvc.searchByEmbedding(queryVec, limit, 1.25)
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
        breakdown: { course: 0, document: 0, note: 0, milestone: 0, citation: 0, project: 0 },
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
          score: String(r.title).toLowerCase().includes(query.toLowerCase()) ? 0.9 : 0.74,
        })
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
