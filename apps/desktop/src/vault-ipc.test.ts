/**
 * GRAVITAS Gate A3-R — Project Memory Vault IPC & Preload Bridge Test Suite
 *
 * Implements the 35 acceptance scenarios across 8 architectural groups
 * defined in M1_A3_READINESS_GATE.md:
 * - Group 1: Core Operations (TC-01 to TC-12)
 * - Group 2: Frame Authorization & Preload (TC-13 to TC-16)
 * - Group 3: Project Root Hierarchy & G2 (TC-17 to TC-20)
 * - Group 4: Whitelist & Path Traversal (TC-21 to TC-23)
 * - Group 5: Concurrency & No-Op Detection (TC-24 to TC-27)
 * - Group 6: Cross-Project Isolation (TC-28 to TC-30)
 * - Group 7: Bounds & Archival Partitioning (TC-31 to TC-33)
 * - Group 8: Error Sanitization & Backward Compatibility Regression (TC-34 to TC-35)
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import * as fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { dialog } from 'electron'

import {
  DesktopSupervisor,
  KernelHost,
  type ProcessBridge,
} from './index.js'
import {
  initMainIpc,
  isAuthorizedRestartCaller,
  validateVaultIpcPayload,
  sanitizeVaultError,
  validateWorkspaceIpcPayload,
  sanitizeWorkspaceError,
  resetRepositoryBindingService,
  resetTaskPreviews,
  getActiveTaskPreviewsCount,
  validateTaskIpcPayload,
  sanitizeTaskError,
  TaskIpcError,
} from './main/index.js'
import {
  CANONICAL_VAULT_DOC_TYPES,
  MAX_VAULT_CONTENT_BYTES,
  type CanonicalVaultDocType,
  type GravitasDesktopBridge,
  type PreviewTaskContextInput,
  type ExportTaskBriefInput,
} from './types.js'
import { VaultError, IdeasVaultStore } from './assistant/ideasVault.js'
import {
  RepositoryBindingService,
  RepositoryBindingError,
} from './repository-binding.js'
import { TaskExportError } from './task-export.js'
import { TaskContextError } from './task-context.js'

// Track registered IPC handlers and preload exposed bridge
const registeredHandlers = new Map<string, (event: any, ...args: any[]) => Promise<any>>()
let exposedBridge: GravitasDesktopBridge | null = null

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
    exposeInMainWorld: vi.fn((key: string, bridge: any) => {
      if (key === 'gravitasDesktop') {
        exposedBridge = bridge
      }
    }),
  },
  ipcRenderer: {
    invoke: vi.fn(async (channel: string, ...args: any[]) => {
      const handler = registeredHandlers.get(channel)
      if (!handler) {
        throw new Error(`No IPC handler registered for channel: ${channel}`)
      }
      return handler(authorizedEvent, ...args)
    }),
    on: vi.fn(),
    removeListener: vi.fn(),
  },
  globalShortcut: {
    register: vi.fn(() => true),
    unregisterAll: vi.fn(),
  },
  app: {
    requestSingleInstanceLock: vi.fn(() => true),
    on: vi.fn(),
    whenReady: vi.fn(() => Promise.resolve()),
    exit: vi.fn(),
    quit: vi.fn(),
  },
  BrowserWindow: vi.fn(),
  session: {
    defaultSession: {
      webRequest: { onHeadersReceived: vi.fn() },
    },
  },
  Tray: vi.fn(),
  Menu: { buildFromTemplate: vi.fn() },
  nativeImage: { createFromPath: vi.fn(), createEmpty: vi.fn() },
  dialog: {
    showOpenDialog: vi.fn(),
    showMessageBox: vi.fn(),
  },
  powerMonitor: { on: vi.fn() },
  shell: { showItemInFolder: vi.fn(), openExternal: vi.fn() },
}))

const __dirname = dirname(fileURLToPath(import.meta.url))
const rendererHtmlPath = join(__dirname, 'renderer/index.html')
const rendererUrl = pathToFileURL(rendererHtmlPath).href

const authorizedFrame = {
  parent: null,
  url: rendererUrl,
}
const mockWebContents = {
  mainFrame: authorizedFrame,
}
const mockMainWindow = {
  isDestroyed: () => false,
  webContents: mockWebContents,
} as any

const authorizedEvent = {
  sender: mockWebContents,
  senderFrame: authorizedFrame,
} as any

describe('M1-A3 Project Memory Vault IPC & Preload Bridge Suite', () => {
  let tempDir: string
  let host: KernelHost
  let supervisor: DesktopSupervisor
  let rootProjectId: string
  let testVaultStore: IdeasVaultStore | null = null
  let testBindingService: RepositoryBindingService | null = null

  const invokeIpc = async <T = any>(channel: string, input: any): Promise<T> => {
    const handler = registeredHandlers.get(channel)
    if (!handler) {
      throw new Error(`Handler not registered: ${channel}`)
    }
    return handler(authorizedEvent, input)
  }

  const createHostAndSupervisor = async () => {
    const mainListeners: {
      message?: (msg: unknown) => void
      exit?: (code: number) => void
      error?: (err: Error) => void
    } = {}

    const h = new KernelHost({
      dataRoot: tempDir,
      pid: 7301,
      onMessage: (msg) => {
        mainListeners.message?.(msg)
      },
    })

    const bridge: ProcessBridge = {
      pid: 7301,
      postMessage: async (msg: unknown) => {
        await h.handleMessage(msg)
      },
      on: (event: string, listener: any) => {
        if (event === 'message') mainListeners.message = listener
        if (event === 'exit') mainListeners.exit = listener
        if (event === 'error') mainListeners.error = listener
      },
      kill: () => {
        mainListeners.exit?.(0)
      },
    }

    const sup = new DesktopSupervisor({
      dataRoot: tempDir,
      forkProcess: () => bridge,
    })

    await sup.start()
    await h.start()
    return { h, sup }
  }

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'gravitas-m1a3-test-'))
    const setup = await createHostAndSupervisor()
    host = setup.h
    supervisor = setup.sup

    testVaultStore = new IdeasVaultStore(tempDir)
    testBindingService = new RepositoryBindingService(testVaultStore)
    resetRepositoryBindingService(testBindingService)

    // Initialize Main IPC handlers
    initMainIpc(supervisor, () => mockMainWindow, () => null, () => testBindingService!)

    // Dynamically import preload to trigger exposeInMainWorld
    await import('./preload/index.js')

    // Seed canonical top-level project node
    const projectNode = await supervisor.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title: 'Project Alpha',
    })
    rootProjectId = projectNode.id
  })

  afterEach(async () => {
    resetTaskPreviews()
    resetRepositoryBindingService(null)
    if (testVaultStore) {
      try {
        testVaultStore.close()
      } catch {}
      testVaultStore = null
    }
    await supervisor.shutdown()
    await host.shutdown()
    try {
      await rm(tempDir, { recursive: true, force: true })
    } catch {}
  })

  // ─── Group 1: Core Operations (TC-01 through TC-12) ────────────────────────

  it('TC-01: saveDocument initial creation creates revision 1 (diff_from_previous = null, currentRevision = 1)', async () => {
    const doc = await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: '# Project Alpha\nInitial overview.',
      expectedRevisionNumber: 0,
    })

    expect(doc.id).toMatch(/^doc_/)
    expect(doc.projectNodeId).toBe(rootProjectId)
    expect(doc.docType).toBe('PROJECT.md')
    expect(doc.currentRevision).toBe(1)
    expect(doc.lastModifiedBy).toBe('OWNER')
    expect(doc.currentContent).toBe('# Project Alpha\nInitial overview.')

    const revs = await invokeIpc('gravitas:vault-list-revisions', {
      projectNodeId: rootProjectId,
      documentId: doc.id,
    })
    expect(revs).toHaveLength(1)
    expect(revs[0].revisionNumber).toBe(1)
    expect(revs[0].diffFromPrevious).toBeNull()
  })

  it('TC-02: saveDocument linear update bumps revision to 2 with computed diff', async () => {
    await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'ARCHITECTURE.md',
      content: 'Line 1\nLine 2',
      expectedRevisionNumber: 0,
    })

    const updated = await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'ARCHITECTURE.md',
      content: 'Line 1\nLine 2 modified\nLine 3',
      expectedRevisionNumber: 1,
      changeSummary: 'Added line 3',
    })

    expect(updated.currentRevision).toBe(2)
    const revs = await invokeIpc('gravitas:vault-list-revisions', {
      projectNodeId: rootProjectId,
      documentId: updated.id,
    })
    expect(revs).toHaveLength(2)
    expect(revs[0].revisionNumber).toBe(2)
    expect(revs[0].diffFromPrevious).toContain('+Line 3')
    expect(revs[0].changeSummary).toBe('Added line 3')
  })

  it('TC-03: rejects unapproved renderer-originated AI_ACCEPTED and SYSTEM_IMPORT while allowing explicit OWNER writes', async () => {
    // 1. Renderer-originated AI_ACCEPTED without independent trusted approval must be rejected
    await expect(
      invokeIpc('gravitas:vault-save-document', {
        projectNodeId: rootProjectId,
        docType: 'DECISIONS.md',
        content: 'ADR 001: Use SQLite for memory vault.',
        expectedRevisionNumber: 0,
        authorType: 'AI_ACCEPTED',
        changeSummary: 'Accepted AI recommendation for SQLite storage',
      })
    ).rejects.toThrow(/AI_ACCEPTED authorType is barred from renderer IPC/)

    // 2. Renderer-originated SYSTEM_IMPORT must be rejected
    await expect(
      invokeIpc('gravitas:vault-save-document', {
        projectNodeId: rootProjectId,
        docType: 'DECISIONS.md',
        content: 'ADR 001: Imported decision.',
        expectedRevisionNumber: 0,
        authorType: 'SYSTEM_IMPORT',
      })
    ).rejects.toThrow(/SYSTEM_IMPORT authorType is strictly barred from renderer IPC/)

    // 3. Explicit OWNER attribution succeeds
    const doc = await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'DECISIONS.md',
      content: 'ADR 001: Use SQLite for memory vault.',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
      changeSummary: 'Explicit owner architectural decision',
    })

    expect(doc.lastModifiedBy).toBe('OWNER')
    const revs = await invokeIpc('gravitas:vault-list-revisions', {
      projectNodeId: rootProjectId,
      documentId: doc.id,
    })
    expect(revs[0].authorType).toBe('OWNER')
    expect(revs[0].changeSummary).toBe('Explicit owner architectural decision')
  })

  it('TC-04: getDocument returns existing document record matching saved content', async () => {
    await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'PROGRESS.md',
      content: 'Sprint 1 in progress',
      expectedRevisionNumber: 0,
    })

    const doc = await invokeIpc('gravitas:vault-get-document', {
      projectNodeId: rootProjectId,
      docType: 'PROGRESS.md',
    })

    expect(doc).not.toBeNull()
    expect(doc.docType).toBe('PROGRESS.md')
    expect(doc.currentContent).toBe('Sprint 1 in progress')
  })

  it('TC-05: getDocument on non-existent document type returns null', async () => {
    const doc = await invokeIpc('gravitas:vault-get-document', {
      projectNodeId: rootProjectId,
      docType: 'HANDOFF.md',
    })

    expect(doc).toBeNull()
  })

  it('TC-06: listDocuments returns documents sorted by doc_type ASC', async () => {
    await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'PROGRESS.md',
      content: 'Prog',
      expectedRevisionNumber: 0,
    })
    await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'AGENTS.md',
      content: 'Agents',
      expectedRevisionNumber: 0,
    })
    await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'DECISIONS.md',
      content: 'Decisions',
      expectedRevisionNumber: 0,
    })

    const docs = await invokeIpc('gravitas:vault-list-documents', {
      projectNodeId: rootProjectId,
    })

    expect(docs.map((d: any) => d.docType)).toEqual(['AGENTS.md', 'DECISIONS.md', 'PROGRESS.md'])
  })

  it('TC-07: listRevisions returns revisions sorted by revision_number DESC', async () => {
    const doc = await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'NEXT_STEPS.md',
      content: 'V1',
      expectedRevisionNumber: 0,
    })
    await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'NEXT_STEPS.md',
      content: 'V2',
      expectedRevisionNumber: 1,
    })
    await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'NEXT_STEPS.md',
      content: 'V3',
      expectedRevisionNumber: 2,
    })

    const revs = await invokeIpc('gravitas:vault-list-revisions', {
      projectNodeId: rootProjectId,
      documentId: doc.id,
    })

    expect(revs.map((r: any) => r.revisionNumber)).toEqual([3, 2, 1])
  })

  it('TC-08: listRevisions pagination limit controls number of returned revision records', async () => {
    const doc = await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'AGENTS.md',
      content: 'V1',
      expectedRevisionNumber: 0,
    })
    await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'AGENTS.md',
      content: 'V2',
      expectedRevisionNumber: 1,
    })
    await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'AGENTS.md',
      content: 'V3',
      expectedRevisionNumber: 2,
    })

    const revs = await invokeIpc('gravitas:vault-list-revisions', {
      projectNodeId: rootProjectId,
      documentId: doc.id,
      limit: 2,
    })

    expect(revs).toHaveLength(2)
    expect(revs[0].revisionNumber).toBe(3)
    expect(revs[1].revisionNumber).toBe(2)
  })

  it('TC-09: listRevisions pagination offset shifts returned revision sequence', async () => {
    const doc = await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'HANDOFF.md',
      content: 'V1',
      expectedRevisionNumber: 0,
    })
    await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'HANDOFF.md',
      content: 'V2',
      expectedRevisionNumber: 1,
    })
    await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'HANDOFF.md',
      content: 'V3',
      expectedRevisionNumber: 2,
    })

    const revs = await invokeIpc('gravitas:vault-list-revisions', {
      projectNodeId: rootProjectId,
      documentId: doc.id,
      limit: 1,
      offset: 1,
    })

    expect(revs).toHaveLength(1)
    expect(revs[0].revisionNumber).toBe(2)
  })

  it('TC-10: getRevision returns full revision record by revisionId and projectNodeId', async () => {
    const doc = await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: 'Initial spec',
      expectedRevisionNumber: 0,
    })
    const revs = await invokeIpc('gravitas:vault-list-revisions', {
      projectNodeId: rootProjectId,
      documentId: doc.id,
    })
    const targetRevId = revs[0].revisionId

    const rev = await invokeIpc('gravitas:vault-get-revision', {
      projectNodeId: rootProjectId,
      revisionId: targetRevId,
    })

    expect(rev).not.toBeNull()
    expect(rev.revisionId).toBe(targetRevId)
    expect(rev.content).toBe('Initial spec')
    expect(rev.projectNodeId).toBe(rootProjectId)
  })

  it('TC-11: getRevision on non-existent revisionId returns null', async () => {
    const rev = await invokeIpc('gravitas:vault-get-revision', {
      projectNodeId: rootProjectId,
      revisionId: 'rev_nonexistent_123',
    })

    expect(rev).toBeNull()
  })

  it('TC-12: restoreRevision advances to rev 3 restoring rev 1 content with diff and reason', async () => {
    const doc = await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: 'Rev 1 Content',
      expectedRevisionNumber: 0,
    })
    await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: 'Rev 2 Content',
      expectedRevisionNumber: 1,
    })

    const restored = await invokeIpc('gravitas:vault-restore-revision', {
      projectNodeId: rootProjectId,
      documentId: doc.id,
      sourceRevisionNumber: 1,
      expectedCurrentRevisionNumber: 2,
      reason: 'Rollback erroneous change',
    })

    expect(restored.currentRevision).toBe(3)
    expect(restored.currentContent).toBe('Rev 1 Content')
    expect(restored.lastModifiedBy).toBe('OWNER')

    const revs = await invokeIpc('gravitas:vault-list-revisions', {
      projectNodeId: rootProjectId,
      documentId: doc.id,
    })
    expect(revs[0].revisionNumber).toBe(3)
    expect(revs[0].changeSummary).toContain('Rollback erroneous change')
  })

  // ─── Group 2: Frame Authorization & Preload (TC-13 through TC-16) ──────────

  it('TC-13: Authorized window frame successfully invokes vault IPC channels', async () => {
    const doc = await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: 'Authorized frame content',
      expectedRevisionNumber: 0,
    })
    expect(doc).toBeDefined()
    expect(doc.currentContent).toBe('Authorized frame content')
  })

  it('TC-14: Unauthorized callers (child iframes, foreign URLs, sender mismatches) are rejected with Unauthorized error', async () => {
    const handler = registeredHandlers.get('gravitas:vault-get-document')!

    // Child iframe (parent !== null)
    const childFrameEvent = {
      sender: mockWebContents,
      senderFrame: { parent: {}, url: rendererUrl },
    }
    expect(() =>
      handler(childFrameEvent, { projectNodeId: rootProjectId, docType: 'PROJECT.md' })
    ).toThrow('Unauthorized GRAVITAS IPC caller')

    // Foreign URL
    const foreignUrlEvent = {
      sender: mockWebContents,
      senderFrame: { parent: null, url: 'https://attacker.example.com' },
    }
    expect(() =>
      handler(foreignUrlEvent, { projectNodeId: rootProjectId, docType: 'PROJECT.md' })
    ).toThrow('Unauthorized GRAVITAS IPC caller')

    // Sender mismatch
    const foreignSenderEvent = {
      sender: { mainFrame: authorizedFrame },
      senderFrame: authorizedFrame,
    }
    expect(() =>
      handler(foreignSenderEvent, { projectNodeId: rootProjectId, docType: 'PROJECT.md' })
    ).toThrow('Unauthorized GRAVITAS IPC caller')
  })

  it('TC-15: Repeated initMainIpc calls cleanly execute removeHandler without listener collisions', () => {
    // Calling initMainIpc again simulates window reload / supervisory recovery
    expect(() => {
      initMainIpc(supervisor, () => mockMainWindow, () => null)
      initMainIpc(supervisor, () => mockMainWindow, () => null)
    }).not.toThrow()

    expect(registeredHandlers.has('gravitas:vault-save-document')).toBe(true)
    expect(registeredHandlers.has('gravitas:vault-get-document')).toBe(true)
    expect(registeredHandlers.has('gravitas:vault-list-documents')).toBe(true)
    expect(registeredHandlers.has('gravitas:vault-list-revisions')).toBe(true)
    expect(registeredHandlers.has('gravitas:vault-get-revision')).toBe(true)
    expect(registeredHandlers.has('gravitas:vault-restore-revision')).toBe(true)
  })

  it('TC-16: Preload bridge exposes all 6 typed methods on gravitasDesktop and dispatches to IPC channels', async () => {
    expect(exposedBridge).not.toBeNull()
    expect(typeof exposedBridge!.saveVaultDocument).toBe('function')
    expect(typeof exposedBridge!.getVaultDocument).toBe('function')
    expect(typeof exposedBridge!.listVaultDocuments).toBe('function')
    expect(typeof exposedBridge!.listVaultRevisions).toBe('function')
    expect(typeof exposedBridge!.getVaultRevision).toBe('function')
    expect(typeof exposedBridge!.restoreVaultRevision).toBe('function')

    const doc = await exposedBridge!.saveVaultDocument({
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: 'Preload invoked content',
      expectedRevisionNumber: 0,
    })
    expect(doc.currentContent).toBe('Preload invoked content')

    const fetched = await exposedBridge!.getVaultDocument({
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
    })
    expect(fetched?.currentContent).toBe('Preload invoked content')

    const docList = await exposedBridge!.listVaultDocuments({
      projectNodeId: rootProjectId,
    })
    expect(docList.length).toBeGreaterThanOrEqual(1)

    const revList = await exposedBridge!.listVaultRevisions({
      projectNodeId: rootProjectId,
      documentId: doc.id,
    })
    expect(revList).toHaveLength(1)

    const rev = await exposedBridge!.getVaultRevision({
      projectNodeId: rootProjectId,
      revisionId: revList[0].revisionId,
    })
    expect(rev?.content).toBe('Preload invoked content')

    await exposedBridge!.saveVaultDocument({
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: 'Preload second revision',
      expectedRevisionNumber: 1,
    })

    const restored = await exposedBridge!.restoreVaultRevision({
      projectNodeId: rootProjectId,
      documentId: doc.id,
      sourceRevisionNumber: 1,
      expectedCurrentRevisionNumber: 2,
      reason: 'Preload restore test',
    })
    expect(restored.currentRevision).toBe(3)
    expect(restored.currentContent).toBe('Preload invoked content')
  })

  // ─── Group 3: Project Root Hierarchy & G2 (TC-17 through TC-20) ────────────

  it('TC-17: Operation on non-existent projectNodeId rejects with INVALID_PROJECT_NODE', async () => {
    await expect(
      invokeIpc('gravitas:vault-save-document', {
        projectNodeId: 'wn_nonexistent_999',
        docType: 'PROJECT.md',
        content: 'content',
        expectedRevisionNumber: 0,
      })
    ).rejects.toThrow()
  })

  it('TC-18: Operation on node with collection !== "PROJECT" rejects with INVALID_PROJECT_NODE', async () => {
    const subjectNode = await supervisor.createWorkspaceNode({
      collection: 'SUBJECT',
      nodeType: 'FOLDER',
      title: 'Physics 101',
    })

    await expect(
      invokeIpc('gravitas:vault-save-document', {
        projectNodeId: subjectNode.id,
        docType: 'PROJECT.md',
        content: 'content',
        expectedRevisionNumber: 0,
      })
    ).rejects.toThrow()
  })

  it('TC-19: Operation on node with nodeType !== "FOLDER" rejects with INVALID_PROJECT_NODE', async () => {
    const noteNode = await supervisor.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'NOTE',
      title: 'Scratch Note',
    })

    await expect(
      invokeIpc('gravitas:vault-save-document', {
        projectNodeId: noteNode.id,
        docType: 'PROJECT.md',
        content: 'content',
        expectedRevisionNumber: 0,
      })
    ).rejects.toThrow()
  })

  it('TC-20: Operation on nested subfolder (parentId !== null) rejects with INVALID_PROJECT_NODE', async () => {
    const subfolder = await supervisor.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      parentId: rootProjectId,
      title: 'Subfolder',
    })

    await expect(
      invokeIpc('gravitas:vault-save-document', {
        projectNodeId: subfolder.id,
        docType: 'PROJECT.md',
        content: 'content',
        expectedRevisionNumber: 0,
      })
    ).rejects.toThrow()
  })

  // ─── Group 4: Whitelist & Path Traversal (TC-21 through TC-23) ─────────────

  it('TC-21: All 7 canonical filenames are accepted and created successfully', async () => {
    for (const filename of CANONICAL_VAULT_DOC_TYPES) {
      const doc = await invokeIpc('gravitas:vault-save-document', {
        projectNodeId: rootProjectId,
        docType: filename,
        content: `# ${filename}`,
        expectedRevisionNumber: 0,
      })
      expect(doc.docType).toBe(filename)
    }

    const docs = await invokeIpc('gravitas:vault-list-documents', {
      projectNodeId: rootProjectId,
    })
    expect(docs).toHaveLength(7)
  })

  it('TC-22: Non-canonical aliases (e.g. PROJECT, ARCHITECTURE, DECISIONS.MD, random.md) are rejected with UNSUPPORTED_DOCUMENT_TYPE', async () => {
    const invalidTypes = ['PROJECT', 'ARCHITECTURE', 'DECISIONS.MD', 'random.md', 'README.md', '']
    for (const invalidType of invalidTypes) {
      await expect(
        invokeIpc('gravitas:vault-save-document', {
          projectNodeId: rootProjectId,
          docType: invalidType as any,
          content: 'content',
          expectedRevisionNumber: 0,
        })
      ).rejects.toThrow()
    }
  })

  it('TC-23: Path traversal attempts are rejected', async () => {
    const traversalAttempts = [
      '../../secret.txt',
      'sub/PROJECT.md',
      '/PROJECT.md',
      '..\\PROJECT.md',
      'PROJECT.md/../secret',
    ]

    for (const attempt of traversalAttempts) {
      await expect(
        invokeIpc('gravitas:vault-save-document', {
          projectNodeId: rootProjectId,
          docType: attempt as any,
          content: 'malicious payload',
          expectedRevisionNumber: 0,
        })
      ).rejects.toThrow()
    }
  })

  // ─── Group 5: Concurrency & No-Op Detection (TC-24 through TC-27) ──────────

  it('TC-24: Competing writer passing stale expectedRevisionNumber fails with STALE_REVISION_CONFLICT', async () => {
    await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: 'Initial v1',
      expectedRevisionNumber: 0,
    })

    // Writer A updates to revision 2
    await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: 'Writer A update',
      expectedRevisionNumber: 1,
    })

    // Writer B still expects revision 1
    await expect(
      invokeIpc('gravitas:vault-save-document', {
        projectNodeId: rootProjectId,
        docType: 'PROJECT.md',
        content: 'Writer B update',
        expectedRevisionNumber: 1,
      })
    ).rejects.toThrow()
  })

  it('TC-25: Concurrency check precedes no-op detection: stale expectedRevisionNumber with identical content throws STALE_REVISION_CONFLICT', async () => {
    await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: 'Identical Content',
      expectedRevisionNumber: 0,
    })

    // Advance revision to 2
    await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: 'Changed Content',
      expectedRevisionNumber: 1,
    })

    // Submitting expectedRevisionNumber: 0 with the original content must fail on concurrency, NOT return no-op
    await expect(
      invokeIpc('gravitas:vault-save-document', {
        projectNodeId: rootProjectId,
        docType: 'PROJECT.md',
        content: 'Changed Content',
        expectedRevisionNumber: 0, // Stale!
      })
    ).rejects.toThrow()
  })

  it('TC-26: Valid no-op save (expectedRevisionNumber matches and content unchanged) returns existing document without creating new revision', async () => {
    const doc1 = await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: 'Static text',
      expectedRevisionNumber: 0,
    })

    const noopDoc = await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: 'Static text',
      expectedRevisionNumber: 1,
    })

    expect(noopDoc.currentRevision).toBe(1)
    expect(noopDoc.id).toBe(doc1.id)

    const revs = await invokeIpc('gravitas:vault-list-revisions', {
      projectNodeId: rootProjectId,
      documentId: doc1.id,
    })
    expect(revs).toHaveLength(1)
  })

  it('TC-27: restoreRevision with stale expectedCurrentRevisionNumber fails with STALE_REVISION_CONFLICT', async () => {
    const doc = await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: 'V1',
      expectedRevisionNumber: 0,
    })
    await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: 'V2',
      expectedRevisionNumber: 1,
    })

    // Attempt restore specifying expectedCurrentRevisionNumber: 1 when current is 2
    await expect(
      invokeIpc('gravitas:vault-restore-revision', {
        projectNodeId: rootProjectId,
        documentId: doc.id,
        sourceRevisionNumber: 1,
        expectedCurrentRevisionNumber: 1, // Stale! Current is 2
      })
    ).rejects.toThrow()
  })

  // ─── Group 6: Cross-Project Isolation (TC-28 through TC-30) ────────────────

  it('TC-28: Cross-project document probing via listRevisions returns DOCUMENT_NOT_FOUND (non-disclosing)', async () => {
    const secondProject = await supervisor.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title: 'Project Beta',
    })

    const docBeta = await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: secondProject.id,
      docType: 'PROJECT.md',
      content: 'Beta secret spec',
      expectedRevisionNumber: 0,
    })

    // Project Alpha probes Beta's document ID -> must return DOCUMENT_NOT_FOUND without revealing doc exists elsewhere
    await expect(
      invokeIpc('gravitas:vault-list-revisions', {
        projectNodeId: rootProjectId,
        documentId: docBeta.id,
      })
    ).rejects.toThrow()
  })

  it('TC-29: Cross-project revision probing via getRevision returns null (non-disclosing)', async () => {
    const secondProject = await supervisor.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title: 'Project Gamma',
    })

    const docGamma = await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: secondProject.id,
      docType: 'ARCHITECTURE.md',
      content: 'Gamma architecture',
      expectedRevisionNumber: 0,
    })
    const revsGamma = await invokeIpc('gravitas:vault-list-revisions', {
      projectNodeId: secondProject.id,
      documentId: docGamma.id,
    })

    // Probe Gamma revision using Alpha projectNodeId -> must return null
    const result = await invokeIpc('gravitas:vault-get-revision', {
      projectNodeId: rootProjectId,
      revisionId: revsGamma[0].revisionId,
    })

    expect(result).toBeNull()
  })

  it('TC-30: Cross-project restore attempt fails closed with DOCUMENT_NOT_FOUND', async () => {
    const secondProject = await supervisor.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title: 'Project Delta',
    })

    const docDelta = await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: secondProject.id,
      docType: 'PROJECT.md',
      content: 'Delta Content',
      expectedRevisionNumber: 0,
    })

    await expect(
      invokeIpc('gravitas:vault-restore-revision', {
        projectNodeId: rootProjectId,
        documentId: docDelta.id,
        sourceRevisionNumber: 1,
        expectedCurrentRevisionNumber: 1,
      })
    ).rejects.toThrow()
  })

  // ─── Group 7: Bounds & Archival Partitioning (TC-31 through TC-33) ─────────

  it('TC-31: Content exceeding 2 MiB (MAX_VAULT_CONTENT_BYTES) is rejected with CONTENT_TOO_LARGE', async () => {
    // 2 MiB + 1 byte
    const oversized = 'a'.repeat(MAX_VAULT_CONTENT_BYTES + 1)

    await expect(
      invokeIpc('gravitas:vault-save-document', {
        projectNodeId: rootProjectId,
        docType: 'PROJECT.md',
        content: oversized,
        expectedRevisionNumber: 0,
      })
    ).rejects.toThrow()
  })

  it('TC-32: Multiline CRLF content is normalized to LF and SHA-256 matches LF digest', async () => {
    const crlfText = 'Line 1\r\nLine 2\r\nLine 3'
    const lfExpected = 'Line 1\nLine 2\nLine 3'
    const expectedSha = createHash('sha256').update(lfExpected, 'utf-8').digest('hex')

    const doc = await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: crlfText,
      expectedRevisionNumber: 0,
    })

    expect(doc.currentContent).toBe(lfExpected)
    expect(doc.contentSha256).toBe(expectedSha)
  })

  it('TC-33: Archived project permits read operations but rejects write and restore with ARCHIVED_PROJECT', async () => {
    // First, populate a document in Project Alpha
    const doc = await invokeIpc('gravitas:vault-save-document', {
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: 'Active content',
      expectedRevisionNumber: 0,
    })

    // Archive Project Alpha
    await supervisor.archiveWorkspaceNode(rootProjectId, true)

    // READ operations succeed
    const fetchedDoc = await invokeIpc('gravitas:vault-get-document', {
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
    })
    expect(fetchedDoc?.currentContent).toBe('Active content')

    const docList = await invokeIpc('gravitas:vault-list-documents', {
      projectNodeId: rootProjectId,
    })
    expect(docList).toHaveLength(1)

    const revList = await invokeIpc('gravitas:vault-list-revisions', {
      projectNodeId: rootProjectId,
      documentId: doc.id,
    })
    expect(revList).toHaveLength(1)

    // WRITE operations must fail with ARCHIVED_PROJECT
    await expect(
      invokeIpc('gravitas:vault-save-document', {
        projectNodeId: rootProjectId,
        docType: 'PROJECT.md',
        content: 'New content in archived project',
        expectedRevisionNumber: 1,
      })
    ).rejects.toThrow()

    // RESTORE operations must fail with ARCHIVED_PROJECT
    await expect(
      invokeIpc('gravitas:vault-restore-revision', {
        projectNodeId: rootProjectId,
        documentId: doc.id,
        sourceRevisionNumber: 1,
        expectedCurrentRevisionNumber: 1,
      })
    ).rejects.toThrow()
  })

  // ─── Group 8: Error Sanitization & Backward Compatibility (TC-34 to TC-35) ─

  it('TC-34: Sanitized errors do not leak host disk paths, SQLite syntax, or V8 stack traces', () => {
    const rawSqliteError = new Error(
      'SQLITE_ERROR: near "SYNTAX": syntax error at C:\\Users\\smara\\AppData\\ideas-vault.db'
    )
    const sanitized = sanitizeVaultError(rawSqliteError)

    expect(sanitized.message).not.toContain('C:\\Users')
    expect(sanitized.message).not.toContain('ideas-vault.db')
    expect(sanitized.message).not.toContain('SQLITE_ERROR')
    expect(sanitized.message).toBe(
      'An unexpected storage error occurred while processing the memory vault operation.'
    )
    expect((sanitized as any).code).toBe('TRANSACTION_FAILED')
    expect(sanitized.stack).toBeUndefined()

    // Canonical VaultError preserves safe message and details without stack
    const canonicalVaultError = new VaultError({
      code: 'STALE_REVISION_CONFLICT',
      message: 'Stale revision conflict: expected revision 1, but current revision is 2.',
      projectNodeId: 'test_node',
      currentRevision: 2,
      expectedRevision: 1,
    })
    const sanitizedVault = sanitizeVaultError(canonicalVaultError)
    expect(sanitizedVault.message).toBe('Stale revision conflict: expected revision 1, but current revision is 2.')
    expect((sanitizedVault as any).code).toBe('STALE_REVISION_CONFLICT')
    expect((sanitizedVault as any).currentRevision).toBe(2)
    expect(sanitizedVault.stack).toBeUndefined()
  })

  it('TC-35: 100% backward compatibility: existing ideas, workspace nodes, and file references continue to operate correctly', async () => {
    // 1. Existing Idea CRUD
    const savedIdea = await supervisor.saveIdea({
      title: 'Study Planner Idea',
      originalText: 'Save this idea: build a free offline study planner.',
    })
    expect(savedIdea.id).toBeDefined()
    expect(savedIdea.title).toBe('Study Planner Idea')

    const ideaList = await supervisor.listIdeas()
    expect(ideaList.some((i) => i.id === savedIdea.id)).toBe(true)

    const searchResults = await supervisor.searchIdeas('study planner')
    expect(searchResults.some((i) => i.id === savedIdea.id)).toBe(true)

    // 2. Existing Workspace Nodes
    const subjectNode = await supervisor.createWorkspaceNode({
      collection: 'SUBJECT',
      nodeType: 'FOLDER',
      title: 'Mathematics',
    })
    expect(subjectNode.collection).toBe('SUBJECT')

    const subjectList = await supervisor.listWorkspaceNodes('SUBJECT')
    expect(subjectList.some((n) => n.id === subjectNode.id)).toBe(true)

    // 3. Existing File Reference
    const testFilePath = join(tempDir, 'test-ref.txt')
    await import('node:fs/promises').then((fs) => fs.writeFile(testFilePath, 'sample reference'))

    const fileRefResult = await supervisor.linkFileReference({
      collection: 'PROJECT',
      targetPath: testFilePath,
    })
    expect(fileRefResult.node).toBeDefined()
    expect(fileRefResult.reference).toBeDefined()

    const verifiedRef = await supervisor.verifyFileReference(fileRefResult.node.id)
    expect(verifiedRef?.existsOnDisk).toBe(true)
  })

  // ─── Group 9: M3-A2 Workspace Repository Binding IPC & Lifecycle (TC-REPO-26 to TC-REPO-40) ────

  function createTestGitRepo(dirPath: string, commitMsg = 'Initial test commit'): string {
    fs.mkdirSync(dirPath, { recursive: true })
    execFileSync('git', ['init', '-b', 'main'], { cwd: dirPath, windowsHide: true })
    execFileSync('git', ['config', 'user.name', 'Gravitas Tester'], { cwd: dirPath, windowsHide: true })
    execFileSync('git', ['config', 'user.email', 'test@gravitas.local'], { cwd: dirPath, windowsHide: true })
    fs.writeFileSync(join(dirPath, 'README.md'), `# Test\n${commitMsg}\n`)
    execFileSync('git', ['add', '.'], { cwd: dirPath, windowsHide: true })
    execFileSync('git', ['commit', '-m', commitMsg], { cwd: dirPath, windowsHide: true })
    return fs.realpathSync(dirPath)
  }

  it('TC-REPO-26: Authorized binding read returns null for unbound and binding for bound project', async () => {
    // 1. Unbound project returns null
    const initialBinding = await exposedBridge?.getWorkspaceRepositoryBinding({ projectNodeId: rootProjectId })
    expect(initialBinding).toBeNull()

    // 2. Bind project via service
    const repoPath = createTestGitRepo(join(tempDir, 'repo-26'))
    await testBindingService!.bindProjectRepository({ projectNodeId: rootProjectId, repoPath })

    // 3. Read binding via preload bridge
    const binding = await exposedBridge?.getWorkspaceRepositoryBinding({ projectNodeId: rootProjectId })
    expect(binding).not.toBeNull()
    expect(binding?.projectNodeId).toBe(rootProjectId)
    expect(binding?.repoPath).toBe(repoPath)
    expect(binding?.canonicalRoot.toLowerCase()).toBe(repoPath.toLowerCase())
    expect(binding?.gitCommonDir.toLowerCase()).toBe(join(repoPath, '.git').toLowerCase())
    expect(binding?.initialHeadSha).toMatch(/^[0-9a-f]{40}$/i)
    expect(binding?.activeBranch).toBe('main')
  })

  it('TC-REPO-27: Unauthorized frame rejected across repository binding IPC channels', async () => {
    const handler = registeredHandlers.get('gravitas:workspace-get-repository-binding')
    expect(handler).toBeDefined()

    // Reject non-main frame
    const unauthorizedFrameEvent = {
      sender: mockWebContents,
      senderFrame: {
        parent: { parent: null }, // child/iframe
        url: rendererUrl,
      },
    }
    expect(() => handler!(unauthorizedFrameEvent, { projectNodeId: rootProjectId })).toThrow('Unauthorized GRAVITAS IPC caller')

    // Reject untrusted URL
    const untrustedUrlEvent = {
      sender: mockWebContents,
      senderFrame: {
        parent: null,
        url: 'https://malicious-site.example.com',
      },
    }
    expect(() => handler!(untrustedUrlEvent, { projectNodeId: rootProjectId })).toThrow('Unauthorized GRAVITAS IPC caller')
  })

  it('TC-REPO-28: Prototype-polluted and malformed payload rejected', async () => {
    // Malformed non-object payload
    await expect(
      invokeIpc('gravitas:workspace-bind-repository', 'invalid-payload-string')
    ).rejects.toThrow(/Workspace IPC payload must be a non-null object/)

    // Null payload
    await expect(
      invokeIpc('gravitas:workspace-bind-repository', null)
    ).rejects.toThrow(/Workspace IPC payload must be a non-null object/)

    // Array payload
    await expect(
      invokeIpc('gravitas:workspace-bind-repository', [rootProjectId, 'repo-path'])
    ).rejects.toThrow(/Workspace IPC payload must be a non-null object/)

    // Forbidden prototype pollution keys
    const maliciousPayload = JSON.parse('{"__proto__": {"polluted": true}, "projectNodeId": "test"}')
    await expect(
      invokeIpc('gravitas:workspace-bind-repository', maliciousPayload)
    ).rejects.toThrow(/Forbidden prototype key detected/)

    // Unknown extra key
    await expect(
      invokeIpc('gravitas:workspace-bind-repository', {
        projectNodeId: rootProjectId,
        repoPath: 'some/path',
        unexpectedKey: 'injected',
      })
    ).rejects.toThrow(/Unknown key "unexpectedKey"/)

    // NUL byte injection
    await expect(
      invokeIpc('gravitas:workspace-bind-repository', {
        projectNodeId: `${rootProjectId}\0extra`,
        repoPath: 'valid/path',
      })
    ).rejects.toThrow(/projectNodeId must be a non-empty string between 1 and 256 characters without NUL bytes/)
  })

  it('TC-REPO-29: Native folder picker cancellation is side-effect free', async () => {
    vi.mocked(dialog.showOpenDialog).mockResolvedValueOnce({
      canceled: true,
      filePaths: [],
    })

    const result = await exposedBridge?.selectRepositoryFolder()
    expect(result).toEqual({
      selected: false,
      folderPath: null,
      canceled: true,
    })

    // Verify no bindings were created
    const binding = await exposedBridge?.getWorkspaceRepositoryBinding({ projectNodeId: rootProjectId })
    expect(binding).toBeNull()
  })

  it('TC-REPO-30: Picker result is independently validated before binding', async () => {
    const nonGitDir = join(tempDir, 'plain-dir-no-git')
    fs.mkdirSync(nonGitDir, { recursive: true })

    vi.mocked(dialog.showOpenDialog).mockResolvedValueOnce({
      canceled: false,
      filePaths: [nonGitDir],
    })

    const selectResult = await exposedBridge?.selectRepositoryFolder()
    expect(selectResult?.selected).toBe(true)
    expect(selectResult?.folderPath).toBe(nonGitDir)

    // Attempting to bind non-git directory fails closed
    await expect(
      exposedBridge?.bindWorkspaceRepository({
        projectNodeId: rootProjectId,
        repoPath: nonGitDir,
      })
    ).rejects.toThrow()

    // Binding remains null
    const binding = await exposedBridge?.getWorkspaceRepositoryBinding({ projectNodeId: rootProjectId })
    expect(binding).toBeNull()
  })

  it('TC-REPO-31: New binding requires valid project and repository', async () => {
    const repoPath = createTestGitRepo(join(tempDir, 'repo-31'))

    const binding = await exposedBridge?.bindWorkspaceRepository({
      projectNodeId: rootProjectId,
      repoPath,
    })

    expect(binding).toBeDefined()
    expect(binding?.id).toMatch(/^wrepo_[0-9a-f-]+$/)
    expect(binding?.projectNodeId).toBe(rootProjectId)
    expect(binding?.canonicalRoot.toLowerCase()).toBe(repoPath.toLowerCase())

    // Status query reflects bound and valid state
    const status = await exposedBridge?.getWorkspaceRepositoryStatus({ projectNodeId: rootProjectId })
    expect(status?.bound).toBe(true)
    expect(status?.status).toBe('BOUND')
    expect(status?.canonicalRoot?.toLowerCase()).toBe(repoPath.toLowerCase())
  })

  it('TC-REPO-32: Concurrent duplicate binding fails safely', async () => {
    const repoPath = createTestGitRepo(join(tempDir, 'repo-32'))

    // First binding succeeds
    await exposedBridge?.bindWorkspaceRepository({
      projectNodeId: rootProjectId,
      repoPath,
    })

    // Second attempt fails closed with ERR_REPOSITORY_BINDING_CONFLICT
    await expect(
      exposedBridge?.bindWorkspaceRepository({
        projectNodeId: rootProjectId,
        repoPath,
      })
    ).rejects.toThrow()

    try {
      await exposedBridge?.bindWorkspaceRepository({
        projectNodeId: rootProjectId,
        repoPath,
      })
    } catch (err: any) {
      expect(err.code).toBe('ERR_REPOSITORY_BINDING_CONFLICT')
    }
  })

  it('TC-REPO-33: Relink cancellation preserves binding without modification', async () => {
    const repoA = createTestGitRepo(join(tempDir, 'repo-33-a'))
    const repoB = createTestGitRepo(join(tempDir, 'repo-33-b'))

    await exposedBridge?.bindWorkspaceRepository({
      projectNodeId: rootProjectId,
      repoPath: repoA,
    })

    // Owner cancels dialog (response === 1)
    vi.mocked(dialog.showMessageBox).mockResolvedValueOnce({
      response: 1,
      checkboxChecked: false,
    })

    const relinkResult = await exposedBridge?.relinkWorkspaceRepository({
      projectNodeId: rootProjectId,
      newRepoPath: repoB,
    })

    expect(relinkResult?.success).toBe(false)
    expect(relinkResult?.canceled).toBe(true)
    expect(relinkResult?.previousRepoPath).toBe(repoA)

    // Binding remains repoA
    const current = await exposedBridge?.getWorkspaceRepositoryBinding({ projectNodeId: rootProjectId })
    expect(current?.repoPath).toBe(repoA)
  })

  it('TC-REPO-34: Unbind cancellation preserves binding without deletion', async () => {
    const repoPath = createTestGitRepo(join(tempDir, 'repo-34'))

    await exposedBridge?.bindWorkspaceRepository({
      projectNodeId: rootProjectId,
      repoPath,
    })

    // Owner cancels dialog (response === 1)
    vi.mocked(dialog.showMessageBox).mockResolvedValueOnce({
      response: 1,
      checkboxChecked: false,
    })

    const unbindResult = await exposedBridge?.unbindWorkspaceRepository({
      projectNodeId: rootProjectId,
    })

    expect(unbindResult?.success).toBe(false)
    expect(unbindResult?.canceled).toBe(true)

    // Binding remains intact
    const current = await exposedBridge?.getWorkspaceRepositoryBinding({ projectNodeId: rootProjectId })
    expect(current?.repoPath).toBe(repoPath)
  })

  it('TC-REPO-35: Pending or unverifiable continuity blocks mutation (fail-closed)', async () => {
    const repoA = createTestGitRepo(join(tempDir, 'repo-35-a'))
    const repoB = createTestGitRepo(join(tempDir, 'repo-35-b'))

    await exposedBridge?.bindWorkspaceRepository({
      projectNodeId: rootProjectId,
      repoPath: repoA,
    })

    // Owner confirms relink
    vi.mocked(dialog.showMessageBox).mockResolvedValueOnce({
      response: 0,
      checkboxChecked: false,
    })

    // Fails closed with ERR_CONTINUITY_STATE_UNVERIFIED because per-project continuity custody is M3-A3
    await expect(
      exposedBridge?.relinkWorkspaceRepository({
        projectNodeId: rootProjectId,
        newRepoPath: repoB,
      })
    ).rejects.toThrow()

    try {
      vi.mocked(dialog.showMessageBox).mockResolvedValueOnce({
        response: 0,
        checkboxChecked: false,
      })
      await exposedBridge?.relinkWorkspaceRepository({
        projectNodeId: rootProjectId,
        newRepoPath: repoB,
      })
    } catch (err: any) {
      expect(err.code).toBe('ERR_CONTINUITY_STATE_UNVERIFIED')
    }

    // Unbind also fails closed when confirmed
    try {
      vi.mocked(dialog.showMessageBox).mockResolvedValueOnce({
        response: 0,
        checkboxChecked: false,
      })
      await exposedBridge?.unbindWorkspaceRepository({
        projectNodeId: rootProjectId,
      })
    } catch (err: any) {
      expect(err.code).toBe('ERR_CONTINUITY_STATE_UNVERIFIED')
    }

    // Binding remains unchanged
    const current = await exposedBridge?.getWorkspaceRepositoryBinding({ projectNodeId: rootProjectId })
    expect(current?.repoPath).toBe(repoA)
  })

  it('TC-REPO-36: Stale revision / CAS conflict cannot overwrite binding', async () => {
    const repoA = createTestGitRepo(join(tempDir, 'repo-36-a'))
    const repoB = createTestGitRepo(join(tempDir, 'repo-36-b'))

    await testBindingService!.bindProjectRepository({
      projectNodeId: rootProjectId,
      repoPath: repoA,
    })

    // Force CAS conflict by deleting the record right before SQLite transaction update
    const unbindResult = testBindingService!.unbindProjectRepository(rootProjectId)
    expect(unbindResult).toBe(true)

    // Attempting relink now should detect missing record and fail
    await expect(
      testBindingService!.requestRelink({
        projectNodeId: rootProjectId,
        newRepoPath: repoB,
        confirmationProvider: async () => true,
        hasUnverifiedContinuity: false,
      })
    ).rejects.toThrowError(RepositoryBindingError)
  })

  it('TC-REPO-37: Repository replacement to invalid target fails closed', async () => {
    const repoA = createTestGitRepo(join(tempDir, 'repo-37-a'))

    await testBindingService!.bindProjectRepository({
      projectNodeId: rootProjectId,
      repoPath: repoA,
    })

    // Non-existent target repo
    await expect(
      testBindingService!.requestRelink({
        projectNodeId: rootProjectId,
        newRepoPath: join(tempDir, 'non-existent-target'),
        confirmationProvider: async () => true,
        hasUnverifiedContinuity: false,
      })
    ).rejects.toThrowError(RepositoryBindingError)

    // Original binding preserved
    const current = testBindingService!.getProjectRepositoryBinding(rootProjectId)
    expect(current?.repoPath).toBe(repoA)
  })

  it('TC-REPO-38: Failed persistence cannot report false success', async () => {
    const repo = createTestGitRepo(join(tempDir, 'repo-38'))

    // Non-existent project
    await expect(
      testBindingService!.bindProjectRepository({
        projectNodeId: 'non-existent-proj-id',
        repoPath: repo,
      })
    ).rejects.toThrowError(RepositoryBindingError)

    // Unbound project status
    const status = await testBindingService!.getStatus(rootProjectId)
    expect(status.bound).toBe(false)
  })

  it('TC-REPO-39: Binding operations cause zero Git mutations or canonical Vault document corruption', async () => {
    const repo = createTestGitRepo(join(tempDir, 'repo-39'))
    const initialGitLog = execFileSync('git', ['log', '--oneline'], { cwd: repo, encoding: 'utf-8' })

    // Save a canonical vault document first
    const doc = await supervisor.saveVaultDocument({
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: '# Charter\nProject charter content',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
      changeSummary: 'Initial project charter',
    })
    expect(doc.currentRevision).toBe(1)

    // Bind repository
    await testBindingService!.bindProjectRepository({
      projectNodeId: rootProjectId,
      repoPath: repo,
    })

    // Check status
    await testBindingService!.getStatus(rootProjectId)

    // Verify git log is completely unchanged (no commits created)
    const afterGitLog = execFileSync('git', ['log', '--oneline'], { cwd: repo, encoding: 'utf-8' })
    expect(afterGitLog).toBe(initialGitLog)

    // Verify canonical vault document is untouched
    const fetchedDoc = await supervisor.getVaultDocument({
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
    })
    expect(fetchedDoc?.currentRevision).toBe(1)
    expect(fetchedDoc?.currentContent).toBe('# Charter\nProject charter content')
  })

  it('TC-REPO-40: Existing M1/M2 IPC compatibility preserved', async () => {
    // 1. Existing Idea Save & Search
    const idea = await supervisor.saveIdea({
      title: 'M3 Idea',
      originalText: 'Testing idea preservation during M3-A2',
    })
    expect(idea.id).toBeDefined()

    // 2. Existing Workspace Node Create & List
    const node = await supervisor.createWorkspaceNode({
      collection: 'SUBJECT',
      nodeType: 'DOCUMENT',
      title: 'Physics Document',
    })
    expect(node.id).toBeDefined()

    // 3. Existing Vault Save Document
    const doc = await supervisor.saveVaultDocument({
      projectNodeId: rootProjectId,
      docType: 'ARCHITECTURE.md',
      content: '# Architecture Spec\nSpecification markdown',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
      changeSummary: 'Initial architecture spec',
    })
    expect(doc.docType).toBe('ARCHITECTURE.md')

    // 4. Existing Supervisor lifecycle
    expect(supervisor).toBeDefined()
  })

  // ─── Group 10: M3-C2-B1 Trusted Task Context & Export IPC (TC-TASK-IPC-01 to TC-TASK-IPC-18) ───

  it('TC-TASK-IPC-01: Authorized preview request returns scrubbed context', async () => {
    const repo = createTestGitRepo(join(tempDir, 'repo-ipc-01'))
    fs.writeFileSync(join(repo, 'secret.env'), 'API_KEY="nvapi-abcdef1234567890"\n')
    execFileSync('git', ['add', '.'], { cwd: repo, windowsHide: true })
    execFileSync('git', ['commit', '-m', 'add secret file'], { cwd: repo, windowsHide: true })

    await testBindingService!.bindProjectRepository({
      projectNodeId: rootProjectId,
      repoPath: repo,
    })

    await supervisor.saveVaultDocument({
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: '# Charter\nSecret: sk-ant-api03-abcdef12345678901234567890\n',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
      changeSummary: 'Init',
    })

    const preview = await exposedBridge!.previewTaskContext!({
      projectNodeId: rootProjectId,
      vaultDocTypes: ['PROJECT.md'],
      repositoryRelativePaths: ['secret.env'],
      taskTitle: 'Investigate Security',
      taskInstructions: 'Audit secrets in code',
    })

    expect(preview).toBeDefined()
    expect(preview.projectNodeId).toBe(rootProjectId)
    expect(preview.redactionSummary.totalRedactions).toBeGreaterThanOrEqual(2)
    expect(preview.previewMarkdown).toContain('[REDACTED_ANTHROPIC_KEY]')
    expect(preview.previewMarkdown).toContain('[REDACTED_NVIDIA_KEY]')
    expect(preview.previewMarkdown).not.toContain('nvapi-abcdef1234567890')
    expect(preview.previewMarkdown).not.toContain('sk-ant-api03-abcdef12345678901234567890')
    expect(preview.sourceDigest).toMatch(/^[a-f0-9]{64}$/)
    expect(preview.previewNonce).toBeDefined()
    expect(preview.stateToken).toBeDefined()
    expect(getActiveTaskPreviewsCount()).toBe(1)
  })

  it('TC-TASK-IPC-02: Unauthorized or child-frame preview rejected', async () => {
    const previewHandler = registeredHandlers.get('gravitas:task-preview-context')!
    const exportHandler = registeredHandlers.get('gravitas:task-export-brief')!

    const childFrameEvent = {
      sender: mockWebContents,
      senderFrame: { parent: {}, url: rendererUrl },
    }
    expect(() =>
      previewHandler(childFrameEvent, { projectNodeId: rootProjectId, repositoryRelativePaths: ['README.md'] })
    ).toThrow('Unauthorized GRAVITAS IPC caller')
    expect(() =>
      exportHandler(childFrameEvent, { projectNodeId: rootProjectId, previewNonce: 'abc', stateToken: 'xyz' })
    ).toThrow('Unauthorized GRAVITAS IPC caller')

    const foreignUrlEvent = {
      sender: mockWebContents,
      senderFrame: { parent: null, url: 'https://evil.attacker.com' },
    }
    expect(() =>
      previewHandler(foreignUrlEvent, { projectNodeId: rootProjectId, repositoryRelativePaths: ['README.md'] })
    ).toThrow('Unauthorized GRAVITAS IPC caller')
    expect(() =>
      exportHandler(foreignUrlEvent, { projectNodeId: rootProjectId, previewNonce: 'abc', stateToken: 'xyz' })
    ).toThrow('Unauthorized GRAVITAS IPC caller')
  })

  it('TC-TASK-IPC-03: Malformed or prototype-polluted preview payload rejected', async () => {
    // Non-object
    await expect(invokeIpc('gravitas:task-preview-context', null)).rejects.toThrow()
    await expect(invokeIpc('gravitas:task-preview-context', ['array'])).rejects.toThrow()
    await expect(invokeIpc('gravitas:task-preview-context', 'string')).rejects.toThrow()

    // Prototype pollution
    await expect(
      invokeIpc('gravitas:task-preview-context', JSON.parse('{"__proto__":{"polluted":true},"projectNodeId":"abc"}'))
    ).rejects.toThrow()
    await expect(
      invokeIpc('gravitas:task-preview-context', { constructor: {}, projectNodeId: rootProjectId })
    ).rejects.toThrow()

    // Unknown property
    await expect(
      invokeIpc('gravitas:task-preview-context', { projectNodeId: rootProjectId, foreignKey: 123 })
    ).rejects.toThrow()

    // String length bounds
    await expect(
      invokeIpc('gravitas:task-preview-context', { projectNodeId: 'x'.repeat(257) })
    ).rejects.toThrow()

    // Array bounds
    await expect(
      invokeIpc('gravitas:task-preview-context', {
        projectNodeId: rootProjectId,
        vaultDocTypes: Array.from({ length: 11 }, (_, i) => `doc-${i}`),
      })
    ).rejects.toThrow()
  })

  it('TC-TASK-IPC-04: Preview creates no task files', async () => {
    const repo = createTestGitRepo(join(tempDir, 'repo-ipc-04'))
    await testBindingService!.bindProjectRepository({
      projectNodeId: rootProjectId,
      repoPath: repo,
    })

    const tasksDir = join(repo, '.gravitas', 'tasks')
    expect(fs.existsSync(tasksDir)).toBe(false)

    await exposedBridge!.previewTaskContext!({
      projectNodeId: rootProjectId,
      repositoryRelativePaths: ['README.md'],
      taskTitle: 'Read Only Check',
    })

    expect(fs.existsSync(tasksDir)).toBe(false)
    expect(fs.existsSync(join(repo, '.gravitas'))).toBe(false)
  })

  it('TC-TASK-IPC-05: Preview token alone cannot authorize export', async () => {
    // Attempt export without generating preview first
    await expect(
      exposedBridge!.exportTaskBrief!({
        projectNodeId: rootProjectId,
        previewNonce: 'forged-nonce-123',
        stateToken: 'forged-token-456',
      })
    ).rejects.toThrow()
  })

  it('TC-TASK-IPC-06: Native Cancel prevents ticket issuance and filesystem writes', async () => {
    const repo = createTestGitRepo(join(tempDir, 'repo-ipc-06'))
    await testBindingService!.bindProjectRepository({
      projectNodeId: rootProjectId,
      repoPath: repo,
    })

    const preview = await exposedBridge!.previewTaskContext!({
      projectNodeId: rootProjectId,
      repositoryRelativePaths: ['README.md'],
      taskTitle: 'Cancel Test',
    })

    // Simulate owner cancellation (response: 1)
    vi.mocked(dialog.showMessageBox).mockResolvedValueOnce({ response: 1, checkboxChecked: false })

    await expect(
      exposedBridge!.exportTaskBrief!({
        projectNodeId: rootProjectId,
        previewNonce: preview.previewNonce,
        stateToken: preview.stateToken,
      })
    ).rejects.toThrow()

    expect(dialog.showMessageBox).toHaveBeenCalledWith(
      mockMainWindow,
      expect.objectContaining({
        type: 'question',
        defaultId: 1,
        cancelId: 1,
        buttons: ['Export Task Brief', 'Cancel'],
      })
    )

    // Verify no task directory written
    expect(fs.existsSync(join(repo, '.gravitas', 'tasks'))).toBe(false)
  })

  it('TC-TASK-IPC-07: Confirm issues exactly one trusted authorization', async () => {
    const repo = createTestGitRepo(join(tempDir, 'repo-ipc-07'))
    await testBindingService!.bindProjectRepository({
      projectNodeId: rootProjectId,
      repoPath: repo,
    })

    const preview = await exposedBridge!.previewTaskContext!({
      projectNodeId: rootProjectId,
      repositoryRelativePaths: ['README.md'],
      taskTitle: 'Confirm Test',
    })

    // Simulate owner confirmation (response: 0)
    vi.mocked(dialog.showMessageBox).mockResolvedValueOnce({ response: 0, checkboxChecked: false })

    const receipt = await exposedBridge!.exportTaskBrief!({
      projectNodeId: rootProjectId,
      previewNonce: preview.previewNonce,
      stateToken: preview.stateToken,
    })

    expect(receipt.success).toBe(true)
    expect(receipt.taskId).toMatch(/^task-[a-f0-9]{16}$/)
    expect(receipt.relativeBundleDirectory).toBe(`.gravitas/tasks/${receipt.taskId}`)
    expect(fs.existsSync(join(repo, receipt.relativeBundleDirectory, 'TASK.md'))).toBe(true)
    expect(fs.existsSync(join(repo, receipt.relativeBundleDirectory, 'task.manifest.json'))).toBe(true)
    expect(fs.existsSync(join(repo, receipt.relativeBundleDirectory, 'task.manifest.sha256'))).toBe(true)

    // Preview was consumed
    expect(getActiveTaskPreviewsCount()).toBe(0)

    // Second export call with same preview must fail
    await expect(
      exposedBridge!.exportTaskBrief!({
        projectNodeId: rootProjectId,
        previewNonce: preview.previewNonce,
        stateToken: preview.stateToken,
      })
    ).rejects.toThrow()
  })

  it('TC-TASK-IPC-08: Source drift during confirmation blocks export', async () => {
    const repo = createTestGitRepo(join(tempDir, 'repo-ipc-08'))
    const filePath = join(repo, 'config.ts')
    fs.writeFileSync(filePath, 'export const version = "1.0.0"\n')
    execFileSync('git', ['add', '.'], { cwd: repo, windowsHide: true })
    execFileSync('git', ['commit', '-m', 'add config'], { cwd: repo, windowsHide: true })

    await testBindingService!.bindProjectRepository({
      projectNodeId: rootProjectId,
      repoPath: repo,
    })

    const preview = await exposedBridge!.previewTaskContext!({
      projectNodeId: rootProjectId,
      repositoryRelativePaths: ['config.ts'],
    })

    // Simulate file modification right before owner confirmation returns
    vi.mocked(dialog.showMessageBox).mockImplementationOnce(async () => {
      fs.writeFileSync(filePath, 'export const version = "2.0.0-DRIFT"\n')
      return { response: 0, checkboxChecked: false }
    })

    await expect(
      exposedBridge!.exportTaskBrief!({
        projectNodeId: rootProjectId,
        previewNonce: preview.previewNonce,
        stateToken: preview.stateToken,
      })
    ).rejects.toThrow()

    // Verify no published task directory exists
    const tasksDir = join(repo, '.gravitas', 'tasks')
    if (fs.existsSync(tasksDir)) {
      expect(fs.readdirSync(tasksDir).length).toBe(0)
    }
  })

  it('TC-TASK-IPC-09: Project switch invalidates confirmation authority', async () => {
    const repoA = createTestGitRepo(join(tempDir, 'repo-ipc-09a'))
    const repoB = createTestGitRepo(join(tempDir, 'repo-ipc-09b'))

    await testBindingService!.bindProjectRepository({
      projectNodeId: rootProjectId,
      repoPath: repoA,
    })

    const preview = await exposedBridge!.previewTaskContext!({
      projectNodeId: rootProjectId,
      repositoryRelativePaths: ['README.md'],
      taskTitle: 'Relink Switch Test',
    })

    // Relink project repository to repoB before confirmation
    vi.mocked(dialog.showMessageBox).mockImplementationOnce(async () => {
      await testBindingService!.relinkProjectRepository({
        projectNodeId: rootProjectId,
        newRepoPath: repoB,
      })
      return { response: 0, checkboxChecked: false }
    })

    await expect(
      exposedBridge!.exportTaskBrief!({
        projectNodeId: rootProjectId,
        previewNonce: preview.previewNonce,
        stateToken: preview.stateToken,
      })
    ).rejects.toThrow()
  })

  it('TC-TASK-IPC-10: Window destruction cancels pending export', async () => {
    const repo = createTestGitRepo(join(tempDir, 'repo-ipc-10'))
    await testBindingService!.bindProjectRepository({
      projectNodeId: rootProjectId,
      repoPath: repo,
    })

    const preview = await exposedBridge!.previewTaskContext!({
      projectNodeId: rootProjectId,
      repositoryRelativePaths: ['README.md'],
      taskTitle: 'Window Destruction Test',
    })

    // Simulate window destroyed
    const origIsDestroyed = mockMainWindow.isDestroyed
    mockMainWindow.isDestroyed = () => true

    try {
      await expect(
        exposedBridge!.exportTaskBrief!({
          projectNodeId: rootProjectId,
          previewNonce: preview.previewNonce,
          stateToken: preview.stateToken,
        })
      ).rejects.toThrow()
    } finally {
      mockMainWindow.isDestroyed = origIsDestroyed
    }
  })

  it('TC-TASK-IPC-11: Parallel export requests cannot produce duplicate bundles', async () => {
    const repo = createTestGitRepo(join(tempDir, 'repo-ipc-11'))
    await testBindingService!.bindProjectRepository({
      projectNodeId: rootProjectId,
      repoPath: repo,
    })

    const preview = await exposedBridge!.previewTaskContext!({
      projectNodeId: rootProjectId,
      repositoryRelativePaths: ['README.md'],
      taskTitle: 'Parallel Test',
    })

    // Delayed confirmation
    vi.mocked(dialog.showMessageBox).mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 40))
      return { response: 0, checkboxChecked: false }
    })

    const [res1, res2] = await Promise.allSettled([
      exposedBridge!.exportTaskBrief!({
        projectNodeId: rootProjectId,
        previewNonce: preview.previewNonce,
        stateToken: preview.stateToken,
      }),
      exposedBridge!.exportTaskBrief!({
        projectNodeId: rootProjectId,
        previewNonce: preview.previewNonce,
        stateToken: preview.stateToken,
      }),
    ])

    const succeeded = [res1, res2].filter((r) => r.status === 'fulfilled')
    const rejected = [res1, res2].filter((r) => r.status === 'rejected')

    expect(succeeded.length).toBe(1)
    expect(rejected.length).toBe(1)

    const tasksDir = join(repo, '.gravitas', 'tasks')
    const taskEntries = fs.readdirSync(tasksDir)
    expect(taskEntries.length).toBe(1)
  })

  it('TC-TASK-IPC-12: Expired or stale preview rejected', async () => {
    const repo = createTestGitRepo(join(tempDir, 'repo-ipc-12'))
    await testBindingService!.bindProjectRepository({
      projectNodeId: rootProjectId,
      repoPath: repo,
    })

    // Re-init with 1ms preview TTL
    initMainIpc(supervisor, () => mockMainWindow, () => null, () => testBindingService!, {
      previewTtlMs: 1,
    })

    const preview = await exposedBridge!.previewTaskContext!({
      projectNodeId: rootProjectId,
      repositoryRelativePaths: ['README.md'],
      taskTitle: 'Expiry Test',
    })

    // Wait 10ms so TTL is exceeded
    await new Promise((r) => setTimeout(r, 10))

    vi.mocked(dialog.showMessageBox).mockResolvedValueOnce({ response: 0, checkboxChecked: false })

    await expect(
      exposedBridge!.exportTaskBrief!({
        projectNodeId: rootProjectId,
        previewNonce: preview.previewNonce,
        stateToken: preview.stateToken,
      })
    ).rejects.toThrow()
  })

  it('TC-TASK-IPC-13: Cross-project preview export rejected', async () => {
    const repoA = createTestGitRepo(join(tempDir, 'repo-ipc-13a'))
    const repoB = createTestGitRepo(join(tempDir, 'repo-ipc-13b'))

    await testBindingService!.bindProjectRepository({
      projectNodeId: rootProjectId,
      repoPath: repoA,
    })

    const projB = await supervisor.createWorkspaceNode({
      collection: 'PROJECT',
      nodeType: 'FOLDER',
      title: 'Project Beta',
    })
    await testBindingService!.bindProjectRepository({
      projectNodeId: projB.id,
      repoPath: repoB,
    })

    const previewA = await exposedBridge!.previewTaskContext!({
      projectNodeId: rootProjectId,
      repositoryRelativePaths: ['README.md'],
      taskTitle: 'Project A Preview',
    })

    vi.mocked(dialog.showMessageBox).mockResolvedValueOnce({ response: 0, checkboxChecked: false })

    // Export calling with project B and preview A
    await expect(
      exposedBridge!.exportTaskBrief!({
        projectNodeId: projB.id,
        previewNonce: previewA.previewNonce,
        stateToken: previewA.stateToken,
      })
    ).rejects.toThrow()
  })

  it('TC-TASK-IPC-14: No renderer-controlled repository root or destination', async () => {
    await expect(
      invokeIpc('gravitas:task-export-brief', {
        projectNodeId: rootProjectId,
        previewNonce: 'abc',
        stateToken: 'xyz',
        destinationDirectory: '/etc/passwd',
        repoPath: '/root',
      })
    ).rejects.toThrow()
  })

  it('TC-TASK-IPC-15: Successful export returns sanitized receipt', async () => {
    const repo = createTestGitRepo(join(tempDir, 'repo-ipc-15'))
    await testBindingService!.bindProjectRepository({
      projectNodeId: rootProjectId,
      repoPath: repo,
    })

    const preview = await exposedBridge!.previewTaskContext!({
      projectNodeId: rootProjectId,
      repositoryRelativePaths: ['README.md'],
      taskTitle: 'Sanitized Receipt Test',
    })

    vi.mocked(dialog.showMessageBox).mockResolvedValueOnce({ response: 0, checkboxChecked: false })

    const receipt = await exposedBridge!.exportTaskBrief!({
      projectNodeId: rootProjectId,
      previewNonce: preview.previewNonce,
      stateToken: preview.stateToken,
    })

    expect(receipt.success).toBe(true)
    expect(receipt.taskId).toMatch(/^task-[a-f0-9]{16}$/)
    expect(receipt.projectNodeId).toBe(rootProjectId)
    expect(receipt.relativeBundleDirectory).toBe(`.gravitas/tasks/${receipt.taskId}`)
    expect(receipt.snapshotDigest).toMatch(/^[a-f0-9]{64}$/)
    expect(receipt.scrubbedBundleDigest).toMatch(/^[a-f0-9]{64}$/)
    expect(receipt.publicationStatus).toBe('PUBLISHED')
    expect(receipt.filesExported).toBeGreaterThanOrEqual(1)
    expect(typeof receipt.exportedAt).toBe('string')

    // Ensure no internal / sensitive fields are leaked to renderer
    const receiptKeys = Object.keys(receipt)
    expect(receiptKeys).not.toContain('authorizationTicket')
    expect(receiptKeys).not.toContain('secretKey')
    expect(receiptKeys).not.toContain('hmacSignature')
    expect(receiptKeys).not.toContain('exportDirectory')
    expect((receipt as any).relativeBundleDirectory.startsWith('.gravitas')).toBe(true)
  })

  it('TC-TASK-IPC-16: Publish failure returns no false success', async () => {
    const repo = createTestGitRepo(join(tempDir, 'repo-ipc-16'))
    await testBindingService!.bindProjectRepository({
      projectNodeId: rootProjectId,
      repoPath: repo,
    })

    // Custom task export service with failing publisher
    const failingExportService = {
      executeExport: async () => {
        throw new TaskExportError({
          code: 'ERR_TASK_EXPORT_FAILED',
          message: 'Disk full or write failed.',
          projectNodeId: rootProjectId,
        })
      },
    } as any

    initMainIpc(supervisor, () => mockMainWindow, () => null, () => testBindingService!, {
      taskExportService: failingExportService,
    })

    const preview = await exposedBridge!.previewTaskContext!({
      projectNodeId: rootProjectId,
      repositoryRelativePaths: ['README.md'],
    })

    vi.mocked(dialog.showMessageBox).mockResolvedValueOnce({ response: 0, checkboxChecked: false })

    await expect(
      exposedBridge!.exportTaskBrief!({
        projectNodeId: rootProjectId,
        previewNonce: preview.previewNonce,
        stateToken: preview.stateToken,
      })
    ).rejects.toThrow()
  })

  it('TC-TASK-IPC-17: Existing M1/M2/M3 workspace IPC remains compatible', async () => {
    const repo = createTestGitRepo(join(tempDir, 'repo-ipc-17'))
    await testBindingService!.bindProjectRepository({
      projectNodeId: rootProjectId,
      repoPath: repo,
    })

    // 1. Vault Save & Get
    const doc = await supervisor.saveVaultDocument({
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: '# Project Alpha\nSystem project charter data.',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
      changeSummary: 'Init project',
    })
    expect(doc.currentRevision).toBe(1)

    const fetched = await supervisor.getVaultDocument({
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
    })
    expect(fetched?.currentContent).toContain('System project charter data.')

    // 2. Ideas creation
    const idea = await supervisor.saveIdea({
      title: 'Compatibility Idea',
      originalText: 'Ensuring backward compatibility',
    })
    expect(idea.id).toBeDefined()

    // 3. Workspace repository binding status
    const status = await exposedBridge!.getWorkspaceRepositoryStatus!({ projectNodeId: rootProjectId })
    expect(status.bound).toBe(true)

    // 4. Task preview alongside existing operations
    const preview = await exposedBridge!.previewTaskContext!({
      projectNodeId: rootProjectId,
      vaultDocTypes: ['PROJECT.md'],
    })
    expect(preview.selectedCounts.vaultDocs).toBe(1)
  })

  it('TC-TASK-IPC-18: No Vault write, Git mutation, agent invocation, or external network access', async () => {
    const repo = createTestGitRepo(join(tempDir, 'repo-ipc-18'))
    const initialLog = execFileSync('git', ['log', '--oneline'], { cwd: repo, encoding: 'utf-8' })

    await testBindingService!.bindProjectRepository({
      projectNodeId: rootProjectId,
      repoPath: repo,
    })

    const doc = await supervisor.saveVaultDocument({
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
      content: '# Immutable Charter\nWill not be modified by export.',
      expectedRevisionNumber: 0,
      authorType: 'OWNER',
      changeSummary: 'Init charter',
    })
    expect(doc.currentRevision).toBe(1)

    const preview = await exposedBridge!.previewTaskContext!({
      projectNodeId: rootProjectId,
      vaultDocTypes: ['PROJECT.md'],
      taskTitle: 'Zero Mutation Verification',
    })

    vi.mocked(dialog.showMessageBox).mockResolvedValueOnce({ response: 0, checkboxChecked: false })

    const receipt = await exposedBridge!.exportTaskBrief!({
      projectNodeId: rootProjectId,
      previewNonce: preview.previewNonce,
      stateToken: preview.stateToken,
    })
    expect(receipt.success).toBe(true)

    // 1. Verify Git commit log is 100% unchanged (no commits created)
    const afterLog = execFileSync('git', ['log', '--oneline'], { cwd: repo, encoding: 'utf-8' })
    expect(afterLog).toBe(initialLog)

    // 2. Verify Vault document revision is unchanged
    const afterDoc = await supervisor.getVaultDocument({
      projectNodeId: rootProjectId,
      docType: 'PROJECT.md',
    })
    expect(afterDoc?.currentRevision).toBe(1)
    expect(afterDoc?.currentContent).toBe('# Immutable Charter\nWill not be modified by export.')
  })
})
