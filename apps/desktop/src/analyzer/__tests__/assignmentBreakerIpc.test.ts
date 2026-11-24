import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import {
  initMainIpc,
  resetDocumentIngestionService,
  resetAssignmentBreakerEngine,
  RENDERER_HTML_PATH,
} from '../../main/index.js'
import { IngestionStorage } from '../../ingestion/ingestionStorage.js'
import { DocumentIngestionService } from '../../ingestion/documentIngestionService.js'
import { AssignmentBreakerEngine } from '../assignmentBreaker.js'
import { MockAnalysisLlmClient } from '../llmClient.js'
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

describe('Assignment Breaker IPC Layer', () => {
  let tmpDir: string
  let storage: IngestionStorage
  let ingestionService: DocumentIngestionService
  let breakerEngine: AssignmentBreakerEngine
  let mockLlm: MockAnalysisLlmClient
  let mockMainWindow: any
  let authorizedEvent: any
  let testDocId: string
  let testCourseId: string

  const mockAnalysisResponse = JSON.stringify({
    version: '1.0.0',
    documentId: 'doc-1',
    courseId: 'course-1',
    overview: {
      assignmentTitle: 'Lab 1: Bit Manipulation',
      summary: 'Solve puzzle functions using bitwise AND, OR, XOR, NOT, and shift operations.',
      assignmentType: 'Lab',
      courseId: 'course-1',
      courseCode: 'CS 107',
      confidenceScore: 0.9,
      confidenceRationale: 'Grounded in lab handout.',
      submissionDeadline: null,
    },
    deliverables: [
      {
        id: 'DELIV-1',
        title: 'bits.c',
        description: 'Contains solution functions',
        submissionFormat: '.c',
        classification: 'explicit',
        evidence: [
          {
            documentId: 'doc-1',
            pageNumber: 1,
            excerpt: 'Edit bits.c to complete the lab',
            classification: 'explicit',
          },
        ],
      },
    ],
    requirements: [
      {
        id: 'REQ-1',
        statement: 'Do not use control flow statements in bit puzzles',
        category: 'functional',
        importance: 'mandatory',
        classification: 'explicit',
        evidence: [
          {
            documentId: 'doc-1',
            pageNumber: 1,
            excerpt: 'No if, while, for, or switch statements allowed',
            classification: 'explicit',
          },
        ],
      },
    ],
    constraints: [],
    conceptsToLearn: [],
    prerequisites: [],
    suggestedMilestones: [
      {
        id: 'MILE-1',
        title: 'Bitwise Logic Basics',
        goal: 'Complete bitAnd and bitXor',
        description: 'Start with 2-operator puzzles',
        completionCriteria: ['btest passes for bitAnd'],
        relatedDeliverableIds: ['DELIV-1'],
        relatedRequirementIds: ['REQ-1'],
        classification: 'suggested',
        evidence: [],
      },
    ],
    ambiguities: [],
    metadata: {
      analyzedAt: new Date().toISOString(),
      modelUsed: 'mock-llm',
      totalSourcePages: 1,
      validationSummary: {
        totalCitations: 2,
        verifiedCitations: 2,
        unverifiedCitations: 0,
        correctedPageCitations: 0,
      },
    },
  })

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-breaker-ipc-'))
    storage = new IngestionStorage(tmpDir)
    ingestionService = new DocumentIngestionService(storage)
    resetDocumentIngestionService(ingestionService)

    const course = storage.createCourse({
      code: 'CS 107',
      title: 'Computer Organization',
    })
    testCourseId = course.id

    const doc = storage.insertDocument({
      courseId: course.id,
      fileName: 'datalab.pdf',
      filePath: '/safe/datalab.pdf',
      fileSha256: 'sha-datalab-107',
      fileSizeBytes: 1024,
      extractionStatus: 'INDEXED',
      pageCount: 1,
    })
    testDocId = doc.id

    storage.storeDocumentChunks(doc.id, course.id, [
      {
        pageNumber: 1,
        heading: 'Lab 1 Overview',
        text: 'Edit bits.c to complete the lab. No if, while, for, or switch statements allowed.',
        characterCount: 82,
      },
    ])

    mockLlm = new MockAnalysisLlmClient(mockAnalysisResponse)
    breakerEngine = new AssignmentBreakerEngine(storage, mockLlm)
    resetAssignmentBreakerEngine(breakerEngine)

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
      () => ingestionService,
      () => breakerEngine
    )
  })

  afterEach(() => {
    registeredHandlers.clear()
    resetDocumentIngestionService(null)
    resetAssignmentBreakerEngine(null)
    storage.close()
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

  it('analyzes an assignment document via IPC and returns grounded breakdown', async () => {
    const result = await invoke('gravitas:assignment-analyze', {
      documentId: testDocId,
      courseId: testCourseId,
    })

    expect(result.success).toBe(true)
    expect(result.analysis).toBeDefined()
    expect(result.analysis.overview.assignmentTitle).toBe('Lab 1: Bit Manipulation')
    expect(result.analysis.deliverables[0].title).toBe('bits.c')
    expect(result.analysis.deliverables[0].classification).toBe('explicit')

    // Retrieve via get-analysis channel
    const fetched = await invoke('gravitas:assignment-get-analysis', testDocId)
    expect(fetched).not.toBeNull()
    expect(fetched.overview.assignmentTitle).toBe('Lab 1: Bit Manipulation')

    // Delete via delete-analysis channel
    const deleted = await invoke('gravitas:assignment-delete-analysis', testDocId)
    expect(deleted).toBe(true)

    const afterDelete = await invoke('gravitas:assignment-get-analysis', testDocId)
    expect(afterDelete).toBeNull()
  })

  it('rejects invalid arguments for assignment analysis (payload validation)', async () => {
    await expect(invoke('gravitas:assignment-analyze', null)).rejects.toThrow(/INVALID_ARGUMENT/i)
    await expect(invoke('gravitas:assignment-analyze', { documentId: '' })).rejects.toThrow(/INVALID_ARGUMENT/i)
    await expect(invoke('gravitas:assignment-analyze', 'not-an-object')).rejects.toThrow(/INVALID_ARGUMENT/i)
  })

  it('rejects unauthorized sender (sender validation defense)', () => {
    const unauthorizedEvent = {
      sender: { id: 999, isDestroyed: () => false },
      senderFrame: { parent: null },
    }

    const handler = registeredHandlers.get('gravitas:assignment-analyze')!
    expect(() => handler(unauthorizedEvent, { documentId: testDocId })).toThrow(
      /Unauthorized GRAVITAS IPC caller/i
    )
  })
})
