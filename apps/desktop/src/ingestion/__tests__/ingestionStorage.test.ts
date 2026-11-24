import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { IngestionStorage, sanitizeFts5Query } from '../ingestionStorage.js'
import type { ExtractedPage } from '../types.js'

describe('Ingestion Storage & SQLite FTS5 Indexing', () => {
  let tmpDir: string
  let storage: IngestionStorage

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-storage-test-'))
    storage = new IngestionStorage(tmpDir)
  })

  afterEach(() => {
    storage.close()
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    } catch {}
  })

  describe('Course Operations', () => {
    it('creates, retrieves, and lists courses', () => {
      const courseA = storage.createCourse({
        code: 'CS 101',
        title: 'Introduction to Computer Science',
        term: 'Fall 2026',
        color: '#3b82f6',
      })
      expect(courseA.id).toBeDefined()
      expect(courseA.code).toBe('CS 101')
      expect(courseA.title).toBe('Introduction to Computer Science')
      expect(courseA.term).toBe('Fall 2026')

      const courseB = storage.createCourse({
        code: 'MATH 201',
        title: 'Linear Algebra and Differential Equations',
      })

      const fetched = storage.getCourse(courseA.id)
      expect(fetched).not.toBeNull()
      expect(fetched?.id).toBe(courseA.id)
      expect(fetched?.code).toBe('CS 101')

      const list = storage.listCourses()
      expect(list).toHaveLength(2)
      expect(list[0].code).toBe('CS 101')
      expect(list[1].code).toBe('MATH 201')
    })

    it('rejects courses with empty code or title', () => {
      expect(() => storage.createCourse({ code: '', title: 'Test' })).toThrow(/code cannot be empty/i)
      expect(() => storage.createCourse({ code: 'CS50', title: '   ' })).toThrow(/title cannot be empty/i)
    })

    it('deletes courses cleanly', () => {
      const course = storage.createCourse({ code: 'PHYS 100', title: 'Mechanics' })
      expect(storage.getCourse(course.id)).not.toBeNull()

      const deleted = storage.deleteCourse(course.id)
      expect(deleted).toBe(true)
      expect(storage.getCourse(course.id)).toBeNull()
    })
  })

  describe('Document Operations', () => {
    it('creates documents associated with courses and tracks extraction status', () => {
      const course = storage.createCourse({ code: 'CS 106B', title: 'Programming Abstractions' })

      const doc = storage.insertDocument({
        courseId: course.id,
        fileName: 'assignment_1.pdf',
        filePath: '/safe/path/assignment_1.pdf',
        fileSha256: 'a1b2c3d4e5f6',
        fileSizeBytes: 1048576,
        extractionStatus: 'PENDING',
      })

      expect(doc.id).toBeDefined()
      expect(doc.courseId).toBe(course.id)
      expect(doc.extractionStatus).toBe('PENDING')
      expect(doc.pageCount).toBe(0)

      // Update to INDEXED with pageCount
      storage.updateDocumentStatus(doc.id, 'INDEXED', { pageCount: 5 })
      const updated = storage.getDocument(doc.id)
      expect(updated?.extractionStatus).toBe('INDEXED')
      expect(updated?.pageCount).toBe(5)
    })

    it('enforces foreign key constraint: rejects documents referencing non-existent course', () => {
      expect(() =>
        storage.insertDocument({
          courseId: 'non-existent-course-id',
          fileName: 'rogue.pdf',
          filePath: '/path/rogue.pdf',
          fileSha256: 'deadbeef',
          fileSizeBytes: 512,
          extractionStatus: 'PENDING',
        })
      ).toThrow(/does not exist/i)
    })
  })

  describe('FTS5 Full-Text Search and Snippets', () => {
    it('indexes chunks and returns BM25-ranked search results with page numbers and snippets', () => {
      const course = storage.createCourse({ code: 'CS 224N', title: 'Natural Language Processing' })
      const doc = storage.insertDocument({
        courseId: course.id,
        fileName: 'assignment_2_transformers.pdf',
        filePath: '/docs/assignment_2_transformers.pdf',
        fileSha256: '1234567890abcdef',
        fileSizeBytes: 2048,
        extractionStatus: 'EXTRACTING',
      })

      const pages: ExtractedPage[] = [
        {
          pageNumber: 1,
          heading: 'Problem 1: Self-Attention Mechanism',
          text: 'In this assignment, you will implement multi-head self-attention from scratch using PyTorch.',
          characterCount: 95,
        },
        {
          pageNumber: 2,
          heading: 'Problem 2: Positional Encoding',
          text: 'Because transformer architectures lack recurrence, positional encodings must be added to input embeddings.',
          characterCount: 110,
        },
        {
          pageNumber: 3,
          heading: 'Submission Guidelines',
          text: 'Submit your solution zip file to Gradescope by Friday midnight. Late submissions lose 10% per day.',
          characterCount: 99,
        },
      ]

      const chunksCount = storage.storeDocumentChunks(doc.id, course.id, pages)
      expect(chunksCount).toBe(3)

      storage.updateDocumentStatus(doc.id, 'INDEXED', { pageCount: 3 })

      // Search for "self-attention"
      const searchRes = storage.searchDocuments({ query: 'self-attention' })
      expect(searchRes.totalMatches).toBeGreaterThan(0)
      expect(searchRes.results[0].documentId).toBe(doc.id)
      expect(searchRes.results[0].pageNumber).toBe(1)
      expect(searchRes.results[0].fileName).toBe('assignment_2_transformers.pdf')
      expect(searchRes.results[0].heading).toContain('Self-Attention')
      expect(searchRes.results[0].snippet).toContain('<mark>')

      // Search for "positional encodings"
      const searchRes2 = storage.searchDocuments({ query: 'positional' })
      expect(searchRes2.totalMatches).toBeGreaterThan(0)
      expect(searchRes2.results[0].pageNumber).toBe(2)
      expect(searchRes2.results[0].snippet.toLowerCase()).toContain('<mark>positional</mark>')
    })

    it('filters search results strictly by courseId when provided', () => {
      const course1 = storage.createCourse({ code: 'CS 101', title: 'Intro CS' })
      const course2 = storage.createCourse({ code: 'CS 102', title: 'Data Structures' })

      const doc1 = storage.insertDocument({
        courseId: course1.id,
        fileName: 'doc1.pdf',
        filePath: '/doc1.pdf',
        fileSha256: 'hash1',
        fileSizeBytes: 100,
        extractionStatus: 'INDEXED',
      })
      const doc2 = storage.insertDocument({
        courseId: course2.id,
        fileName: 'doc2.pdf',
        filePath: '/doc2.pdf',
        fileSha256: 'hash2',
        fileSizeBytes: 100,
        extractionStatus: 'INDEXED',
      })

      storage.storeDocumentChunks(doc1.id, course1.id, [
        { pageNumber: 1, text: 'Quicksort and mergesort algorithms in Python', characterCount: 45 },
      ])
      storage.storeDocumentChunks(doc2.id, course2.id, [
        { pageNumber: 1, text: 'Quicksort analysis and recursion trees in Java', characterCount: 46 },
      ])

      // Unfiltered search: returns 2 matches
      const allResults = storage.searchDocuments({ query: 'quicksort' })
      expect(allResults.totalMatches).toBe(2)

      // Filtered search: course1 only
      const c1Results = storage.searchDocuments({ query: 'quicksort', courseId: course1.id })
      expect(c1Results.totalMatches).toBe(1)
      expect(c1Results.results[0].courseId).toBe(course1.id)
      expect(c1Results.results[0].documentId).toBe(doc1.id)

      // Filtered search: course2 only
      const c2Results = storage.searchDocuments({ query: 'quicksort', courseId: course2.id })
      expect(c2Results.totalMatches).toBe(1)
      expect(c2Results.results[0].courseId).toBe(course2.id)
      expect(c2Results.results[0].documentId).toBe(doc2.id)
    })

    it('sanitizes dangerous FTS5 query characters without syntax errors', () => {
      const course = storage.createCourse({ code: 'TEST', title: 'Test' })
      const doc = storage.insertDocument({
        courseId: course.id,
        fileName: 'cpp.pdf',
        filePath: '/cpp.pdf',
        fileSha256: 'h1',
        fileSizeBytes: 100,
        extractionStatus: 'INDEXED',
      })
      storage.storeDocumentChunks(doc.id, course.id, [
        { pageNumber: 1, text: 'Working with C++ raw pointers and references: int* ptr = &val;', characterCount: 60 },
      ])

      // Queries that would normally break raw SQLite FTS5 parser
      const dangerousQueries = [
        'C++',
        'int*',
        'ptr = &val;',
        'pointers OR (NOT NEAR)',
        '"unclosed quote',
        '***',
        'foo:bar',
        '   ',
        '',
      ]

      for (const q of dangerousQueries) {
        expect(() => {
          const res = storage.searchDocuments({ query: q })
          expect(res).toBeDefined()
        }).not.toThrow()
      }

      // Verify sanitized query utility (DEF-002: preserves programming symbols, avoids broad wildcard)
      expect(sanitizeFts5Query('C++')).toBe('"C++"')
      expect(sanitizeFts5Query('int main()')).toBe('"int"* "main()"')
      expect(sanitizeFts5Query('   ')).toBe('')
      expect(sanitizeFts5Query('++')).toBe('')
      expect(sanitizeFts5Query('std::vector')).toBe('"std::vector"')
    })

    it('cascades deletion: deleting a document cleans up chunks and FTS index with zero stale matches', () => {
      const course = storage.createCourse({ code: 'CS 161', title: 'Algorithms' })
      const doc = storage.insertDocument({
        courseId: course.id,
        fileName: 'graph_algorithms.pdf',
        filePath: '/graph_algorithms.pdf',
        fileSha256: 'sha-graph',
        fileSizeBytes: 500,
        extractionStatus: 'INDEXED',
      })

      storage.storeDocumentChunks(doc.id, course.id, [
        { pageNumber: 1, text: 'Dijkstras algorithm solves the single-source shortest path problem.', characterCount: 65 },
      ])

      expect(storage.searchDocuments({ query: 'Dijkstras' }).totalMatches).toBe(1)

      // Delete the document
      const deleted = storage.deleteDocument(doc.id)
      expect(deleted).toBe(true)

      // FTS search should return 0 matches now
      expect(storage.searchDocuments({ query: 'Dijkstras' }).totalMatches).toBe(0)
      expect(storage.getDocumentChunks(doc.id)).toHaveLength(0)
    })

    it('cascades deletion: deleting a course cleans up all documents, chunks, and FTS index', () => {
      const course = storage.createCourse({ code: 'CS 189', title: 'Machine Learning' })
      const doc = storage.insertDocument({
        courseId: course.id,
        fileName: 'backprop.pdf',
        filePath: '/backprop.pdf',
        fileSha256: 'sha-backprop',
        fileSizeBytes: 500,
        extractionStatus: 'INDEXED',
      })

      storage.storeDocumentChunks(doc.id, course.id, [
        { pageNumber: 1, text: 'Gradient descent computes parameter updates via backpropagation.', characterCount: 65 },
      ])

      expect(storage.searchDocuments({ query: 'backpropagation' }).totalMatches).toBe(1)

      // Delete the course
      storage.deleteCourse(course.id)

      expect(storage.searchDocuments({ query: 'backpropagation' }).totalMatches).toBe(0)
      expect(storage.getDocument(doc.id)).toBeNull()
    })
  })
})
