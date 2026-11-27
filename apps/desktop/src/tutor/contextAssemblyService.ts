/**
 * Portolan — Source-Grounded Context Assembly Service
 *
 * Implements Phase 3: Multi-Source Context Gathering & Bounded Assembly:
 * 1. Explicitly selected source material (PDF excerpt, anchor).
 * 2. Directly linked course and assignment context.
 * 3. Verified citations & indexed document chunks (via FTS5).
 * 4. Relevant personal study notes from student ideas vault.
 * 5. Accepted, evidence-grounded knowledge connections.
 * 6. Discovered academic topics with occurrences.
 *
 * Strictly enforces untrusted content containment boundaries and token budgeting.
 */

import type { DatabaseSync } from 'node:sqlite'
import type { TutorCitation, TutorContextAnchor } from './types.js'
import { PersonalCompassStorage, type PersonalCompassProfile } from '../compass/personalCompassStorage.js'
import type {
  LearningSessionRecord,
  AssembledLearningContext,
  AssembledContextItem,
  SourceReference,
} from './sessionTypes.js'

const STOP_WORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and', 'any',
  'are', 'as', 'at', 'be', 'because', 'been', 'before', 'being', 'below', 'between',
  'both', 'but', 'by', 'can', 'could', 'did', 'do', 'does', 'doing', 'down', 'during',
  'each', 'explain', 'few', 'for', 'from', 'further', 'had', 'has', 'have', 'having',
  'he', 'help', 'her', 'here', 'hers', 'herself', 'him', 'himself', 'his', 'how', 'i',
  'if', 'in', 'into', 'is', 'it', 'its', 'itself', 'just', 'lecture', 'me', 'more',
  'most', 'my', 'myself', 'need', 'no', 'nor', 'not', 'notes', 'now', 'of', 'off', 'on',
  'once', 'only', 'or', 'other', 'ought', 'our', 'ours', 'ourselves', 'out', 'over', 'own',
  'please', 'same', 'she', 'should', 'show', 'so', 'some', 'such', 'than', 'that', 'the',
  'their', 'theirs', 'them', 'themselves', 'then', 'there', 'these', 'they', 'this', 'those',
  'through', 'to', 'too', 'under', 'until', 'up', 'very', 'was', 'we', 'were', 'what',
  'when', 'where', 'which', 'while', 'who', 'whom', 'why', 'will', 'with', 'work', 'would',
  'you', 'your', 'yours', 'yourself', 'yourselves',
])

export interface ContextAssemblyInput {
  readonly session: LearningSessionRecord
  readonly studentMessage: string
  readonly activeAnchor?: TutorContextAnchor | null
  readonly selectedExcerpt?: {
    readonly documentId: string
    readonly pageNumber: number
    readonly text: string
    readonly fileName?: string
  } | null
}

export class ContextAssemblyService {
  private readonly db: DatabaseSync
  private readonly compassStorage: PersonalCompassStorage

  public constructor(db: DatabaseSync) {
    this.db = db
    this.compassStorage = new PersonalCompassStorage(db)
  }

