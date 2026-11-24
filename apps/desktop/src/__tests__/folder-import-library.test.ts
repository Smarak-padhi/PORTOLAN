/**
 * Portolan — Safe Folder Import & Library Storage Test Suite
 *
 * Verifies Phase 1 personal academic library requirements:
 * 1. Non-destructive in-place scanning and folder preview (supported/unsupported breakdown, size, samples).
 * 2. Course association during import.
 * 3. Atomic relinking of moved folder roots.
 * 4. File integrity checking (detecting missing, modified, or intact files).
 * 5. Duplicate file grouping by SHA-256 hash.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { LibraryStorage } from '../library/libraryStorage.js'
import { previewFolder, scanFolder } from '../library/libraryScanner.js'

describe('Personal Academic Library: Safe Folder Import & Integrity', () => {
  let tempDir: string
  let dbPath: string
  let db: DatabaseSync
  let storage: LibraryStorage

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-lib-test-'))
    dbPath = path.join(tempDir, 'test-vault.db')
    db = new DatabaseSync(dbPath)
    storage = new LibraryStorage(db)
  })

  afterEach(() => {
    try {
      storage.close()
    } catch {}
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  it('1. provides accurate folder preview with supported/unsupported breakdown, size, and samples', async () => {
    const academicFolder = path.join(tempDir, 'CS101_Materials')
    fs.mkdirSync(academicFolder, { recursive: true })

    // Create supported files
    fs.writeFileSync(path.join(academicFolder, 'syllabus.pdf'), '%PDF-1.4 test syllabus')
    fs.writeFileSync(path.join(academicFolder, 'lecture1.md'), '# Lecture 1\nIntroduction')
    fs.writeFileSync(path.join(academicFolder, 'notes.txt'), 'Plain text notes')

    // Create unsupported files
    fs.writeFileSync(path.join(academicFolder, 'archive.zip'), 'PK dummy zip content')
    fs.writeFileSync(path.join(academicFolder, 'binary.exe'), 'MZ dummy executable')

    const preview = await previewFolder(academicFolder)

    expect(preview.rootPath).toBe(path.resolve(academicFolder))
    expect(preview.candidateCount).toBe(3) // pdf, md, txt
    expect(preview.unsupportedCount).toBe(2) // zip, exe
    expect(preview.totalSizeBytes).toBeGreaterThan(0)
    expect(preview.sampleFiles).toBeDefined()
    expect(preview.sampleFiles?.length).toBe(5)
  })

  it('2. imports folder non-destructively in-place and links to course', async () => {
    const courseFolder = path.join(tempDir, 'MATH201')
    fs.mkdirSync(courseFolder, { recursive: true })
    const pdfPath = path.join(courseFolder, 'linear_algebra.txt')
    fs.writeFileSync(pdfPath, 'matrix vectors determinants')

    const root = storage.addFolderRoot({
      path: courseFolder,
      displayName: 'MATH201',
      courseId: 'course_math201',
    })

    const progress = await scanFolder(root, storage)
    expect(progress.status).toBe('completed')

    // Verify folder record in DB has course_id
    const folders = storage.listFolderRoots()
    expect(folders.length).toBe(1)
    expect(folders[0].courseId).toBe('course_math201')
    expect(folders[0].path).toBe(path.resolve(courseFolder))

    // Verify original file on disk remains untouched
    expect(fs.existsSync(pdfPath)).toBe(true)
    const content = fs.readFileSync(pdfPath, 'utf8')
    expect(content).toBe('matrix vectors determinants')

    // Verify file record in DB has course_id propagated
    const { files } = storage.listFiles({ rootId: folders[0].id })
    expect(files.length).toBe(1)
    expect(files[0].courseId).toBe('course_math201')
    expect(files[0].filePath).toBe(path.resolve(pdfPath))
  })

  it('3. relinks folder atomically when moved to a new root directory', async () => {
    const originalFolder = path.join(tempDir, 'Physics_Original')
    fs.mkdirSync(originalFolder, { recursive: true })
    fs.writeFileSync(path.join(originalFolder, 'mechanics.txt'), 'Newton laws')

    const root = storage.addFolderRoot({ path: originalFolder, courseId: 'PHYS101' })
    await scanFolder(root, storage)

    // Simulate moving folder to a new location
    const newFolder = path.join(tempDir, 'Physics_Moved')
    fs.renameSync(originalFolder, newFolder)

    // Relink folder to new location
    const relinkResult = storage.relinkFolderRoot(root.id, newFolder)
    expect(relinkResult.success).toBe(true)
    expect(relinkResult.updatedFilesCount).toBe(1)

    // Verify files in DB point to new location and exist
    const { files } = storage.listFiles({ rootId: root.id })
    expect(files[0].filePath).toBe(path.resolve(path.join(newFolder, 'mechanics.txt')))
    expect(fs.existsSync(files[0].filePath)).toBe(true)
  })

  it('4. performs file integrity check detecting missing and intact files', async () => {
    const folder = path.join(tempDir, 'Biology')
    fs.mkdirSync(folder, { recursive: true })
    const f1 = path.join(folder, 'cells.txt')
    const f2 = path.join(folder, 'genetics.txt')
    fs.writeFileSync(f1, 'cell biology')
    fs.writeFileSync(f2, 'genetics dna')

    const root = storage.addFolderRoot({ path: folder })
    await scanFolder(root, storage)

    // Remove one file externally to simulate user deletion
    fs.unlinkSync(f2)

    const integrity = storage.checkFilesIntegrity()
    expect(integrity.total).toBe(2)
    expect(integrity.available).toBe(1)
    expect(integrity.missing).toBe(1)
    expect(integrity.missingFiles.length).toBe(1)
    expect(integrity.missingFiles[0].filePath).toBe(path.resolve(f2))
  })

  it('5. identifies duplicate files by hash without deleting original files', async () => {
    const folder = path.join(tempDir, 'DuplicatesTest')
    fs.mkdirSync(folder, { recursive: true })
    const content = 'Identical lecture slides and derivations'

    fs.writeFileSync(path.join(folder, 'lecture_copy1.md'), content)
    fs.writeFileSync(path.join(folder, 'lecture_copy2.md'), content)
    fs.writeFileSync(path.join(folder, 'unique_notes.md'), 'Completely different unique notes')

    const root = storage.addFolderRoot({ path: folder })
    await scanFolder(root, storage)

    const duplicates = storage.findDuplicateFiles()
    expect(duplicates.length).toBe(1)
    expect(duplicates[0].files.length).toBe(2)
    expect(duplicates[0].files.map((f) => f.fileName)).toContain('lecture_copy1.md')
    expect(duplicates[0].files.map((f) => f.fileName)).toContain('lecture_copy2.md')

    // Both files still exist on disk safely
    expect(fs.existsSync(path.join(folder, 'lecture_copy1.md'))).toBe(true)
    expect(fs.existsSync(path.join(folder, 'lecture_copy2.md'))).toBe(true)
  })
})
