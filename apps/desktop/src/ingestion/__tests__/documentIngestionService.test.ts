import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { DocumentIngestionService } from '../documentIngestionService.js'
import {
  createMinimalPdf,
  createMultiPagePdf,
  createEmptyTextPdf,
} from './pdfFixtures.js'

describe('Document Ingestion Service (End-to-End)', () => {
  let tmpDir: string
  let service: DocumentIngestionService

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-svc-test-'))
    service = new DocumentIngestionService(tmpDir)
  })

  afterEach(() => {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    } catch {}
  })

  it('performs end-to-end ingestion and indexing of a multi-page PDF', async () => {
    // 1. Create a course
    const course = service.createCourse({
      code: 'CS 107',
      title: 'Computer Organization & Systems',
      term: 'Winter 2026',
    })

    // 2. Write a synthetic multi-page assignment PDF to disk
    const pdfPath = path.join(tmpDir, 'assign1_pointers.pdf')
    const pdfData = createMultiPagePdf(
      'Assignment 1: Pointer Arithmetic and Memory Allocation in C',
      'Deliverables: Implement custom malloc and free routines in heap.c'
    )
    fs.writeFileSync(pdfPath, pdfData)

    // 3. Ingest the document
    const result = await service.ingestDocument({
      courseId: course.id,
      filePath: pdfPath,
    })

    expect(result.success).toBe(true)
    expect(result.hasExtractableText).toBe(true)
    expect(result.chunksIndexed).toBe(2)
    expect(result.document.extractionStatus).toBe('INDEXED')
    expect(result.document.pageCount).toBe(2)
    expect(result.document.fileName).toBe('assign1_pointers.pdf')

    // 4. Search across indexed content
    const searchRes = service.searchDocuments({
      query: 'Pointer Arithmetic',
      courseId: course.id,
    })

    expect(searchRes.totalMatches).toBeGreaterThan(0)
    expect(searchRes.results[0].documentId).toBe(result.document.id)
    expect(searchRes.results[0].pageNumber).toBe(1)
    expect(searchRes.results[0].snippet).toContain('<mark>')

    // 5. Search second page content
    const searchRes2 = service.searchDocuments({
      query: 'heap malloc',
      courseId: course.id,
    })

    expect(searchRes2.totalMatches).toBeGreaterThan(0)
    expect(searchRes2.results[0].pageNumber).toBe(2)
  })

  it('fails safely and honestly when document has no extractable text (does NOT report false success)', async () => {
    const course = service.createCourse({
      code: 'MATH 104',
      title: 'Real Analysis',
    })

    // Write empty/scanned PDF (no text stream)
    const scannedPdfPath = path.join(tmpDir, 'scanned_notes.pdf')
    fs.writeFileSync(scannedPdfPath, createEmptyTextPdf())

    const result = await service.ingestDocument({
      courseId: course.id,
      filePath: scannedPdfPath,
    })

    expect(result.success).toBe(false)
    expect(result.hasExtractableText).toBe(false)
    expect(result.chunksIndexed).toBe(0)
    expect(result.document.extractionStatus).toBe('NO_EXTRACTABLE_TEXT')
    expect(result.errorMessage).toContain('no extractable text')

    // Document record is persisted with status NO_EXTRACTABLE_TEXT for auditability
    const docInDb = service.getDocument(result.document.id)
    expect(docInDb?.extractionStatus).toBe('NO_EXTRACTABLE_TEXT')
    expect(docInDb?.errorMessage).toContain('scanned')
  })

  it('deduplicates identical files in the same course', async () => {
    const course = service.createCourse({
      code: 'CS 140',
      title: 'Operating Systems',
    })

    const pdfPath = path.join(tmpDir, 'pintos_spec.pdf')
    fs.writeFileSync(pdfPath, createMinimalPdf('Project 1: Threads and Synchronization in Pintos'))

    // Ingest first time
    const res1 = await service.ingestDocument({ courseId: course.id, filePath: pdfPath })
    expect(res1.success).toBe(true)

    // Ingest second time with same file
    const res2 = await service.ingestDocument({ courseId: course.id, filePath: pdfPath })
    expect(res2.success).toBe(true)
    expect(res2.document.id).toBe(res1.document.id) // reused existing record

    // Ensure documents list has only 1 document
    const docs = service.listDocuments(course.id)
    expect(docs).toHaveLength(1)
  })

  it('handles malformed non-PDF files safely by setting status to FAILED', async () => {
    const course = service.createCourse({ code: 'CS 105', title: 'Web' })
    const bogusPath = path.join(tmpDir, 'corrupt.pdf')
    fs.writeFileSync(bogusPath, '%PDF-1.4\nCorrupted garbage stream and invalid xref table without trailer')

    const result = await service.ingestDocument({
      courseId: course.id,
      filePath: bogusPath,
    })

    expect(result.success).toBe(false)
    expect(result.document.extractionStatus).toBe('FAILED')
    expect(result.document.errorMessage).toBeDefined()
  })

  it('rejects ingestion when course does not exist', async () => {
    const pdfPath = path.join(tmpDir, 'test.pdf')
    fs.writeFileSync(pdfPath, createMinimalPdf('Test'))

    await expect(
      service.ingestDocument({
        courseId: '00000000-0000-0000-0000-000000000000',
        filePath: pdfPath,
      })
    ).rejects.toThrow(/Course not found/i)
  })
})
