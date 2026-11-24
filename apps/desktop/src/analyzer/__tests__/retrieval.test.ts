import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { IngestionStorage } from '../../ingestion/ingestionStorage.js'
import { retrieveDocumentContext } from '../retrieval.js'

describe('Document Context Retrieval for Assignment Analysis', () => {
  let tmpDir: string
  let storage: IngestionStorage

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-retrieval-test-'))
    storage = new IngestionStorage(tmpDir)
  })

  afterEach(() => {
    storage.close()
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    } catch {}
  })

  it('retrieves and groups multi-page document chunks with exact 1-indexed page boundaries', () => {
    const course = storage.createCourse({
      code: 'CS 110',
      title: 'Principles of Computer Systems',
    })

    const doc = storage.insertDocument({
      courseId: course.id,
      fileName: 'assign2_multiprocessing.pdf',
      filePath: '/safe/path/assign2.pdf',
      fileSha256: 'sha-multiprocessing-123',
      fileSizeBytes: 4096,
      extractionStatus: 'INDEXED',
      pageCount: 2,
    })

    // Store multiple chunks across page 1 and page 2
    storage.storeDocumentChunks(doc.id, course.id, [
      {
        pageNumber: 1,
        heading: 'Assignment Overview',
        text: 'In this assignment, you will write a multiprocessing farm using fork and pipe in C.',
        characterCount: 82,
      },
      {
        pageNumber: 2,
        heading: 'Deliverables & Grading',
        text: 'Submit farm.c and report.txt by Wednesday. All processes must be reaped with waitpid.',
        characterCount: 87,
      },
    ])

    const result = retrieveDocumentContext(storage, doc.id)

    expect(result.success).toBe(true)
    expect(result.document?.id).toBe(doc.id)
    expect(result.course?.code).toBe('CS 110')
    expect(result.pages).toHaveLength(2)

    // Check page 1
    expect(result.pages![0].pageNumber).toBe(1)
    expect(result.pages![0].heading).toBe('Assignment Overview')
    expect(result.pages![0].text).toContain('multiprocessing farm')

    // Check page 2
    expect(result.pages![1].pageNumber).toBe(2)
    expect(result.pages![1].heading).toBe('Deliverables & Grading')
    expect(result.pages![1].text).toContain('waitpid')

    // Formatted context has clear boundary markers
    expect(result.formattedContext).toContain('=== [DOCUMENT: "assign2_multiprocessing.pdf"')
    expect(result.formattedContext).toContain('PAGE: 1]')
    expect(result.formattedContext).toContain('PAGE: 2]')
    expect(result.totalCharacters).toBeGreaterThan(150)
  })

  it('fails with DOCUMENT_NOT_FOUND when document ID does not exist', () => {
    const result = retrieveDocumentContext(storage, 'non-existent-doc-id')
    expect(result.success).toBe(false)
    expect(result.errorCode).toBe('DOCUMENT_NOT_FOUND')
    expect(result.error).toContain('Document not found')
  })

  it('fails with NO_EXTRACTABLE_TEXT when document is scanned or image-only', () => {
    const course = storage.createCourse({ code: 'CS 101', title: 'Intro' })
    const doc = storage.insertDocument({
      courseId: course.id,
      fileName: 'scanned_handout.pdf',
      filePath: '/path/scanned.pdf',
      fileSha256: 'sha-scanned',
      fileSizeBytes: 2048,
      extractionStatus: 'NO_EXTRACTABLE_TEXT',
      errorMessage: 'Scanned document with no text',
    })

    const result = retrieveDocumentContext(storage, doc.id)
    expect(result.success).toBe(false)
    expect(result.errorCode).toBe('NO_EXTRACTABLE_TEXT')
    expect(result.error).toContain('no extractable text')
  })

  it('fails with EXTRACTION_FAILED when document extraction previously crashed', () => {
    const course = storage.createCourse({ code: 'CS 101', title: 'Intro' })
    const doc = storage.insertDocument({
      courseId: course.id,
      fileName: 'corrupt.pdf',
      filePath: '/path/corrupt.pdf',
      fileSha256: 'sha-corrupt',
      fileSizeBytes: 2048,
      extractionStatus: 'FAILED',
      errorMessage: 'Corrupt PDF stream',
    })

    const result = retrieveDocumentContext(storage, doc.id)
    expect(result.success).toBe(false)
    expect(result.errorCode).toBe('EXTRACTION_FAILED')
    expect(result.error).toContain('previously failed')
  })

  it('fails with INSUFFICIENT_CONTEXT when document has zero text chunks in database', () => {
    const course = storage.createCourse({ code: 'CS 101', title: 'Intro' })
    const doc = storage.insertDocument({
      courseId: course.id,
      fileName: 'empty_chunks.pdf',
      filePath: '/path/empty.pdf',
      fileSha256: 'sha-empty',
      fileSizeBytes: 1024,
      extractionStatus: 'INDEXED',
      // No chunks inserted!
    })

    const result = retrieveDocumentContext(storage, doc.id)
    expect(result.success).toBe(false)
    expect(result.errorCode).toBe('INSUFFICIENT_CONTEXT')
    expect(result.error).toContain('zero indexed text chunks')
  })
})
