/**
 * Gravitas — Local Ollama & LM Studio Provider Adapter (Phase 05)
 *
 * Implements local-first OpenAI-compatible REST inference for:
 * - Ollama (default http://127.0.0.1:11434/v1)
 * - LM Studio (default http://127.0.0.1:1234/v1)
 * - Any local OpenAI-compatible endpoint
 *
 * Strict single-owner local-first semantics:
 * - Graceful fallback on connection refused
 * - Zero external cloud leakage when running local models
 * - Short health-check timeouts to avoid blocking UI interactions
 */

import type {
  ProviderAdapter,
  ProviderInferenceRequest,
  ProviderInferenceResponse,
  ProviderErrorTaxonomy,
} from './types.js'
import type {
  AiModelDescriptor,
  AiPrivacyPolicy,
  AiProviderAdapter,
  AiProviderHealth,
  AiRequest,
  AiResponse,
  AiStreamChunk,
} from '@portolan/domain'
import type { ProviderDescriptor } from '../models/types.js'
import { ModelCredentialBroker } from '../credentials/modelCredentialBroker.js'

export const LOCAL_OLLAMA_PROVIDER_ID = 'local-ollama'
export const LOCAL_OLLAMA_DEFAULT_URL = 'http://127.0.0.1:11434/v1'

export type OllamaStreamErrorCode =
  | 'VALIDATION_FAILED'
  | 'STREAM_ALREADY_ACTIVE'
  | 'DAEMON_UNAVAILABLE'
  | 'MODEL_NOT_FOUND'
  | 'TIMEOUT'
  | 'MALFORMED_STREAM'
  | 'OUTPUT_LIMIT'
  | 'CANCELLED'
  | 'INTERNAL_ERROR'

export class LocalOllamaStreamError extends Error {
  public readonly code: OllamaStreamErrorCode
  public constructor(code: OllamaStreamErrorCode, message?: string) {
    super(message || code)
    this.name = 'LocalOllamaStreamError'
    this.code = code
    Object.setPrototypeOf(this, LocalOllamaStreamError.prototype)
  }
}

export interface OllamaStreamMessage {
  readonly role: 'system' | 'user' | 'assistant'
  readonly content: string
  readonly images?: readonly string[]
}

export function isOllamaVisionModel(modelName: string): boolean {
  const lower = modelName.toLowerCase()
  return (
    lower.includes('vision') ||
    lower.includes('llava') ||
    lower.includes('bakllava') ||
    lower.includes('moondream') ||
    lower.includes('minicpm-v') ||
    lower.includes('qwen2.5vl') ||
    lower.includes('qwen2-vl') ||
    lower.includes('gemma3') ||
    lower.includes('mistral-small3.1')
  )
}

export interface OllamaStreamRequest {
  readonly messages: readonly OllamaStreamMessage[]
  readonly model?: string
}

export interface OllamaStreamChunk {
  readonly delta: string
  readonly sequence: number
}

export interface OllamaStreamOptions {
  readonly timeoutMs?: number // Idle timeout between chunks (default: 15000 ms)
  readonly initialLoadTimeoutMs?: number // Initial model-load / first-token timeout (defaults to timeoutMs)
  readonly absoluteDeadlineMs?: number // Hard deadline (default: 60000 ms)
  readonly maxOutputBytes?: number // Cap on output UTF-8 bytes (default: 1048576)
  readonly signal?: AbortSignal
}

interface ResolvedLoopbackEndpoints {
  readonly origin: string
  readonly v1Base: string
  readonly modelsEndpoint: string
  readonly chatEndpoint: string
  readonly tagsEndpoint: string
}

