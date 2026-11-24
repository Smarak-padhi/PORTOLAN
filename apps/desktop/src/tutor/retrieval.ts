/**
 * REBASE-IMPLEMENTATION-005: Socratic Tutor & Contextual Progressive Assistance
 * Course Material Retrieval & Evidence Grounding
 */

import type { IngestionStorage } from '../ingestion/ingestionStorage.js'
import type { SearchResultItem } from '../ingestion/types.js'
import type { TutorQueryInput, TutorCitation } from './types.js'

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

/**
 * Extracts candidate search queries prioritized by specificity.
 */
export function extractCandidateQueries(input: TutorQueryInput): string[] {
  const queries: string[] = []

  // 1. Anchor title is the most specific context
  if (input.anchor?.title?.trim()) {
    queries.push(input.anchor.title.trim())
  }

  // 2. Assignment concepts
  if (input.concepts && input.concepts.length > 0) {
    for (const concept of input.concepts.slice(0, 2)) {
      if (concept?.trim() && !queries.includes(concept.trim())) {
        queries.push(concept.trim())
      }
    }
  }

  // 3. Extract distinctive technical keywords from the student message
  if (input.studentMessage?.trim()) {
    const rawTokens = input.studentMessage
      .toLowerCase()
      .replace(/[^\w\s+#.-]/g, ' ')
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 3 && !STOP_WORDS.has(t))

    const uniqueTokens: string[] = []
    for (const t of rawTokens) {
      if (!uniqueTokens.includes(t)) {
        uniqueTokens.push(t)
      }
    }

    // Try a two-word combination if available
    if (uniqueTokens.length >= 2) {
      const pair = `${uniqueTokens[0]} ${uniqueTokens[1]}`
      if (!queries.includes(pair)) {
        queries.push(pair)
      }
    }

    // Try top individual salient keywords
    for (const token of uniqueTokens.slice(0, 3)) {
      if (!queries.includes(token)) {
        queries.push(token)
      }
    }
  }

  return queries
}

function stripHighlightMarkers(snippet: string): string {
  if (!snippet) return ''
  return snippet.replace(/<\/?mark>/gi, '').trim()
}

/**
 * Retrieves relevant excerpts from course documents using SQLite FTS5 search.
 */
export async function retrieveTutorContext(
  storage: IngestionStorage,
  input: TutorQueryInput
): Promise<{ readonly formattedExcerpts: string; readonly citations: readonly TutorCitation[] }> {
  if (!input.courseId || !input.courseId.trim()) {
    return { formattedExcerpts: '', citations: [] }
  }

  const candidateQueries = extractCandidateQueries(input)
  if (candidateQueries.length === 0) {
    return { formattedExcerpts: '', citations: [] }
  }

  try {
    const seenChunkIds = new Set<string>()
    const aggregatedResults: SearchResultItem[] = []

    for (const q of candidateQueries) {
      if (aggregatedResults.length >= 5) break
      try {
        const searchResult = storage.searchDocuments({
          courseId: input.courseId,
          query: q,
          limit: 5 - aggregatedResults.length,
        })

        for (const item of searchResult.results) {
          if (!seenChunkIds.has(item.chunkId)) {
            seenChunkIds.add(item.chunkId)
            aggregatedResults.push(item)
          }
        }
      } catch {
        // Continue to next candidate query if one causes syntax error
      }
    }

    if (aggregatedResults.length === 0) {
      return { formattedExcerpts: '', citations: [] }
    }

    const citations: TutorCitation[] = []
    const excerptBlocks: string[] = []

    for (const item of aggregatedResults) {
      const cleanSnippet = stripHighlightMarkers(item.snippet)
      if (!cleanSnippet) continue

      const citation: TutorCitation = {
        fileName: item.fileName,
        pageNumber: item.pageNumber,
        textSnippet: cleanSnippet,
      }
      citations.push(citation)

      const headingPrefix = item.heading ? ` [Section: ${item.heading}]` : ''
      excerptBlocks.push(
        `[Document: ${item.fileName}, Page ${item.pageNumber}${headingPrefix}]\n"${cleanSnippet}"`
      )
    }

    if (excerptBlocks.length === 0) {
      return { formattedExcerpts: '', citations: [] }
    }

    const formattedExcerpts = excerptBlocks.join('\n\n')
    return { formattedExcerpts, citations }
  } catch (err) {
    // If search fails or FTS5 table is empty, gracefully degrade to general knowledge
    console.warn('[retrieveTutorContext] Course search failed or returned error, falling back:', err)
    return { formattedExcerpts: '', citations: [] }
  }
}
