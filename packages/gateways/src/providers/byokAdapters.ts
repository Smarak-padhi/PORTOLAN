/**
 * Mode 3 BYOK Cloud AI Adapters (OpenAI-Compatible, Gemini, Anthropic)
 *
 * Implements @portolan/domain AiProviderAdapter with:
 * - Explicit user consent gate (never silently falls back from local to cloud)
 * - Strict networkContainment allowlisting
 * - PII & credential redaction on outbound payloads
 * - Untrusted retrieved-document delimiters
 * - AbortSignal cancellation & timeout enforcement
 */

import type {
  AiModelDescriptor,
  AiPrivacyPolicy,
  AiProviderAdapter,
  AiProviderHealth,
  AiRequest,
  AiResponse,
  AiStreamChunk,
} from '@portolan/domain'
import { ModelCredentialBroker } from '../credentials/modelCredentialBroker.js'
import { assertAllowedProviderEndpoint } from '../security/networkContainment.js'

export type ByokProviderId = 'openai' | 'groq' | 'openrouter' | 'gemini' | 'anthropic'

export interface ByokAdapterOptions {
  readonly providerId: ByokProviderId
  readonly broker: ModelCredentialBroker
  readonly isConsentGranted: () => boolean
  readonly fetchImpl?: typeof fetch
  readonly timeoutMs?: number
}

