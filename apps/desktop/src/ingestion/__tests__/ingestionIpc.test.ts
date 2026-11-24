import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { initMainIpc, resetDocumentIngestionService, RENDERER_HTML_PATH } from '../../main/index.js'
import { DocumentIngestionService } from '../documentIngestionService.js'
import { createMultiPagePdf } from './pdfFixtures.js'
import type { BrowserWindow } from 'electron'
import { pathToFileURL } from 'node:url'

// Track registered IPC handlers
const registeredHandlers = new Map<string, (event: any, ...args: any[]) => Promise<any>>()

vi.mock('electron', () => ({
  ipcMain: {
    handle: vi.fn((channel: string, handler: any) => {
      registeredHandlers.set(channel, handler)
    }),
    removeHandler: vi.fn((channel: string) => {
      registeredHandlers.delete(channel)
    }),
  },
  contextBridge: {
    exposeInMainWorld: vi.fn(),
  },
}))

describe('Course Document Ingestion & Search IPC Layer', () => {
  let tmpDir: string
  let ingestionService: DocumentIngestionService
  let mockMainWindow: any
  let authorizedEvent: any

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-ipc-test-'))
    ingestionService = new DocumentIngestionService(tmpDir)
    resetDocumentIngestionService(ingestionService)

    const rendererUrl = pathToFileURL(RENDERER_HTML_PATH).href
    const authorizedFrame = {
      parent: null,
      url: rendererUrl,
    }
    const mockWebContents = {
      mainFrame: authorizedFrame,
      isDestroyed: () => false,
    }

    mockMainWindow = {
      isDestroyed: () => false,
      webContents: mockWebContents,
    }

    authorizedEvent = {
      sender: mockWebContents,
      senderFrame: authorizedFrame,
    }

    // Mock DesktopSupervisor minimally for initMainIpc
    const mockSupervisor: any = {
      getHealth: vi.fn(),
      getSnapshot: vi.fn(),
      getStatus: vi.fn().mockReturnValue('READY'),
    }

    initMainIpc(
      mockSupervisor,
      () => mockMainWindow as BrowserWindow,
      () => null,
      () => ({}) as any,
      undefined,
      () => ingestionService
    )
  })

  afterEach(() => {
    registeredHandlers.clear()
    resetDocumentIngestionService(null)
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    } catch {}
  })

  const invoke = async (channel: string, payload?: any): Promise<any> => {
    const handler = registeredHandlers.get(channel)
    if (!handler) {
      throw new Error(`Handler not registered: ${channel}`)
    }
    return handler(authorizedEvent, payload)
  }

  describe('Course IPC Channels', () => {
    it('creates, lists, retrieves, and deletes courses via IPC', async () => {
      const course = await invoke('gravitas:courses-create', {
        code: 'CS 162',
        title: 'Operating Systems and System Programming',
        term: 'Spring 2026',
        color: '#10b981',
      })

      expect(course.id).toBeDefined()
      expect(course.code).toBe('CS 162')
      expect(course.title).toContain('Operating Systems')

      const list = await invoke('gravitas:courses-list')
      expect(list).toHaveLength(1)
      expect(list[0].id).toBe(course.id)

      const fetched = await invoke('gravitas:courses-get', course.id)
      expect(fetched).not.toBeNull()
      expect(fetched.id).toBe(course.id)

      const deleted = await invoke('gravitas:courses-delete', course.id)
      expect(deleted).toBe(true)

      const afterDelete = await invoke('gravitas:courses-get', course.id)
      expect(afterDelete).toBeNull()
    })

    it('links a coursework folder to a course and discovers academic subjects via IPC', async () => {
      // Create course
      const course = await invoke('gravitas:courses-create', {
        code: 'CSE 2631',
        title: 'Algorithms Analysis and Design',
        term: 'Semester 5',
        department: 'CSE',
      })
      expect(course.department).toBe('CSE')

      // Link folder
      const folderPath = path.join(tmpDir, 'AAD_Folder')
      fs.mkdirSync(folderPath, { recursive: true })
      fs.writeFileSync(path.join(folderPath, 'LESSON PLAN--AAD1--CSE 2631.pdf'), 'fake pdf')

      const updated = await invoke('gravitas:courses-link-folder', {
        courseId: course.id,
        folderPath,
      })
      expect(updated.folderPath).toBe(folderPath)

      // Discover subjects via IPC with custom roots
      const discovered = await invoke('gravitas:courses-discover-subjects', [tmpDir])
      expect(Array.isArray(discovered)).toBe(true)
      expect(discovered.length).toBe(1)
      expect(discovered[0].code).toBe('CSE 2631')
      expect(discovered[0].detectedCategories.hasSyllabus).toBe(true)
    })

    it('rejects invalid arguments for course creation', async () => {
      await expect(invoke('gravitas:courses-create', null)).rejects.toThrow(/INVALID_ARGUMENT/i)
      await expect(invoke('gravitas:courses-create', { code: '', title: 'Title' })).rejects.toThrow(/INVALID_ARGUMENT/i)
      await expect(invoke('gravitas:courses-create', { code: 'CS101', title: '' })).rejects.toThrow(/INVALID_ARGUMENT/i)
    })
  })

  describe('Document Ingestion & Search IPC Channels', () => {
    it('ingests a document, searches its contents, and retrieves snippets over IPC', async () => {
      const course = await invoke('gravitas:courses-create', {
        code: 'CS 229',
        title: 'Machine Learning',
      })

      const pdfPath = path.join(tmpDir, 'ps1.pdf')
      fs.writeFileSync(
        pdfPath,
        createMultiPagePdf(
          'Problem Set 1: Supervised Learning and Logistic Regression with Newton Method',
          'Part B: Support Vector Machines and Kernel Functions'
        )
      )

      const ingestResult = await invoke('gravitas:documents-ingest', {
        courseId: course.id,
        filePath: pdfPath,
      })

      expect(ingestResult.success).toBe(true)
      expect(ingestResult.chunksIndexed).toBe(2)
      expect(ingestResult.document.extractionStatus).toBe('INDEXED')

      // List documents for course
      const docs = await invoke('gravitas:documents-list', course.id)
      expect(docs).toHaveLength(1)
      expect(docs[0].id).toBe(ingestResult.document.id)

      // Search over IPC
      const searchRes = await invoke('gravitas:documents-search', {
        query: 'Logistic Regression',
        courseId: course.id,
      })

      expect(searchRes.totalMatches).toBeGreaterThan(0)
      expect(searchRes.results[0].documentId).toBe(ingestResult.document.id)
      expect(searchRes.results[0].pageNumber).toBe(1)
      expect(searchRes.results[0].snippet).toContain('<mark>')

      // Get document by ID
      const doc = await invoke('gravitas:documents-get', ingestResult.document.id)
      expect(doc.id).toBe(ingestResult.document.id)

      // Delete document
      const deleted = await invoke('gravitas:documents-delete', ingestResult.document.id)
      expect(deleted).toBe(true)

      const searchAfter = await invoke('gravitas:documents-search', {
        query: 'Logistic Regression',
      })
      expect(searchAfter.totalMatches).toBe(0)
    })

    it('rejects invalid or unsafe filePath arguments (security validation)', async () => {
      const course = await invoke('gravitas:courses-create', {
        code: 'SEC 101',
        title: 'Security',
      })

      // Null byte injection attempt
      await expect(
        invoke('gravitas:documents-ingest', {
          courseId: course.id,
          filePath: 'safe.pdf\0malicious.sh',
        })
      ).rejects.toThrow(/SECURITY_ERROR|null bytes/i)

      // Non-existent file
      await expect(
        invoke('gravitas:documents-ingest', {
          courseId: course.id,
          filePath: path.join(tmpDir, 'does-not-exist.pdf'),
        })
      ).rejects.toThrow(/FILE_NOT_FOUND/i)

      // Invalid payload
      await expect(invoke('gravitas:documents-ingest', 'not-an-object')).rejects.toThrow(/INVALID_ARGUMENT/i)
    })

    it('rejects unauthorized sender (sender validation defense)', async () => {
      const unauthorizedEvent = {
        sender: { id: 999, isDestroyed: () => false }, // not mockMainWindow
        senderFrame: { parent: null },
      }

      const handler = registeredHandlers.get('gravitas:courses-list')!
      expect(() => handler(unauthorizedEvent)).toThrow(/Unauthorized GRAVITAS IPC caller/i)
    })
  })
})
