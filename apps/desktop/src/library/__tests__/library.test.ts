/**
 * G3-PERSONAL-LIBRARY-IMPLEMENTATION-001
 * Comprehensive Unit and Integration Test Suite for Personal Library Subsystem.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import {
  classifyFileType,
  getMimeType,
  chunkTextDocument,
  chunkSourceCode,
  chunkJupyterNotebook,
  extractFileContent,
} from '../extractors.js'
import { LibraryStorage } from '../libraryStorage.js'
import { previewFolder, scanFolder } from '../libraryScanner.js'
import { LibraryService } from '../libraryService.js'

describe('Personal Library Subsystem (G3-PERSONAL-LIBRARY-IMPLEMENTATION-001)', () => {
  let tempDir: string

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-lib-test-'))
  })

  afterEach(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  // ─────────────────────────────────────────────────────────────
  // 1. EXTRACTORS & CHUNKING TESTS
  // ─────────────────────────────────────────────────────────────
  describe('Extractors & Chunking', () => {
    it('classifies supported and unsupported file extensions correctly', () => {
      expect(classifyFileType('doc.pdf')).toBe('pdf')
      expect(classifyFileType('README.md')).toBe('notes')
      expect(classifyFileType('notes.markdown')).toBe('notes')
      expect(classifyFileType('todo.txt')).toBe('notes')
      expect(classifyFileType('main.py')).toBe('code')
      expect(classifyFileType('algo.cpp')).toBe('code')
      expect(classifyFileType('util.c')).toBe('code')
      expect(classifyFileType('header.h')).toBe('code')
      expect(classifyFileType('template.hpp')).toBe('code')
      expect(classifyFileType('analysis.ipynb')).toBe('notebook')

      // Unsupported
      expect(classifyFileType('app.exe')).toBeNull()
      expect(classifyFileType('image.png')).toBeNull()
      expect(classifyFileType('video.mp4')).toBeNull()
      expect(classifyFileType('archive.zip')).toBeNull()
    })

    it('returns appropriate MIME types', () => {
      expect(getMimeType('pdf', '.pdf')).toBe('application/pdf')
      expect(getMimeType('notes', '.md')).toBe('text/markdown')
      expect(getMimeType('notes', '.txt')).toBe('text/plain')
      expect(getMimeType('code', '.py')).toBe('text/x-python')
      expect(getMimeType('code', '.cpp')).toBe('text/x-c++')
      expect(getMimeType('notebook', '.ipynb')).toBe('application/x-ipynb+json')
    })

    it('chunks text and markdown documents bounded by headings', () => {
      const sampleMd = `# Algorithms
Introduction to asymptotic notation.

## Master Theorem
T(n) = aT(n/b) + f(n).

### Case 1
If f(n) = O(n^(log_b a - epsilon)).
`
      const chunks = chunkTextDocument(sampleMd)
      expect(chunks.length).toBeGreaterThanOrEqual(2)
      expect(chunks[0].heading).toBe('Algorithms')
      expect(chunks[0].content).toContain('asymptotic notation')
      expect(chunks[1].heading).toBe('Master Theorem')
      expect(chunks[1].content).toContain('T(n) = aT(n/b)')
    })

    it('chunks source code and extracts class and function declarations as headings', () => {
      const sampleCode = `
import sys

def binary_search(arr, target):
    low = 0
    high = len(arr) - 1
    while low <= high:
        mid = (low + high) // 2
        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            low = mid + 1
        else:
            high = mid - 1
    return -1

class SearchEngine:
    def __init__(self):
        self.index = {}
`
      const chunks = chunkSourceCode(sampleCode)
      expect(chunks.length).toBeGreaterThan(0)
      const functionChunk = chunks.find((c) => c.heading?.includes('binary_search'))
      expect(functionChunk).toBeDefined()
      expect(functionChunk?.content).toContain('def binary_search')
    })

    it('parses and chunks Jupyter notebooks (.ipynb) safely', () => {
      const notebookJson = JSON.stringify({
        cells: [
          {
            cell_type: 'markdown',
            source: ['# Data Science Lab\n', 'Welcome to lab 1.'],
          },
          {
            cell_type: 'code',
            source: ['import numpy as np\n', 'arr = np.array([1, 2, 3])'],
            outputs: [{ output_type: 'stream', text: ['huge output'] }],
          },
          {
            cell_type: 'raw',
            source: ['unsupported cell'],
          },
        ],
        metadata: {},
        nbformat: 4,
        nbformat_minor: 2,
      })

      const chunks = chunkJupyterNotebook(notebookJson)
      expect(chunks.length).toBe(2)
      expect(chunks[0].heading).toBe('Data Science Lab')
      expect(chunks[0].pageNumber).toBe(1) // cell 1
      expect(chunks[0].content).toContain('Welcome to lab 1')

      expect(chunks[1].heading).toBe('[Code Cell 2]')
      expect(chunks[1].pageNumber).toBe(2) // cell 2
      expect(chunks[1].content).toContain('import numpy as np')
      expect(chunks[1].content).not.toContain('huge output') // outputs skipped
    })

    it('extracts real files from disk and handles empty files safely', async () => {
      const emptyPath = path.join(tempDir, 'empty.txt')
      fs.writeFileSync(emptyPath, '')

      const notesPath = path.join(tempDir, 'notes.md')
      fs.writeFileSync(notesPath, '# Operating Systems\nVirtual memory and paging.')

      const pyPath = path.join(tempDir, 'script.py')
      fs.writeFileSync(pyPath, 'def compute():\n    return 42')

      const emptyRes = await extractFileContent(emptyPath)
      expect(emptyRes.status).toBe('success')
      expect(emptyRes.chunks.length).toBe(0)
      expect(emptyRes.fileSizeBytes).toBe(0)

      const notesRes = await extractFileContent(notesPath)
      expect(notesRes.status).toBe('success')
      expect(notesRes.chunks.length).toBe(1)
      expect(notesRes.chunks[0].heading).toBe('Operating Systems')

      const pyRes = await extractFileContent(pyPath)
      expect(pyRes.status).toBe('success')
      expect(pyRes.chunks.length).toBe(1)
      expect(pyRes.chunks[0].heading).toContain('def compute')
    })

    it('handles missing or unsupported files cleanly', async () => {
      const missingRes = await extractFileContent(path.join(tempDir, 'ghost.txt'))
      expect(missingRes.status).toBe('failed')
      expect(missingRes.errorMessage).toContain('File not found')

      const exePath = path.join(tempDir, 'binary.exe')
      fs.writeFileSync(exePath, 'binarydata')
      const exeRes = await extractFileContent(exePath)
      expect(exeRes.status).toBe('unsupported')
    })
  })

  // ─────────────────────────────────────────────────────────────
  // 2. LIBRARY STORAGE & FTS5 TESTS
  // ─────────────────────────────────────────────────────────────
  describe('Library Storage & FTS5 Search', () => {
    let storage: LibraryStorage

    beforeEach(() => {
      storage = new LibraryStorage(tempDir)
    })

    afterEach(() => {
      storage.close()
    })

    it('creates, lists, and removes folder roots without touching filesystem', () => {
      const testFolderPath = path.join(tempDir, 'MyCoursework')
      fs.mkdirSync(testFolderPath)

      const root = storage.addFolderRoot({ path: testFolderPath, displayName: 'My Coursework' })
      expect(root.id).toBeDefined()
      expect(root.displayName).toBe('My Coursework')
      expect(root.path).toBe(path.resolve(testFolderPath))
      expect(root.scanStatus).toBe('idle')

      const roots = storage.listFolderRoots()
      expect(roots.length).toBe(1)
      expect(roots[0].id).toBe(root.id)

      storage.updateFolderRootStatus(root.id, {
        scanStatus: 'completed',
        fileCount: 42,
        lastScannedAt: new Date().toISOString(),
      })

      const updated = storage.getFolderRoot(root.id)
      expect(updated?.scanStatus).toBe('completed')
      expect(updated?.fileCount).toBe(42)

      const removed = storage.removeFolderRoot(root.id)
      expect(removed).toBe(true)
      expect(storage.listFolderRoots().length).toBe(0)

      // Folder still exists on disk!
      expect(fs.existsSync(testFolderPath)).toBe(true)
    })

    it('indexes files, chunks, and executes FTS5 searches with snippet highlights', () => {
      const root = storage.addFolderRoot({ path: tempDir, displayName: 'Temp Root' })

      const file1 = storage.upsertFileRecord({
        rootId: root.id,
        filePath: path.join(tempDir, 'sorting.cpp'),
        relativePath: 'sorting.cpp',
        fileName: 'sorting.cpp',
        extension: '.cpp',
        mimeType: 'text/x-c++',
        fileType: 'code',
        fileSizeBytes: 2048,
        mtimeMs: 1000,
        fileSha256: 'abc123sha',
        extractionStatus: 'success',
        errorMessage: null,
      })

      storage.replaceChunksForFile(
        file1.id,
        [
          {
            chunkIndex: 0,
            pageNumber: null,
            heading: 'void quicksort',
            content: 'void quicksort(std::vector<int>& arr) { /* C++ recursive partitioning */ }',
          },
        ],
        { fileName: file1.fileName, filePath: file1.filePath, fileType: file1.fileType }
      )

      const file2 = storage.upsertFileRecord({
        rootId: root.id,
        filePath: path.join(tempDir, 'notes.md'),
        relativePath: 'notes.md',
        fileName: 'notes.md',
        extension: '.md',
        mimeType: 'text/markdown',
        fileType: 'notes',
        fileSizeBytes: 1024,
        mtimeMs: 2000,
        fileSha256: 'def456sha',
        extractionStatus: 'success',
        errorMessage: null,
      })

      storage.replaceChunksForFile(
        file2.id,
        [
          {
            chunkIndex: 0,
            pageNumber: null,
            heading: 'Graph Algorithms',
            content: 'Dijkstra shortest path algorithm using a min-heap priority queue.',
          },
        ],
        { fileName: file2.fileName, filePath: file2.filePath, fileType: file2.fileType }
      )

      // Search keyword 'Dijkstra'
      const searchRes1 = storage.search({ query: 'Dijkstra' })
      expect(searchRes1.totalMatches).toBe(1)
      expect(searchRes1.results[0].fileName).toBe('notes.md')
      expect(searchRes1.results[0].snippet).toContain('<mark>Dijkstra</mark>')

      // Search C++ terms with sanitization (quicksort or C++)
      const searchRes2 = storage.search({ query: 'quicksort C++' })
      expect(searchRes2.totalMatches).toBe(1)
      expect(searchRes2.results[0].fileName).toBe('sorting.cpp')
      expect(searchRes2.results[0].snippet).toContain('<mark>quicksort</mark>')

      // Filter by fileType
      const searchRes3 = storage.search({ query: 'quicksort', fileType: 'notes' })
      expect(searchRes3.totalMatches).toBe(0)

      const searchRes4 = storage.search({ query: 'quicksort', fileType: 'code' })
      expect(searchRes4.totalMatches).toBe(1)
    })

    it('validates path authorization strictly against registered folder roots', () => {
      const rootFolder = path.join(tempDir, 'AuthorizedRoot')
      fs.mkdirSync(rootFolder)
      storage.addFolderRoot({ path: rootFolder, displayName: 'Authorized' })

      const insideFile = path.join(rootFolder, 'subdir', 'doc.pdf')
      const outsideFile = path.join(tempDir, 'unauthorized', 'secret.txt')
      const systemFile = 'C:\\Windows\\System32\\cmd.exe'

      expect(storage.isPathAuthorized(insideFile)).toBe(true)
      expect(storage.isPathAuthorized(rootFolder)).toBe(true)
      expect(storage.isPathAuthorized(outsideFile)).toBe(false)
      expect(storage.isPathAuthorized(systemFile)).toBe(false)
      expect(storage.isPathAuthorized('../relative/path')).toBe(false)
    })
  })

  // ─────────────────────────────────────────────────────────────
  // 3. LIBRARY SCANNER TESTS (PREVIEW & INCREMENTAL SCAN)
  // ─────────────────────────────────────────────────────────────
  describe('Library Scanner', () => {
    let storage: LibraryStorage
    let scanTargetDir: string

    beforeEach(() => {
      storage = new LibraryStorage(tempDir)
      scanTargetDir = path.join(tempDir, 'CollegeMaterials')
      fs.mkdirSync(scanTargetDir)

      // Populate sample files
      fs.writeFileSync(path.join(scanTargetDir, 'syllabus.md'), '# Syllabus\nCourse outline.')
      fs.writeFileSync(path.join(scanTargetDir, 'lab1.py'), 'def run_lab1():\n    pass')
      fs.writeFileSync(path.join(scanTargetDir, 'helper.cpp'), 'int add(int a, int b) { return a + b; }')

      // Add ignored files and directories
      fs.writeFileSync(path.join(scanTargetDir, 'ignored.exe'), 'exe bytes')
      const gitDir = path.join(scanTargetDir, '.git')
      fs.mkdirSync(gitDir)
      fs.writeFileSync(path.join(gitDir, 'config'), 'git config')

      const nodeModulesDir = path.join(scanTargetDir, 'node_modules')
      fs.mkdirSync(nodeModulesDir)
      fs.writeFileSync(path.join(nodeModulesDir, 'package.json'), '{}')
    })

    afterEach(() => {
      storage.close()
    })

    it('previews scan scope with accurate file breakdown and ignores node_modules and .git', async () => {
      const preview = await previewFolder(scanTargetDir, [])
      expect(preview.candidateCount).toBe(3) // syllabus.md, lab1.py, helper.cpp
      expect(preview.breakdown.notes).toBe(1)
      expect(preview.breakdown.code).toBe(2)
      expect(preview.breakdown.pdf).toBe(0)
      expect(preview.breakdown.notebook).toBe(0)
      expect(preview.ignoredCount).toBeGreaterThanOrEqual(2) // ignored.exe + skipped directories
      expect(preview.hasOverlappingRoot).toBe(false)
    })

    it('detects overlapping roots during preview', async () => {
      const existingRoot = storage.addFolderRoot({ path: scanTargetDir })
      const subDir = path.join(scanTargetDir, 'subfolder')
      fs.mkdirSync(subDir)

      const previewSub = await previewFolder(subDir, [existingRoot])
      expect(previewSub.hasOverlappingRoot).toBe(true)
      expect(previewSub.overlappingRootPath).toBe(existingRoot.path)
    })

    it('performs initial scan, indexes content, and performs fast incremental rescan skipping unmodified files', async () => {
      const root = storage.addFolderRoot({ path: scanTargetDir, displayName: 'College' })

      // First Scan
      const progress1 = await scanFolder(root, storage)
      expect(progress1.status).toBe('completed')
      expect(progress1.totalFiles).toBe(3)
      expect(progress1.scannedFiles).toBe(3)

      const filesAfterFirst = storage.listFiles({ rootId: root.id })
      expect(filesAfterFirst.total).toBe(3)

      // Search for code content
      const searchRes = storage.search({ query: 'run_lab1' })
      expect(searchRes.totalMatches).toBe(1)
      expect(searchRes.results[0].fileName).toBe('lab1.py')

      // Second Scan without changes (incremental): should complete quickly and keep same records
      const progress2 = await scanFolder(root, storage)
      expect(progress2.status).toBe('completed')
      expect(progress2.scannedFiles).toBe(3)

      // Modify one file and add a new one
      fs.writeFileSync(path.join(scanTargetDir, 'lab1.py'), 'def run_lab1_updated():\n    return 99')
      fs.writeFileSync(path.join(scanTargetDir, 'lecture.txt'), 'Lecture on Dynamic Programming')

      // Third Scan
      const progress3 = await scanFolder(root, storage)
      expect(progress3.status).toBe('completed')
      expect(progress3.totalFiles).toBe(4)

      // Verify updated search
      const updatedSearch = storage.search({ query: 'run_lab1_updated' })
      expect(updatedSearch.totalMatches).toBe(1)

      const lectureSearch = storage.search({ query: 'Dynamic Programming' })
      expect(lectureSearch.totalMatches).toBe(1)

      // Delete a file on disk
      fs.unlinkSync(path.join(scanTargetDir, 'helper.cpp'))

      // Fourth Scan: prunes deleted file from index
      await scanFolder(root, storage)
      const filesAfterDelete = storage.listFiles({ rootId: root.id })
      expect(filesAfterDelete.total).toBe(3)
      expect(filesAfterDelete.files.find((f) => f.fileName === 'helper.cpp')).toBeUndefined()
    })

    it('respects cancellation via AbortSignal without corrupting index', async () => {
      const root = storage.addFolderRoot({ path: scanTargetDir, displayName: 'College' })
      const abortController = new AbortController()

      // Abort immediately
      abortController.abort()

      const progress = await scanFolder(root, storage, { signal: abortController.signal })
      expect(progress.status).toBe('cancelled')

      const updatedRoot = storage.getFolderRoot(root.id)
      expect(updatedRoot?.scanStatus).toBe('cancelled')
    })
  })

  // ─────────────────────────────────────────────────────────────
  // 4. LIBRARY SERVICE & SECURITY BOUNDARY TESTS
  // ─────────────────────────────────────────────────────────────
  describe('Library Service & Security Bounds', () => {
    let storage: LibraryStorage
    let service: LibraryService
    let mockOpenedPaths: string[] = []
    let mockRevealedPaths: string[] = []

    beforeEach(() => {
      mockOpenedPaths = []
      mockRevealedPaths = []
      storage = new LibraryStorage(tempDir)
      service = new LibraryService(storage, {
        openPath: async (p) => {
          mockOpenedPaths.push(p)
          return ''
        },
        showItemInFolder: (p) => {
          mockRevealedPaths.push(p)
        },
      })
    })

    afterEach(() => {
      service.close()
    })

    it('adds and lists folders through service', async () => {
      const folder = path.join(tempDir, 'FolderA')
      fs.mkdirSync(folder)

      const root = await service.addFolder(folder, 'Folder A')
      expect(root.displayName).toBe('Folder A')

      const list = await service.listFolders()
      expect(list.length).toBe(1)
      expect(list[0].id).toBe(root.id)
    })

    it('authorizes openFile and revealFile for valid files within registered roots', async () => {
      const folder = path.join(tempDir, 'AuthorizedFolder')
      fs.mkdirSync(folder)
      await service.addFolder(folder)

      const testFile = path.join(folder, 'document.md')
      fs.writeFileSync(testFile, 'hello')

      const openRes = await service.openFile(testFile)
      expect(openRes.success).toBe(true)
      expect(mockOpenedPaths).toContain(path.resolve(testFile))

      const revealRes = await service.revealFile(testFile)
      expect(revealRes.success).toBe(true)
      expect(mockRevealedPaths).toContain(path.resolve(testFile))
    })

    it('blocks openFile and revealFile for paths outside registered roots (security sandbox)', async () => {
      const folder = path.join(tempDir, 'AuthorizedFolder')
      fs.mkdirSync(folder)
      await service.addFolder(folder)

      const outsideFile = path.join(tempDir, 'secret_passwords.txt')
      fs.writeFileSync(outsideFile, 'secret')

      const openRes = await service.openFile(outsideFile)
      expect(openRes.success).toBe(false)
      expect(openRes.error).toContain('Security Authorization Denied')
      expect(mockOpenedPaths.length).toBe(0)

      const revealRes = await service.revealFile(outsideFile)
      expect(revealRes.success).toBe(false)
      expect(revealRes.error).toContain('Security Authorization Denied')
      expect(mockRevealedPaths.length).toBe(0)
    })

    it('gracefully handles non-existent files even if path is within root', async () => {
      const folder = path.join(tempDir, 'AuthorizedFolder')
      fs.mkdirSync(folder)
      await service.addFolder(folder)

      const ghostFile = path.join(folder, 'ghost.pdf')
      const openRes = await service.openFile(ghostFile)
      expect(openRes.success).toBe(false)
      expect(openRes.error).toContain('File does not exist on disk')
    })
  })
})