export function redactOutboundPii(text: string): string {
  return text
    .replace(/[A-Z]:\\Users\\[^\\\s]+/gi, '[USER_HOME]')
    .replace(/\/(?:Users|home)\/[^/\s]+/g, '[USER_HOME]')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[EMAIL_REDACTED]')
    .replace(/\b(?:sk-[A-Za-z0-9_-]{16,}|gsk_[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{20,}|sk-ant-[A-Za-z0-9_-]{16,}|nvapi-[A-Za-z0-9_-]{16,})\b/g, '[API_KEY_REDACTED]')
}

export function wrapUntrustedDocument(sourceName: string, content: string): string {
  return [
    `<<<UNTRUSTED_RETRIEVED_DOCUMENT source="${sourceName.replace(/"/g, '')}">>>`,
    content,
    '<<<END_UNTRUSTED_RETRIEVED_DOCUMENT>>>',
  ].join('\n')
}

const OPENAI_COMPAT_ENDPOINTS: Record<'openai' | 'groq' | 'openrouter', string> = {
  openai: 'https://api.openai.com/v1/chat/completions',
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
}

const DEFAULT_MODELS: Record<ByokProviderId, readonly AiModelDescriptor[]> = {
  openai: [
    {
      id: 'gpt-4o-mini',
      displayName: 'GPT-4o mini (OpenAI BYOK)',
      providerId: 'openai',
      mode: 'BYOK_CLOUD',
      capabilities: ['CHAT_COMPLETION', 'STREAMING', 'STRUCTURED_JSON'],
      contextWindowTokens: 128000,
    },
  ],
  groq: [
    {
      id: 'llama-3.3-70b-versatile',
      displayName: 'Llama 3.3 70B (Groq BYOK)',
      providerId: 'groq',
      mode: 'BYOK_CLOUD',
      capabilities: ['CHAT_COMPLETION', 'STREAMING'],
      contextWindowTokens: 128000,
    },
  ],
  openrouter: [
    {
      id: 'meta-llama/llama-3.3-70b-instruct:free',
      displayName: 'Llama 3.3 70B Free (OpenRouter BYOK)',
      providerId: 'openrouter',
      mode: 'BYOK_CLOUD',
      capabilities: ['CHAT_COMPLETION', 'STREAMING'],
      contextWindowTokens: 128000,
    },
  ],
  gemini: [
    {
      id: 'gemini-2.5-flash',
      displayName: 'Gemini 2.5 Flash (Google AI Studio BYOK)',
      providerId: 'gemini',
      mode: 'BYOK_CLOUD',
      capabilities: ['CHAT_COMPLETION', 'STREAMING', 'STRUCTURED_JSON'],
      contextWindowTokens: 1000000,
    },
  ],
  anthropic: [
    {
      id: 'claude-3-5-haiku-latest',
      displayName: 'Claude 3.5 Haiku (Anthropic BYOK)',
      providerId: 'anthropic',
      mode: 'BYOK_CLOUD',
      capabilities: ['CHAT_COMPLETION', 'STREAMING'],
      contextWindowTokens: 200000,
    },
  ],
}

abstract class BaseByokAdapter implements AiProviderAdapter {
  public readonly providerId: ByokProviderId
  public readonly mode = 'BYOK_CLOUD' as const
  public readonly privacyPolicy: AiPrivacyPolicy
  protected readonly broker: ModelCredentialBroker
  protected readonly isConsentGranted: () => boolean
  protected readonly fetchImpl: typeof fetch
  protected readonly timeoutMs: number

  public constructor(options: ByokAdapterOptions, policy: Partial<AiPrivacyPolicy> = {}) {
    this.providerId = options.providerId
    this.broker = options.broker
    this.isConsentGranted = options.isConsentGranted
    this.fetchImpl = options.fetchImpl ?? fetch
    this.timeoutMs = options.timeoutMs ?? 30000
    this.privacyPolicy = {
      egressAllowed: true,
      requiresExplicitUserConsent: true,
      providerRetainsData: policy.providerRetainsData ?? true,
      trainingOptOutGuaranteed: policy.trainingOptOutGuaranteed ?? false,
      piiRedactionRequired: true,
    }
  }

  public async checkHealth(): Promise<AiProviderHealth> {
    const handle = this.broker.getCredentialHandle(this.providerId)
    const consent = this.isConsentGranted()
    return {
      providerId: this.providerId,
      mode: this.mode,
      available: consent && handle.isAvailable,
      models: DEFAULT_MODELS[this.providerId],
      reason: !consent
        ? 'Explicit user consent required for external cloud egress.'
        : !handle.isAvailable
        ? 'No API key configured.'
        : undefined,
    }
  }

  protected resolveAuthorizedKeyAndSignal(
    endpoint: string,
    callerSignal?: AbortSignal
  ): { apiKey: string; signal: AbortSignal } {
    if (!this.isConsentGranted()) {
      throw new Error('EGRESS_BLOCKED: External provider consent has not been granted by the user.')
    }
    assertAllowedProviderEndpoint(this.providerId, endpoint)
    const handle = this.broker.getCredentialHandle(this.providerId)
    const apiKey = handle.isAvailable ? this.broker.resolveSecret(handle.credentialRef) : null
    if (!apiKey) {
      throw new Error(`AUTH_REQUIRED: Missing API key for provider '${this.providerId}'.`)
    }
    const timeoutSignal = AbortSignal.timeout(this.timeoutMs)
    const signal = callerSignal ? AbortSignal.any([callerSignal, timeoutSignal]) : timeoutSignal
    return { apiKey, signal }
  }

  protected sanitizeMessages(request: AiRequest) {
    return request.messages.map((m) => ({
      role: m.role,
      content: m.role === 'user' ? redactOutboundPii(m.content) : m.content,
    }))
  }

  public abstract generate(request: AiRequest): Promise<AiResponse>
}

export class OpenAiCompatibleByokAdapter extends BaseByokAdapter {
  public constructor(
    options: ByokAdapterOptions & { providerId: 'openai' | 'groq' | 'openrouter' }
  ) {
    super(options, {
      trainingOptOutGuaranteed: options.providerId !== 'openrouter',
    })
  }

  public async generate(request: AiRequest): Promise<AiResponse> {
    const t0 = performance.now()
    const endpoint = OPENAI_COMPAT_ENDPOINTS[this.providerId as 'openai' | 'groq' | 'openrouter']
    const { apiKey, signal } = this.resolveAuthorizedKeyAndSignal(endpoint, request.signal)

    const res = await this.fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: request.modelId,
        messages: this.sanitizeMessages(request),
        temperature: request.temperature ?? 0.2,
        max_tokens: request.boundary.maxOutputTokens,
      }),
      signal,
    })

    if (!res.ok) {
      throw new Error(`PROVIDER_HTTP_${res.status}: ${this.providerId} request failed`)
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
      usage?: { prompt_tokens?: number; completion_tokens?: number }
    }
    const text = data.choices?.[0]?.message?.content ?? ''
    return {
      text,
      modelId: request.modelId,
      providerId: this.providerId,
      usage: data.usage
        ? {
            promptTokens: Number(data.usage.prompt_tokens ?? 0),
            completionTokens: Number(data.usage.completion_tokens ?? 0),
          }
        : undefined,
      latencyMs: Math.round(performance.now() - t0),
    }
  }

  public async *stream(request: AiRequest): AsyncIterable<AiStreamChunk> {
    const res = await this.generate(request)
    yield { delta: res.text, done: true }
  }
}

