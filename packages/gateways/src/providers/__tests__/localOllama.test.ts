import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import {
  LocalOllamaAdapter,
  LocalOllamaStreamError,
  type OllamaStreamChunk,
} from '../localOllama.js'

describe('LocalOllamaAdapter — Streaming & Protocol Hardening Suite', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.useRealTimers()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    vi.restoreAllMocks()
  })

  function createMockStreamResponse(chunks: (string | Uint8Array)[], status = 200, contentType = 'text/event-stream'): Response {
    let index = 0
    const encoder = new TextEncoder()
    const readable = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (index < chunks.length) {
          const chunk = chunks[index++]
          const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk
          controller.enqueue(bytes)
        } else {
          controller.close()
        }
      },
    })

    return new Response(readable, {
      status,
      headers: { 'Content-Type': contentType },
    })
  }

  it('REQ-SEC-PRO-01: classifies HTTP 404 as MODEL_NOT_FOUND and HTTP 503 as DAEMON_UNAVAILABLE', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "model 'missing-model' not found" }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      })
    )

    const adapter = new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:11434/v1' })
    await expect(
      (async () => {
        for await (const _ of adapter.streamChat({
          model: 'missing-model',
          messages: [{ role: 'user', content: 'hello' }],
        })) {}
      })()
    ).rejects.toMatchObject({ code: 'MODEL_NOT_FOUND' })

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response('Service Unavailable', { status: 503, headers: { 'Content-Type': 'text/plain' } })
    )

    await expect(
      (async () => {
        for await (const _ of adapter.streamChat({ messages: [{ role: 'user', content: 'hello' }] })) {}
      })()
    ).rejects.toMatchObject({ code: 'DAEMON_UNAVAILABLE' })
  })

  it('REQ-SEC-PRO-01: rejects invalid content-type with MALFORMED_STREAM', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'bad' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    )

    const adapter = new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:11434/v1' })
    await expect(
      (async () => {
        for await (const _ of adapter.streamChat({ messages: [{ role: 'user', content: 'hello' }] })) {}
      })()
    ).rejects.toMatchObject({ code: 'MALFORMED_STREAM' })
  })

  it('REQ-SEC-PRO-02: multi-byte UTF-8 characters split across byte boundaries are decoded correctly', async () => {
    // 4-byte UTF-8 emoji 🚀
    const emojiBytes = new TextEncoder().encode('🚀')
    const prefix = new TextEncoder().encode('data: {"choices":[{"delta":{"content":"')
    const suffix = new TextEncoder().encode('"}}]}\n\ndata: [DONE]\n\n')

    // Split emojiBytes across two chunks: 2 bytes in chunk 1, remaining in chunk 2
    const chunk1 = new Uint8Array(prefix.length + 2)
    chunk1.set(prefix, 0)
    chunk1.set(emojiBytes.subarray(0, 2), prefix.length)

    const chunk2 = new Uint8Array(2 + suffix.length)
    chunk2.set(emojiBytes.subarray(2), 0)
    chunk2.set(suffix, 2)

    globalThis.fetch = vi.fn().mockResolvedValue(createMockStreamResponse([chunk1, chunk2]))

    const adapter = new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:11434/v1' })
    const results: OllamaStreamChunk[] = []
    for await (const chunk of adapter.streamChat({ messages: [{ role: 'user', content: 'emoji' }] })) {
      results.push(chunk)
    }

    expect(results.length).toBe(1)
    expect(results[0]?.delta).toBe('🚀')
    expect(results[0]?.sequence).toBe(0)
  })

  it('REQ-SEC-PRO-03: incremental line buffering handles split SSE data lines', async () => {
    // Split payload across two chunks
    const chunk1 = 'data: {"choices":[{"delta":{"con'
    const chunk2 = 'tent":"Hello, world!"}}]}\n\ndata: [DONE]\n\n'

    globalThis.fetch = vi.fn().mockResolvedValue(createMockStreamResponse([chunk1, chunk2]))

    const adapter = new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:11434/v1' })
    const deltas: string[] = []
    for await (const chunk of adapter.streamChat({ messages: [{ role: 'user', content: 'test' }] })) {
      deltas.push(chunk.delta)
    }

    expect(deltas.join('')).toBe('Hello, world!')
  })

  it('REQ-SEC-PRO-03: incomplete line without final newline at EOF fails with MALFORMED_STREAM', async () => {
    // Missing newline at EOF with unparsed characters
    const chunk = 'data: {"choices":[{"delta":{"content":"Hi"}}]}\n\ndata: incomp'
    globalThis.fetch = vi.fn().mockResolvedValue(createMockStreamResponse([chunk]))

    const adapter = new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:11434/v1' })
    await expect(
      (async () => {
        for await (const _ of adapter.streamChat({ messages: [{ role: 'user', content: 'test' }] })) {}
      })()
    ).rejects.toMatchObject({ code: 'MALFORMED_STREAM' })
  })

  it('REQ-SEC-PRO-04: safe handling of SSE comments (:) and unexpected headers', async () => {
    const streamData = [
      ': ping comment\n',
      'id: msg-01\n',
      'event: message\n',
      'data: {"choices":[{"delta":{"content":"Token1"}}]}\n\n',
      ': keep-alive\n',
      'data: {"choices":[{"delta":{"content":"Token2"}}]}\n\n',
      'data: [DONE]\n\n',
    ]

    globalThis.fetch = vi.fn().mockResolvedValue(createMockStreamResponse(streamData))

    const adapter = new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:11434/v1' })
    const deltas: string[] = []
    for await (const chunk of adapter.streamChat({ messages: [{ role: 'user', content: 'test' }] })) {
      deltas.push(chunk.delta)
    }

    expect(deltas).toEqual(['Token1', 'Token2'])
  })

  it('REQ-SEC-PRO-05: clean completion on [DONE] and rejection of trailing data', async () => {
    const withTrailing = [
      'data: {"choices":[{"delta":{"content":"OK"}}]}\n\n',
      'data: [DONE]\n\n',
      'data: {"choices":[{"delta":{"content":"TRAILING"}}]}\n\n',
    ]

    globalThis.fetch = vi.fn().mockResolvedValue(createMockStreamResponse(withTrailing))

    const adapter = new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:11434/v1' })
    await expect(
      (async () => {
        for await (const _ of adapter.streamChat({ messages: [{ role: 'user', content: 'test' }] })) {}
      })()
    ).rejects.toMatchObject({ code: 'MALFORMED_STREAM' })
  })

  it('REQ-SEC-PRO-05: stream termination without [DONE] token fails with MALFORMED_STREAM', async () => {
    const withoutDone = [
      'data: {"choices":[{"delta":{"content":"Partial"}}]}\n\n',
    ]

    globalThis.fetch = vi.fn().mockResolvedValue(createMockStreamResponse(withoutDone))

    const adapter = new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:11434/v1' })
    await expect(
      (async () => {
        for await (const _ of adapter.streamChat({ messages: [{ role: 'user', content: 'test' }] })) {}
      })()
    ).rejects.toMatchObject({ code: 'MALFORMED_STREAM' })
  })

  it('REQ-SEC-PRO-06: enforce 1 MiB aggregate output limit using exact UTF-8 byte count', async () => {
    // Generate chunks exceeding 1 MiB
    const largePayload = 'A'.repeat(512 * 1024) // 512 KiB
    const chunk1 = `data: {"choices":[{"delta":{"content":"${largePayload}"}}]}\n\n`
    const chunk2 = `data: {"choices":[{"delta":{"content":"${largePayload}"}}]}\n\n`
    const chunk3 = `data: {"choices":[{"delta":{"content":"OVERFLOW"}}]}\n\n`
    const doneChunk = 'data: [DONE]\n\n'

    globalThis.fetch = vi.fn().mockResolvedValue(createMockStreamResponse([chunk1, chunk2, chunk3, doneChunk]))

    const adapter = new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:11434/v1' })
    await expect(
      (async () => {
        for await (const _ of adapter.streamChat(
          { messages: [{ role: 'user', content: 'test' }] },
          { maxOutputBytes: 1048576 }
        )) {}
      })()
    ).rejects.toMatchObject({ code: 'OUTPUT_LIMIT' })
  })

  it('REQ-SEC-PRO-07: mandatory reader cancellation and lock release on exits', async () => {
    let cancelCalled = false
    let releaseLockCalled = false

    const mockReader = {
      read: vi
        .fn()
        .mockResolvedValueOnce({
          done: false,
          value: new TextEncoder().encode('data: {"choices":[{"delta":{"content":"Hi"}}]}\n\ndata: [DONE]\n\n'),
        })
        .mockResolvedValueOnce({ done: true, value: undefined }),
      cancel: vi.fn().mockImplementation(async () => {
        cancelCalled = true
      }),
      releaseLock: vi.fn().mockImplementation(() => {
        releaseLockCalled = true
      }),
    }

    const mockResponse = {
      status: 200,
      headers: new Headers({ 'Content-Type': 'text/event-stream' }),
      body: {
        getReader: () => mockReader,
      },
    }

    globalThis.fetch = vi.fn().mockResolvedValue(mockResponse as any)

    const adapter = new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:11434/v1' })
    for await (const _ of adapter.streamChat({ messages: [{ role: 'user', content: 'test' }] })) {}

    expect(cancelCalled).toBe(true)
    expect(releaseLockCalled).toBe(true)
  })

  it('REQ-SEC-TIM-01: idle timeout fires if socket is silent beyond timeoutMs', async () => {
    let resolveReader: ((val: any) => void) | null = null
    const hangingReader = {
      read: vi.fn().mockImplementation(() => {
        return new Promise((resolve) => {
          resolveReader = resolve
        })
      }),
      cancel: vi.fn().mockResolvedValue(undefined),
      releaseLock: vi.fn(),
    }

    globalThis.fetch = vi.fn().mockResolvedValue({
      status: 200,
      headers: new Headers({ 'Content-Type': 'text/event-stream' }),
      body: { getReader: () => hangingReader },
    } as any)

    const adapter = new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:11434/v1' })
    await expect(
      (async () => {
        for await (const _ of adapter.streamChat(
          { messages: [{ role: 'user', content: 'test' }] },
          { timeoutMs: 50 } // short 50ms idle timeout for test
        )) {}
      })()
    ).rejects.toMatchObject({ code: 'TIMEOUT' })
  })

  it('REQ-SEC-TIM-02: absolute deadline fires even if chunks keep arriving', async () => {
    let callCount = 0
    const infiniteReader = {
      read: vi.fn().mockImplementation(async () => {
        callCount++
        await new Promise((r) => setTimeout(r, 20))
        return {
          done: false,
          value: new TextEncoder().encode('data: {"choices":[{"delta":{"content":"."}}]}\n\n'),
        }
      }),
      cancel: vi.fn().mockResolvedValue(undefined),
      releaseLock: vi.fn(),
    }

    globalThis.fetch = vi.fn().mockResolvedValue({
      status: 200,
      headers: new Headers({ 'Content-Type': 'text/event-stream' }),
      body: { getReader: () => infiniteReader },
    } as any)

    const adapter = new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:11434/v1' })
    await expect(
      (async () => {
        for await (const _ of adapter.streamChat(
          { messages: [{ role: 'user', content: 'test' }] },
          { timeoutMs: 500, absoluteDeadlineMs: 80 } // 80ms hard deadline
        )) {}
      })()
    ).rejects.toMatchObject({ code: 'TIMEOUT' })
  })

  it('Input validation: rejects non-loopback host, malformed messages, or oversize prompt', async () => {
    // Non-loopback host
    const remoteAdapter = new LocalOllamaAdapter({ baseUrl: 'http://192.168.1.50:11434/v1' })
    await expect(
      remoteAdapter.streamChat({ messages: [{ role: 'user', content: 'hi' }] }).next()
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' })

    const adapter = new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:11434/v1' })

    // Empty messages
    await expect(
      adapter.streamChat({ messages: [] }).next()
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' })

    // Invalid role
    await expect(
      adapter.streamChat({ messages: [{ role: 'hacker' as any, content: 'test' }] }).next()
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' })

    // Messages text > 64 KiB
    await expect(
      adapter.streamChat({ messages: [{ role: 'user', content: 'x'.repeat(70000) }] }).next()
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' })
  })

  it('Loop 023: normalizes bare OLLAMA_HOST without /v1 across health(), execute(), and listModels()', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url === 'http://127.0.0.1:11434/v1/models') {
        return new Response(JSON.stringify({ data: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      if (url === 'http://127.0.0.1:11434/api/tags') {
        return new Response(JSON.stringify({ models: [{ name: 'llama3.2:1b' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url === 'http://127.0.0.1:11434/v1/chat/completions') {
        return new Response(JSON.stringify({ model: 'llama3.2:1b', choices: [{ message: { content: 'OK' } }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return new Response('Bad Path', { status: 404 })
    })
    globalThis.fetch = fetchMock

    const adapter = new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:11434' })
    const h = await adapter.health()
    expect(h.isHealthy).toBe(true)

    const tags = await adapter.listModels()
    expect(tags.daemonAvailable).toBe(true)
    expect(tags.models).toEqual(['llama3.2:1b'])

    const exec = await adapter.execute({
      model: 'llama3.2:1b',
      messages: [{ role: 'user', content: 'hi' }],
    })
    expect(exec.terminationStatus).toBe('COMPLETED')
    expect(exec.outputContent).toBe('OK')
  })

  it('Loop 023: separates initialLoadTimeoutMs from inter-token idle timeout', async () => {
    let readCall = 0
    const slowFirstTokenReader = {
      read: vi.fn().mockImplementation(async () => {
        readCall++
        if (readCall === 1) {
          await new Promise((r) => setTimeout(r, 80))
          return {
            done: false,
            value: new TextEncoder().encode('data: {"choices":[{"delta":{"content":"First"}}]}\n\n'),
          }
        }
        if (readCall === 2) {
          return {
            done: false,
            value: new TextEncoder().encode('data: [DONE]\n\n'),
          }
        }
        return { done: true, value: undefined }
      }),
      cancel: vi.fn().mockResolvedValue(undefined),
      releaseLock: vi.fn(),
    }

    globalThis.fetch = vi.fn().mockResolvedValue({
      status: 200,
      headers: new Headers({ 'Content-Type': 'text/event-stream' }),
      body: { getReader: () => slowFirstTokenReader },
    } as any)

    const adapter = new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:11434/v1' })
    const chunks: string[] = []
    for await (const chunk of adapter.streamChat(
      { messages: [{ role: 'user', content: 'slow load' }] },
      { initialLoadTimeoutMs: 250, timeoutMs: 30, absoluteDeadlineMs: 1000 }
    )) {
      chunks.push(chunk.delta)
    }
    expect(chunks.join('')).toBe('First')
  })
})
