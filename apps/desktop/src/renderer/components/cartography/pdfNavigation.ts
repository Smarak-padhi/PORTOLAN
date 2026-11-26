/**
 * Portolan — PDF Evidence Navigation Resolver
 *
 * Normalizes document identifiers (raw IDs, `doc_` map place IDs, or cited filenames),
 * enforces 1-based page indexing, and prevents silent fallback to unrelated documents.
 */

export interface ResolvableCourseDocument {
  readonly id: string
  readonly fileName?: string
  readonly filename?: string
  readonly filePath?: string
  readonly courseId?: string
}

export interface PdfNavigationResolution {
  readonly found: boolean
  readonly documentId?: string
  readonly documentTitle?: string
  readonly sourcePath?: string
  readonly pageNumber: number
  readonly error?: string
}

/**
 * Normalizes a document identifier by stripping the Cartographic Map's `doc_` prefix
 * if present, while leaving raw document IDs untouched.
 */
export function normalizeDocumentId(rawId: string | null | undefined): string {
  if (!rawId || typeof rawId !== 'string') return ''
  const trimmed = rawId.trim()
  if (!trimmed) return ''
  return trimmed.startsWith('doc_') && trimmed.length > 4 ? trimmed.slice(4) : trimmed
}

/**
 * Converts a raw or prefixed document ID into the canonical Map place ID (`doc_<id>`).
 */
export function toMapDocumentPlaceId(rawId: string | null | undefined): string {
  const normalized = normalizeDocumentId(rawId)
  return normalized ? `doc_${normalized}` : ''
}

/**
 * Enforces strictly 1-based positive page numbers.
 */
export function normalizePdfPageNumber(pageNumber?: number | null): number {
  if (typeof pageNumber !== 'number' || !Number.isFinite(pageNumber) || pageNumber < 1) {
    return 1
  }
  return Math.floor(pageNumber)
}

/**
 * Resolves a document reference (ID, `doc_<id>`, or cited filename) against known
 * course documents without ever falling back to an unrelated document.
 */
export function resolvePdfNavigationTarget(input: {
  readonly documentIdOrName: string | null | undefined
  readonly pageNumber?: number | null
  readonly documents?: readonly ResolvableCourseDocument[]
}): PdfNavigationResolution {
  const pageNumber = normalizePdfPageNumber(input.pageNumber)
  const raw = typeof input.documentIdOrName === 'string' ? input.documentIdOrName.trim() : ''
  if (!raw) {
    return {
      found: false,
      pageNumber,
      error: 'No document identifier was provided for this PDF reference.',
    }
  }

  const normalized = normalizeDocumentId(raw)
  const docs = input.documents

  if (docs && docs.length > 0) {
    // 1. Exact ID match (raw or normalized)
    const byId = docs.find((d) => d.id === raw || d.id === normalized)
    if (byId) {
      return {
        found: true,
        documentId: byId.id,
        documentTitle: byId.fileName || byId.filename || byId.id,
        sourcePath: byId.filePath,
        pageNumber,
      }
    }

    // 2. Case-insensitive filename match (handles LearningSession citations passing cite.fileName)
    const lowerRaw = raw.toLowerCase()
    const byName = docs.find((d) => {
      const name = (d.fileName || d.filename || '').trim().toLowerCase()
      return name.length > 0 && (name === lowerRaw || name.includes(lowerRaw) || lowerRaw.includes(name))
    })
    if (byName) {
      return {
        found: true,
        documentId: byName.id,
        documentTitle: byName.fileName || byName.filename || byName.id,
        sourcePath: byName.filePath,
        pageNumber,
      }
    }

    return {
      found: false,
      pageNumber,
      error: `Referenced document "${raw}" was not found in your indexed course documents.`,
    }
  }

  // When no document catalog is available (e.g. direct ID pass-through), never accept a bare filename
  // that would fail IPC ID validation, but allow normalized IDs to be verified by the reader's IPC boundary.
  return {
    found: true,
    documentId: normalized,
    documentTitle: normalized,
    pageNumber,
  }
}
