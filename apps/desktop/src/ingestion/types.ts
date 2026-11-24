/**
 * REBASE-IMPLEMENTATION-001: Course Document Ingestion & Search Foundation
 * Types & Contracts
 */

export interface CourseRecord {
  readonly id: string
  readonly code: string
  readonly title: string
  readonly term?: string | null
  readonly color?: string | null
  readonly folderPath?: string | null
  readonly department?: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

export type DocumentExtractionStatus =
  | 'PENDING'
  | 'EXTRACTING'
  | 'INDEXED'
  | 'NO_EXTRACTABLE_TEXT'
  | 'FAILED'

export interface CourseDocumentRecord {
  readonly id: string
  readonly courseId: string
  readonly fileName: string
  readonly filePath: string
  readonly fileSha256: string
  readonly fileSizeBytes: number
  readonly pageCount: number
  readonly mimeType: string
  readonly extractionStatus: DocumentExtractionStatus
  readonly errorMessage?: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

export interface DocumentChunkRecord {
  readonly id: string
  readonly documentId: string
  readonly courseId: string
  readonly pageNumber: number
  readonly chunkIndex: number
  readonly heading?: string | null
  readonly content: string
  readonly tokenCountEstimate: number
  readonly createdAt: string
}

export interface ExtractedPage {
  readonly pageNumber: number
  readonly text: string
  readonly heading?: string | null
  readonly characterCount: number
}

export interface ExtractionResult {
  readonly pageCount: number
  readonly pages: readonly ExtractedPage[]
  readonly hasExtractableText: boolean
  readonly totalCharacterCount: number
  readonly extractionStatus: DocumentExtractionStatus
  readonly errorMessage?: string | null
}

export interface SearchResultItem {
  readonly chunkId: string
  readonly documentId: string
  readonly courseId: string
  readonly fileName: string
  readonly pageNumber: number
  readonly heading?: string | null
  readonly snippet: string
  readonly rank: number
}

export interface CourseSearchResult {
  readonly query: string
  readonly totalMatches: number
  readonly results: readonly SearchResultItem[]
}

export interface CreateCourseInput {
  readonly code: string
  readonly title: string
  readonly term?: string
  readonly color?: string
  readonly folderPath?: string
  readonly department?: string
}

export interface IngestDocumentInput {
  readonly courseId: string
  readonly filePath: string
}

export interface SearchDocumentsInput {
  readonly query: string
  readonly courseId?: string
  readonly limit?: number
  readonly offset?: number
}

// ── REBASE-IMPLEMENTATION-003: Student Course & Milestone Plan Contracts ─────

export interface UpdateCourseInput {
  readonly code?: string
  readonly title?: string
  readonly term?: string | null
  readonly color?: string | null
  readonly folderPath?: string | null
  readonly department?: string | null
}

export interface CourseWithStats extends CourseRecord {
  readonly documentCount: number
}

export type AssignmentStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED'

export interface StudentMilestoneItem {
  readonly id: string
  readonly suggestedOrder: number
  readonly title: string
  readonly description: string
  readonly rationale?: string
  readonly completed: boolean
  readonly classification: 'suggested' | 'custom'
  readonly dueDate?: string
  readonly completedAt?: string
}

export interface StudentAssignmentPlan {
  readonly id: string
  readonly documentId: string
  readonly courseId: string
  readonly status: AssignmentStatus
  readonly milestones: readonly StudentMilestoneItem[]
  readonly createdAt: string
  readonly updatedAt: string
}

export interface SaveAssignmentPlanInput {
  readonly documentId: string
  readonly courseId: string
  readonly status: AssignmentStatus
  readonly milestones: readonly StudentMilestoneItem[]
}

export interface FilePickerResult {
  readonly canceled: boolean
  readonly filePath: string | null
  readonly fileName: string | null
}

