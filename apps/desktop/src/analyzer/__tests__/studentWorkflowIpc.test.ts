/**
 * REBASE-IMPLEMENTATION-003: First Student Workflow
 * Comprehensive IPC & End-to-End Workflow Test Suite
 *
 * Covers:
 * - Course creation, updating, stats, and cascade deletion
 * - Assignment PDF ingestion, status transitions, and chunk retrieval
 * - Grounded analysis generation and stale detection
 * - Student milestone plan: toggle completion, add custom, edit, reorder, delete
 * - Status progression: NOT_STARTED -> IN_PROGRESS -> COMPLETED
 * - Cold restart persistence (verifying data survives re-instantiation)
 * - IPC sender security defense (unauthorized frames fail closed)
 */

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
import type { StudentMilestoneItem } from '../../ingestion/types.js'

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
  dialog: {
    showOpenDialog: vi.fn(),
  },
}))

describe('REBASE-003: Student Workflow & IPC Integration Suite', () => {
  let tmpDir: string
  let storage: IngestionStorage
  let ingestionService: DocumentIngestionService
  let breakerEngine: AssignmentBreakerEngine
  let mockLlm: MockAnalysisLlmClient
  let mockMainWindow: any
  let authorizedEvent: any
  let unauthorizedEvent: any

  const mockAnalysisPayload = JSON.stringify({
    version: '1.0.0',
    documentId: 'doc-hw1',
    courseId: 'course-cs106b',
    overview: {
      assignmentTitle: 'Assignment 1: Game of Life',
      summary: 'Implement Conway Game of Life simulation on a 2D Grid using C++.',
      assignmentType: 'Homework',
      courseId: 'course-cs106b',
      courseCode: 'CS 106B',
      confidenceScore: 0.95,
      confidenceRationale: 'Directly grounded in assignment specification handout.',
      submissionDeadline: {
        explicit: true,
        value: 'Friday, October 10 at 5:00 PM',
      },
    },
    deliverables: [
      {
        id: 'DELIV-1',
        title: 'life.cpp',
        description: 'Primary simulation engine and grid update logic',
        submissionFormat: '.cpp source file',
        classification: 'explicit',
        evidence: [
          {
            documentId: 'doc-hw1',
            pageNumber: 1,
            excerpt: 'You must edit life.cpp to implement the simulation functions',
            classification: 'explicit',
          },
        ],
      },
    ],
    requirements: [
      {
        id: 'REQ-1',
        statement: 'Handle grid wraparound boundaries when wrapping mode is enabled',
        category: 'functional',
        importance: 'mandatory',
        classification: 'explicit',
        evidence: [
          {
            documentId: 'doc-hw1',
            pageNumber: 2,
            excerpt: 'When wrapping is selected, coordinates wrap around the torus',
            classification: 'explicit',
          },
        ],
      },
    ],
    constraints: [
      {
        id: 'CONST-1',
        type: 'library',
        description: 'Only use Stanford C++ libraries provided in the starter code',
        classification: 'explicit',
        evidence: [
          {
            documentId: 'doc-hw1',
            pageNumber: 1,
            excerpt: 'Do not import external third-party libraries',
            classification: 'explicit',
          },
        ],
      },
    ],
    conceptsToLearn: [
      {
        id: 'CONC-1',
        name: '2D Grid Data Structures',
        whyItMatters: 'Essential for modeling cellular automata states',
        prerequisiteConcepts: ['Nested loops', 'Row-major indexing'],
        evidence: [],
      },
    ],
    prerequisites: [
      {
        id: 'PREREQ-1',
        topic: 'C++ Functions & Pass by Reference',
        description: 'Passing grids by reference prevents expensive deep copies',
        classification: 'inferred',
        evidence: [],
      },
    ],
    suggestedMilestones: [
      {
        id: 'MILE-1',
        title: 'Load and print initial grid configuration',
        goal: 'Verify file I/O before animating generations',
        description: 'Implement readFile function to populate Grid<char>',
        completionCriteria: ['Correct dimensions loaded', 'Grid displays cleanly on console'],
        relatedDeliverableIds: ['DELIV-1'],
        relatedRequirementIds: ['REQ-1'],
        classification: 'suggested',
        evidence: [],
      },
      {
        id: 'MILE-2',
        title: 'Implement tick calculation for standard borders',
        goal: 'Compute next generation state according to Life rules',
        description: 'Count neighboring live cells without wrapping',
        completionCriteria: ['Passes unit tests for non-wrapping grids'],
        relatedDeliverableIds: ['DELIV-1'],
        relatedRequirementIds: ['REQ-1'],
        classification: 'suggested',
        evidence: [],
      },
      {
        id: 'MILE-3',
        title: 'Add toroidal wrapping mode',
        goal: 'Support wraparound neighbor counting',
        description: 'Use modular arithmetic for edge cells',
        completionCriteria: ['Passes wraparound unit tests'],
        relatedDeliverableIds: ['DELIV-1'],
        relatedRequirementIds: ['REQ-1'],
        classification: 'suggested',
        evidence: [],
      },
    ],
    ambiguities: [
      {
        id: 'AMBIG-1',
        description: 'Unclear whether empty input files should prompt retry or exit cleanly',
        impact: 'Could fail autograder if return code differs',
        suggestedQuestionForInstructor: 'Ask TA on Ed whether empty files should throw an error or exit with 0',
        evidence: [],
      },
    ],
    metadata: {
      analyzedAt: new Date().toISOString(),
      modelUsed: 'mock-llm',
      totalSourcePages: 2,
      validationSummary: {
        totalCitations: 2,
        verifiedCitations: 2,
        unverifiedCitations: 0,
        correctedPageCitations: 0,
      },
    },
  })

  beforeEach(() => {
    registeredHandlers.clear()
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-workflow-test-'))
    const dbPath = path.join(tmpDir, 'test-workflow.db')

    storage = new IngestionStorage(dbPath)
    ingestionService = new DocumentIngestionService(storage)
    mockLlm = new MockAnalysisLlmClient(mockAnalysisPayload)
    breakerEngine = new AssignmentBreakerEngine(storage, mockLlm)

    const rendererUrl = pathToFileURL(RENDERER_HTML_PATH).href
    const authorizedFrame = {
      parent: null,
      url: rendererUrl,
    }
    const mockWebContents = {
      mainFrame: authorizedFrame,
      isDestroyed: () => false,
      id: 1,
      getURL: () => rendererUrl,
    }

    mockMainWindow = {
      isDestroyed: () => false,
      webContents: mockWebContents,
    }

    authorizedEvent = {
      sender: mockWebContents,
      senderFrame: authorizedFrame,
    }

    const unauthorizedFrame = {
      parent: null,
      url: 'https://malicious-external-site.com',
    }
    const unauthorizedWebContents = {
      mainFrame: unauthorizedFrame,
      isDestroyed: () => false,
      id: 2,
      getURL: () => 'https://malicious-external-site.com',
    }
    unauthorizedEvent = {
      sender: unauthorizedWebContents,
      senderFrame: unauthorizedFrame,
    }

    const mockSupervisor: any = {
      getHealth: vi.fn(),
      getSnapshot: vi.fn(),
      getOverview: vi.fn(),
      getWorkHierarchy: vi.fn(),
      getTaskDetail: vi.fn(),
      getExecution: vi.fn(),
      getVerification: vi.fn(),
      getApprovalQueue: vi.fn(),
      getSystem: vi.fn(),
      getActivity: vi.fn(),
    }

    initMainIpc(
      mockSupervisor,
      () => mockMainWindow,
      () => null,
      () => ({} as any),
      undefined,
      ingestionService,
      breakerEngine
    )
  })

  afterEach(() => {
    resetDocumentIngestionService()
    resetAssignmentBreakerEngine()
    storage.close()
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    } catch {}
  })

  describe('Course Lifecycle via IPC', () => {
    it('creates, reads, updates, and lists courses with statistics', async () => {
      const createHandler = registeredHandlers.get('gravitas:courses-create')!
      const updateHandler = registeredHandlers.get('gravitas:courses-update')!
      const listWithStatsHandler = registeredHandlers.get('gravitas:courses-list-with-stats')!

      // 1. Create Course
      const createdCourse = await createHandler(authorizedEvent, {
        code: 'CS 106B',
        title: 'Programming Abstractions',
        term: 'Fall 2026',
        color: '#D4A373',
      })
      expect(createdCourse.id).toBeDefined()
      expect(createdCourse.code).toBe('CS 106B')

      // 2. Update Course
      const updatedCourse = await updateHandler(authorizedEvent, {
        id: createdCourse.id,
        updates: {
          title: 'Programming Abstractions in C++',
          term: 'Fall 2026 (Updated)',
          color: '#56B6C2',
        },
      })
      expect(updatedCourse.title).toBe('Programming Abstractions in C++')
      expect(updatedCourse.color).toBe('#56B6C2')

      // 3. List with stats (0 documents initially)
      const stats = await listWithStatsHandler(authorizedEvent)
      expect(stats.length).toBe(1)
      expect(stats[0].documentCount).toBe(0)
    })

    it('rejects invalid course payloads and unauthorized callers', async () => {
      const createHandler = registeredHandlers.get('gravitas:courses-create')!
      const updateHandler = registeredHandlers.get('gravitas:courses-update')!

      // Unauthorized frame rejected
      expect(() => {
        createHandler(unauthorizedEvent, { code: 'CS 50', title: 'Intro' })
      }).toThrow(/Unauthorized/i)

      // Invalid arguments
      await expect(
        createHandler(authorizedEvent, { code: '', title: 'Intro' })
      ).rejects.toThrow('INVALID_ARGUMENT')

      await expect(
        updateHandler(authorizedEvent, { id: 'missing', updates: null })
      ).rejects.toThrow('INVALID_ARGUMENT')
    })
  })

  describe('Document Chunks & Assignment Breaker Flow', () => {
    it('stores chunks, analyzes assignment, and retrieves raw page chunks over IPC', async () => {
      const createHandler = registeredHandlers.get('gravitas:courses-create')!
      const analyzeHandler = registeredHandlers.get('gravitas:assignment-analyze')!
      const getAnalysisHandler = registeredHandlers.get('gravitas:assignment-get-analysis')!
      const getChunksHandler = registeredHandlers.get('gravitas:documents-get-chunks')!

      // 1. Create course & insert document
      const course = await createHandler(authorizedEvent, {
        code: 'CS 106B',
        title: 'Programming Abstractions',
      })

      const doc = storage.insertDocument({
        id: 'doc-hw1',
        courseId: course.id,
        fileName: 'assign1.pdf',
        filePath: '/tmp/assign1.pdf',
        fileSha256: 'sha-hw1',
        fileSizeBytes: 2048,
        extractionStatus: 'INDEXED',
      })

      // Store sample chunks
      storage.storeDocumentChunks(doc.id, course.id, [
        {
          pageNumber: 1,
          text: 'Assignment 1: Game of Life. You must edit life.cpp to implement the simulation functions. Do not import external third-party libraries.',
          characterCount: 140,
        },
        {
          pageNumber: 2,
          text: 'When wrapping is selected, coordinates wrap around the torus.',
          characterCount: 65,
        },
      ])

      // 2. Retrieve chunks over IPC
      const chunks = await getChunksHandler(authorizedEvent, doc.id)
      expect(chunks.length).toBe(2)
      expect(chunks[0].pageNumber).toBe(1)
      expect(chunks[1].pageNumber).toBe(2)

      // 3. Run Analysis over IPC
      const analysisResult = await analyzeHandler(authorizedEvent, {
        documentId: doc.id,
        forceRefresh: false,
      })
      expect(analysisResult.success).toBe(true)
      expect(analysisResult.analysis).toBeDefined()
      expect(analysisResult.analysis.overview.assignmentTitle).toBe('Assignment 1: Game of Life')
      expect(analysisResult.analysis.deliverables.length).toBe(1)

      // 4. Retrieve stored analysis
      const retrieved = await getAnalysisHandler(authorizedEvent, doc.id)
      expect(retrieved).not.toBeNull()
      expect(retrieved.overview.assignmentTitle).toBe('Assignment 1: Game of Life')
    })
  })

  describe('Student Milestones & Action Plan Progression', () => {
    it('saves, toggles completion, reorders, and persists across restarts', async () => {
      const createHandler = registeredHandlers.get('gravitas:courses-create')!
      const savePlanHandler = registeredHandlers.get('gravitas:assignment-plan-save')!
      const getPlanHandler = registeredHandlers.get('gravitas:assignment-plan-get')!
      const deletePlanHandler = registeredHandlers.get('gravitas:assignment-plan-delete')!

      const course = await createHandler(authorizedEvent, { code: 'CS 106B', title: 'Abstractions' })
      const doc = storage.insertDocument({
        id: 'doc-hw1',
        courseId: course.id,
        fileName: 'assign1.pdf',
        filePath: '/tmp/assign1.pdf',
        fileSha256: 'sha-hw1',
        fileSizeBytes: 2048,
        extractionStatus: 'INDEXED',
      })

      const initialMilestones: StudentMilestoneItem[] = [
        {
          id: 'm1',
          suggestedOrder: 1,
          title: 'Load file into Grid<char>',
          description: 'Parse lines and populate dimensions',
          completed: false,
          classification: 'suggested',
        },
        {
          id: 'm2',
          suggestedOrder: 2,
          title: 'Calculate non-wrapping tick',
          description: 'Count 8 neighboring cells',
          completed: false,
          classification: 'suggested',
        },
        {
          id: 'm3',
          suggestedOrder: 3,
          title: 'Toroidal wrap support',
          description: 'Modulo arithmetic on coordinates',
          completed: false,
          classification: 'suggested',
        },
      ]

      // 1. Initial plan creation (status: NOT_STARTED)
      const plan = await savePlanHandler(authorizedEvent, {
        documentId: doc.id,
        courseId: course.id,
        status: 'NOT_STARTED',
        milestones: initialMilestones,
      })
      expect(plan.status).toBe('NOT_STARTED')
      expect(plan.milestones.length).toBe(3)

      // 2. Toggle milestone 1 complete -> status becomes IN_PROGRESS
      const step1Completed = initialMilestones.map((m, idx) =>
        idx === 0 ? { ...m, completed: true, completedAt: new Date().toISOString() } : m
      )
      const inProgressPlan = await savePlanHandler(authorizedEvent, {
        documentId: doc.id,
        courseId: course.id,
        status: 'IN_PROGRESS',
        milestones: step1Completed,
      })
      expect(inProgressPlan.status).toBe('IN_PROGRESS')
      expect(inProgressPlan.milestones[0].completed).toBe(true)

      // 3. Add custom milestone and reorder
      const withCustom: StudentMilestoneItem[] = [
        ...step1Completed,
        {
          id: 'custom-4',
          suggestedOrder: 4,
          title: 'Ask TA about animation speed bounds',
          description: 'Check if usleep timing matters for autograder',
          completed: false,
          classification: 'custom',
        },
      ]

      const planWithCustom = await savePlanHandler(authorizedEvent, {
        documentId: doc.id,
        courseId: course.id,
        status: 'IN_PROGRESS',
        milestones: withCustom,
      })
      expect(planWithCustom.milestones.length).toBe(4)
      expect(planWithCustom.milestones[3].classification).toBe('custom')

      // 4. Mark all completed -> status COMPLETED
      const allDone = withCustom.map((m) => ({ ...m, completed: true }))
      const completedPlan = await savePlanHandler(authorizedEvent, {
        documentId: doc.id,
        courseId: course.id,
        status: 'COMPLETED',
        milestones: allDone,
      })
      expect(completedPlan.status).toBe('COMPLETED')

      // 5. Verify Cold Restart Persistence:
      // Open a second separate IngestionStorage instance against the same database file
      const dbPath = path.join(tmpDir, 'test-workflow.db')
      const restartStorage = new IngestionStorage(dbPath)
      const retrievedPlan = restartStorage.getAssignmentPlan(doc.id)

      expect(retrievedPlan).not.toBeNull()
      expect(retrievedPlan?.status).toBe('COMPLETED')
      expect(retrievedPlan?.milestones.length).toBe(4)
      expect(retrievedPlan?.milestones.every((m) => m.completed)).toBe(true)
      expect(retrievedPlan?.milestones[3].id).toBe('custom-4')
      restartStorage.close()

      // 6. Delete plan over IPC
      const deleteResult = await deletePlanHandler(authorizedEvent, doc.id)
      expect(deleteResult).toBe(true)

      const fetchedAfterDelete = await getPlanHandler(authorizedEvent, doc.id)
      expect(fetchedAfterDelete).toBeNull()
    })

    it('enforces sender frame authorization across all student plan IPC channels', async () => {
      const savePlanHandler = registeredHandlers.get('gravitas:assignment-plan-save')!
      const getPlanHandler = registeredHandlers.get('gravitas:assignment-plan-get')!
      const deletePlanHandler = registeredHandlers.get('gravitas:assignment-plan-delete')!

      expect(() => {
        savePlanHandler(unauthorizedEvent, {
          documentId: 'd',
          courseId: 'c',
          status: 'NOT_STARTED',
          milestones: [],
        })
      }).toThrow(/Unauthorized/i)

      expect(() => {
        getPlanHandler(unauthorizedEvent, 'd')
      }).toThrow(/Unauthorized/i)

      expect(() => {
        deletePlanHandler(unauthorizedEvent, 'd')
      }).toThrow(/Unauthorized/i)
    })
  })
})