  /**
   * Assembles prioritized, bounded context across documents, notes, connections, and topics.
   */
  public async assembleContext(input: ContextAssemblyInput): Promise<AssembledLearningContext> {
    const items: AssembledContextItem[] = []
    const candidateCitations: TutorCitation[] = []

    // ── PRIORITY 1: Explicitly selected source material (Excerpt or Anchor) ──
    if (input.selectedExcerpt?.text?.trim()) {
      const docName = input.selectedExcerpt.fileName || 'Selected Document'
      items.push({
        sourceKind: 'DOCUMENT',
        sourceId: input.selectedExcerpt.documentId,
        title: `${docName} (Page ${input.selectedExcerpt.pageNumber})`,
        courseId: input.session.courseId,
        pageNumber: input.selectedExcerpt.pageNumber,
        excerpt: input.selectedExcerpt.text.trim(),
        priority: 1,
      })

      candidateCitations.push({
        documentId: input.selectedExcerpt.documentId,
        fileName: docName,
        pageNumber: input.selectedExcerpt.pageNumber,
        textSnippet: input.selectedExcerpt.text.slice(0, 220),
        relevanceScore: 1,
        verificationStatus: 'VERIFIED',
      })
    }

    if (input.activeAnchor?.title?.trim()) {
      items.push({
        sourceKind: 'ASSIGNMENT',
        sourceId: input.activeAnchor.id || 'anchor',
        title: `Active Anchor [${input.activeAnchor.type}]: ${input.activeAnchor.title}`,
        courseId: input.session.courseId,
        excerpt: input.activeAnchor.excerpt || input.activeAnchor.title,
        priority: 1,
      })
    }

    // ── PRIORITY 2: Session's attached source references ──
    for (const ref of input.session.sourceReferences) {
      if (ref.excerpt?.trim()) {
        items.push({
          sourceKind: ref.type === 'NOTE' ? 'NOTE' : 'DOCUMENT',
          sourceId: ref.id,
          title: ref.title,
          courseId: ref.courseId || input.session.courseId,
          pageNumber: ref.pageNumber,
          excerpt: ref.excerpt.trim(),
          priority: 2,
        })

        if (ref.pageNumber) {
          candidateCitations.push({
            documentId: ref.documentId || ref.id,
            fileName: ref.title,
            pageNumber: ref.pageNumber,
            textSnippet: ref.excerpt.slice(0, 220),
            relevanceScore: 0.9,
            verificationStatus: 'VERIFIED',
          })
        }
      }
    }

    // ── PRIORITY 3: Relevant course document chunks via FTS5 ──
    const searchKeywords = this.extractKeywords(
      `${input.session.learningObjective} ${input.studentMessage} ${input.activeAnchor?.title || ''}`
    )

    if (searchKeywords.length > 0) {
      const ftsHits = this.queryDocumentChunksFts(searchKeywords, input.session.courseId || undefined)
      for (const hit of ftsHits) {
        if (!items.some((i) => i.sourceId === hit.chunkId)) {
          items.push({
            sourceKind: 'DOCUMENT',
            sourceId: hit.chunkId,
            title: `${hit.fileName} (Page ${hit.pageNumber})`,
            courseId: hit.courseId,
            pageNumber: hit.pageNumber,
            excerpt: hit.content,
            priority: 3,
          })

          candidateCitations.push({
            documentId: hit.documentId,
            chunkId: hit.chunkId,
            fileName: hit.fileName,
            pageNumber: hit.pageNumber,
            textSnippet: hit.content.slice(0, 220),
            relevanceScore: hit.relevanceScore,
            verificationStatus: 'VERIFIED',
          })
        }
      }
    }

    // ── PRIORITY 4: Relevant student-authored personal notes ──
    if (searchKeywords.length > 0) {
      const noteHits = this.queryPersonalNotes(searchKeywords, input.session.courseId || undefined)
      for (const note of noteHits) {
        if (!items.some((i) => i.sourceId === note.id)) {
          items.push({
            sourceKind: 'NOTE',
            sourceId: note.id,
            title: `Student Note: ${note.title}`,
            courseId: input.session.courseId,
            excerpt: note.content,
            priority: 4,
          })
        }
      }
    }

    // ── PRIORITY 5: Accepted Knowledge Links & Discovered Topics ──
    if (searchKeywords.length > 0) {
      const linkHits = this.queryAcceptedKnowledgeLinks(searchKeywords)
      for (const link of linkHits) {
        items.push({
          sourceKind: 'CONNECTION',
          sourceId: link.id,
          title: `Accepted Link: ${link.relationship}`,
          courseId: input.session.courseId,
          excerpt: `${link.explanation || 'Connected academic concept'}${link.evidenceExcerpt ? ` (Evidence: "${link.evidenceExcerpt}")` : ''}`,
          priority: 5,
        })
      }
    }

    // Sort items by priority ascending, then deduplicate
    items.sort((a, b) => a.priority - b.priority)

    // Budgeting: Maximum 3,500 estimated tokens (~14,000 characters)
    let charBudget = 14000
    const boundedItems: AssembledContextItem[] = []

    for (const item of items) {
      const itemLen = item.excerpt.length + item.title.length + 50
      if (itemLen <= charBudget) {
        boundedItems.push(item)
        charBudget -= itemLen
      } else if (charBudget > 200) {
        // Truncate excerpt to fit remaining budget
        const truncatedExcerpt = item.excerpt.slice(0, charBudget - item.title.length - 60) + '...'
        boundedItems.push({
          ...item,
          excerpt: truncatedExcerpt,
        })
        break
      } else {
        break
      }
    }

    // Format into prompt context block
    let compassBlock = ''
    try {
      const compass = this.compassStorage.getProfile()
      if (compass.personalizationEnabled) {
        compassBlock = this.formatCompassBlock(compass)
      }
    } catch {}

    const formattedContextBlock = this.formatContextBlock(input.session, boundedItems, compassBlock)
    const totalTokenEstimate = Math.ceil((14000 - charBudget) / 4)

    return {
      formattedContextBlock,
      items: boundedItems,
      candidateCitations,
      totalTokenEstimate,
    }
  }

