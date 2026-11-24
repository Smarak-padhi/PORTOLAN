/**
 * Portolan — Deterministic Academic Topic Discovery Service
 *
 * Implements Phase 2:
 * - Deterministic technical concept, acronym, and theorem extraction
 * - Stopword pruning and academic boilerplate exclusion
 * - Source-grounded occurrence tracking with page numbers and excerpts
 * - 100% offline, zero cloud calls, zero external vector dependencies
 */

import type { DatabaseSync } from 'node:sqlite'
import type { DiscoveryStorage } from './discoveryStorage.js'
import type {
  DiscoveredTopic,
  TopicCategory,
  TopicOccurrence,
  DiscoverySourceKind,
} from './types.js'

// Academic stop words and metadata terms to prune
export const ACADEMIC_STOP_WORDS = new Set([
  'chapter', 'section', 'page', 'figure', 'table', 'problem', 'solution',
  'week', 'homework', 'assignment', 'lecture', 'course', 'university',
  'department', 'student', 'instructor', 'professor', 'syllabus', 'introduction',
  'overview', 'conclusion', 'summary', 'appendix', 'notes', 'reference',
  'references', 'date', 'year', 'semester', 'term', 'spring', 'fall',
  'winter', 'summer', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday',
  'saturday', 'sunday', 'january', 'february', 'march', 'april', 'may',
  'june', 'july', 'august', 'september', 'october', 'november', 'december',
  'example', 'exercise', 'question', 'answer', 'part', 'step', 'note',
  'important', 'notice', 'read', 'due', 'submit', 'submission', 'grade',
  'points', 'total', 'office', 'hours', 'email', 'website', 'link', 'canvas',
  'blackboard', 'moodle', 'piazza', 'github', 'zoom', 'online', 'in-person',
])

export interface ExtractTopicsOptions {
  readonly minOccurrences?: number
  readonly courseId?: string
}

export class TopicDiscoveryService {
  private readonly db: DatabaseSync
  private readonly storage: DiscoveryStorage

  public constructor(db: DatabaseSync, storage: DiscoveryStorage) {
    this.db = db
    this.storage = storage
  }

  /**
   * Normalizes a candidate term into a lookup key.
   */
  public normalizeTerm(raw: string): string {
    return raw
      .trim()
      .toLowerCase()
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  }

  /**
   * Extracts academic candidate concepts from a block of text.
   */
  public extractCandidateTerms(text: string): Array<{ name: string; category: TopicCategory; excerpt: string }> {
    if (!text || text.trim().length === 0) return []
    const results: Array<{ name: string; category: TopicCategory; excerpt: string }> = []
    const seen = new Set<string>()

    const lines = text.split('\n')
    for (const line of lines) {
      const cleanLine = line.trim()
      if (cleanLine.length < 5) continue

      // 1. Acronym Extraction (2-6 uppercase letters, e.g. SGD, SVM, CNN, KKT, DAG, SVD)
      const acronymMatches = cleanLine.matchAll(/\b([A-Z]{2,6})\b/g)
      for (const m of acronymMatches) {
        const acronym = m[1]
        const norm = this.normalizeTerm(acronym)
        if (norm.length >= 2 && !ACADEMIC_STOP_WORDS.has(norm) && !seen.has(norm)) {
          seen.add(norm)
          results.push({
            name: acronym,
            category: 'ACRONYM',
            excerpt: cleanLine.slice(0, 140),
          })
        }
      }

      // 2. Multi-Word Capitalized Concepts (e.g. "Stochastic Gradient Descent", "Support Vector Machines")
      const titleMatches = cleanLine.matchAll(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})\b/g)
      for (const m of titleMatches) {
        const phrase = m[1]
        const norm = this.normalizeTerm(phrase)
        const words = norm.split(' ')

        // Prune if all words are stop words or starts with stop words (e.g. "Chapter Three", "Lecture Notes")
        const startsWithStopWord = ACADEMIC_STOP_WORDS.has(words[0])
        const hasStopWordOnly = words.every((w) => ACADEMIC_STOP_WORDS.has(w))

        if (!startsWithStopWord && !hasStopWordOnly && norm.length >= 4 && !seen.has(norm)) {
          seen.add(norm)
          results.push({
            name: phrase,
            category: 'CONCEPT',
            excerpt: cleanLine.slice(0, 140),
          })
        }
      }

