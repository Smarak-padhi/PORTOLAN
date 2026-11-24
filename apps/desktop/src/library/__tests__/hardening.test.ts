/**
 * G3-PERSONAL-LIBRARY-HARDENING-001
 * Comprehensive Security & Reliability Regression Test Suite.
 *
 * Verifies fixes for:
 * - SEC-001 (P0): Search snippet XSS / DOM injection elimination
 * - ROB-001 (P1): Circular symlink & junction traversal cycle detection
 * - SEC-002 (P1): Symlink-based filesystem authorization escape prevention
 * - COMPAT-001 (P2): Platform-aware Windows drive-letter case normalization
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import {
  parseSnippetSegments,
  type SnippetSegment,
} from '../../renderer/components/library/LibraryView.js'
import {
  isPathContained,
  isCandidateAuthorized,
  normalizePathForComparison,
  getCanonicalPathSafe,
  isWindows,
} from '../pathUtils.js'
import { LibraryStorage } from '../libraryStorage.js'
import { LibraryService } from '../libraryService.js'
import { previewFolder, scanFolder, discoverCandidateFiles } from '../libraryScanner.js'

describe('Personal Library Hardening (G3-PERSONAL-LIBRARY-HARDENING-001)', () => {
  let tempDir: string

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-hardening-test-'))
  })

  afterEach(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  // ─────────────────────────────────────────────────────────────
  // 1. SEC-001: SEARCH SNIPPET XSS / DOM INJECTION
  // ─────────────────────────────────────────────────────────────
  describe('SEC-001: Safe Snippet Parsing & XSS Prevention', () => {
    it('parses clean snippets with legitimate <mark> tags into text and match segments', () => {
      const snippet = 'Overview of <mark>Dijkstra</mark> shortest path and <mark>Bellman-Ford</mark> algorithm.'
      const segments = parseSnippetSegments(snippet)

      expect(segments).toEqual([
        { text: 'Overview of ', isMatch: false },
        { text: 'Dijkstra', isMatch: true },
        { text: ' shortest path and ', isMatch: false },
        { text: 'Bellman-Ford', isMatch: true },
        { text: ' algorithm.', isMatch: false },
      ])
    })

    it('treats <script> and active HTML payloads as raw text without unescaped tags', () => {
      const maliciousSnippet =
        'Introduction <script>alert("xss")</script> to <mark>quantum</mark> computing <img src="x" onerror="evil()"/>'
      const segments = parseSnippetSegments(maliciousSnippet)

      expect(segments.length).toBe(3)
      // Part before <mark> contains raw <script> string as literal text
      expect(segments[0].isMatch).toBe(false)
      expect(segments[0].text).toBe('Introduction <script>alert("xss")</script> to ')

      // Highlighted match
      expect(segments[1].isMatch).toBe(true)
      expect(segments[1].text).toBe('quantum')

      // Part after contains raw <img onerror> string as literal text
      expect(segments[2].isMatch).toBe(false)
      expect(segments[2].text).toBe(' computing <img src="x" onerror="evil()"/>')
    })

    it('safely handles SVG payloads and event handler attributes', () => {
      const svgPayload =
        '<svg onload="alert(1)"><desc><![CDATA[</desc><script>evil()</script>]]></svg> search <mark>result</mark>'
      const segments = parseSnippetSegments(svgPayload)

      expect(segments.length).toBe(2)
      expect(segments[0].isMatch).toBe(false)
      expect(segments[0].text).toContain('<svg onload="alert(1)">')
      expect(segments[1].isMatch).toBe(true)
      expect(segments[1].text).toBe('result')
    })

    it('handles malformed, unclosed, or unbalanced <mark> tags gracefully', () => {
      const unclosed = 'Prefix <mark>unclosed match'
      const segments = parseSnippetSegments(unclosed)

      expect(segments.length).toBe(2)
      expect(segments[0]).toEqual({ text: 'Prefix ', isMatch: false })
      expect(segments[1]).toEqual({ text: 'unclosed match', isMatch: true })

      const emptySnippet = parseSnippetSegments('')
      expect(emptySnippet).toEqual([])
    })
  })

  // ─────────────────────────────────────────────────────────────
  // 2. ROB-001: CIRCULAR SYMLINK / JUNCTION TRAVERSAL EXPANSION
  // ─────────────────────────────────────────────────────────────
  describe('ROB-001: Safe Directory Traversal & Cycle Detection', () => {
    it('detects circular directory junctions and terminates without infinite loop', () => {
      const rootDir = path.join(tempDir, 'RootWithCycle')
      fs.mkdirSync(rootDir)
      fs.writeFileSync(path.join(rootDir, 'normal.py'), 'def normal(): pass')

      const subDir = path.join(rootDir, 'sub')
      fs.mkdirSync(subDir)
      fs.writeFileSync(path.join(subDir, 'sub_file.md'), '# Sub file')

      // Create a circular link pointing back to root
      try {
        const circularLink = path.join(rootDir, 'circular_link')
        fs.symlinkSync(rootDir, circularLink, 'junction')
      } catch (err: any) {
        console.warn('Junction creation not permitted in this environment:', err.message)
      }

      // Discover candidates
      const result = discoverCandidateFiles(rootDir)

      // Total files should strictly be 2 (normal.py and sub_file.md), NOT 400+ from infinite recursion
      expect(result.candidates.length).toBe(2)
      const fileNames = result.candidates.map((c) => c.fileName)
      expect(fileNames).toContain('normal.py')
      expect(fileNames).toContain('sub_file.md')
    })

    it('does not traverse ancestor symlinks pointing outside the root', () => {
      const rootDir = path.join(tempDir, 'RestrictedRoot')
      fs.mkdirSync(rootDir)
      fs.writeFileSync(path.join(rootDir, 'valid.md'), '# Valid')

      // Symlink pointing to parent tempDir (which is outside rootDir)
      try {
        const linkToParent = path.join(rootDir, 'link_to_parent')
        fs.symlinkSync(tempDir, linkToParent, 'junction')
      } catch {}

      const result = discoverCandidateFiles(rootDir)
      expect(result.candidates.length).toBe(1)
      expect(result.candidates[0].fileName).toBe('valid.md')
      expect(result.ignoredCount).toBeGreaterThanOrEqual(1)
    })

    it('handles multiple symlink references to the same internal directory without duplicate scanning', () => {
      const rootDir = path.join(tempDir, 'MultiRefRoot')
      fs.mkdirSync(rootDir)
      const targetDir = path.join(rootDir, 'actual_target')
      fs.mkdirSync(targetDir)
      fs.writeFileSync(path.join(targetDir, 'shared.py'), 'x = 1')

      // Link 1 and Link 2 both point to targetDir
      try {
        fs.symlinkSync(targetDir, path.join(rootDir, 'link1'), 'junction')
        fs.symlinkSync(targetDir, path.join(rootDir, 'link2'), 'junction')
      } catch {}

      const result = discoverCandidateFiles(rootDir)
      // shared.py should only be discovered once
      const matches = result.candidates.filter((c) => c.fileName === 'shared.py')
      expect(matches.length).toBe(1)
    })

    it('remains responsive and cancellable when AbortSignal fires', async () => {
      const rootDir = path.join(tempDir, 'CancellableRoot')
      fs.mkdirSync(rootDir)
      for (let i = 0; i < 20; i++) {
        fs.writeFileSync(path.join(rootDir, `file_${i}.py`), 'print(1)')
      }

      const storage = new LibraryStorage(tempDir)
      const root = storage.addFolderRoot({ path: rootDir, displayName: 'Cancellable' })
      const abortCtrl = new AbortController()

      abortCtrl.abort() // abort before/at start

      const progress = await scanFolder(root, storage, { signal: abortCtrl.signal })
      expect(progress.status).toBe('cancelled')
      storage.close()
    })
  })

  // ─────────────────────────────────────────────────────────────
  // 3. SEC-002: SYMLINK AUTHORIZATION ESCAPE
  // ─────────────────────────────────────────────────────────────
  describe('SEC-002: Symlink-based Authorization Escape Prevention', () => {
    let storage: LibraryStorage
    let service: LibraryService
    let openedPaths: string[] = []

    beforeEach(() => {
      openedPaths = []
      storage = new LibraryStorage(tempDir)
      service = new LibraryService(storage, {
        openPath: async (p) => {
          openedPaths.push(p)
          return ''
        },
      })
    })

    afterEach(() => {
      service.close()
    })

    it('blocks file opening when a symlink inside an authorized root points outside the root', async () => {
      const authDir = path.join(tempDir, 'Authorized')
      fs.mkdirSync(authDir)
      const outsideDir = path.join(tempDir, 'SecretOutside')
      fs.mkdirSync(outsideDir)
      const secretFile = path.join(outsideDir, 'passwords.txt')
      fs.writeFileSync(secretFile, 'secret data')

      storage.addFolderRoot({ path: authDir, displayName: 'Authorized' })

      // Create symlink inside authDir pointing to outside secret file
      let symlinkCreated = true
      const symlinkFile = path.join(authDir, 'link_to_passwords.txt')
      try {
        fs.symlinkSync(secretFile, symlinkFile)
      } catch {
        symlinkCreated = false
      }

      if (symlinkCreated) {
        // Attempt to open the symlinked file
        const res = await service.openFile(symlinkFile)
        expect(res.success).toBe(false)
        expect(res.error).toContain('Security Authorization Denied')
        expect(openedPaths.length).toBe(0)
      }
    })

    it('blocks revealFile when symlink inside root points to an external directory or file', async () => {
      const authDir = path.join(tempDir, 'Authorized')
      fs.mkdirSync(authDir)
      const outsideDir = path.join(tempDir, 'SecretOutside')
      fs.mkdirSync(outsideDir)
      const secretFile = path.join(outsideDir, 'passwords.txt')
      fs.writeFileSync(secretFile, 'secret data')

      storage.addFolderRoot({ path: authDir, displayName: 'Authorized' })

      let symlinkCreated = true
      const symlinkFile = path.join(authDir, 'link_to_passwords.txt')
      try {
        fs.symlinkSync(secretFile, symlinkFile)
      } catch {
        symlinkCreated = false
      }

      if (symlinkCreated) {
        const res = await service.revealFile(symlinkFile)
        expect(res.success).toBe(false)
        expect(res.error).toContain('Security Authorization Denied')
      }
    })

    it('prevents sibling directory prefix collision (/app vs /app_evil)', () => {
      const rootPath = path.join(tempDir, 'Coursework')
      const siblingPath = path.join(tempDir, 'Coursework_Attacker', 'malicious.py')

      expect(isPathContained(siblingPath, rootPath)).toBe(false)
      expect(isCandidateAuthorized(siblingPath, [rootPath])).toBe(false)
    })
  })

  // ─────────────────────────────────────────────────────────────
  // 4. COMPAT-001: WINDOWS DRIVE LETTER CASE NORMALIZATION
  // ─────────────────────────────────────────────────────────────
  describe('COMPAT-001: Platform-Aware Path Comparison & Drive Casing', () => {
    it('authorizes paths regardless of drive-letter case on Windows', () => {
      const rootFolder = path.join(tempDir, 'WindowsTestRoot')
      fs.mkdirSync(rootFolder)
      const docFile = path.join(rootFolder, 'document.md')
      fs.writeFileSync(docFile, 'content')

      const canonicalRoot = getCanonicalPathSafe(rootFolder)!
      const canonicalDoc = getCanonicalPathSafe(docFile)!

      // Test path containment helper
      expect(isPathContained(canonicalDoc, canonicalRoot)).toBe(true)

      if (isWindows) {
        // Construct opposite drive letter case
        const firstChar = docFile.charAt(0)
        const oppositeChar = firstChar === firstChar.toUpperCase() ? firstChar.toLowerCase() : firstChar.toUpperCase()
        const swappedDocFile = oppositeChar + docFile.slice(1)

        expect(isPathContained(swappedDocFile, rootFolder)).toBe(true)
        expect(isCandidateAuthorized(swappedDocFile, [rootFolder])).toBe(true)

        // Storage authorization check
        const storage = new LibraryStorage(tempDir)
        storage.addFolderRoot({ path: rootFolder })
        expect(storage.isPathAuthorized(swappedDocFile)).toBe(true)
        storage.close()
      }
    })

    it('correctly handles paths with spaces and Unicode under platform-aware comparison', () => {
      const rootFolder = path.join(tempDir, 'Math 101 & Étude')
      fs.mkdirSync(rootFolder)
      const subFile = path.join(rootFolder, 'Lecture 01 - Théorème.py')
      fs.writeFileSync(subFile, 'x = 1')

      expect(isPathContained(subFile, rootFolder)).toBe(true)
      expect(isCandidateAuthorized(subFile, [rootFolder])).toBe(true)
    })
  })
})