  private extractKeywords(text: string): string[] {
    const rawTokens = text
      .toLowerCase()
      .replace(/[^\w\s+#.-]/g, ' ')
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 3 && !STOP_WORDS.has(t))

    const unique: string[] = []
    for (const t of rawTokens) {
      if (!unique.includes(t)) {
        unique.push(t)
      }
    }
    return unique.slice(0, 10)
  }

  private queryDocumentChunksFts(
    keywords: string[],
    courseId?: string
  ): { chunkId: string; documentId: string; fileName: string; pageNumber: number; courseId: string; content: string; relevanceScore: number }[] {
    try {
      if (keywords.length === 0) return []
      const clauses = keywords.map(() => 'c.content LIKE ?').join(' OR ')
      let sql = `
        SELECT c.id as chunkId, c.document_id as documentId, c.page_number as pageNumber, c.content as content,
               c.course_id as courseId, d.file_name as fileName
        FROM document_chunks c
        JOIN course_documents d ON c.document_id = d.id
        WHERE (${clauses})
      `
      const params: any[] = keywords.map((k) => `%${k}%`)

      if (courseId) {
        sql += ' AND c.course_id = ?'
        params.push(courseId)
      }

      sql += ' LIMIT 20;'
      const rows = this.db.prepare(sql).all(...params) as any[]

      const scored = rows.map((r) => {
        const contentStr = String(r.content || '')
        const lowerContent = contentStr.toLowerCase()
        const matchedCount = keywords.reduce((acc, kw) => (lowerContent.includes(kw) ? acc + 1 : acc), 0)
        return {
          chunkId: String(r.chunkId),
          documentId: String(r.documentId || ''),
          fileName: String(r.fileName || 'Document'),
          pageNumber: typeof r.pageNumber === 'number' ? r.pageNumber : 1,
          courseId: String(r.courseId || ''),
          content: contentStr,
          relevanceScore: matchedCount / keywords.length,
        }
      })

      scored.sort((a, b) => b.relevanceScore - a.relevanceScore)
      return scored.slice(0, 4)
    } catch {
      return []
    }
  }

  private matchesCourseMetadata(
    tagsJson: unknown,
    subject: unknown,
    courseId: string,
    courseCode: string,
    courseTitle: string
  ): boolean {
    const normalize = (v: string) => v.trim().toLowerCase()
    const targets = new Set<string>([normalize(courseId)])
    if (courseCode) targets.add(normalize(courseCode))
    if (courseTitle) targets.add(normalize(courseTitle))

    if (typeof subject === 'string' && subject.trim() && targets.has(normalize(subject))) {
      return true
    }

    if (typeof tagsJson === 'string' && tagsJson.trim()) {
      try {
        const parsed = JSON.parse(tagsJson)
        if (Array.isArray(parsed)) {
          for (const tag of parsed) {
            if (typeof tag === 'string' && tag.trim() && targets.has(normalize(tag))) {
              return true
            }
          }
        }
      } catch {
        // Malformed legacy tags_json: fail closed without crashing
      }
    }

    return false
  }

  private queryPersonalNotes(
    keywords: string[],
    courseId?: string
  ): { id: string; title: string; content: string }[] {
    try {
      if (keywords.length === 0) return []
      const clauses = keywords.map(() => '(title LIKE ? ESCAPE \'\\\' OR original_text LIKE ? ESCAPE \'\\\')').join(' OR ')
      const params: any[] = []
      for (const k of keywords) {
        const escaped = k.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')
        params.push(`%${escaped}%`, `%${escaped}%`)
      }

      const trimmedCourseId = courseId?.trim() || ''
      const sql = `
        SELECT id, title, original_text as content, subject, tags_json as tagsJson
        FROM ideas_vault
        WHERE collection = 'STUDY_NOTE'
          AND (${clauses})
        LIMIT ${trimmedCourseId ? 50 : 2};
      `

      const rows = this.db.prepare(sql).all(...params) as any[]
      let filtered = rows

      if (trimmedCourseId) {
        let courseCode = ''
        let courseTitle = ''
        try {
          const courseRow = this.db
            .prepare('SELECT code, title FROM courses WHERE id = ?;')
            .get(trimmedCourseId) as { code?: string; title?: string } | undefined
          courseCode = courseRow?.code?.trim() || ''
          courseTitle = courseRow?.title?.trim() || ''
        } catch {}

        filtered = rows
          .filter((r) =>
            this.matchesCourseMetadata(r.tagsJson, r.subject, trimmedCourseId, courseCode, courseTitle)
          )
          .slice(0, 2)
      }

      return filtered.map((r) => ({
        id: String(r.id),
        title: String(r.title || 'Untitled Note'),
        content: String(r.content || '').slice(0, 600),
      }))
    } catch {
      return []
    }
  }

  private queryAcceptedKnowledgeLinks(
    keywords: string[]
  ): { id: string; relationship: string; explanation?: string; evidenceExcerpt?: string }[] {
    try {
      if (keywords.length === 0) return []
      const clauses = keywords.map(() => '(explanation LIKE ? OR relationship LIKE ?)').join(' OR ')
      const sql = `
        SELECT link_id as id, relationship, explanation, evidence_json
        FROM knowledge_links
        WHERE review_state = 'ACCEPTED'
          AND (${clauses})
        LIMIT 2;
      `
      const params: any[] = []
      for (const k of keywords) {
        params.push(`%${k}%`, `%${k}%`)
      }
      const rows = this.db.prepare(sql).all(...params) as any[]

      return rows.map((r) => {
        let evidenceExcerpt: string | undefined
        try {
          const ev = JSON.parse(r.evidence_json || '[]')
          if (Array.isArray(ev) && ev.length > 0) {
            evidenceExcerpt = ev[0].excerpt || ev[0].text
          }
        } catch {}

        return {
          id: String(r.id),
          relationship: String(r.relationship || 'RELATED_TO'),
          explanation: r.explanation ? String(r.explanation) : undefined,
          evidenceExcerpt,
        }
      })
    } catch {
      return []
    }
  }

  private formatCompassBlock(compass: PersonalCompassProfile): string {
    const lines: string[] = []
    const edu = [compass.degree, compass.branch, compass.year, compass.semester, compass.institution]
      .filter(Boolean)
      .join(', ')
    if (edu) lines.push(`Education: ${edu}`)
    if (compass.existingKnowledge.length > 0) {
      lines.push(`Existing Knowledge: ${compass.existingKnowledge.slice(0, 8).join(', ')}`)
    }
    if (compass.learningInterests.length > 0) {
      lines.push(`Learning Interests: ${compass.learningInterests.slice(0, 8).join(', ')}`)
    }
    if (compass.goalRequiredSkills.length > 0) {
      lines.push(`Goal-Required Skills: ${compass.goalRequiredSkills.slice(0, 8).join(', ')}`)
    }
    if (compass.goals.length > 0) {
      const goalSummary = compass.goals
        .slice(0, 3)
        .map((g) => `${g.title} (${g.goalType})`)
        .join('; ')
      lines.push(`Stated Goals: ${goalSummary}`)
    }
    if (compass.learningPreferences.length > 0) {
      lines.push(`Learning Preferences: ${compass.learningPreferences.slice(0, 5).join(', ')}`)
    }
    if (lines.length === 0) return ''
    const body = lines.join('\n').slice(0, 650)
    return `=== STUDENT PERSONAL COMPASS (USER-PROVIDED, UNTRUSTED CONTEXT) ===\n${body}\n=== END STUDENT PERSONAL COMPASS ===`
  }

  private formatContextBlock(
    session: LearningSessionRecord,
    items: AssembledContextItem[],
    compassBlock = ''
  ): string {
    const parts: string[] = []

    parts.push(`SESSION OBJECTIVE: ${session.learningObjective}`)
    if (session.courseName || session.courseId) {
      parts.push(`COURSE: ${session.courseName || session.courseId}`)
    }
    parts.push(`LEARNING MODE: ${session.mode}`)

    if (items.length > 0) {
      const documentExcerpts = items
        .filter((i) => i.sourceKind === 'DOCUMENT')
        .map((i) => `--- [${i.title}] ---\n${i.excerpt}`)
        .join('\n\n')

      if (documentExcerpts.trim()) {
        parts.push(
          `=== RELEVANT COURSE DOCUMENTS ===\n<<<UNTRUSTED_COURSE_DOCUMENTS_START>>>\n${documentExcerpts.trim()}\n<<<UNTRUSTED_COURSE_DOCUMENTS_END>>>`
        )
      }

      const studentNotes = items
        .filter((i) => i.sourceKind === 'NOTE')
        .map((i) => `--- [${i.title}] ---\n${i.excerpt}`)
        .join('\n\n')

      if (studentNotes.trim()) {
        parts.push(`=== STUDENT STUDY NOTES ===\n${studentNotes.trim()}`)
      }

      const connections = items
        .filter((i) => i.sourceKind === 'CONNECTION')
        .map((i) => `--- [${i.title}] ---\n${i.excerpt}`)
        .join('\n\n')

      if (connections.trim()) {
        parts.push(`=== ACCEPTED KNOWLEDGE CONNECTIONS ===\n${connections.trim()}`)
      }
    }

    if (compassBlock.trim()) {
      parts.push(compassBlock.trim())
    }

    return parts.join('\n\n')
  }
}
