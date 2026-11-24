import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import {
  initMainIpc,
  resetDocumentIngestionService,
  resetSocraticTutorEngine,
  clearActiveTutorQueries,
  RENDERER_HTML_PATH,
} from '../../main/index.js'
import { IngestionStorage } from '../../ingestion/ingestionStorage.js'
import { DocumentIngestionService } from '../../ingestion/documentIngestionService.js'
import { SocraticTutorEngine } from '../tutorEngine.js'
import { MockAnalysisLlmClient } from '../../analyzer/llmClient.js'
import { pathToFileURL } from 'node:url'
import type { TutorQueryInput, TutorQueryResult } from '../types.js'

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

describe('Socratic Tutor IPC Layer', () => {
  let tmpDir: string
  let storage: IngestionStorage
  let ingestionService: DocumentIngestionService
  let tutorEngine: SocraticTutorEngine
  let mockLlm: MockAnalysisLlmClient
  let mockMainWindow: any
  let authorizedEvent: any
  let testCourseId: string

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-tutor-ipc-'))
    storage = new IngestionStorage(tmpDir)
    ingestionService = new DocumentIngestionService(storage)
    resetDocumentIngestionService(ingestionService)

    const course = storage.createCourse({
      code: 'CS 110',
      title: 'Principles of Computer Systems',
    })
    testCourseId = course.id

    mockLlm = new MockAnalysisLlmClient('Have you checked the return code of fork()?')
    tutorEngine = new SocraticTutorEngine(storage, mockLlm)
    resetSocraticTutorEngine(tutorEngine)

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
      webContents: mockWebContents,
      isDestroyed: () => false,
    }

    authorizedEvent = {
      senderFrame: authorizedFrame,
      sender: mockWebContents,
    }

    const mockSupervisor: any = {
      getVaultDocument: vi.fn(),
    }

    // Initialize IPC handlers
    initMainIpc(
      mockSupervisor,
      () => mockMainWindow,
      () => null,
      undefined,
      undefined,
      () => ingestionService,
      undefined,
      () => tutorEngine
    )
  })

  afterEach(() => {
    clearActiveTutorQueries()
    try {
      storage.close()
      fs.rmSync(tmpDir, { recursive: true, force: true })
    } catch {}
    vi.restoreAllMocks()
  })

  it('handles gravitas:tutor-query successfully over IPC', async () => {
    const handler = registeredHandlers.get('gravitas:tutor-query')
    expect(handler).toBeDefined()

    const payload: TutorQueryInput = {
      courseId: testCourseId,
      courseCode: 'CS 110',
      assignmentTitle: 'Project 1: Multiprocessing',
      helpLevel: 'NUDGE',
      studentMessage: 'How do I handle child process termination?',
    }

    const result: TutorQueryResult = await handler!(authorizedEvent, payload)
    expect(result.success).toBe(true)
    expect(result.helpLevel).toBe('NUDGE')
    expect(result.response).toBe('Have you checked the return code of fork()?')
  })

  it('rejects invalid payloads with INVALID_ARGUMENT error', async () => {
    const handler = registeredHandlers.get('gravitas:tutor-query')
    expect(handler).toBeDefined()

    // Missing studentMessage
    await expect(
      handler!(authorizedEvent, { courseId: testCourseId, studentMessage: '   ' })
    ).rejects.toThrow('INVALID_ARGUMENT')

    // Missing courseId
    await expect(
      handler!(authorizedEvent, { courseId: '', studentMessage: 'Valid question' })
    ).rejects.toThrow('INVALID_ARGUMENT')
  })

  it('rejects unauthorized sender frame with security error', async () => {
    const handler = registeredHandlers.get('gravitas:tutor-query')
    expect(handler).toBeDefined()

    const unauthorizedEvent = {
      senderFrame: {
        parent: null,
        url: 'https://evil-attacker.example.com/exploit.html',
      },
      sender: {
        mainFrame: { url: 'https://evil-attacker.example.com/exploit.html' },
        isDestroyed: () => false,
      },
    }

    const payload: TutorQueryInput = {
      courseId: testCourseId,
      helpLevel: 'NUDGE',
      studentMessage: 'Hello',
    }

    expect(() => handler!(unauthorizedEvent, payload)).toThrow(/Unauthorized GRAVITAS IPC caller/)
  })

  it('handles gravitas:tutor-cancel safely and idempotently', async () => {
    const cancelHandler = registeredHandlers.get('gravitas:tutor-cancel')
    expect(cancelHandler).toBeDefined()

    // Non-existent requestId returns false cleanly
    const result = await cancelHandler!(authorizedEvent, { requestId: 'non-existent-req-123' })
    expect(result).toBe(false)
  })
})