function resolveLoopbackEndpoints(baseUrl: string): ResolvedLoopbackEndpoints {
  try {
    const url = new URL(baseUrl)
    if (url.protocol !== 'http:') {
      throw new LocalOllamaStreamError('VALIDATION_FAILED', `Prohibited protocol: ${url.protocol}`)
    }
    if (url.username || url.password || url.search || url.hash) {
      throw new LocalOllamaStreamError('VALIDATION_FAILED', 'Endpoint cannot contain credentials, query, or hash')
    }
    const hostname = url.hostname.toLowerCase()
    if (
      hostname !== '127.0.0.1' &&
      hostname !== '[::1]' &&
      hostname !== '::1' &&
      hostname !== 'localhost'
    ) {
      throw new LocalOllamaStreamError('VALIDATION_FAILED', `Prohibited host: ${hostname}. Only loopback allowed.`)
    }
    const cleanPath = url.pathname.replace(/\/+$/, '')
    const origin = `${url.protocol}//${url.host}`
    let chatEndpoint: string
    let v1Base: string
    if (cleanPath.endsWith('/v1/chat/completions')) {
      chatEndpoint = `${origin}${cleanPath}`
      v1Base = `${origin}${cleanPath.slice(0, -'/chat/completions'.length)}`
    } else if (cleanPath.endsWith('/v1')) {
      v1Base = `${origin}${cleanPath}`
      chatEndpoint = `${v1Base}/chat/completions`
    } else if (cleanPath.length === 0 || cleanPath === '/') {
      v1Base = `${origin}/v1`
      chatEndpoint = `${v1Base}/chat/completions`
    } else {
      v1Base = `${origin}${cleanPath}`
      chatEndpoint = `${v1Base}/chat/completions`
    }
    return {
      origin,
      v1Base,
      modelsEndpoint: `${v1Base}/models`,
      chatEndpoint,
      tagsEndpoint: `${origin}/api/tags`,
    }
  } catch (err: any) {
    if (err instanceof LocalOllamaStreamError) throw err
    throw new LocalOllamaStreamError('VALIDATION_FAILED', `Invalid endpoint URL: ${err?.message || err}`)
  }
}

function validateLoopbackChatEndpoint(baseUrl: string): string {
  return resolveLoopbackEndpoints(baseUrl).chatEndpoint
}

export interface LocalLlmConfig {
  readonly baseUrl?: string
  readonly defaultModel?: string
  readonly timeoutMs?: number
}

export class LocalOllamaAdapter implements ProviderAdapter, AiProviderAdapter {
  public readonly providerId = LOCAL_OLLAMA_PROVIDER_ID
  public readonly mode = 'LOCAL_LLM' as const
  public readonly privacyPolicy: AiPrivacyPolicy = {
    egressAllowed: false,
    requiresExplicitUserConsent: false,
    providerRetainsData: false,
    trainingOptOutGuaranteed: true,
    piiRedactionRequired: false,
  }
  public readonly descriptor: ProviderDescriptor
  private readonly baseUrl: string
  private readonly defaultModel: string
  private readonly timeoutMs: number
  private readonly credentialBroker: ModelCredentialBroker

  public constructor(config: LocalLlmConfig = {}) {
    const rawUrl =
      config.baseUrl ||
      process.env['LOCAL_LLM_URL'] ||
      process.env['OLLAMA_HOST'] ||
      LOCAL_OLLAMA_DEFAULT_URL

    this.baseUrl = rawUrl.replace(/\/+$/, '')
    this.defaultModel =
      config.defaultModel || process.env['LOCAL_LLM_MODEL'] || 'llama3.2'
    this.timeoutMs = config.timeoutMs ?? 5000
    this.credentialBroker = ModelCredentialBroker.getInstance()

    this.descriptor = {
      id: this.providerId,
      name: 'Local Ollama / LM Studio',
      baseUrl: this.baseUrl,
      status: 'AVAILABLE',
      transportSupport: ['DIRECT'],
      authType: 'NONE',
    }
  }

  /**
   * Quick non-blocking probe to verify if local daemon is running.
   */
  public async health(signal?: AbortSignal): Promise<{
    isHealthy: boolean
    status: 'AVAILABLE' | 'UNAVAILABLE' | 'AUTH_REQUIRED' | 'DEGRADED'
    message?: string
  }> {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 1200)
      if (signal) {
        signal.addEventListener('abort', () => controller.abort(), { once: true })
      }

