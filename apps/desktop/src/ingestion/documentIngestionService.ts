/**
 * REBASE-IMPLEMENTATION-001: Course Document Ingestion & Search Foundation
 * Unified Document Ingestion Service
 */

import * as fs from 'node:fs'
import * as path from 'node:path'
import { IngestionStorage } from './ingestionStorage.js'
import { extractPdfContent, validatePdfFile, PdfExtractionError } from './pdfExtractor.js'
import type {
  CourseRecord,
  CourseDocumentRecord,
  DocumentChunkRecord,
  CreateCourseInput,
  UpdateCourseInput,
  CourseWithStats,
  CourseSearchResult,
  SearchDocumentsInput,
  IngestDocumentInput,
  StudentAssignmentPlan,
  SaveAssignmentPlanInput,
} from './types.js'

export interface DocumentIngestionResult {
  readonly success: boolean
  readonly document: CourseDocumentRecord
  readonly chunksIndexed: number
  readonly hasExtractableText: boolean
  readonly errorMessage?: string | null
}

export class DocumentIngestionService {
  private readonly storage: IngestionStorage

  public constructor(storageOrDataRoot: IngestionStorage | string) {
    if (typeof storageOrDataRoot === 'string') {
      this.storage = new IngestionStorage(storageOrDataRoot)
    } else {
      this.storage = storageOrDataRoot
    }
  }

  public getStorage(): IngestionStorage {
    return this.storage
  }

  // ── Course API ──────────────────────────────────────────────────────────

  public createCourse(input: CreateCourseInput): CourseRecord {
    return this.storage.createCourse(input)
  }

  public getCourse(id: string): CourseRecord | null {
    return this.storage.getCourse(id)
  }

  public listCourses(): CourseRecord[] {
    return this.storage.listCourses()
  }

  public listCoursesWithStats(): CourseWithStats[] {
    return this.storage.listCoursesWithStats()
  }

  public updateCourse(id: string, updates: UpdateCourseInput): CourseRecord {
    return this.storage.updateCourse(id, updates)
  }

  public linkCourseFolder(id: string, folderPath: string): CourseRecord {
    return this.storage.linkCourseFolder(id, folderPath)
  }

  public deleteCourse(id: string): boolean {
    return this.storage.deleteCourse(id)
  }

  // ── Document API ────────────────────────────────────────────────────────

  public getDocument(id: string): CourseDocumentRecord | null {
    return this.storage.getDocument(id)
  }

  public listDocuments(courseId?: string): CourseDocumentRecord[] {
    return this.storage.listDocuments(courseId)
  }

  public getDocumentChunks(documentId: string): DocumentChunkRecord[] {
    return this.storage.getDocumentChunks(documentId)
  }

  public deleteDocument(id: string): boolean {
    return this.storage.deleteDocument(id)
  }

  // ── Student Plan API ─────────────────────────────────────────────────────

  public saveAssignmentPlan(input: SaveAssignmentPlanInput): StudentAssignmentPlan {
    return this.storage.saveAssignmentPlan(input)
  }

  public getAssignmentPlan(documentId: string): StudentAssignmentPlan | null {
    return this.storage.getAssignmentPlan(documentId)
  }

  public deleteAssignmentPlan(documentId: string): boolean {
    return this.storage.deleteAssignmentPlan(documentId)
  }

  /**
   * Ingests a course document (PDF):
   * 1. Validates course existence and file constraints
   * 2. Hashes file and creates initial record
   * 3. Extracts text and page boundaries safely
   * 4. Stores chunks and updates FTS index
   * 5. Handles empty/scanned PDFs accurately without false success
   */
  public async ingestDocument(
    input: IngestDocumentInput,
    options?: { readonly signal?: AbortSignal }
  ): Promise<DocumentIngestionResult> {
    const course = this.storage.getCourse(input.courseId)
    if (!course) {
      throw new Error(`Course not found with id: ${input.courseId}`)
    }

    // 1. Validate file on disk
    const validation = validatePdfFile(input.filePath)
    const fileName = path.basename(validation.absolutePath)

    // Check for existing document with same file hash in this course (deduplication)
    const existingDocs = this.storage.listDocuments(input.courseId)
    const duplicate = existingDocs.find((d) => d.fileSha256 === validation.fileSha256)
    if (duplicate && duplicate.extractionStatus === 'INDEXED') {
      const existingChunks = this.storage.getDocumentChunks(duplicate.id)
      return {
        success: true,
        document: duplicate,
        chunksIndexed: existingChunks.length,
        hasExtractableText: true,
      }
    }

    // 2. Create initial document record with PENDING status
    const docRecord = this.storage.insertDocument({
      courseId: input.courseId,
      fileName,
      filePath: validation.absolutePath,
      fileSha256: validation.fileSha256,
      fileSizeBytes: validation.fileSizeBytes,
      pageCount: 0,
      mimeType: 'application/pdf',
      extractionStatus: 'EXTRACTING',
    })

    // 3. Read buffer and extract text
    try {
      const fileBytes = fs.readFileSync(validation.absolutePath)
      const extraction = await extractPdfContent(fileBytes, {
        signal: options?.signal,
      })

      if (!extraction.hasExtractableText) {
        // Document has no extractable text (e.g. image-only / scanned)
        // Must NOT silently report success
        this.storage.updateDocumentStatus(docRecord.id, 'NO_EXTRACTABLE_TEXT', {
          pageCount: extraction.pageCount,
          errorMessage: extraction.errorMessage,
        })

        const updatedDoc = this.storage.getDocument(docRecord.id)!
        return {
          success: false,
          document: updatedDoc,
          chunksIndexed: 0,
          hasExtractableText: false,
          errorMessage: extraction.errorMessage,
        }
      }

      // 4. Store chunks and index in FTS5
      const chunksCount = this.storage.storeDocumentChunks(docRecord.id, input.courseId, extraction.pages)

      // 5. Update document status to INDEXED
      this.storage.updateDocumentStatus(docRecord.id, 'INDEXED', {
        pageCount: extraction.pageCount,
      })

      const finalDoc = this.storage.getDocument(docRecord.id)!
      return {
        success: true,
        document: finalDoc,
        chunksIndexed: chunksCount,
        hasExtractableText: true,
      }
    } catch (err: any) {
      const errorMsg = err instanceof PdfExtractionError ? `${err.code}: ${err.message}` : String(err)
      this.storage.updateDocumentStatus(docRecord.id, 'FAILED', {
        errorMessage: errorMsg,
      })

      const failedDoc = this.storage.getDocument(docRecord.id)!
      return {
        success: false,
        document: failedDoc,
        chunksIndexed: 0,
        hasExtractableText: false,
        errorMessage: errorMsg,
      }
    }
  }

  // ── Search API ──────────────────────────────────────────────────────────

  public searchDocuments(input: SearchDocumentsInput): CourseSearchResult {
    return this.storage.searchDocuments(input)
  }
}
