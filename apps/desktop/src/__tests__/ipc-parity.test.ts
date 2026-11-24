/**
 * PORTOLAN — IPC Compatibility & Security Parity Audit Test Suite (Phase 2)
 *
 * Verifies:
 * 1. Complete dual-namespace parity: Every channel registered under gravitas:* is also registered under portolan:*.
 * 2. Identical authorization: Unauthorized sender frames are rejected identically on both namespaces.
 * 3. Identical validation: Payload schema errors and invalid arguments fail closed identically.
 * 4. Zero privilege escalation: Neither namespace allows bypassing validation or access controls.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { pathToFileURL } from 'node:url'
import {
  initMainIpc,
  resetDocumentIngestionService,
  resetAssignmentBreakerEngine,
  resetLibraryService,
  RENDERER_HTML_PATH,
} from '../main/index.js'
import { IngestionStorage } from '../ingestion/ingestionStorage.js'
import { DocumentIngestionService } from '../ingestion/documentIngestionService.js'
import { AssignmentBreakerEngine } from '../analyzer/assignmentBreaker.js'
import { LibraryStorage } from '../library/libraryStorage.js'
import { LibraryService } from '../library/libraryService.js'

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

describe('Phase 2: IPC Dual-Namespace Parity & Security Audit', () => {
  let tmpDir: string
  let ingestionService: DocumentIngestionService
  let libraryService: LibraryService
  let mockMainWindow: any
  let authorizedEvent: any
  let unauthorizedEvent: any

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-ipc-audit-'))
    registeredHandlers.clear()

    const ingestionStorage = new IngestionStorage(tmpDir)
    ingestionService = new DocumentIngestionService(tmpDir, ingestionStorage)
    const breakerEngine = new AssignmentBreakerEngine(ingestionStorage)
    const libraryStorage = new LibraryStorage(tmpDir)
    libraryService = new LibraryService(libraryStorage)

    resetDocumentIngestionService(ingestionService)
    resetAssignmentBreakerEngine(breakerEngine)
    resetLibraryService(libraryService)

    const rendererUrl = pathToFileURL(RENDERER_HTML_PATH).href
    const mainFrame = { url: rendererUrl, parent: null }
    const webContents = {
      isDestroyed: () => false,
      mainFrame,
    }

    mockMainWindow = {
      isDestroyed: () => false,
      webContents,
    }

    authorizedEvent = {
      sender: webContents,
      senderFrame: mainFrame,
    }

    unauthorizedEvent = {
      sender: { isDestroyed: () => false, mainFrame: { url: 'https://malicious.attacker.com', parent: null } },
      senderFrame: { url: 'https://malicious.attacker.com', parent: null },
    }

    // Mock supervisor
    const mockSupervisor = {
      getStatus: vi.fn().mockReturnValue('READY'),
      getHealth: vi.fn().mockReturnValue({ status: 'HEALTHY' }),
      getSnapshot: vi.fn().mockReturnValue({ phase: 'IDLE' }),
      getOverview: vi.fn().mockReturnValue({ activeTasks: 0 }),
      getWorkHierarchy: vi.fn().mockReturnValue({ roots: [] }),
      getTaskDetail: vi.fn().mockReturnValue(null),
      getExecution: vi.fn().mockReturnValue({ runs: [] }),
      getVerification: vi.fn().mockReturnValue(null),
      getApprovalQueue: vi.fn().mockReturnValue([]),
      getSystem: vi.fn().mockReturnValue({ memory: 100 }),
      getActivity: vi.fn().mockReturnValue([]),
    } as any

    initMainIpc(
      mockSupervisor,
      () => mockMainWindow,
      () => null
    )
  })

  afterEach(() => {
    resetDocumentIngestionService(null)
    resetAssignmentBreakerEngine(null)
    resetLibraryService(null)

    try {
      if (fs.existsSync(tmpDir)) {
        fs.rmSync(tmpDir, { recursive: true, force: true })
      }
    } catch {
      // Ignore cleanup error
    }
  })

  it('verifies every gravitas:* channel has a corresponding portolan:* handler', () => {
    const allChannels = Array.from(registeredHandlers.keys())
    const gravitasChannels = allChannels.filter((c) => c.startsWith('gravitas:'))
    const portolanChannels = allChannels.filter((c) => c.startsWith('portolan:'))

    expect(gravitasChannels.length).toBeGreaterThan(30)
    expect(portolanChannels.length).toBe(gravitasChannels.length)

    for (const gChannel of gravitasChannels) {
      const pChannel = 'portolan:' + gChannel.slice('gravitas:'.length)
      expect(registeredHandlers.has(pChannel)).toBe(true)
    }
  })

  it('executes courses-create with identical results across portolan:* and gravitas:*', async () => {
    const gHandler = registeredHandlers.get('gravitas:courses-create')!
    const pHandler = registeredHandlers.get('portolan:courses-create')!

    const gCourse = await gHandler(authorizedEvent, { code: 'CS101', title: 'Computer Science 1' })
    expect(gCourse).toBeDefined()
    expect(gCourse.code).toBe('CS101')

    const pCourse = await pHandler(authorizedEvent, { code: 'CS102', title: 'Computer Science 2' })
    expect(pCourse).toBeDefined()
    expect(pCourse.code).toBe('CS102')

    // List courses through both
    const gListHandler = registeredHandlers.get('gravitas:courses-list')!
    const pListHandler = registeredHandlers.get('portolan:courses-list')!

    const listFromGravitas = await gListHandler(authorizedEvent)
    const listFromPortolan = await pListHandler(authorizedEvent)

    expect(listFromGravitas).toEqual(listFromPortolan)
    expect(listFromPortolan.length).toBe(2)
  })

  it('enforces sender frame authorization defense identically on both namespaces', async () => {
    const channelsToTest = [
      'courses-list',
      'courses-create',
      'documents-list',
      'assignment-plan-get',
      'library-list-folders',
      'library-search',
    ]

    for (const name of channelsToTest) {
      const gHandler = registeredHandlers.get(`gravitas:${name}`)!
      const pHandler = registeredHandlers.get(`portolan:${name}`)!

      expect(() => gHandler(unauthorizedEvent)).toThrow(/Unauthorized GRAVITAS IPC caller \(Portolan\)/)
      expect(() => pHandler(unauthorizedEvent)).toThrow(/Unauthorized GRAVITAS IPC caller \(Portolan\)/)
    }
  })

  it('rejects invalid payloads with identical validation errors on both namespaces', async () => {
    const gHandler = registeredHandlers.get('gravitas:courses-create')!
    const pHandler = registeredHandlers.get('portolan:courses-create')!

    await expect(gHandler(authorizedEvent, null)).rejects.toThrow(/INVALID_ARGUMENT/)
    await expect(pHandler(authorizedEvent, null)).rejects.toThrow(/INVALID_ARGUMENT/)

    await expect(gHandler(authorizedEvent, { code: '' })).rejects.toThrow(/INVALID_ARGUMENT/)
    await expect(pHandler(authorizedEvent, { code: '' })).rejects.toThrow(/INVALID_ARGUMENT/)
  })

  it('executes library search and folders with identical results across both namespaces', async () => {
    const gAdd = registeredHandlers.get('gravitas:library-add-folder')!
    const pList = registeredHandlers.get('portolan:library-list-folders')!

    const testFolder = path.join(tmpDir, 'test-books')
    fs.mkdirSync(testFolder, { recursive: true })

    const folder = await gAdd(authorizedEvent, { folderPath: testFolder, displayName: 'Test Books' })
    expect(folder.id).toBeDefined()

    const list = await pList(authorizedEvent)
    expect(list.length).toBe(1)
    expect(list[0].id).toBe(folder.id)
    expect(list[0].displayName).toBe('Test Books')
  })
})
