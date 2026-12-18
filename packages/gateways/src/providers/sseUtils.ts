/**
 * Shared SSE & HTTP Error Utilities for Cloud AI Provider Adapters
 */

import type { AiProviderErrorCode } from '@portolan/domain'
import type { ModelCredentialBroker } from '../credentials/modelCredentialBroker.js'

export class AiGatewayError extends Error {
  public readonly code: AiProviderErrorCode
  public readonly retryable: boolean
  public readonly retryAfterMs?: number
  public readonly httpStatus?: number

  public constructor(
    code: AiProviderErrorCode,
    message: string,
    options?: {
      readonly retryable?: boolean
      readonly retryAfterMs?: number
      readonly httpStatus?: number
    }
  ) {
    super(`${code}: ${message}`)
    this.name = 'AiGatewayError'
    this.code = code
    this.retryable = options?.retryable ?? false
    this.retryAfterMs = options?.retryAfterMs
    this.httpStatus = options?.httpStatus
    Object.setPrototypeOf(this, AiGatewayError.prototype)
  }
}

export function parseRetryAfterMs(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined
  const seconds = Number(headerValue.trim())
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000)
  }
  const dateMs = Date.parse(headerValue)
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, dateMs - Date.now())
  }
  return undefined
}

export async function throwMappedHttpError(
  res: Response,
  providerId: string,
  broker?: ModelCredentialBroker
): Promise<never> {
  const rawBody = await res.text().catch(() => '')
  const safeBody = (broker ? broker.redactSensitive(rawBody) : rawBody).slice(0, 240)

  if (res.status === 429) {
    const retryAfterMs = parseRetryAfterMs(res.headers.get('retry-after'))
    throw new AiGatewayError(
      'RATE_LIMITED',
      `${providerId} rate limit exceeded (HTTP 429)${safeBody ? `: ${safeBody}` : ''}`,
      { retryable: true, retryAfterMs, httpStatus: 429 }
    )
  }

  if (res.status === 401 || res.status === 403) {
    throw new AiGatewayError(
      'AUTH_REQUIRED',
      `${providerId} authentication failed (HTTP ${res.status})`,
      { retryable: false, httpStatus: res.status }
    )
  }

  if (
    res.status === 400 &&
    /context|token|length|too long|maximum/i.test(safeBody)
  ) {
    throw new AiGatewayError(
      'CONTEXT_EXCEEDED',
      `${providerId} context window exceeded (HTTP 400): ${safeBody}`,
      { retryable: false, httpStatus: 400 }
    )
  }

  if (res.status >= 500) {
    throw new AiGatewayError(
      'UNAVAILABLE',
      `${providerId} upstream error (HTTP ${res.status})${safeBody ? `: ${safeBody}` : ''}`,
      { retryable: true, httpStatus: res.status }
    )
  }

  throw new AiGatewayError(
    'INVALID_RESPONSE',
    `PROVIDER_HTTP_${res.status}: ${providerId} request failed${safeBody ? ` (${safeBody})` : ''}`,
    { retryable: false, httpStatus: res.status }
  )
}

export interface SseEvent {
  readonly event?: string
  readonly data: string
}

/**
 * Parses an HTTP `text/event-stream` response body into SSE events,
 * respecting AbortSignal cancellation and releasing the reader lock cleanly.
 */
export async function* iterateSseEvents(
  body: ReadableStream<Uint8Array>,
  signal?: AbortSignal
): AsyncGenerator<SseEvent, void, unknown> {
  const reader = body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  let currentEvent: string | undefined
  let currentDataLines: string[] = []

  const flushEvent = (): SseEvent | null => {
    if (currentDataLines.length === 0) {
      currentEvent = undefined
      return null
    }
    const ev: SseEvent = {
      ...(currentEvent ? { event: currentEvent } : {}),
      data: currentDataLines.join('\n'),
    }
    currentEvent = undefined
    currentDataLines = []
    return ev
  }

  try {
    while (true) {
      if (signal?.aborted) {
        throw new AiGatewayError('CANCELLED', 'Stream aborted by caller')
      }

      const { done, value } = await reader.read()
      if (done) {
        break
      }

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''

      for (const rawLine of lines) {
        const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine
        if (line.length === 0) {
          const ev = flushEvent()
          if (ev) yield ev
          continue
        }
        if (line.startsWith(':')) {
          continue
        }
        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim()
        } else if (line.startsWith('data:')) {
          currentDataLines.push(line.slice(5).trimStart())
        }
      }
    }

    if (buffer.trim().length > 0) {
      const line = buffer.endsWith('\r') ? buffer.slice(0, -1) : buffer
      if (line.startsWith('data:')) {
        currentDataLines.push(line.slice(5).trimStart())
      }
    }
    const finalEv = flushEvent()
    if (finalEv) yield finalEv
  } catch (err: any) {
    if (err instanceof AiGatewayError) throw err
    if (signal?.aborted || err?.name === 'AbortError') {
      throw new AiGatewayError('CANCELLED', 'Stream aborted by caller')
    }
    throw new AiGatewayError('UNAVAILABLE', err?.message || 'SSE stream read error', {
      retryable: true,
    })
  } finally {
    try {
      await reader.cancel()
    } catch {}
    try {
      reader.releaseLock()
    } catch {}
  }
}
