import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { IngestionStorage, sanitizeFts5Query } from '../ingestionStorage.js'

describe('REBASE-IMPLEMENTATION-004: UX Corrections & Regression Suite', () => {
  let tmpDir: string
  let storage: IngestionStorage
  let testCourseId: string

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-ux-test-'))
    const dbPath = path.join(tmpDir, 'ux-test.db')
    storage = new IngestionStorage(dbPath)

    const course = storage.createCourse({
      code: 'CS 106B',
      title: 'Programming Abstractions in C++',
    })
    testCourseId = course.id

    const doc = storage.insertDocument({
      courseId: course.id,
      fileName: 'assign1_cpp.pdf',
      filePath: '/tmp/assign1_cpp.pdf',
      fileSha256: 'sha-cpp-106b',
      fileSizeBytes: 2048,
      extractionStatus: 'INDEXED',
      pageCount: 3,
    })

    // Store rich text chunks with programming terms and distractors
    storage.storeDocumentChunks(doc.id, course.id, [
      {
        pageNumber: 1,
        heading: 'Introduction to C++ Programming',
        text: 'Stanford CS 106B. In this assignment, you will write C++ code with std::vector and Grid.',
        characterCount: 90,
      },
      {
        pageNumber: 2,
        heading: 'Pointers & Memory',
        text: 'Learn C++ pointers and memory management. Use pointer dereference p->next carefully.',
        characterCount: 85,
      },
      {
        pageNumber: 3,
        heading: 'Logic & Verification',
        text: 'Check if x != y and verify a == b. Coffee, Cake, and Cookies are served at office hours.',
        characterCount: 88,
      },
    ])
  })

  afterEach(() => {
    storage.close()
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    } catch {}
  })

  describe('DEF-002: FTS5 Programming Symbol Query Sanitization & Search', () => {
    it('sanitizes programming symbols without corrupting them into broad wildcards', () => {
      // Single letter / short language names must NOT have prefix wildcard '*'
      expect(sanitizeFts5Query('C++')).toBe('"C++"')
      expect(sanitizeFts5Query('C#')).toBe('"C#"')
      expect(sanitizeFts5Query('C')).toBe('"C"')

      // Compound technical terms
      expect(sanitizeFts5Query('C++ pointers')).toBe('"C++" "pointers"*')
      expect(sanitizeFts5Query('std::vector')).toBe('"std::vector"')
      expect(sanitizeFts5Query('p->next')).toBe('"p->next"')

      // Logic expressions with punctuation
      expect(sanitizeFts5Query('x != y')).toBe('"x" "y"')
      expect(sanitizeFts5Query('a == b')).toBe('"a" "b"')

      // Natural language phrases (length >= 3 get prefix wildcard '*')
      expect(sanitizeFts5Query('binary search')).toBe('"binary"* "search"*')
      expect(sanitizeFts5Query('linked list')).toBe('"linked"* "list"*')

      // Empty and punctuation-only inputs produce empty string (safely 0 matches)
      expect(sanitizeFts5Query('')).toBe('')
      expect(sanitizeFts5Query('   ')).toBe('')
      expect(sanitizeFts5Query('!=')).toBe('')
      expect(sanitizeFts5Query('++')).toBe('')
      expect(sanitizeFts5Query('->')).toBe('')
    })

    it('executes C++ query on SQLite FTS5 index without matching C-letter distractor words', () => {
      const res = storage.searchDocuments({
        courseId: testCourseId,
        query: 'C++',
      })

      expect(res.totalMatches).toBeGreaterThan(0)
      // Matches Page 1 and Page 2 (which contain C++)
      const pageNumbers = res.results.map((r) => r.pageNumber)
      expect(pageNumbers).toContain(1)
      expect(pageNumbers).toContain(2)

      // Must NOT match Page 3 solely because of "Coffee, Cake, Cookies"
      // Check that Page 3 is not ranked above Page 1 & 2
      const snippets = res.results.map((r) => r.snippet)
      for (const snippet of snippets) {
        expect(snippet.toLowerCase()).not.toContain('cookies')
      }
    })

    it('executes technical compound query "C++ pointers" targeting exact relevant pages', () => {
      const res = storage.searchDocuments({
        courseId: testCourseId,
        query: 'C++ pointers',
      })

      expect(res.totalMatches).toBe(1)
      expect(res.results[0].pageNumber).toBe(2)
      expect(res.results[0].snippet).toContain('pointers')
    })

    it('executes scoped scope-resolution query "std::vector"', () => {
      const res = storage.searchDocuments({
        courseId: testCourseId,
        query: 'std::vector',
      })

      expect(res.totalMatches).toBe(1)
      expect(res.results[0].pageNumber).toBe(1)
      expect(res.results[0].snippet).toContain('vector')
    })

    it('executes pointer arrow query "p->next"', () => {
      const res = storage.searchDocuments({
        courseId: testCourseId,
        query: 'p->next',
      })

      expect(res.totalMatches).toBe(1)
      expect(res.results[0].pageNumber).toBe(2)
      expect(res.results[0].snippet).toContain('next')
    })

    it('executes operator expression "x != y" returning corresponding page', () => {
      const res = storage.searchDocuments({
        courseId: testCourseId,
        query: 'x != y',
      })

      expect(res.totalMatches).toBe(1)
      expect(res.results[0].pageNumber).toBe(3)
    })

    it('handles punctuation-only query safely by returning 0 matches without SQL error', () => {
      const punctuationQueries = ['!=', '==', '++', '->', ':::', '...']

      for (const q of punctuationQueries) {
        const res = storage.searchDocuments({
          courseId: testCourseId,
          query: q,
        })
        expect(res.totalMatches).toBe(0)
        expect(res.results).toEqual([])
      }
    })
  })

  describe('DEF-001: Default Surface Mode in App State Contract', () => {
    it('verifies that default surface mode is set to COMPASS in renderer App', async () => {
      const appSourcePath = path.resolve(__dirname, '../../renderer/App.tsx')
      const content = fs.readFileSync(appSourcePath, 'utf-8')

      // Verifies activeSurface defaults to COMPASS (Daily Compass first-run home)
      expect(content).toContain("const [activeSurface, setActiveSurface] = useState<SurfaceMode>('COMPASS')")
    })
  })

  describe('DEF-003: Clickable Evidence Navigation Contract', () => {
    it('verifies that AssignmentBreakdownView implements handleOpenSourcePage with click and keydown handlers', () => {
      const viewSourcePath = path.resolve(__dirname, '../../renderer/components/courses/AssignmentBreakdownView.tsx')
      const content = fs.readFileSync(viewSourcePath, 'utf-8')

      // Verifies handleOpenSourcePage is implemented and wired
      expect(content).toContain('const handleOpenSourcePage = useCallback((pageNumber: number) => {')
      expect(content).toContain('setSelectedPageNumber(pageNumber)')
      expect(content).toContain('setIsPageDrawerOpen(true)')

      // Verifies Deliverables, Requirements, and Constraints evidence have onClick handlers
      expect(content).toContain('onClick={() => handleOpenSourcePage(del.evidence[0].pageNumber)}')
      expect(content).toContain('onClick={() => handleOpenSourcePage(req.evidence[0].pageNumber)}')
      expect(content).toContain('onClick={() => handleOpenSourcePage(con.evidence[0].pageNumber)}')

      // Verifies keyboard accessibility handlers are present
      expect(content).toContain("e.key === 'Enter' || e.key === ' '")
    })
  })
})