      // 3. Theorem / Algorithm / Method phrases (e.g. "Cook-Levin Theorem", "Dijkstra's Algorithm")
      const theoremMatches = cleanLine.matchAll(/\b([A-Za-z0-9_'’-]+(?:\s+[A-Za-z0-9_'’-]+){0,3}\s+(?:Theorem|Algorithm|Method|Decomposition|Condition|Lemma|Principle))\b/gi)
      for (const m of theoremMatches) {
        const phrase = m[1]
        const norm = this.normalizeTerm(phrase)
        if (norm.length >= 5 && !seen.has(norm)) {
          seen.add(norm)
          const cat: TopicCategory = phrase.toLowerCase().includes('theorem')
            ? 'THEOREM'
            : phrase.toLowerCase().includes('algorithm') || phrase.toLowerCase().includes('method')
            ? 'METHOD'
            : 'CONCEPT'

          results.push({
            name: phrase.trim(),
            category: cat,
            excerpt: cleanLine.slice(0, 140),
          })
        }
      }
    }

    return results
  }

  /**
   * Alias for discoverAllTopics
   */
  public async discoverTopics(options?: ExtractTopicsOptions): Promise<DiscoveredTopic[]> {
    return this.discoverAllTopics(options)
  }

  /**
   * Runs the complete discovery pipeline across all library documents and personal notes.
   */
  public async discoverAllTopics(options?: ExtractTopicsOptions): Promise<DiscoveredTopic[]> {
    const minOccurrences = options?.minOccurrences ?? 1
    const discoveredMap = new Map<
      string,
      {
        displayName: string
        category: TopicCategory
        occurrences: TopicOccurrence[]
      }
    >()

    const registerTerm = (
      name: string,
      category: TopicCategory,
      occurrence: TopicOccurrence
    ) => {
      const norm = this.normalizeTerm(name)
      if (!norm || ACADEMIC_STOP_WORDS.has(norm) || norm.length < 3) return

      if (!discoveredMap.has(norm)) {
        discoveredMap.set(norm, {
          displayName: name,
          category,
          occurrences: [occurrence],
        })
      } else {
        const existing = discoveredMap.get(norm)!
        existing.occurrences.push(occurrence)
        if (existing.category === 'GENERAL' && category !== 'GENERAL') {
          existing.category = category
        }
      }
    }

    // 1. Scan Personal Study Notes
    try {
      const noteRows = this.db
        .prepare(`
          SELECT id, title, original_text, subject, tags_json
          FROM ideas_vault
          WHERE collection = 'STUDY_NOTE';
        `)
        .all() as any[]

      for (const note of noteRows) {
        const text = `${note.title || ''}\n${note.original_text || ''}`
        const candidates = this.extractCandidateTerms(text)
        let tags: string[] = []
        try {
          tags = JSON.parse(note.tags_json || '[]')
        } catch {}

        for (const c of candidates) {
          registerTerm(c.name, c.category, {
            sourceId: String(note.id),
            sourceKind: 'NOTE',
            sourceTitle: String(note.title || 'Untitled Note'),
            courseId: tags.find((t) => t.startsWith('course_') || t.match(/^[a-z]{2,4}\d{2,4}$/i)) || null,
            excerpt: c.excerpt,
          })
        }

        // Also register explicit note tags as concepts
        for (const tag of tags) {
          if (!tag.startsWith('citation:') && !tag.startsWith('page:') && tag !== 'study-note') {
            registerTerm(tag, 'CONCEPT', {
              sourceId: String(note.id),
              sourceKind: 'NOTE',
              sourceTitle: String(note.title || 'Untitled Note'),
              excerpt: `Note Tag: #${tag}`,
            })
          }
        }
      }
    } catch {}

    // 2. Scan Document Chunks
    try {
      const chunkRows = this.db
        .prepare(`
          SELECT rowid, document_id, course_id, heading, page_number, content
          FROM document_chunks
          LIMIT 2000;
        `)
        .all() as any[]

      for (const chunk of chunkRows) {
        const text = `${chunk.heading || ''}\n${chunk.content || ''}`
        const candidates = this.extractCandidateTerms(text)

        for (const c of candidates) {
          registerTerm(c.name, c.category, {
            sourceId: String(chunk.document_id),
            sourceKind: 'DOCUMENT',
            sourceTitle: chunk.heading || `Document ${chunk.document_id}`,
            courseId: chunk.course_id ? String(chunk.course_id) : null,
            pageNumber: Number(chunk.page_number) || 1,
            chunkId: String(chunk.rowid),
            excerpt: c.excerpt,
          })
        }
      }
    } catch {}

    // 3. Scan Library Files Chunks
    try {
      const libChunkRows = this.db
        .prepare(`
          SELECT c.file_id, c.page_number, c.heading, c.text, f.file_name, f.course_id
          FROM library_document_chunks c
          JOIN library_files f ON c.file_id = f.id
          LIMIT 2000;
        `)
        .all() as any[]

      for (const chunk of libChunkRows) {
        const text = `${chunk.heading || ''}\n${chunk.text || ''}`
        const candidates = this.extractCandidateTerms(text)

        for (const c of candidates) {
          registerTerm(c.name, c.category, {
            sourceId: String(chunk.file_id),
            sourceKind: 'DOCUMENT',
            sourceTitle: String(chunk.file_name),
            courseId: chunk.course_id ? String(chunk.course_id) : null,
            pageNumber: Number(chunk.page_number) || 1,
            excerpt: c.excerpt,
          })
        }
      }
    } catch {}

    // 4. Scan Assignment Plans
    try {
      const planRows = this.db
        .prepare('SELECT id, document_id, course_id, title, plan_json FROM student_assignment_plans;')
        .all() as any[]

      for (const row of planRows) {
        let plan: any = null
        try {
          plan = JSON.parse(row.plan_json)
        } catch {}

        const text = `${row.title}\n${plan?.courseCode || ''}`
        const candidates = this.extractCandidateTerms(text)
        for (const c of candidates) {
          registerTerm(c.name, c.category, {
            sourceId: String(row.id),
            sourceKind: 'MILESTONE',
            sourceTitle: String(row.title),
            courseId: row.course_id ? String(row.course_id) : null,
            excerpt: c.excerpt,
          })
        }
      }
    } catch {}

    // Filter by minOccurrences and persist to DiscoveryStorage
    const savedTopics: DiscoveredTopic[] = []
    for (const [norm, data] of discoveredMap.entries()) {
      if (data.occurrences.length >= minOccurrences) {
        const saved = this.storage.upsertTopic({
          topicName: data.displayName,
          normalizedName: norm,
          category: data.category,
          occurrences: data.occurrences,
        })
        savedTopics.push(saved)
      }
    }

    return savedTopics
  }
}
