/**
 * REBASE-IMPLEMENTATION-002: Assignment Breaker Engine & Grounded Analysis
 * Document Context Retrieval Service
 */

import type { IngestionStorage } from '../ingestion/ingestionStorage.js'
import type { CourseDocumentRecord, CourseRecord } from '../ingestion/types.js'

export interface PageContext {
  readonly pageNumber: number
  readonly heading?: string | null
  readonly text: string
  readonly characterCount: number
}

export interface DocumentRetrievalContext {
  readonly success: boolean
  readonly document?: CourseDocumentRecord
  readonly course?: CourseRecord | null
  readonly pages?: readonly PageContext[]
  readonly formattedContext?: string
  readonly totalCharacters?: number
  readonly totalEstimatedTokens?: number
  readonly error?: string
  readonly errorCode?: 'DOCUMENT_NOT_FOUND' | 'NO_EXTRACTABLE_TEXT' | 'EXTRACTION_FAILED' | 'INSUFFICIENT_CONTEXT'
}

/**
 * Retrieves indexed document pages with exact 1-indexed page boundaries
 * from IngestionStorage, formatting them with unambiguous page markers.
 */
export function retrieveDocumentContext(
  storage: IngestionStorage,
  documentId: string
): DocumentRetrievalContext {
  const doc = storage.getDocument(documentId)
  if (!doc) {
    return {
      success: false,
      errorCode: 'DOCUMENT_NOT_FOUND',
      error: `Document not found with ID: ${documentId}`,
    }
  }

  if (doc.extractionStatus === 'NO_EXTRACTABLE_TEXT') {
    return {
      success: false,
      errorCode: 'NO_EXTRACTABLE_TEXT',
      error: `Document has no extractable text (${doc.fileName}). It may be scanned, image-only, or empty.`,
    }
  }

  if (doc.extractionStatus === 'FAILED') {
    return {
      success: false,
      errorCode: 'EXTRACTION_FAILED',
      error: `Document extraction previously failed: ${doc.errorMessage || 'Unknown error'}`,
    }
  }

  const chunks = storage.getDocumentChunks(documentId)
  if (!chunks || chunks.length === 0) {
    return {
      success: false,
      errorCode: 'INSUFFICIENT_CONTEXT',
      error: `Document (${doc.fileName}) has zero indexed text chunks. Please re-ingest the document.`,
    }
  }

  const course = storage.getCourse(doc.courseId)

  // Group chunks by page_number (1-indexed) preserving natural order
  const pageMap = new Map<number, { textParts: string[]; heading?: string | null }>()
  for (const chunk of chunks) {
    const existing = pageMap.get(chunk.pageNumber)
    if (existing) {
      existing.textParts.push(chunk.content)
      if (!existing.heading && chunk.heading) {
        existing.heading = chunk.heading
      }
    } else {
      pageMap.set(chunk.pageNumber, {
        textParts: [chunk.content],
        heading: chunk.heading ?? null,
      })
    }
  }

  const sortedPageNumbers = Array.from(pageMap.keys()).sort((a, b) => a - b)
  const pages: PageContext[] = []
  const contextSections: string[] = []
  let totalCharacters = 0

  for (const pageNum of sortedPageNumbers) {
    const data = pageMap.get(pageNum)!
    const pageText = data.textParts.join('\n\n').trim()
    pages.push({
      pageNumber: pageNum,
      heading: data.heading,
      text: pageText,
      characterCount: pageText.length,
    })
    totalCharacters += pageText.length

    contextSections.push(
      `=== [DOCUMENT: "${doc.fileName}" | ID: "${doc.id}" | PAGE: ${pageNum}] ===\n${pageText}`
    )
  }

  const formattedContext = contextSections.join('\n\n')
  const totalEstimatedTokens = Math.ceil(totalCharacters / 4)

  return {
    success: true,
    document: doc,
    course,
    pages,
    formattedContext,
    totalCharacters,
    totalEstimatedTokens,
  }
}
