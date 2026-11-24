/**
 * G3-PERSONAL-LIBRARY-IMPLEMENTATION-001
 * SQLite storage and FTS5 search index for Personal Library.
 */

import { DatabaseSync } from 'node:sqlite'
import * as path from 'node:path'
import * as fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import type {
  LibraryFolderRoot,
  LibraryFileRecord,
  LibraryDocumentChunk,
  LibraryFileType,
  LibraryScanStatus,
  LibrarySearchQuery,
  LibrarySearchResult,
  LibrarySearchResultItem,
  ListFilesFilter,
  ListFilesResult,
} from './types.js'
import type { ExtractedChunk } from './extractors.js'
import { sanitizeFts5Query } from '../ingestion/ingestionStorage.js'
import { isCandidateAuthorized, isPathContained } from './pathUtils.js'

export const LIBRARY_SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS library_folder_roots (
  id TEXT PRIMARY KEY,
  path TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  added_at TEXT NOT NULL,
  scan_status TEXT NOT NULL CHECK (scan_status IN ('idle', 'scanning', 'completed', 'failed', 'cancelled')) DEFAULT 'idle',
  last_scanned_at TEXT,
  file_count INTEGER NOT NULL DEFAULT 0,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  error_message TEXT,
  course_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_lib_roots_status ON library_folder_roots(scan_status);
CREATE INDEX IF NOT EXISTS idx_lib_roots_course ON library_folder_roots(course_id);

CREATE TABLE IF NOT EXISTS library_files (
  id TEXT PRIMARY KEY,
  root_id TEXT NOT NULL REFERENCES library_folder_roots(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL UNIQUE,
  relative_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  extension TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_type TEXT NOT NULL CHECK (file_type IN ('pdf', 'notes', 'code', 'notebook')),
  file_size_bytes INTEGER NOT NULL,
  mtime_ms INTEGER NOT NULL,
  file_sha256 TEXT,
  extraction_status TEXT NOT NULL CHECK (extraction_status IN ('pending', 'success', 'failed', 'unsupported')) DEFAULT 'pending',
  error_message TEXT,
  indexed_at TEXT NOT NULL,
  course_id TEXT,
  availability_status TEXT NOT NULL CHECK (availability_status IN ('available', 'missing', 'changed')) DEFAULT 'available'
);

CREATE INDEX IF NOT EXISTS idx_lib_files_root ON library_files(root_id);
CREATE INDEX IF NOT EXISTS idx_lib_files_type ON library_files(file_type);
CREATE INDEX IF NOT EXISTS idx_lib_files_mtime ON library_files(mtime_ms);
CREATE INDEX IF NOT EXISTS idx_lib_files_course ON library_files(course_id);
CREATE INDEX IF NOT EXISTS idx_lib_files_sha ON library_files(file_sha256);

CREATE TABLE IF NOT EXISTS library_document_chunks (
  id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL REFERENCES library_files(id) ON DELETE CASCADE,
  page_number INTEGER,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  heading TEXT,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_type TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_lib_chunks_file ON library_document_chunks(file_id);
CREATE INDEX IF NOT EXISTS idx_lib_chunks_page ON library_document_chunks(file_id, page_number);

CREATE VIRTUAL TABLE IF NOT EXISTS library_chunks_fts USING fts5(
  content,
  heading,
  file_name,
  file_path UNINDEXED,
  file_type UNINDEXED,
  page_number UNINDEXED,
  file_id UNINDEXED,
  content='library_document_chunks',
  content_rowid='rowid'
);

CREATE TRIGGER IF NOT EXISTS trg_library_chunks_ai AFTER INSERT ON library_document_chunks BEGIN
  INSERT INTO library_chunks_fts(rowid, content, heading, file_name, file_path, file_type, page_number, file_id)
  VALUES (new.rowid, new.content, new.heading, new.file_name, new.file_path, new.file_type, new.page_number, new.file_id);
END;

CREATE TRIGGER IF NOT EXISTS trg_library_chunks_ad AFTER DELETE ON library_document_chunks BEGIN
  INSERT INTO library_chunks_fts(library_chunks_fts, rowid, content, heading, file_name, file_path, file_type, page_number, file_id)
  VALUES ('delete', old.rowid, old.content, old.heading, old.file_name, old.file_path, old.file_type, old.page_number, old.file_id);
END;

CREATE TRIGGER IF NOT EXISTS trg_library_chunks_au AFTER UPDATE ON library_document_chunks BEGIN
  INSERT INTO library_chunks_fts(library_chunks_fts, rowid, content, heading, file_name, file_path, file_type, page_number, file_id)
  VALUES ('delete', old.rowid, old.content, old.heading, old.file_name, old.file_path, old.file_type, old.page_number, old.file_id);
  INSERT INTO library_chunks_fts(rowid, content, heading, file_name, file_path, file_type, page_number, file_id)
  VALUES (new.rowid, new.content, new.heading, new.file_name, new.file_path, new.file_type, new.page_number, new.file_id);
END;
`

export class LibraryStorage {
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
    this.db.exec(LIBRARY_SCHEMA_DDL)
    try {
      this.db.exec('ALTER TABLE library_folder_roots ADD COLUMN course_id TEXT;')
    } catch {
      // Column may already exist
    }
    try {
      this.db.exec('ALTER TABLE library_files ADD COLUMN course_id TEXT;')
    } catch {
      // Column may already exist
    }
    try {
      this.db.exec("ALTER TABLE library_files ADD COLUMN availability_status TEXT DEFAULT 'available';")
    } catch {
      // Column may already exist
    }
  }

  public close(): void {
    if (!this.isExternalDb) {
      this.db.close()
    }
  }

  // ── Folder Root Management ──

  public addFolderRoot(input: { path: string; displayName?: string; courseId?: string | null }): LibraryFolderRoot {
    const normalizedPath = path.resolve(input.path)
    const displayName = input.displayName?.trim() || path.basename(normalizedPath) || normalizedPath
    const id = `root_${randomUUID().replace(/-/g, '').slice(0, 16)}`
    const now = new Date().toISOString()
    const courseId = input.courseId ?? null

    const stmt = this.db.prepare(`
      INSERT INTO library_folder_roots (id, path, display_name, added_at, scan_status, file_count, is_enabled, course_id)
      VALUES (?, ?, ?, ?, 'idle', 0, 1, ?)
      ON CONFLICT(path) DO UPDATE SET
        display_name = excluded.display_name,
        is_enabled = 1,
        course_id = coalesce(excluded.course_id, library_folder_roots.course_id)
      RETURNING *;
    `)

    const row = stmt.get(id, normalizedPath, displayName, now, courseId) as any
    return this.mapFolderRootRow(row)
  }

  public updateFolderRootCourse(rootId: string, courseId: string | null): boolean {
    const stmt = this.db.prepare(`UPDATE library_folder_roots SET course_id = ? WHERE id = ?;`)
    const result = stmt.run(courseId, rootId)
    if (Number(result.changes) > 0) {
      this.db.prepare(`UPDATE library_files SET course_id = ? WHERE root_id = ?;`).run(courseId, rootId)
      return true
    }
    return false
  }

  public relinkFolderRoot(rootId: string, newPath: string): { success: boolean; updatedFilesCount: number; error?: string } {
    const resolvedNewPath = path.resolve(newPath)
    if (!fs.existsSync(resolvedNewPath)) {
      return { success: false, updatedFilesCount: 0, error: `Target folder does not exist: ${resolvedNewPath}` }
    }
    const stat = fs.statSync(resolvedNewPath)
    if (!stat.isDirectory()) {
      return { success: false, updatedFilesCount: 0, error: `Target path is not a directory: ${resolvedNewPath}` }
    }

    const root = this.getFolderRoot(rootId)
    if (!root) {
      return { success: false, updatedFilesCount: 0, error: `Folder root not found: ${rootId}` }
    }

    const filesStmt = this.db.prepare(`SELECT id, relative_path FROM library_files WHERE root_id = ?;`)
    const files = filesStmt.all(rootId) as any[]

    this.db.exec('BEGIN IMMEDIATE;')
    try {
      this.db.prepare(`UPDATE library_folder_roots SET path = ? WHERE id = ?;`).run(resolvedNewPath, rootId)

      const updateFileStmt = this.db.prepare(`
        UPDATE library_files
        SET file_path = ?,
            availability_status = ?
        WHERE id = ?;
      `)
      const updateChunkStmt = this.db.prepare(`
        UPDATE library_document_chunks
        SET file_path = ?
        WHERE file_id = ?;
      `)

      let updatedCount = 0
      for (const file of files) {
        const newFilePath = path.resolve(resolvedNewPath, file.relative_path)
        if (!isPathContained(newFilePath, resolvedNewPath)) {
          throw new Error(`Path traversal violation detected for relative path: ${file.relative_path}`)
        }
        const exists = fs.existsSync(newFilePath)
        const status = exists ? 'available' : 'missing'
        updateFileStmt.run(newFilePath, status, file.id)
        updateChunkStmt.run(newFilePath, file.id)
        updatedCount++
      }

      this.db.exec('COMMIT;')
      return { success: true, updatedFilesCount: updatedCount }
    } catch (err) {
      this.db.exec('ROLLBACK;')
      return { success: false, updatedFilesCount: 0, error: (err as Error).message }
    }
  }

  public checkFilesIntegrity(rootId?: string): {
    total: number
    available: number
    missing: number
    changed: number
    missingFiles: LibraryFileRecord[]
  } {
    const sql = rootId
      ? `SELECT * FROM library_files WHERE root_id = ?;`
      : `SELECT * FROM library_files;`
    const rows = (rootId ? this.db.prepare(sql).all(rootId) : this.db.prepare(sql).all()) as any[]

    let available = 0
    let missing = 0
    let changed = 0
    const missingFiles: LibraryFileRecord[] = []

    const updateStatusStmt = this.db.prepare(`UPDATE library_files SET availability_status = ? WHERE id = ?;`)

    this.db.exec('BEGIN IMMEDIATE;')
    try {
      for (const row of rows) {
        const fileRecord = this.mapFileRecordRow(row)
        const exists = fs.existsSync(fileRecord.filePath)
        if (!exists) {
          missing++
          missingFiles.push(fileRecord)
          updateStatusStmt.run('missing', fileRecord.id)
        } else {
          try {
            const stat = fs.statSync(fileRecord.filePath)
            if (Math.abs(stat.mtimeMs - fileRecord.mtimeMs) > 1000) {
              changed++
              updateStatusStmt.run('changed', fileRecord.id)
            } else {
              available++
              updateStatusStmt.run('available', fileRecord.id)
            }
          } catch {
            missing++
            missingFiles.push(fileRecord)
            updateStatusStmt.run('missing', fileRecord.id)
          }
        }
      }
      this.db.exec('COMMIT;')
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }

    return {
      total: rows.length,
      available,
      missing,
      changed,
      missingFiles,
    }
  }

  public findDuplicateFiles(): Array<{ sha256: string; files: LibraryFileRecord[] }> {
    const dupsSql = `
      SELECT file_sha256, COUNT(*) as count
      FROM library_files
      WHERE file_sha256 IS NOT NULL AND file_sha256 != ''
      GROUP BY file_sha256
      HAVING count > 1;
    `
    const dupRows = this.db.prepare(dupsSql).all() as any[]
    if (dupRows.length === 0) return []

    const fileStmt = this.db.prepare(`SELECT * FROM library_files WHERE file_sha256 = ?;`)
    const result: Array<{ sha256: string; files: LibraryFileRecord[] }> = []

    for (const dup of dupRows) {
      const rows = fileStmt.all(dup.file_sha256) as any[]
      result.push({
        sha256: dup.file_sha256,
        files: rows.map((r) => this.mapFileRecordRow(r)),
      })
    }

    return result
  }

  public listFolderRoots(): LibraryFolderRoot[] {
    const stmt = this.db.prepare(`
      SELECT * FROM library_folder_roots
      ORDER BY added_at DESC;
    `)
    const rows = stmt.all() as any[]
    return rows.map((r) => this.mapFolderRootRow(r))
  }

  public getFolderRoot(id: string): LibraryFolderRoot | null {
    const stmt = this.db.prepare(`SELECT * FROM library_folder_roots WHERE id = ?;`)
    const row = stmt.get(id) as any
    return row ? this.mapFolderRootRow(row) : null
  }

  public getFolderRootByPath(folderPath: string): LibraryFolderRoot | null {
    const normalizedPath = path.resolve(folderPath)
    const stmt = this.db.prepare(`SELECT * FROM library_folder_roots WHERE path = ?;`)
    const row = stmt.get(normalizedPath) as any
    return row ? this.mapFolderRootRow(row) : null
  }

  public removeFolderRoot(id: string): boolean {
    const stmt = this.db.prepare(`DELETE FROM library_folder_roots WHERE id = ?;`)
    const result = stmt.run(id)
    return Number(result.changes) > 0
  }

  public updateFolderRootStatus(
    id: string,
    updates: {
      scanStatus?: LibraryScanStatus
      lastScannedAt?: string | null
      fileCount?: number
      errorMessage?: string | null
    }
  ): void {
    const sets: string[] = []
    const params: any[] = []

    if (updates.scanStatus !== undefined) {
      sets.push('scan_status = ?')
      params.push(updates.scanStatus)
    }
    if (updates.lastScannedAt !== undefined) {
      sets.push('last_scanned_at = ?')
      params.push(updates.lastScannedAt)
    }
    if (updates.fileCount !== undefined) {
      sets.push('file_count = ?')
      params.push(updates.fileCount)
    }
    if (updates.errorMessage !== undefined) {
      sets.push('error_message = ?')
      params.push(updates.errorMessage)
    }

    if (sets.length === 0) return

    params.push(id)
    const sql = `UPDATE library_folder_roots SET ${sets.join(', ')} WHERE id = ?;`
    this.db.prepare(sql).run(...params)
  }

  // ── File Records & Indexing ──

  public getFileRecordByPath(filePath: string): LibraryFileRecord | null {
    const normalizedPath = path.resolve(filePath)
    const stmt = this.db.prepare(`SELECT * FROM library_files WHERE file_path = ?;`)
    const row = stmt.get(normalizedPath) as any
    return row ? this.mapFileRecordRow(row) : null
  }

  public upsertFileRecord(input: {
    id?: string
    rootId: string
    filePath: string
    relativePath: string
    fileName: string
    extension: string
    mimeType: string
    fileType: LibraryFileType
    fileSizeBytes: number
    mtimeMs: number
    fileSha256: string | null
    extractionStatus: 'pending' | 'success' | 'failed' | 'unsupported'
    errorMessage: string | null
    courseId?: string | null
    availabilityStatus?: 'available' | 'missing' | 'changed'
  }): LibraryFileRecord {
    const id = input.id || `file_${randomUUID().replace(/-/g, '').slice(0, 16)}`
    const normalizedPath = path.resolve(input.filePath)
    const now = new Date().toISOString()
    const courseId = input.courseId ?? null
    const availabilityStatus = input.availabilityStatus ?? 'available'

    const stmt = this.db.prepare(`
      INSERT INTO library_files (
        id, root_id, file_path, relative_path, file_name, extension,
        mime_type, file_type, file_size_bytes, mtime_ms, file_sha256,
        extraction_status, error_message, indexed_at, course_id, availability_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(file_path) DO UPDATE SET
        root_id = excluded.root_id,
        relative_path = excluded.relative_path,
        file_name = excluded.file_name,
        extension = excluded.extension,
        mime_type = excluded.mime_type,
        file_type = excluded.file_type,
        file_size_bytes = excluded.file_size_bytes,
        mtime_ms = excluded.mtime_ms,
        file_sha256 = excluded.file_sha256,
        extraction_status = excluded.extraction_status,
        error_message = excluded.error_message,
        indexed_at = excluded.indexed_at,
        course_id = coalesce(excluded.course_id, library_files.course_id),
        availability_status = excluded.availability_status
      RETURNING *;
    `)

    const row = stmt.get(
      id,
      input.rootId ?? '',
      normalizedPath,
      input.relativePath ?? path.basename(normalizedPath),
      input.fileName ?? path.basename(normalizedPath),
      input.extension ?? path.extname(normalizedPath).replace(/^\./, ''),
      input.mimeType ?? 'application/octet-stream',
      input.fileType ?? 'notes',
      input.fileSizeBytes ?? 0,
      input.mtimeMs ?? Date.now(),
      input.fileSha256 ?? null,
      input.extractionStatus ?? 'pending',
      input.errorMessage ?? null,
      now,
      courseId,
      availabilityStatus
    ) as any

    return this.mapFileRecordRow(row)
  }

  public listFiles(filter?: ListFilesFilter): ListFilesResult {
    const conditions: string[] = []
    const params: any[] = []

    if (filter?.rootId) {
      conditions.push('root_id = ?')
      params.push(filter.rootId)
    }

    if (filter?.fileType && filter.fileType !== 'all') {
      conditions.push('file_type = ?')
      params.push(filter.fileType)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

    const countStmt = this.db.prepare(`SELECT COUNT(*) as total FROM library_files ${whereClause};`)
    const countRow = countStmt.get(...params) as any
    const total = Number(countRow?.total ?? 0)

    const limit = filter?.limit ?? 100
    const offset = filter?.offset ?? 0

    const listSql = `
      SELECT * FROM library_files
      ${whereClause}
      ORDER BY file_name ASC
      LIMIT ? OFFSET ?;
    `
    const listStmt = this.db.prepare(listSql)
    const rows = listStmt.all(...params, limit, offset) as any[]
    const files = rows.map((r) => this.mapFileRecordRow(r))

    return { files, total }
  }

  public deleteMissingFilesForRoot(rootId: string, validFilePaths: Set<string>): number {
    const stmt = this.db.prepare(`SELECT id, file_path FROM library_files WHERE root_id = ?;`)
    const files = stmt.all(rootId) as any[]

    let deletedCount = 0
    const deleteStmt = this.db.prepare(`DELETE FROM library_files WHERE id = ?;`)

    this.db.exec('BEGIN IMMEDIATE;')
    try {
      for (const file of files) {
        if (!validFilePaths.has(file.file_path)) {
          deleteStmt.run(file.id)
          deletedCount++
        }
      }
      this.db.exec('COMMIT;')
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }

    return deletedCount
  }

  public replaceChunksForFile(
    fileId: string,
    chunks: readonly ExtractedChunk[],
    metadata: { fileName: string; filePath: string; fileType: LibraryFileType }
  ): void {
    const deleteStmt = this.db.prepare(`DELETE FROM library_document_chunks WHERE file_id = ?;`)
    const insertStmt = this.db.prepare(`
      INSERT INTO library_document_chunks (
        id, file_id, page_number, chunk_index, content, heading, file_name, file_path, file_type
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);
    `)

    this.db.exec('BEGIN IMMEDIATE;')
    try {
      deleteStmt.run(fileId)

      for (const chunk of chunks) {
        const chunkId = `chk_${randomUUID().replace(/-/g, '').slice(0, 16)}`
        insertStmt.run(
          chunkId,
          fileId,
          chunk.pageNumber,
          chunk.chunkIndex,
          chunk.content,
          chunk.heading,
          metadata.fileName,
          metadata.filePath,
          metadata.fileType
        )
      }

      this.db.exec('COMMIT;')
    } catch (err) {
      this.db.exec('ROLLBACK;')
      throw err
    }
  }

  // ── FTS5 Search ──

  public search(query: LibrarySearchQuery): LibrarySearchResult {
    const startTime = Date.now()
    const sanitized = sanitizeFts5Query(query.query)

    if (!sanitized) {
      return {
        query: query.query,
        results: [],
        totalMatches: 0,
        executionTimeMs: Date.now() - startTime,
      }
    }

    const conditions: string[] = ['library_chunks_fts MATCH ?']
    const params: any[] = [sanitized]

    if (query.fileType && query.fileType !== 'all') {
      conditions.push('c.file_type = ?')
      params.push(query.fileType)
    }

    if (query.rootId) {
      conditions.push('f.root_id = ?')
      params.push(query.rootId)
    }

    const limit = query.limit ?? 50
    const offset = query.offset ?? 0

    const searchSql = `
      SELECT
        c.id as chunkId,
        c.file_id as fileId,
        c.file_name as fileName,
        c.file_path as filePath,
        c.file_type as fileType,
        c.page_number as pageNumber,
        c.heading as heading,
        snippet(library_chunks_fts, 0, '<mark>', '</mark>', '...', 24) as snippet,
        bm25(library_chunks_fts) as score
      FROM library_chunks_fts
      JOIN library_document_chunks c ON c.rowid = library_chunks_fts.rowid
      JOIN library_files f ON f.id = c.file_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY bm25(library_chunks_fts) ASC
      LIMIT ? OFFSET ?;
    `

    const rows = this.db.prepare(searchSql).all(...params, limit, offset) as any[]

    const countSql = `
      SELECT COUNT(*) as total
      FROM library_chunks_fts
      JOIN library_document_chunks c ON c.rowid = library_chunks_fts.rowid
      JOIN library_files f ON f.id = c.file_id
      WHERE ${conditions.join(' AND ')};
    `
    const countRow = this.db.prepare(countSql).get(...params) as any
    const totalMatches = Number(countRow?.total ?? 0)

    const results: LibrarySearchResultItem[] = rows.map((r) => ({
      chunkId: r.chunkId,
      fileId: r.fileId,
      fileName: r.fileName,
      filePath: r.filePath,
      fileType: r.fileType as LibraryFileType,
      pageNumber: r.pageNumber ?? null,
      heading: r.heading ?? null,
      snippet: r.snippet || '',
      score: Number(r.score ?? 0),
    }))

    return {
      query: query.query,
      results,
      totalMatches,
      executionTimeMs: Date.now() - startTime,
    }
  }

  // ── Path Security Authorization Check ──

  public isPathAuthorized(candidatePath: string): boolean {
    if (!candidatePath || typeof candidatePath !== 'string') return false
    const enabledRoots = this.listFolderRoots()
      .filter((r) => r.isEnabled)
      .map((r) => r.path)
    return isCandidateAuthorized(candidatePath, enabledRoots)
  }

  // ── Row Mappers ──

  private mapFolderRootRow(row: any): LibraryFolderRoot {
    return {
      id: row.id,
      path: row.path,
      displayName: row.display_name,
      addedAt: row.added_at,
      scanStatus: row.scan_status as LibraryScanStatus,
      lastScannedAt: row.last_scanned_at || null,
      fileCount: Number(row.file_count ?? 0),
      isEnabled: Boolean(row.is_enabled),
      errorMessage: row.error_message || null,
      courseId: row.course_id || null,
    }
  }

  private mapFileRecordRow(row: any): LibraryFileRecord {
    return {
      id: row.id,
      rootId: row.root_id,
      filePath: row.file_path,
      relativePath: row.relative_path,
      fileName: row.file_name,
      extension: row.extension,
      mimeType: row.mime_type,
      fileType: row.file_type as LibraryFileType,
      fileSizeBytes: Number(row.file_size_bytes ?? 0),
      mtimeMs: Number(row.mtime_ms ?? 0),
      fileSha256: row.file_sha256 || null,
      extractionStatus: row.extraction_status,
      errorMessage: row.error_message || null,
      indexedAt: row.indexed_at,
      courseId: row.course_id || null,
      availabilityStatus: (row.availability_status as any) || 'available',
    }
  }
}