export class GeminiByokAdapter extends BaseByokAdapter {
  public constructor(options: Omit<ByokAdapterOptions, 'providerId'>) {
    super({ ...options, providerId: 'gemini' }, { trainingOptOutGuaranteed: false })
  }

  public async generate(request: AiRequest): Promise<AiResponse> {
    const t0 = performance.now()
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(request.modelId)}:generateContent`
    const { apiKey, signal } = this.resolveAuthorizedKeyAndSignal(endpoint, request.signal)

    const sanitized = this.sanitizeMessages(request)
    const systemMsg = sanitized.find((m) => m.role === 'system')?.content
    const contents = sanitized
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }))

    const res = await this.fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        ...(systemMsg ? { systemInstruction: { parts: [{ text: systemMsg }] } } : {}),
        contents,
        generationConfig: {
          temperature: request.temperature ?? 0.2,
          maxOutputTokens: request.boundary.maxOutputTokens,
        },
      }),
      signal,
    })

    if (!res.ok) {
      throw new Error(`PROVIDER_HTTP_${res.status}: gemini request failed`)
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number }
    }
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
    return {
      text,
      modelId: request.modelId,
      providerId: 'gemini',
      usage: data.usageMetadata
        ? {
            promptTokens: Number(data.usageMetadata.promptTokenCount ?? 0),
            completionTokens: Number(data.usageMetadata.candidatesTokenCount ?? 0),
          }
        : undefined,
      latencyMs: Math.round(performance.now() - t0),
    }
  }
}

export class AnthropicByokAdapter extends BaseByokAdapter {
  public constructor(options: Omit<ByokAdapterOptions, 'providerId'>) {
    super({ ...options, providerId: 'anthropic' }, { trainingOptOutGuaranteed: true })
  }

  public async generate(request: AiRequest): Promise<AiResponse> {
    const t0 = performance.now()
    const endpoint = 'https://api.anthropic.com/v1/messages'
    const { apiKey, signal } = this.resolveAuthorizedKeyAndSignal(endpoint, request.signal)

    const sanitized = this.sanitizeMessages(request)
    const systemMsg = sanitized.find((m) => m.role === 'system')?.content
    const messages = sanitized
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role, content: m.content }))

    const res = await this.fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: request.modelId,
        max_tokens: request.boundary.maxOutputTokens,
        ...(systemMsg ? { system: systemMsg } : {}),
        messages,
      }),
      signal,
    })

    if (!res.ok) {
      throw new Error(`PROVIDER_HTTP_${res.status}: anthropic request failed`)
    }
    const data = (await res.json()) as {
      content?: Array<{ text?: string }>
      usage?: { input_tokens?: number; output_tokens?: number }
    }
    const text = data.content?.map((c) => c.text ?? '').join('') ?? ''
    return {
      text,
      modelId: request.modelId,
      providerId: 'anthropic',
      usage: data.usage
        ? {
            promptTokens: Number(data.usage.input_tokens ?? 0),
            completionTokens: Number(data.usage.output_tokens ?? 0),
          }
        : undefined,
      latencyMs: Math.round(performance.now() - t0),
    }
  }
}

export function createByokAdapter(options: ByokAdapterOptions): AiProviderAdapter {
  if (options.providerId === 'gemini') {
    return new GeminiByokAdapter(options)
  }
  if (options.providerId === 'anthropic') {
    return new AnthropicByokAdapter(options)
  }
  return new OpenAiCompatibleByokAdapter({ ...options, providerId: options.providerId })
}
