/**
 * REBASE-IMPLEMENTATION-001: Course Document Ingestion & Search Foundation
 * SQLite Storage & FTS5 Indexing Service
 */

import { DatabaseSync } from 'node:sqlite'
import * as path from 'node:path'
import * as fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import type {
  CourseRecord,
  CourseDocumentRecord,
  DocumentChunkRecord,
  ExtractedPage,
  ExtractionResult,
  DocumentExtractionStatus,
  CreateCourseInput,
  SearchResultItem,
  CourseSearchResult,
  SearchDocumentsInput,
  UpdateCourseInput,
  CourseWithStats,
  StudentMilestoneItem,
  AssignmentStatus,
  StudentAssignmentPlan,
  SaveAssignmentPlanInput,
} from './types.js'

export const INGESTION_SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  term TEXT,
  color TEXT,
  folder_path TEXT,
  department TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_courses_code ON courses(code);
CREATE INDEX IF NOT EXISTS idx_courses_updated ON courses(updated_at DESC);

CREATE TABLE IF NOT EXISTS course_documents (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_sha256 TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  page_count INTEGER NOT NULL DEFAULT 0,
  mime_type TEXT NOT NULL DEFAULT 'application/pdf',
  extraction_status TEXT NOT NULL CHECK (extraction_status IN ('PENDING', 'EXTRACTING', 'INDEXED', 'NO_EXTRACTABLE_TEXT', 'FAILED')),
  error_message TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_course_docs_course ON course_documents(course_id);
CREATE INDEX IF NOT EXISTS idx_course_docs_sha ON course_documents(file_sha256);
CREATE INDEX IF NOT EXISTS idx_course_docs_status ON course_documents(extraction_status);

CREATE TABLE IF NOT EXISTS document_chunks (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES course_documents(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  page_number INTEGER NOT NULL,
  chunk_index INTEGER NOT NULL,
  heading TEXT,
  content TEXT NOT NULL,
  token_count_estimate INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_doc_chunks_doc ON document_chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_doc_chunks_course ON document_chunks(course_id);
CREATE INDEX IF NOT EXISTS idx_doc_chunks_page ON document_chunks(document_id, page_number);

CREATE VIRTUAL TABLE IF NOT EXISTS document_chunks_fts USING fts5(
  content,
  heading,
  page_number UNINDEXED,
  document_id UNINDEXED,
  course_id UNINDEXED,
  content='document_chunks',
  content_rowid='rowid'
);

CREATE TRIGGER IF NOT EXISTS trg_document_chunks_ai AFTER INSERT ON document_chunks BEGIN
  INSERT INTO document_chunks_fts(rowid, content, heading, page_number, document_id, course_id)
  VALUES (new.rowid, new.content, new.heading, new.page_number, new.document_id, new.course_id);
END;

CREATE TRIGGER IF NOT EXISTS trg_document_chunks_ad AFTER DELETE ON document_chunks BEGIN
  INSERT INTO document_chunks_fts(document_chunks_fts, rowid, content, heading, page_number, document_id, course_id)
  VALUES ('delete', old.rowid, old.content, old.heading, old.page_number, old.document_id, old.course_id);
END;

CREATE TRIGGER IF NOT EXISTS trg_document_chunks_au AFTER UPDATE ON document_chunks BEGIN
  INSERT INTO document_chunks_fts(document_chunks_fts, rowid, content, heading, page_number, document_id, course_id)
  VALUES ('delete', old.rowid, old.content, old.heading, old.page_number, old.document_id, old.course_id);
  INSERT INTO document_chunks_fts(rowid, content, heading, page_number, document_id, course_id)
  VALUES (new.rowid, new.content, new.heading, new.page_number, new.document_id, new.course_id);
END;

CREATE TABLE IF NOT EXISTS assignment_analyses (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL UNIQUE REFERENCES course_documents(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  analysis_json TEXT NOT NULL,
  confidence_score REAL NOT NULL,
  model_used TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_assignment_analyses_doc ON assignment_analyses(document_id);
CREATE INDEX IF NOT EXISTS idx_assignment_analyses_course ON assignment_analyses(course_id);

CREATE TABLE IF NOT EXISTS assignment_plans (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL UNIQUE REFERENCES course_documents(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED')) DEFAULT 'NOT_STARTED',
  milestones_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_assignment_plans_doc ON assignment_plans(document_id);
CREATE INDEX IF NOT EXISTS idx_assignment_plans_course ON assignment_plans(course_id);
`

/**
 * Sanitizes user search input into safe SQLite FTS5 query tokens.
 *
 * Rules:
 * 1. Strips non-printable and control characters.
 * 2. If the query contains no letters or numbers (e.g. "++", "!=", "->", "   "),
 *    returns an empty string (safely yielding 0 matches without SQL error).
 * 3. Splits on whitespace into raw terms.
 * 4. For each term:
 *    - Skips terms that have no letters or numbers (e.g. standalone "!=" in "x != y").
 *    - Escapes internal double quotes by doubling them (`"` -> `""`).
 *    - If the term is a pure word (letters, numbers, underscore) of length >= 3,
 *      appends a prefix wildcard: `"${term}"*`.
 *    - Otherwise (e.g. `C++`, `C#`, short tokens like `C`, `x`, or symbols like `std::vector`),
 *      encloses in quotes WITHOUT wildcard: `"${term}"`.
 *      This prevents `C++` or `C` from turning into `"C"*`, which would wildcard-match
 *      all words starting with 'C' (e.g. "Coffee", "Check", "Course").
 */
export function sanitizeFts5Query(rawQuery: string): string {
  if (!rawQuery || typeof rawQuery !== 'string') {
    return ''
  }

  // Remove control characters and non-printable bytes
  const cleaned = rawQuery.replace(/[\x00-\x1F\x7F]/g, ' ').trim()
  if (!cleaned) {
    return ''
  }

  // If query contains no alphanumeric or underscore characters (e.g. "++", "!=", "->"),
  // return empty string to safely yield 0 results instead of failing or scanning all rows.
  if (!/[\p{L}\p{N}_]/u.test(cleaned)) {
    return ''
  }

  const rawTerms = cleaned.split(/\s+/).filter((t) => t.length > 0)
  if (rawTerms.length === 0) {
    return ''
  }

  const sanitizedTokens: string[] = []

  for (const rawTerm of rawTerms) {
    // Skip standalone punctuation terms that have no alphanumeric content
    if (!/[\p{L}\p{N}_]/u.test(rawTerm)) {
      continue
    }

    // Escape double quotes for FTS5 literal string
    const escaped = rawTerm.replace(/"/g, '""')

    // Only apply wildcard '*' if:
    // 1. The term contains only letters, digits, or underscores (no symbols like +, #, :, -, >, !)
    // 2. The term is at least 3 characters long (prevents "c"*, "x"*, "a"*, "in"*)
    const isPureWord = /^[\p{L}\p{N}_]+$/u.test(escaped)
    const isLongEnough = escaped.length >= 3

    if (isPureWord && isLongEnough) {
      sanitizedTokens.push(`"${escaped}"*`)
    } else {
      sanitizedTokens.push(`"${escaped}"`)
    }
  }

  return sanitizedTokens.join(' ')
}

export class IngestionStorage {
  private readonly db: DatabaseSync
  private readonly isExternalDb: boolean

  public constructor(target: string | DatabaseSync) {
    if (typeof target === 'string') {
      const dataRoot = path.resolve(target)
      if (!fs.existsSync(dataRoot)) {
        fs.mkdirSync(dataRoot, { recursive: true })
      }
      const dbPath = path.join(dataRoot, 'ideas-vault.db')
      this.db = new DatabaseSync(dbPath)
      this.isExternalDb = false
      this.configurePragmas()
    } else {
      this.db = target
      this.isExternalDb = true
    }

    this.initializeSchema()
  }

  public getDatabase(): DatabaseSync {
    return this.db
  }

  private configurePragmas(): void {
    this.db.exec('PRAGMA journal_mode = WAL;')
    this.db.exec('PRAGMA synchronous = NORMAL;')
    this.db.exec('PRAGMA foreign_keys = ON;')
    this.db.exec('PRAGMA busy_timeout = 5000;')
  }

  private initializeSchema(): void {
    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      this.db.exec(INGESTION_SCHEMA_DDL)
      try {
        this.db.exec('ALTER TABLE courses ADD COLUMN folder_path TEXT;')
      } catch {}
      try {
        this.db.exec('ALTER TABLE courses ADD COLUMN department TEXT;')
      } catch {}
      this.db.exec('COMMIT;')
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }
  }

  // ── Courses Management ──────────────────────────────────────────────────

  public createCourse(input: CreateCourseInput): CourseRecord {
    const code = input.code.trim().toUpperCase()
    const title = input.title.trim()
    if (!code) {
      throw new Error('Course code cannot be empty')
    }
    if (!title) {
      throw new Error('Course title cannot be empty')
    }

    const id = randomUUID()
    const now = new Date().toISOString()
    const term = input.term?.trim() || null
    const color = input.color?.trim() || '#2563eb'
    const folderPath = input.folderPath?.trim() || null
    const department = input.department?.trim() || null

    const stmt = this.db.prepare(`
      INSERT INTO courses (id, code, title, term, color, folder_path, department, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    stmt.run(id, code, title, term, color, folderPath, department, now, now)

    return {
      id,
      code,
      title,
      term,
      color,
      folderPath,
      department,
      createdAt: now,
      updatedAt: now,
    }
  }

  public getCourse(id: string): CourseRecord | null {
    const stmt = this.db.prepare(`
      SELECT id, code, title, term, color, folder_path, department, created_at, updated_at
      FROM courses
      WHERE id = ?
    `)
    const row = stmt.get(id) as any
    if (!row) return null

    return {
      id: row.id,
      code: row.code,
      title: row.title,
      term: row.term,
      color: row.color,
      folderPath: row.folder_path,
      department: row.department,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }
  }

  public listCourses(): CourseRecord[] {
    const stmt = this.db.prepare(`
      SELECT id, code, title, term, color, folder_path, department, created_at, updated_at
      FROM courses
      ORDER BY code ASC
    `)
    const rows = stmt.all() as any[]
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      title: row.title,
      term: row.term,
      color: row.color,
      folderPath: row.folder_path,
      department: row.department,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }))
  }

  public listCoursesWithStats(): CourseWithStats[] {
    const stmt = this.db.prepare(`
      SELECT c.id, c.code, c.title, c.term, c.color, c.folder_path, c.department, c.created_at, c.updated_at,
             COUNT(d.id) AS document_count
      FROM courses c
      LEFT JOIN course_documents d ON d.course_id = c.id
      GROUP BY c.id
      ORDER BY c.code ASC
    `)
    const rows = stmt.all() as any[]
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      title: row.title,
      term: row.term,
      color: row.color,
      folderPath: row.folder_path,
      department: row.department,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      documentCount: Number(row.document_count || 0),
    }))
  }

  public updateCourse(id: string, updates: UpdateCourseInput): CourseRecord {
    const existing = this.getCourse(id)
    if (!existing) {
      throw new Error(`Course not found with id: ${id}`)
    }
    const code = updates.code !== undefined ? updates.code.trim() : existing.code
    const title = updates.title !== undefined ? updates.title.trim() : existing.title
    if (!code) {
      throw new Error('Course code cannot be empty')
    }
    if (!title) {
      throw new Error('Course title cannot be empty')
    }
    const term = updates.term !== undefined ? (updates.term ? updates.term.trim() : null) : existing.term
    const color = updates.color !== undefined ? (updates.color ? updates.color.trim() : null) : existing.color
    const folderPath = updates.folderPath !== undefined ? (updates.folderPath ? updates.folderPath.trim() : null) : existing.folderPath
    const department = updates.department !== undefined ? (updates.department ? updates.department.trim() : null) : existing.department
    const now = new Date().toISOString()

    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      const stmt = this.db.prepare(`
        UPDATE courses
        SET code = ?, title = ?, term = ?, color = ?, folder_path = ?, department = ?, updated_at = ?
        WHERE id = ?
      `)
      stmt.run(code, title, term, color, folderPath, department, now, id)
      this.db.exec('COMMIT;')
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }

    return {
      id,
      code,
      title,
      term,
      color,
      folderPath,
      department,
      createdAt: existing.createdAt,
      updatedAt: now,
    }
  }

  public linkCourseFolder(id: string, folderPath: string): CourseRecord {
    return this.updateCourse(id, { folderPath })
  }

  public deleteCourse(id: string): boolean {
    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      const stmt = this.db.prepare('DELETE FROM courses WHERE id = ?')
      const result = stmt.run(id) as { changes?: number }
      this.db.exec('COMMIT;')
      return (result.changes ?? 0) > 0
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }
  }

  // ── Document Management ─────────────────────────────────────────────────

  public insertDocument(input: {
    id?: string
    courseId: string
    fileName: string
    filePath: string
    fileSha256: string
    fileSizeBytes: number
    pageCount?: number
    mimeType?: string
    extractionStatus?: DocumentExtractionStatus
    errorMessage?: string | null
  }): CourseDocumentRecord {
    // Check foreign key: course must exist
    const course = this.getCourse(input.courseId)
    if (!course) {
      throw new Error(`Course with id ${input.courseId} does not exist`)
    }

    const id = input.id || randomUUID()
    const now = new Date().toISOString()
    const pageCount = input.pageCount ?? 0
    const mimeType = input.mimeType || 'application/pdf'
    const status = input.extractionStatus || 'PENDING'
    const errorMessage = input.errorMessage ?? null

    const stmt = this.db.prepare(`
      INSERT INTO course_documents (
        id, course_id, file_name, file_path, file_sha256,
        file_size_bytes, page_count, mime_type, extraction_status,
        error_message, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    stmt.run(
      id,
      input.courseId,
      input.fileName,
      input.filePath,
      input.fileSha256,
      input.fileSizeBytes,
      pageCount,
      mimeType,
      status,
      errorMessage,
      now,
      now
    )

    return {
      id,
      courseId: input.courseId,
      fileName: input.fileName,
      filePath: input.filePath,
      fileSha256: input.fileSha256,
      fileSizeBytes: input.fileSizeBytes,
      pageCount,
      mimeType,
      extractionStatus: input.extractionStatus,
      errorMessage,
      createdAt: now,
      updatedAt: now,
    }
  }

  public updateDocumentStatus(
    id: string,
    status: DocumentExtractionStatus,
    options?: {
      pageCount?: number
      errorMessage?: string | null
    }
  ): void {
    const now = new Date().toISOString()
    if (options?.pageCount !== undefined) {
      const stmt = this.db.prepare(`
        UPDATE course_documents
        SET extraction_status = ?, page_count = ?, error_message = ?, updated_at = ?
        WHERE id = ?
      `)
      stmt.run(status, options.pageCount, options.errorMessage ?? null, now, id)
    } else {
      const stmt = this.db.prepare(`
        UPDATE course_documents
        SET extraction_status = ?, error_message = ?, updated_at = ?
        WHERE id = ?
      `)
      stmt.run(status, options?.errorMessage ?? null, now, id)
    }
  }

  public getDocument(id: string): CourseDocumentRecord | null {
    const stmt = this.db.prepare(`
      SELECT id, course_id, file_name, file_path, file_sha256,
             file_size_bytes, page_count, mime_type, extraction_status,
             error_message, created_at, updated_at
      FROM course_documents
      WHERE id = ?
    `)
    const row = stmt.get(id) as any
    if (!row) return null

    return {
      id: row.id,
      courseId: row.course_id,
      fileName: row.file_name,
      filePath: row.file_path,
      fileSha256: row.file_sha256,
      fileSizeBytes: row.file_size_bytes,
      pageCount: row.page_count,
      mimeType: row.mime_type,
      extractionStatus: row.extraction_status,
      errorMessage: row.error_message,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }
  }

  public listDocuments(courseId?: string): CourseDocumentRecord[] {
    let stmt: any
    let rows: any[]

    if (courseId) {
      stmt = this.db.prepare(`
        SELECT id, course_id, file_name, file_path, file_sha256,
               file_size_bytes, page_count, mime_type, extraction_status,
               error_message, created_at, updated_at
        FROM course_documents
        WHERE course_id = ?
        ORDER BY created_at DESC
      `)
      rows = stmt.all(courseId) as any[]
    } else {
      stmt = this.db.prepare(`
        SELECT id, course_id, file_name, file_path, file_sha256,
               file_size_bytes, page_count, mime_type, extraction_status,
               error_message, created_at, updated_at
        FROM course_documents
        ORDER BY created_at DESC
      `)
      rows = stmt.all() as any[]
    }

    return rows.map((row) => ({
      id: row.id,
      courseId: row.course_id,
      fileName: row.file_name,
      filePath: row.file_path,
      fileSha256: row.file_sha256,
      fileSizeBytes: row.file_size_bytes,
      pageCount: row.page_count,
      mimeType: row.mime_type,
      extractionStatus: row.extraction_status,
      errorMessage: row.error_message,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }))
  }

  public deleteDocument(id: string): boolean {
    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      const stmt = this.db.prepare('DELETE FROM course_documents WHERE id = ?')
      const result = stmt.run(id) as { changes?: number }
      this.db.exec('COMMIT;')
      return (result.changes ?? 0) > 0
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }
  }

  // ── Chunk Storage & Indexing ────────────────────────────────────────────

  /**
   * Stores page chunks transactionally and triggers automatic FTS5 indexing.
   */
  public storeDocumentChunks(documentId: string, courseId: string, pages: readonly ExtractedPage[]): number {
    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      // Clean up any existing chunks for this document first
      this.db.prepare('DELETE FROM document_chunks WHERE document_id = ?').run(documentId)

      const insertStmt = this.db.prepare(`
        INSERT INTO document_chunks (
          id, document_id, course_id, page_number, chunk_index,
          heading, content, token_count_estimate, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)

      const now = new Date().toISOString()
      let totalChunks = 0

      for (let i = 0; i < pages.length; i++) {
        const page = pages[i]
        const text = page.text.trim()
        if (!text) continue

        // Split long page text into chunks (~1500 chars / ~300 words) if needed,
        // preserving paragraphs
        const paragraphs = text.split(/\n\s*\n/)
        let currentChunkText = ''
        let chunkIndex = 0

        for (const p of paragraphs) {
          const trimmedP = p.trim()
          if (!trimmedP) continue

          if (currentChunkText.length > 0 && currentChunkText.length + trimmedP.length > 1500) {
            const chunkId = randomUUID()
            const tokenEstimate = Math.ceil(currentChunkText.length / 4)
            insertStmt.run(
              chunkId,
              documentId,
              courseId,
              page.pageNumber,
              chunkIndex++,
              page.heading ?? null,
              currentChunkText,
              tokenEstimate,
              now
            )
            totalChunks++
            currentChunkText = trimmedP
          } else {
            currentChunkText = currentChunkText ? `${currentChunkText}\n\n${trimmedP}` : trimmedP
          }
        }

        if (currentChunkText.length > 0) {
          const chunkId = randomUUID()
          const tokenEstimate = Math.ceil(currentChunkText.length / 4)
          insertStmt.run(
            chunkId,
            documentId,
            courseId,
            page.pageNumber,
            chunkIndex++,
            page.heading ?? null,
            currentChunkText,
            tokenEstimate,
            now
          )
          totalChunks++
        }
      }

      this.db.exec('COMMIT;')
      return totalChunks
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }
  }

  public getDocumentChunks(documentId: string): DocumentChunkRecord[] {
    const stmt = this.db.prepare(`
      SELECT id, document_id, course_id, page_number, chunk_index,
             heading, content, token_count_estimate, created_at
      FROM document_chunks
      WHERE document_id = ?
      ORDER BY page_number ASC, chunk_index ASC
    `)
    const rows = stmt.all(documentId) as any[]
    return rows.map((r) => ({
      id: r.id,
      documentId: r.document_id,
      courseId: r.course_id,
      pageNumber: r.page_number,
      chunkIndex: r.chunk_index,
      heading: r.heading,
      content: r.content,
      tokenCountEstimate: r.token_count_estimate,
      createdAt: r.created_at,
    }))
  }

  // ── SQLite FTS5 Full-Text Search ────────────────────────────────────────

  /**
   * Performs BM25-ranked full-text search across indexed document chunks.
   * Returns matching documents with page references, headings, and highlighted snippets.
   */
  public searchDocuments(input: SearchDocumentsInput): CourseSearchResult {
    const sanitized = sanitizeFts5Query(input.query)
    if (!sanitized) {
      return {
        query: input.query,
        totalMatches: 0,
        results: [],
      }
    }

    const limit = Math.min(Math.max(input.limit ?? 20, 1), 100)
    const offset = Math.max(input.offset ?? 0, 0)

    let sql = `
      SELECT
        fts.rowid as chunk_rowid,
        c.id as chunk_id,
        c.document_id,
        c.course_id,
        d.file_name,
        c.page_number,
        c.heading,
        snippet(document_chunks_fts, 0, '<mark>', '</mark>', '...', 20) as snippet,
        bm25(document_chunks_fts) as rank
      FROM document_chunks_fts fts
      JOIN document_chunks c ON c.rowid = fts.rowid
      JOIN course_documents d ON d.id = c.document_id
      WHERE document_chunks_fts MATCH ?
    `

    const params: any[] = [sanitized]

    if (input.courseId) {
      sql += ' AND c.course_id = ?'
      params.push(input.courseId)
    }

    // SQLite FTS5 BM25 assigns lower negative numbers or lower values to higher relevance
    sql += ' ORDER BY rank ASC LIMIT ? OFFSET ?'
    params.push(limit, offset)

    const stmt = this.db.prepare(sql)
    const rows = stmt.all(...params) as any[]

    const results: SearchResultItem[] = rows.map((row) => ({
      chunkId: row.chunk_id,
      documentId: row.document_id,
      courseId: row.course_id,
      fileName: row.file_name,
      pageNumber: row.page_number,
      heading: row.heading,
      snippet: row.snippet,
      rank: row.rank,
    }))

    return {
      query: input.query,
      totalMatches: results.length,
      results,
    }
  }

  // ── Assignment Analysis Storage ──────────────────────────────────────────

  public saveAssignmentAnalysis(analysis: any): void {
    const now = new Date().toISOString()
    const id = randomUUID()
    const stmt = this.db.prepare(`
      INSERT INTO assignment_analyses (
        id, document_id, course_id, analysis_json, confidence_score,
        model_used, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(document_id) DO UPDATE SET
        analysis_json = excluded.analysis_json,
        confidence_score = excluded.confidence_score,
        model_used = excluded.model_used,
        updated_at = excluded.updated_at
    `)
    stmt.run(
      id,
      analysis.documentId,
      analysis.courseId,
      JSON.stringify(analysis),
      analysis.overview?.confidenceScore ?? 0,
      analysis.metadata?.modelUsed ?? 'local-ai',
      now,
      now
    )
  }

  public getAssignmentAnalysis(documentId: string): any | null {
    const stmt = this.db.prepare(`
      SELECT analysis_json
      FROM assignment_analyses
      WHERE document_id = ?
    `)
    const row = stmt.get(documentId) as { analysis_json?: string } | undefined
    if (!row || !row.analysis_json) return null
    try {
      return JSON.parse(row.analysis_json)
    } catch {
      return null
    }
  }

  public deleteAssignmentAnalysis(documentId: string): boolean {
    const stmt = this.db.prepare('DELETE FROM assignment_analyses WHERE document_id = ?')
    const result = stmt.run(documentId) as { changes?: number }
    return (result.changes ?? 0) > 0
  }

  // ── Student Milestone & Plan Persistence (REBASE-IMPLEMENTATION-003) ──

  public saveAssignmentPlan(input: SaveAssignmentPlanInput): StudentAssignmentPlan {
    const doc = this.getDocument(input.documentId)
    if (!doc) {
      throw new Error(`Document not found with id: ${input.documentId}`)
    }
    const now = new Date().toISOString()
    const id = randomUUID()
    const milestonesJson = JSON.stringify(input.milestones || [])

    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      const stmt = this.db.prepare(`
        INSERT INTO assignment_plans (
          id, document_id, course_id, status, milestones_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(document_id) DO UPDATE SET
          status = excluded.status,
          milestones_json = excluded.milestones_json,
          updated_at = excluded.updated_at
      `)
      stmt.run(id, input.documentId, input.courseId, input.status, milestonesJson, now, now)
      this.db.exec('COMMIT;')
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }

    return this.getAssignmentPlan(input.documentId)!
  }

  public getAssignmentPlan(documentId: string): StudentAssignmentPlan | null {
    const stmt = this.db.prepare(`
      SELECT id, document_id, course_id, status, milestones_json, created_at, updated_at
      FROM assignment_plans
      WHERE document_id = ?
    `)
    const row = stmt.get(documentId) as any
    if (!row) return null
    let milestones: StudentMilestoneItem[] = []
    try {
      milestones = JSON.parse(row.milestones_json)
    } catch {
      milestones = []
    }
    return {
      id: row.id,
      documentId: row.document_id,
      courseId: row.course_id,
      status: row.status,
      milestones,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }
  }

  public deleteAssignmentPlan(documentId: string): boolean {
    this.db.exec('BEGIN IMMEDIATE TRANSACTION;')
    try {
      const stmt = this.db.prepare('DELETE FROM assignment_plans WHERE document_id = ?')
      const result = stmt.run(documentId) as { changes?: number }
      this.db.exec('COMMIT;')
      return (result.changes ?? 0) > 0
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }
  }

  public close(): void {
    if (!this.isExternalDb) {
      try {
        this.db.close()
      } catch {}
    }
  }
}
