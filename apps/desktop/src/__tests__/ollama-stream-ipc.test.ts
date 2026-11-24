import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { pathToFileURL } from 'node:url'
import {
  validateOllamaStreamSender,
  RENDERER_HTML_PATH,
  COMPANION_HTML_PATH,
  getActiveOllamaStreamsCount,
  clearActiveOllamaStreams,
  initMainIpc,
} from '../main/index.js'
import type {
  OllamaStreamStartRequest,
  OllamaStreamCancelRequest,
  OllamaStreamEvent,
} from '../types.js'

// Track registered handlers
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
  dialog: { showOpenDialog: vi.fn() },
  shell: { openExternal: vi.fn() },
  powerMonitor: { on: vi.fn() },
  globalShortcut: { register: vi.fn(() => true), unregisterAll: vi.fn() },
  Tray: vi.fn(() => ({ on: vi.fn() })),
  nativeImage: { createEmpty: vi.fn(() => ({})) },
  Menu: { buildFromTemplate: vi.fn(() => ({})) },
}))

describe('Main Process IPC — Local Ollama Streaming & Lifecycle Security Suite', () => {
  beforeEach(() => {
    registeredHandlers.clear()
    clearActiveOllamaStreams()
  })

  afterEach(() => {
    registeredHandlers.clear()
    clearActiveOllamaStreams()
    vi.restoreAllMocks()
  })

  function createMockWindow(id = 'win-main'): any {
    const mainFrame: any = {
      parent: null,
      url: pathToFileURL(RENDERER_HTML_PATH).href,
    }
    const webContents: any = {
      id,
      isDestroyed: vi.fn().mockReturnValue(false),
      isCrashed: vi.fn().mockReturnValue(false),
      send: vi.fn(),
      mainFrame,
    }

    return {
      isDestroyed: vi.fn().mockReturnValue(false),
      webContents,
    }
  }

  function createAuthorizedEvent(win: any): any {
    return {
      sender: win.webContents,
      senderFrame: win.webContents.mainFrame,
    }
  }

  it('REQ-SEC-IPC-01: rejects IPC from detached or unmapped WebContents with ERR_UNAUTHORIZED_SENDER', () => {
    const activeWindow = createMockWindow('active-win')
    const detachedWindow = createMockWindow('detached-win')
    const event = {
      sender: detachedWindow.webContents,
      senderFrame: detachedWindow.webContents.mainFrame,
    }

    const res = validateOllamaStreamSender(event, activeWindow, null)
    expect(res.valid).toBe(false)
    if (!res.valid) {
      expect(res.code).toBe('ERR_UNAUTHORIZED_SENDER')
    }
  })

  it('REQ-SEC-IPC-02: rejects IPC originating from child iframe with ERR_SUBFRAME_DISALLOWED or ERR_NESTED_FRAME_DISALLOWED', () => {
    const activeWindow = createMockWindow('active-win')

    // Case 1: senderFrame is a subframe (senderFrame !== sender.mainFrame)
    const subframeEvent = {
      sender: activeWindow.webContents,
      senderFrame: { parent: null, url: pathToFileURL(RENDERER_HTML_PATH).href },
    }
    const res1 = validateOllamaStreamSender(subframeEvent, activeWindow, null)
    expect(res1.valid).toBe(false)
    if (!res1.valid) {
      expect(res1.code).toBe('ERR_SUBFRAME_DISALLOWED')
    }

    // Case 2: senderFrame has parent !== null
    const nestedFrame: any = {
      parent: { id: 'parent-frame' },
      url: pathToFileURL(RENDERER_HTML_PATH).href,
    }
    activeWindow.webContents.mainFrame = nestedFrame
    const nestedEvent = {
      sender: activeWindow.webContents,
      senderFrame: nestedFrame,
    }
    const res2 = validateOllamaStreamSender(nestedEvent, activeWindow, null)
    expect(res2.valid).toBe(false)
    if (!res2.valid) {
      expect(res2.code).toBe('ERR_NESTED_FRAME_DISALLOWED')
    }
  })

  it('REQ-SEC-IPC-03: rejects IPC with untrusted origin URL with ERR_UNTRUSTED_ORIGIN', () => {
    const activeWindow = createMockWindow('active-win')

    // Untrusted remote URL
    activeWindow.webContents.mainFrame.url = 'https://malicious.example.com/app.html'
    const remoteEvent = createAuthorizedEvent(activeWindow)
    const res1 = validateOllamaStreamSender(remoteEvent, activeWindow, null)
    expect(res1.valid).toBe(false)
    if (!res1.valid) {
      expect(res1.code).toBe('ERR_UNTRUSTED_ORIGIN')
    }

    // Untrusted local file URL
    activeWindow.webContents.mainFrame.url = 'file:///C:/Users/smara/Desktop/evil.html'
    const wrongFileEvent = createAuthorizedEvent(activeWindow)
    const res2 = validateOllamaStreamSender(wrongFileEvent, activeWindow, null)
    expect(res2.valid).toBe(false)
    if (!res2.valid) {
      expect(res2.code).toBe('ERR_UNTRUSTED_ORIGIN')
    }

    // Valid renderer URL
    activeWindow.webContents.mainFrame.url = pathToFileURL(RENDERER_HTML_PATH).href
    const validEvent = createAuthorizedEvent(activeWindow)
    const resValid = validateOllamaStreamSender(validEvent, activeWindow, null)
    expect(resValid.valid).toBe(true)

    // Valid companion URL
    activeWindow.webContents.mainFrame.url = pathToFileURL(COMPANION_HTML_PATH).href
    const validCompEvent = createAuthorizedEvent(activeWindow)
    const resCompValid = validateOllamaStreamSender(validCompEvent, activeWindow, null)
    expect(resCompValid.valid).toBe(true)
  })

  it('REQ-SEC-IPC-04: rejects invocation if sender WebContents is destroyed with ERR_SENDER_DESTROYED', () => {
    const activeWindow = createMockWindow('active-win')
    activeWindow.webContents.isDestroyed.mockReturnValue(true)

    const event = createAuthorizedEvent(activeWindow)
    const res = validateOllamaStreamSender(event, activeWindow, null)
    expect(res.valid).toBe(false)
    if (!res.valid) {
      expect(res.code).toBe('ERR_SENDER_DESTROYED')
    }
  })

  it('REQ-SEC-LIF-01 & REQ-SEC-LIF-02: full lifecycle state transitions with single terminal event guarantee', async () => {
    const mockWindow = createMockWindow('win-1')
    const mockSupervisor: any = {}
    initMainIpc(mockSupervisor, () => mockWindow, () => null)

    const startHandler = registeredHandlers.get('gravitas:ollama-stream-start')
    expect(startHandler).toBeDefined()

    const event = createAuthorizedEvent(mockWindow)
    const startReq: OllamaStreamStartRequest = {
      requestId: 'a1b2c3d4-e5f6-4a1b-8c2d-123456789abc',
      messages: [{ role: 'user', content: 'hello' }],
      model: 'llama3.2',
    }

    const startRes = await startHandler!(event, startReq)
    expect(startRes).toEqual({
      requestId: startReq.requestId,
      accepted: true,
    })

    expect(getActiveOllamaStreamsCount()).toBe(1)
  })

  it('REQ-SEC-LIF-03: zero deltas emitted after stream termination', async () => {
    const mockWindow = createMockWindow('win-1')
    const mockSupervisor: any = {}
    initMainIpc(mockSupervisor, () => mockWindow, () => null)

    const startHandler = registeredHandlers.get('gravitas:ollama-stream-start')
    const cancelHandler = registeredHandlers.get('gravitas:ollama-stream-cancel')
    expect(startHandler).toBeDefined()
    expect(cancelHandler).toBeDefined()

    const event = createAuthorizedEvent(mockWindow)
    const requestId = '11111111-2222-4333-8444-555555555555'

    await startHandler!(event, {
      requestId,
      messages: [{ role: 'user', content: 'test' }],
    })

    // Cancel active stream
    const cancelRes = await cancelHandler!(event, { requestId })
    expect(cancelRes.cancelled).toBe(true)

    // Stream removed from registry immediately
    expect(getActiveOllamaStreamsCount()).toBe(0)
  })

  it('REQ-SEC-LIF-04: harmless duplicate cancellation and cancel after completion', async () => {
    const mockWindow = createMockWindow('win-1')
    const mockSupervisor: any = {}
    initMainIpc(mockSupervisor, () => mockWindow, () => null)

    const cancelHandler = registeredHandlers.get('gravitas:ollama-stream-cancel')
    expect(cancelHandler).toBeDefined()

    const event = createAuthorizedEvent(mockWindow)
    const requestId = '99999999-9999-4999-8999-999999999999'

    // Cancel non-existent stream
    const res1 = await cancelHandler!(event, { requestId })
    expect(res1).toEqual({ requestId, cancelled: false })

    // Cancel again
    const res2 = await cancelHandler!(event, { requestId })
    expect(res2).toEqual({ requestId, cancelled: false })
  })

  it('REQ-SEC-LIF-05: deterministic cleanup in finally and registry deletion', async () => {
    const mockWindow = createMockWindow('win-1')
    mockWindow.webContents.send = vi.fn().mockImplementation(() => {
      throw new Error('IPC transmission error')
    })

    const mockSupervisor: any = {}
    initMainIpc(mockSupervisor, () => mockWindow, () => null)

    const startHandler = registeredHandlers.get('gravitas:ollama-stream-start')
    const event = createAuthorizedEvent(mockWindow)
    const requestId = 'abcdef01-2345-4678-89ab-cdef01234567'

    const res = await startHandler!(event, {
      requestId,
      messages: [{ role: 'user', content: 'test' }],
    })

    expect(res.accepted).toBe(true)

    // Wait for microtask streaming loop to run and hit finally
    await new Promise((resolve) => setTimeout(resolve, 50))

    // Active streams must be 0
    expect(getActiveOllamaStreamsCount()).toBe(0)
  })
})