      const endpoint = resolveLoopbackEndpoints(this.baseUrl).modelsEndpoint
      const res = await fetch(endpoint, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        redirect: 'error',
        signal: controller.signal,
      })
      clearTimeout(timer)

      if (res.ok) {
        return { isHealthy: true, status: 'AVAILABLE' }
      }
      return {
        isHealthy: false,
        status: 'DEGRADED',
        message: `Local daemon returned HTTP ${res.status}`,
      }
    } catch (err: any) {
      return {
        isHealthy: false,
        status: 'UNAVAILABLE',
        message: err?.message || 'Local endpoint unreachable',
      }
    }
  }

  public async isAvailable(probeTimeoutMs = 1200): Promise<boolean> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), probeTimeoutMs)
    const result = await this.health(controller.signal)
    clearTimeout(timer)
    return result.isHealthy
  }

  /**
   * Discovers installed local models via Ollama /api/tags (loopback-only).
   */
  public async listModels(probeTimeoutMs = 1500): Promise<{
    readonly daemonAvailable: boolean
    readonly models: readonly string[]
    readonly error?: string
  }> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), probeTimeoutMs)
    try {
      const { tagsEndpoint, modelsEndpoint } = resolveLoopbackEndpoints(this.baseUrl)
      const res = await fetch(tagsEndpoint, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        redirect: 'error',
        signal: controller.signal,
      })
      if (res.ok) {
        const json = (await res.json()) as { models?: Array<{ name?: string; model?: string }> }
        const models = Array.isArray(json?.models)
          ? json.models.map((m) => String(m?.name || m?.model || '').trim()).filter(Boolean)
          : []
        return { daemonAvailable: true, models }
      }
      // Fallback to OpenAI-compatible /v1/models (e.g., LM Studio) if /api/tags returns 404
      if (res.status === 404) {
        const fallbackRes = await fetch(modelsEndpoint, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          redirect: 'error',
          signal: controller.signal,
        })
        if (fallbackRes.ok) {
          const json = (await fallbackRes.json()) as { data?: Array<{ id?: string }> }
          const models = Array.isArray(json?.data)
            ? json.data.map((m) => String(m?.id || '').trim()).filter(Boolean)
            : []
          return { daemonAvailable: true, models }
        }
      }
      return { daemonAvailable: false, models: [], error: `HTTP ${res.status}` }
    } catch (err: any) {
      return {
        daemonAvailable: false,
        models: [],
        error: err?.message || 'Local Ollama service unreachable',
      }
    } finally {
      clearTimeout(timer)
    }
  }

  /**
   * Executes inference via local endpoint using standard OpenAI-compatible format.
   */
  public async execute(
    request: ProviderInferenceRequest,
    options?: { timeoutMs?: number; signal?: AbortSignal }
  ): Promise<ProviderInferenceResponse> {
    const startTime = Date.now()
    const modelToUse = request.model || this.defaultModel
    const timeout = options?.timeoutMs ?? this.timeoutMs
    const controller = new AbortController()
    let timedOut = false
    let cancelled = Boolean(options?.signal?.aborted)
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeout)

    if (options?.signal) {
      if (options.signal.aborted) {
        controller.abort()
      } else {
        options.signal.addEventListener(
          'abort',
          () => {
            cancelled = true
            controller.abort()
          },
          { once: true }
        )
      }
    }

    try {
      const endpoint = resolveLoopbackEndpoints(this.baseUrl).chatEndpoint
      const payload = {
        model: modelToUse,
        messages: request.messages.map((m) => ({
          role: m.role,
          content: m.content,
          ...(m.images && m.images.length > 0 ? { images: m.images } : {}),
        })),
        max_tokens: request.maxTokens ?? 1024,
        temperature: request.temperature ?? 0.7,
        stream: false,
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(request.customHeaders || {}),
      }

      if (request.credentialRef) {
        const rawSecret = this.credentialBroker.resolveSecret(request.credentialRef)
        if (rawSecret) {
          headers['Authorization'] = `Bearer ${rawSecret}`
        }
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        redirect: 'error',
        signal: controller.signal,
      })
      clearTimeout(timer)

      const latencyMs = Date.now() - startTime

      if (!response.ok) {
        const errorBody = await response.text().catch(() => '')
        const sanitized = this.credentialBroker.redactSensitive(errorBody)
        const errorTaxonomy: ProviderErrorTaxonomy =
          response.status === 401 || response.status === 403
            ? 'AUTH_REQUIRED'
            : response.status === 404
            ? 'MODEL_NOT_FOUND'
            : response.status === 429
            ? 'RATE_LIMITED'
            : 'PROVIDER_UNAVAILABLE'

        return {
          provider: this.providerId,
          requestedModel: modelToUse,
          actualModel: modelToUse,
          latencyMs,
          terminationStatus: 'ERROR',
          errorTaxonomy,
          errorMessage: `Local LLM HTTP ${response.status}: ${sanitized}`,
          transport: 'DIRECT',
          fallbackStatus: false,
        }
      }

      const json = (await response.json()) as any
      const content =
        json?.choices?.[0]?.message?.content ||
        json?.choices?.[0]?.text ||
        ''

      return {
        provider: this.providerId,
        requestedModel: modelToUse,
        actualModel: json?.model || modelToUse,
        latencyMs,
        terminationStatus: 'COMPLETED',
        outputContent: content.trim(),
        tokenUsage: {
          promptTokens: json?.usage?.prompt_tokens ?? 0,
          completionTokens: json?.usage?.completion_tokens ?? 0,
          totalTokens: json?.usage?.total_tokens ?? 0,
        },
        transport: 'DIRECT',
        fallbackStatus: false,
      }
    } catch (err: any) {
      clearTimeout(timer)
      const latencyMs = Date.now() - startTime
      const isCancelled = cancelled || Boolean(options?.signal?.aborted)
      const isTimeout = !isCancelled && (timedOut || err?.name === 'AbortError')
      const errorTaxonomy: ProviderErrorTaxonomy = isCancelled
        ? 'CANCELLED'
        : isTimeout
        ? 'TIMEOUT'
        : 'PROVIDER_UNAVAILABLE'
      const sanitized = this.credentialBroker.redactSensitive(String(err?.message || err))

      return {
        provider: this.providerId,
        requestedModel: modelToUse,
        actualModel: modelToUse,
        latencyMs,
        terminationStatus: isCancelled ? 'CANCELLED' : isTimeout ? 'TIMED_OUT' : 'ERROR',
        errorTaxonomy,
        errorMessage: isCancelled
          ? 'Local LLM request was cancelled'
          : isTimeout
          ? `Local LLM request timed out after ${timeout}ms`
          : `Local LLM unavailable: ${sanitized}`,
        transport: 'DIRECT',
        fallbackStatus: false,
      }
    }
  }

  /**
   * Additive SSE streaming implementation for local Ollama / LM Studio endpoint.
   *
   * Enforces:
   * - Canonical loopback target only
   * - redirect: 'error'
   * - HTTP 200 & text/event-stream headers check
   * - Multi-byte UTF-8 boundary decoding
   * - Incremental line buffering & incomplete EOF rejection
   * - SSE comments & unexpected header handling
   * - [DONE] token validation & trailing data rejection
   * - Dual timeouts: 15s idle timer (resets ONLY on raw chunk receipt), 60s hard deadline
   * - 1 MiB UTF-8 byte output cap
   * - Mandatory reader cancel and lock release in finally
   */
  public async *streamChat(
    request: OllamaStreamRequest,
    options?: OllamaStreamOptions
  ): AsyncGenerator<OllamaStreamChunk, void, unknown> {
    // 1. Endpoint & Loopback Validation
    const endpoint = validateLoopbackChatEndpoint(this.baseUrl)

    // 2. Input Payload Validation
    if (!request || !Array.isArray(request.messages)) {
      throw new LocalOllamaStreamError('VALIDATION_FAILED', 'Request messages must be an array')
    }
    if (request.messages.length < 1 || request.messages.length > 64) {
      throw new LocalOllamaStreamError('VALIDATION_FAILED', 'Messages count must be between 1 and 64')
    }
    let totalInputBytes = 0
    for (const m of request.messages) {
      if (!m || typeof m.content !== 'string') {
        throw new LocalOllamaStreamError('VALIDATION_FAILED', 'Message content must be a string')
      }
      if (m.role !== 'system' && m.role !== 'user' && m.role !== 'assistant') {
        throw new LocalOllamaStreamError('VALIDATION_FAILED', `Invalid message role: ${m.role}`)
      }
      totalInputBytes += Buffer.byteLength(m.content, 'utf8')
    }
    if (totalInputBytes > 65536) {
      throw new LocalOllamaStreamError('VALIDATION_FAILED', 'Input messages exceed 64 KiB total text limit')
    }
    if (request.model !== undefined) {
      if (
        typeof request.model !== 'string' ||
        request.model.length > 128 ||
        !/^[a-zA-Z0-9_.:-]+$/.test(request.model)
      ) {
        throw new LocalOllamaStreamError('VALIDATION_FAILED', 'Invalid model identifier')
      }
    }

    const modelToUse = request.model || this.defaultModel
    const idleTimeoutMs = options?.timeoutMs ?? 15000
    const initialLoadTimeoutMs = options?.initialLoadTimeoutMs ?? idleTimeoutMs
    const absoluteDeadlineMs = options?.absoluteDeadlineMs ?? 60000
    const maxOutputBytes = options?.maxOutputBytes ?? 1048576

    const controller = new AbortController()
    let timedOut = false
    let cancelled = false

    const absoluteTimer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, absoluteDeadlineMs)

    let idleTimer: NodeJS.Timeout | null = null
    const startTimer = (ms: number) => {
      if (idleTimer) clearTimeout(idleTimer)
      idleTimer = setTimeout(() => {
        timedOut = true
        controller.abort()
      }, ms)
    }
    const resetIdleTimer = () => startTimer(idleTimeoutMs)

    startTimer(initialLoadTimeoutMs)

    if (options?.signal) {
      if (options.signal.aborted) {
        cancelled = true
        controller.abort()
      } else {
        options.signal.addEventListener(
          'abort',
          () => {
            cancelled = true
            controller.abort()
          },
          { once: true }
        )
      }
    }

    let response: Response
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({
          model: modelToUse,
          messages: request.messages.map((m) => ({
            role: m.role,
            content: m.content,
            ...(m.images && m.images.length > 0 ? { images: m.images } : {}),
          })),
          stream: true,
        }),
        redirect: 'error',
        signal: controller.signal,
      })
    } catch (fetchErr: any) {
      if (idleTimer) clearTimeout(idleTimer)
      clearTimeout(absoluteTimer)
      if (cancelled) {
        throw new LocalOllamaStreamError('CANCELLED', 'Stream cancelled by client')
      }
      if (timedOut) {
        throw new LocalOllamaStreamError('TIMEOUT', 'Stream request timed out')
      }
      throw new LocalOllamaStreamError(
        'DAEMON_UNAVAILABLE',
        `Local Ollama daemon unreachable: ${fetchErr?.message || fetchErr}`
      )
    }

    if (response.status !== 200) {
      if (idleTimer) clearTimeout(idleTimer)
      clearTimeout(absoluteTimer)
      const errorBody = await response.text().catch(() => '')
      const isModelMissing =
        response.status === 404 || /model\s+['"]?[^'"]+['"]?\s+not\s+found/i.test(errorBody)
      if (isModelMissing) {
        throw new LocalOllamaStreamError(
          'MODEL_NOT_FOUND',
          `Model "${modelToUse}" is not installed in local Ollama (HTTP ${response.status})`
        )
      }
      throw new LocalOllamaStreamError(
        'DAEMON_UNAVAILABLE',
        `Local daemon returned HTTP ${response.status}${errorBody ? `: ${errorBody.slice(0, 160)}` : ''}`
      )
    }

    const contentType = response.headers.get('content-type') || ''
    if (!contentType.toLowerCase().startsWith('text/event-stream')) {
      if (idleTimer) clearTimeout(idleTimer)
      clearTimeout(absoluteTimer)
      throw new LocalOllamaStreamError(
        'MALFORMED_STREAM',
        `Invalid content-type: ${contentType}. Expected text/event-stream`
      )
    }

    if (!response.body) {
      if (idleTimer) clearTimeout(idleTimer)
      clearTimeout(absoluteTimer)
      throw new LocalOllamaStreamError('MALFORMED_STREAM', 'Response body is empty')
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder('utf-8', { fatal: true, stream: true } as any)
    let lineBuffer = ''
    let accumulatedBytes = 0
    let sequenceCounter = 0
    let doneReceived = false

    try {
      while (true) {
        let readResult: { done: boolean; value?: Uint8Array }
        try {
          const readPromise = reader.read()
          const abortPromise = new Promise<{ done: boolean; value?: Uint8Array }>((_, reject) => {
            if (controller.signal.aborted) {
              reject(new DOMException('This operation was aborted', 'AbortError'))
              return
            }
            controller.signal.addEventListener(
              'abort',
              () => {
                reject(new DOMException('This operation was aborted', 'AbortError'))
              },
              { once: true }
            )
          })
          readResult = await Promise.race([readPromise, abortPromise])
        } catch (readErr: any) {
          if (cancelled) {
            throw new LocalOllamaStreamError('CANCELLED', 'Stream cancelled')
          }
          if (timedOut) {
            throw new LocalOllamaStreamError('TIMEOUT', 'Stream timed out')
          }
          throw new LocalOllamaStreamError(
            'MALFORMED_STREAM',
            `Stream read error: ${readErr?.message || readErr}`
          )
        }

        const { done, value } = readResult
        if (done) {
          break
        }

        if (value && value.length > 0) {
          resetIdleTimer()

          let decodedChunk: string
          try {
            decodedChunk = decoder.decode(value, { stream: true })
          } catch (decodeErr: any) {
            throw new LocalOllamaStreamError(
              'MALFORMED_STREAM',
              `Multi-byte UTF-8 decoding error: ${decodeErr?.message || decodeErr}`
            )
          }

          lineBuffer += decodedChunk

          const lines = lineBuffer.split('\n')
          lineBuffer = lines.pop() ?? ''

          for (const rawLine of lines) {
            const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine
            if (line.length === 0) {
              continue
            }
            if (line.startsWith(':')) {
              continue
            }
            if (
              line.startsWith('event:') ||
              line.startsWith('id:') ||
              line.startsWith('retry:')
            ) {
              continue
            }
            if (line.startsWith('data:')) {
              const payload = line.slice(5).trim()
              if (doneReceived) {
                throw new LocalOllamaStreamError(
                  'MALFORMED_STREAM',
                  'Received trailing data chunk after [DONE]'
                )
              }
              if (payload === '[DONE]') {
                doneReceived = true
                continue
              }
              let json: any
              try {
                json = JSON.parse(payload)
              } catch {
                throw new LocalOllamaStreamError(
                  'MALFORMED_STREAM',
                  `Malformed JSON in SSE data payload: ${payload}`
                )
              }
              const delta = json?.choices?.[0]?.delta?.content
              if (typeof delta === 'string' && delta.length > 0) {
                const chunkBytes = Buffer.byteLength(delta, 'utf8')
                accumulatedBytes += chunkBytes
                if (accumulatedBytes > maxOutputBytes) {
                  throw new LocalOllamaStreamError(
                    'OUTPUT_LIMIT',
                    `Stream exceeded maximum output limit of ${maxOutputBytes} bytes`
                  )
                }
                yield {
                  delta,
                  sequence: sequenceCounter++,
                }
              }
            } else {
              throw new LocalOllamaStreamError(
                'MALFORMED_STREAM',
                `Unexpected SSE grammar line: ${line}`
              )
            }
          }
        }
      }

      if (lineBuffer.trim().length > 0) {
        throw new LocalOllamaStreamError(
          'MALFORMED_STREAM',
          'Stream ended with incomplete line in buffer'
        )
      }

      if (!doneReceived) {
        throw new LocalOllamaStreamError(
          'MALFORMED_STREAM',
          'Stream terminated without [DONE] token'
        )
      }
    } finally {
      if (idleTimer) clearTimeout(idleTimer)
      clearTimeout(absoluteTimer)
      try {
        await reader.cancel()
      } catch {
        // ignore error during teardown
      } finally {
        try {
          reader.releaseLock()
        } catch {
          // ignore error if already released
        }
      }
    }
  }

  /**
   * Unified @portolan/domain AiProviderAdapter.checkHealth() implementation.
   * Discovers locally installed models via loopback-only /api/tags or /v1/models.
   */
  public async checkHealth(): Promise<AiProviderHealth> {
    const discovered = await this.listModels(1500)
    const models: AiModelDescriptor[] = discovered.models.map((id) => ({
      id,
      displayName: `${id} (Local Ollama)`,
      providerId: this.providerId,
      mode: this.mode,
      capabilities: isOllamaVisionModel(id)
        ? ['CHAT_COMPLETION', 'STREAMING', 'STRUCTURED_JSON', 'VISION']
        : ['CHAT_COMPLETION', 'STREAMING', 'STRUCTURED_JSON'],
      contextWindowTokens: 8192,
    }))
    return {
      providerId: this.providerId,
      mode: this.mode,
      available: discovered.daemonAvailable,
      models,
      reason: discovered.daemonAvailable
        ? discovered.models.length === 0
          ? 'Local Ollama is running, but no models are installed.'
          : undefined
        : discovered.error || 'Local Ollama daemon is not reachable on loopback.',
    }
  }

  /**
   * Unified @portolan/domain AiProviderAdapter.generate() implementation.
   */
  public async generate(request: AiRequest): Promise<AiResponse> {
    if (request.signal?.aborted) {
      throw new LocalOllamaStreamError('CANCELLED', 'Local Ollama request was aborted')
    }
    const res = await this.execute(
      {
        model: request.modelId || this.defaultModel,
        messages: request.messages.map((m) => {
          const images =
            m.parts
              ?.filter((p): p is Extract<typeof p, { type: 'image_base64' }> => p.type === 'image_base64')
              .map((p) => p.dataBase64) ?? []
          return {
            role: m.role,
            content: m.content,
            ...(images.length > 0 ? { images } : {}),
          }
        }),
        temperature: request.temperature,
        maxTokens: request.boundary.maxOutputTokens,
      },
      {
        timeoutMs: Math.max(this.timeoutMs, 90000),
        signal: request.signal,
      }
    )
    if (res.terminationStatus !== 'COMPLETED') {
      throw new LocalOllamaStreamError(
        res.errorTaxonomy === 'CANCELLED'
          ? 'CANCELLED'
          : res.errorTaxonomy === 'MODEL_NOT_FOUND'
          ? 'MODEL_NOT_FOUND'
          : res.errorTaxonomy === 'TIMEOUT'
          ? 'TIMEOUT'
          : 'DAEMON_UNAVAILABLE',
        res.errorMessage || 'Local Ollama execution failed'
      )
    }
    return {
      text: res.outputContent || '',
      modelId: res.actualModel,
      providerId: this.providerId,
      usage: res.tokenUsage
        ? {
            promptTokens: res.tokenUsage.promptTokens,
            completionTokens: res.tokenUsage.completionTokens,
          }
        : undefined,
      latencyMs: res.latencyMs,
    }
  }

  /**
   * Unified @portolan/domain AiProviderAdapter.stream() implementation.
   */
  public async *stream(request: AiRequest): AsyncIterable<AiStreamChunk> {
    const gen = this.streamChat(
      {
        messages: request.messages.map((m) => {
          const images =
            m.parts
              ?.filter((p): p is Extract<typeof p, { type: 'image_base64' }> => p.type === 'image_base64')
              .map((p) => p.dataBase64) ?? []
          return {
            role: m.role,
            content: m.content,
            ...(images.length > 0 ? { images } : {}),
          }
        }),
        model: request.modelId || this.defaultModel,
      },
      {
        signal: request.signal,
        initialLoadTimeoutMs: 90000,
        timeoutMs: 20000,
        absoluteDeadlineMs: 120000,
      }
    )
    for await (const chunk of gen) {
      yield { delta: chunk.delta, done: false }
    }
    yield { delta: '', done: true }
  }
}
