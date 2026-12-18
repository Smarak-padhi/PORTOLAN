/**
 * Portolan Unified Production AI Router Service (Phase 11B + 11C)
 *
 * Consolidates all AI dispatch behind @portolan/domain's AiProviderAdapter:
 * - deterministic (Mode 0 offline default)
 * - local-ollama (Mode 2 loopback-only)
 * - chatgpt-siwc (Phase 11C Official Sign in with ChatGPT /v1/responses)
 * - openai, groq, openrouter, gemini, anthropic (Mode 3 BYOK)
 *
 * Enforces:
 * - Explicit persistent consent for any cloud egress
 * - Zero silent fallback from local/offline to cloud
 * - Fail-closed spending caps (monthly + session)
 * - Context budgeting & token/cost telemetry
 * - AbortSignal cancellation & SSE streaming
 */

import {
  applyContextBudget,
  estimateCostUsd,
  estimateMessagesTokens,
  estimateTokenCount,
  type AiContentPart,
  type AiContextBoundary,
  type AiImageMimeType,
  type AiMessage,
  type AiProviderAdapter,
  type AiProviderHealth,
  type AiProviderId,
  type AiProviderProfileSettings,
  type AiRequest,
  type AiResponse,
  type AiStreamChunk,
  type AiUsageSummary,
} from '@portolan/domain'
import {
  AiGatewayError,
  ChatGptSiwcAdapter,
  createByokAdapter,
  DeterministicMode0Adapter,
  LocalOllamaAdapter,
  LocalOllamaStreamError,
  ModelCredentialBroker,
  SiwcAuthService,
  type ByokProviderId,
  type SiwcPublicStatus,
} from '@gravitas/gateways'
import type {
  AssignmentAnalysisLlmClient,
  LlmCompletionRequest,
} from '../analyzer/llmClient.js'
import { AnalysisLlmError } from '../analyzer/llmClient.js'
import type { CompanionAiSynthesisClient } from '../companion/contextService.js'
import type { AiConfigStorage } from './aiConfigStorage.js'

export type AiCallerSurface =
  | 'tutor'
  | 'analyzer'
  | 'companion'
  | 'project-mentor'
  | 'career-interview'
  | 'multimodal-vision'
  | 'test-connection'
  | 'general'

export interface AnalyzeMultimodalInput {
  readonly prompt: string
  readonly images: readonly {
    readonly mimeType: AiImageMimeType
    readonly dataBase64: string
    readonly label?: string
  }[]
  readonly providerId?: AiProviderId
  readonly modelId?: string
  readonly multimodalConsent?: boolean
  readonly documentId?: string
  readonly pageNumber?: number
  readonly signal?: AbortSignal
}

export interface AiRouterServiceOptions {
  readonly configStorage: AiConfigStorage
  readonly broker: ModelCredentialBroker
  readonly siwcAuthService: SiwcAuthService
  readonly ollamaAdapter?: LocalOllamaAdapter
  readonly fetchImpl?: typeof fetch
  readonly isSafeStorageAvailable?: () => boolean
}

const DEFAULT_BOUNDARY: AiContextBoundary = {
  maxContextTokens: 16000,
  maxOutputTokens: 2048,
  allowPrivateDocuments: true,
  requireSourceCitations: true,
}

const BYOK_IDS: readonly ByokProviderId[] = [
  'openai',
  'groq',
  'openrouter',
  'gemini',
  'anthropic',
]

export class AiRouterService
  implements AssignmentAnalysisLlmClient, CompanionAiSynthesisClient
{
  private readonly configStorage: AiConfigStorage
  private readonly broker: ModelCredentialBroker
  private readonly siwcAuthService: SiwcAuthService
  private readonly ollamaAdapter: LocalOllamaAdapter
  private readonly deterministicAdapter: DeterministicMode0Adapter
  private readonly fetchImpl?: typeof fetch
  private readonly safeStorageAvailableFn: () => boolean

  public constructor(options: AiRouterServiceOptions) {
    this.configStorage = options.configStorage
    this.broker = options.broker
    this.siwcAuthService = options.siwcAuthService
    this.ollamaAdapter = options.ollamaAdapter ?? new LocalOllamaAdapter()
    this.deterministicAdapter = new DeterministicMode0Adapter()
    this.fetchImpl = options.fetchImpl
    this.safeStorageAvailableFn = options.isSafeStorageAvailable ?? (() => true)
  }

  public getConfigStorage(): AiConfigStorage {
    return this.configStorage
  }

  public getSiwcAuthService(): SiwcAuthService {
    return this.siwcAuthService
  }

  public getBroker(): ModelCredentialBroker {
    return this.broker
  }

  public isSafeStorageAvailable(): boolean {
    return this.safeStorageAvailableFn()
  }

  public isDeterministicMode0 = (): boolean => {
    return this.configStorage.getSettings().activeProviderId === 'deterministic'
  }

  public getSettings(): AiProviderProfileSettings {
    return this.configStorage.getSettings()
  }

  public updateSettings(patch: Parameters<AiConfigStorage['saveSettings']>[0]): AiProviderProfileSettings {
    return this.configStorage.saveSettings(patch)
  }

  public getUsageSummary(): AiUsageSummary {
    return this.configStorage.getUsageSummary()
  }

  public getSiwcStatus(): SiwcPublicStatus {
    return this.siwcAuthService.getPublicStatus()
  }

  public getAdapter(providerId: AiProviderId): AiProviderAdapter {
    if (providerId === 'deterministic') {
      return this.deterministicAdapter
    }
    if (providerId === 'local-ollama') {
      return this.ollamaAdapter
    }
    if (providerId === 'chatgpt-siwc') {
      return new ChatGptSiwcAdapter({
        authService: this.siwcAuthService,
        broker: this.broker,
        isConsentGranted: () => this.configStorage.isConsentGranted('chatgpt-siwc'),
        fetchImpl: this.fetchImpl,
      })
    }
    if (BYOK_IDS.includes(providerId as ByokProviderId)) {
      return createByokAdapter({
        providerId: providerId as ByokProviderId,
        broker: this.broker,
        isConsentGranted: () => this.configStorage.isConsentGranted(providerId),
        fetchImpl: this.fetchImpl,
      })
    }
    return this.deterministicAdapter
  }

  public async listAllProviderHealth(): Promise<readonly AiProviderHealth[]> {
    const ids: readonly AiProviderId[] = [
      'deterministic',
      'local-ollama',
      'chatgpt-siwc',
      'openai',
      'groq',
      'openrouter',
      'gemini',
      'anthropic',
    ]
    return Promise.all(ids.map((id) => this.getAdapter(id).checkHealth()))
  }

  public async testConnection(providerId: AiProviderId): Promise<{
    readonly providerId: AiProviderId
    readonly ok: boolean
    readonly message: string
    readonly health: AiProviderHealth
  }> {
    const adapter = this.getAdapter(providerId)
    const health = await adapter.checkHealth()
    if (!health.available) {
      return {
        providerId,
        ok: false,
        message: health.reason || `${providerId} is not ready.`,
        health,
      }
    }

    if (providerId === 'deterministic') {
      return {
        providerId,
        ok: true,
        message: 'Mode 0 Deterministic offline engine is ready.',
        health,
      }
    }

    if (providerId === 'local-ollama') {
      return {
        providerId,
        ok: health.models.length > 0,
        message:
          health.models.length > 0
            ? `Local Ollama connected (${health.models.length} model(s) discovered).`
            : 'Ollama daemon is running, but no models are installed.',
        health,
      }
    }

    const testModel = health.models[0]?.id || this.getSettings().activeModelId
    try {
      const res = await this.generate({
        providerId,
        caller: 'test-connection',
        request: {
          modelId: testModel,
          messages: [{ role: 'user', content: 'Reply with OK.' }],
          temperature: 0,
          boundary: {
            maxContextTokens: 512,
            maxOutputTokens: 16,
            allowPrivateDocuments: false,
            requireSourceCitations: false,
          },
        },
      })
      return {
        providerId,
        ok: true,
        message: `Connected to ${providerId} (${res.modelId}) in ${res.latencyMs}ms.`,
        health,
      }
    } catch (err: any) {
      return {
        providerId,
        ok: false,
        message: this.broker.redactSensitive(err?.message || 'Connection test failed.'),
        health,
      }
    }
  }

  private requestContainsImages(messages: readonly AiMessage[]): boolean {
    return messages.some((m) => m.parts?.some((p) => p.type === 'image_base64'))
  }

  private async assertVisionCapability(
    providerId: AiProviderId,
    modelId: string
  ): Promise<void> {
    if (providerId === 'deterministic') {
      throw new AiGatewayError(
        'EGRESS_BLOCKED',
        'Mode 0 Deterministic engine does not support VISION capability. Select a vision-capable local Ollama or consented cloud provider.'
      )
    }
    const adapter = this.getAdapter(providerId)
    const health = await adapter.checkHealth()
    const matched = health.models.find((m) => m.id === modelId)
    if (matched) {
      if (!matched.capabilities.includes('VISION')) {
        throw new AiGatewayError(
          'EGRESS_BLOCKED',
          `Model '${modelId}' on provider '${providerId}' lacks VISION capability.`
        )
      }
      return
    }
    const anyVision = health.models.some((m) => m.capabilities.includes('VISION'))
    if (!anyVision) {
      throw new AiGatewayError(
        'EGRESS_BLOCKED',
        `Provider '${providerId}' does not expose VISION capability.`
      )
    }
  }

  private assertPreDispatchGuards(
    providerId: AiProviderId,
    options?: {
      readonly hasImages?: boolean
      readonly multimodalConsent?: boolean
    }
  ): void {
    const adapter = this.getAdapter(providerId)
    if (adapter.privacyPolicy.egressAllowed && !this.configStorage.isConsentGranted(providerId)) {
      throw new AiGatewayError(
        'EGRESS_BLOCKED',
        `Explicit user consent is required before sending data to '${providerId}'.`
      )
    }
    if (options?.hasImages && adapter.privacyPolicy.egressAllowed) {
      const hasMultimodalConsent =
        options.multimodalConsent === true || this.configStorage.isMultimodalConsentGranted()
      if (!hasMultimodalConsent) {
        throw new AiGatewayError(
          'EGRESS_BLOCKED',
          `Explicit multimodal data-egress consent is required before sending page images or diagrams to '${providerId}'.`
        )
      }
    }

    // Fail-closed spending limit check for metered BYOK cloud providers
    if (BYOK_IDS.includes(providerId as ByokProviderId)) {
      const settings = this.configStorage.getSettings()
      if (settings.monthlySpendLimitUsd !== null && settings.monthlySpendLimitUsd >= 0) {
        const monthlySpend = this.configStorage.getCurrentMonthSpendUsd()
        if (monthlySpend >= settings.monthlySpendLimitUsd) {
          throw new AiGatewayError(
            'SPENDING_LIMIT_EXCEEDED',
            `Monthly spending limit ($${settings.monthlySpendLimitUsd.toFixed(2)}) reached ($${monthlySpend.toFixed(4)} used).`
          )
        }
      }
      if (settings.sessionSpendLimitUsd !== null && settings.sessionSpendLimitUsd >= 0) {
        const sessionSpend = this.configStorage.getSessionSpendUsd()
        if (sessionSpend >= settings.sessionSpendLimitUsd) {
          throw new AiGatewayError(
            'SPENDING_LIMIT_EXCEEDED',
            `Session spending limit ($${settings.sessionSpendLimitUsd.toFixed(2)}) reached ($${sessionSpend.toFixed(4)} used).`
          )
        }
      }
    }
  }

  private async resolveModelForProvider(
    providerId: AiProviderId,
    requestedModel?: string
  ): Promise<string> {
    if (requestedModel && requestedModel.trim()) {
      return requestedModel.trim()
    }
    const settings = this.configStorage.getSettings()
    if (settings.activeProviderId === providerId && settings.activeModelId.trim()) {
      if (providerId === 'deterministic' || settings.activeModelId !== 'mode-0-deterministic') {
        return settings.activeModelId.trim()
      }
    }
    const health = await this.getAdapter(providerId).checkHealth()
    if (health.models.length > 0) {
      return health.models[0]!.id
    }
    return providerId === 'local-ollama' ? 'llama3.2' : 'gpt-4o-mini'
  }

  private getEffectiveBoundary(
    providerId: AiProviderId,
    boundary: AiContextBoundary
  ): AiContextBoundary {
    if (providerId === 'local-ollama') {
      return {
        ...boundary,
        maxContextTokens: Math.min(boundary.maxContextTokens, 14000),
      }
    }
    return boundary
  }

  private isFallbackEligibleError(err: unknown): boolean {
    if (err instanceof AiGatewayError) {
      return err.code !== 'CANCELLED'
    }
    if (err instanceof LocalOllamaStreamError) {
      return err.code !== 'CANCELLED'
    }
    return (err as any)?.name !== 'AbortError'
  }

  public async generate(params: {
    readonly request: Omit<AiRequest, 'modelId'> & { readonly modelId?: string }
    readonly providerId?: AiProviderId
    readonly caller?: AiCallerSurface
    readonly multimodalConsent?: boolean
  }): Promise<AiResponse> {
    const settings = this.configStorage.getSettings()
    const providerId = params.providerId ?? settings.activeProviderId
    const caller = params.caller ?? 'general'

    if (params.request.signal?.aborted) {
      throw new AiGatewayError('CANCELLED', 'Request was cancelled before dispatch')
    }

    const hasImages = this.requestContainsImages(params.request.messages)

    // Zero silent fallback: pre-dispatch guards fail closed for the selected provider
    try {
      this.assertPreDispatchGuards(providerId, {
        hasImages,
        multimodalConsent: params.multimodalConsent,
      })

      const modelId = await this.resolveModelForProvider(providerId, params.request.modelId)
      if (hasImages) {
        await this.assertVisionCapability(providerId, modelId)
      }
      const effectiveBoundary = this.getEffectiveBoundary(providerId, params.request.boundary)
      const budgeted = applyContextBudget(params.request.messages, effectiveBoundary)
      const adapter = this.getAdapter(providerId)

      const response = await adapter.generate({
        ...params.request,
        modelId,
        boundary: effectiveBoundary,
        messages: budgeted.messages,
      })

      const promptTokens = response.usage?.promptTokens ?? budgeted.estimatedInputTokens
      const completionTokens = response.usage?.completionTokens ?? estimateTokenCount(response.text)
      const estimatedCostUsd = estimateCostUsd(providerId, modelId, promptTokens, completionTokens)

      this.configStorage.recordUsage({
        providerId,
        modelId,
        caller,
        promptTokens,
        completionTokens,
        estimatedCostUsd,
        latencyMs: response.latencyMs,
      })

      return {
        ...response,
        usage: {
          promptTokens,
          completionTokens,
        },
      }
    } catch (err) {
      // Explicit consent-safe fallback: only when user enabled allowExplicitFallback,
      // and ONLY falls back downward to offline Mode 0 (never silently to cloud, never for multimodal images).
      if (
        !hasImages &&
        settings.allowExplicitFallback &&
        providerId !== 'deterministic' &&
        !params.request.signal?.aborted &&
        this.isFallbackEligibleError(err)
      ) {
        return this.generate({
          ...params,
          providerId: 'deterministic',
          request: {
            ...params.request,
            modelId: 'mode-0-deterministic',
          },
        })
      }
      throw err
    }
  }

  public async *stream(params: {
    readonly request: Omit<AiRequest, 'modelId'> & { readonly modelId?: string }
    readonly providerId?: AiProviderId
    readonly caller?: AiCallerSurface
  }): AsyncIterable<AiStreamChunk> {
    const settings = this.configStorage.getSettings()
    const providerId = params.providerId ?? settings.activeProviderId
    const caller = params.caller ?? 'general'

    if (params.request.signal?.aborted) {
      throw new AiGatewayError('CANCELLED', 'Stream was cancelled before dispatch')
    }

    const hasImages = this.requestContainsImages(params.request.messages)

    try {
      this.assertPreDispatchGuards(providerId, { hasImages })

      const modelId = await this.resolveModelForProvider(providerId, params.request.modelId)
      if (hasImages) {
        await this.assertVisionCapability(providerId, modelId)
      }
      const effectiveBoundary = this.getEffectiveBoundary(providerId, params.request.boundary)
      const budgeted = applyContextBudget(params.request.messages, effectiveBoundary)
      const adapter = this.getAdapter(providerId)

      const t0 = performance.now()
      let accumulated = ''

      if (adapter.stream) {
        const iterable = adapter.stream({
          ...params.request,
          modelId,
          boundary: effectiveBoundary,
          messages: budgeted.messages,
        })
        for await (const chunk of iterable) {
          if (chunk.delta) {
            accumulated += chunk.delta
          }
          yield chunk
        }
      } else {
        const res = await adapter.generate({
          ...params.request,
          modelId,
          boundary: effectiveBoundary,
          messages: budgeted.messages,
        })
        accumulated = res.text
        yield { delta: res.text, done: false }
        yield { delta: '', done: true }
      }

      const promptTokens = budgeted.estimatedInputTokens
      const completionTokens = estimateTokenCount(accumulated)
      const estimatedCostUsd = estimateCostUsd(providerId, modelId, promptTokens, completionTokens)

      this.configStorage.recordUsage({
        providerId,
        modelId,
        caller,
        promptTokens,
        completionTokens,
        estimatedCostUsd,
        latencyMs: Math.round(performance.now() - t0),
      })
    } catch (err) {
      if (
        !hasImages &&
        settings.allowExplicitFallback &&
        providerId !== 'deterministic' &&
        !params.request.signal?.aborted &&
        this.isFallbackEligibleError(err)
      ) {
        yield* this.stream({
          ...params,
          providerId: 'deterministic',
          request: {
            ...params.request,
            modelId: 'mode-0-deterministic',
          },
        })
        return
      }
      throw err
    }
  }

  /**
   * Consent-gated multimodal analysis for scanned PDFs, diagrams, handwritten notes, and equations.
   * Fails closed with EGRESS_BLOCKED if consent is missing or provider/model lacks VISION capability.
   */
  public async analyzeMultimodal(input: AnalyzeMultimodalInput): Promise<AiResponse & {
    readonly documentId?: string
    readonly pageNumber?: number
  }> {
    if (input.signal?.aborted) {
      throw new AiGatewayError('CANCELLED', 'Multimodal analysis was cancelled before dispatch')
    }
    if (!input.images || input.images.length === 0) {
      throw new AiGatewayError('INVALID_RESPONSE', 'At least one image is required for multimodal analysis')
    }

    const settings = this.configStorage.getSettings()
    const providerId = input.providerId ?? settings.activeProviderId
    this.assertPreDispatchGuards(providerId, {
      hasImages: true,
      multimodalConsent: input.multimodalConsent,
    })

    const modelId = await this.resolveModelForProvider(providerId, input.modelId)
    await this.assertVisionCapability(providerId, modelId)

    const contextHeader = [
      input.documentId ? `Document ID: ${input.documentId}` : null,
      input.pageNumber ? `Page: ${input.pageNumber}` : null,
    ]
      .filter(Boolean)
      .join(' | ')

    const promptText = contextHeader ? `[${contextHeader}]\n${input.prompt}` : input.prompt
    const parts: AiContentPart[] = [
      { type: 'text', text: promptText },
      ...input.images.map((img) => ({
        type: 'image_base64' as const,
        mimeType: img.mimeType,
        dataBase64: img.dataBase64,
        ...(img.label ? { label: img.label } : {}),
      })),
    ]

    const messages: AiMessage[] = [
      {
        role: 'system',
        content:
          'You are Portolan Multimodal Engineering Companion. Analyze the provided diagram, equation, scanned page, or handwritten note accurately. Separate verified visual observations from inferences and note any illegible or uncertain regions.',
      },
      {
        role: 'user',
        content: promptText,
        parts,
      },
    ]

    const response = await this.generate({
      providerId,
      caller: 'multimodal-vision',
      multimodalConsent: input.multimodalConsent,
      request: {
        modelId,
        messages,
        temperature: 0.2,
        boundary: {
          maxContextTokens: 16000,
          maxOutputTokens: 2048,
          allowPrivateDocuments: true,
          requireSourceCitations: true,
        },
        signal: input.signal,
      },
    })

    return {
      ...response,
      ...(input.documentId !== undefined ? { documentId: input.documentId } : {}),
      ...(input.pageNumber !== undefined ? { pageNumber: input.pageNumber } : {}),
    }
  }

  /**
   * Clean surface hook for Project Mentor, Career Interview, Tutor, Analyzer, and Companion.
   */
  public async generateForSurface(
    surface: AiCallerSurface,
    messages: readonly AiMessage[],
    options?: {
      readonly modelId?: string
      readonly temperature?: number
      readonly boundary?: AiContextBoundary
      readonly signal?: AbortSignal
    }
  ): Promise<AiResponse> {
    return this.generate({
      caller: surface,
      request: {
        modelId: options?.modelId,
        messages,
        temperature: options?.temperature,
        boundary: options?.boundary ?? DEFAULT_BOUNDARY,
        signal: options?.signal,
      },
    })
  }

  public asAnalysisLlmClient(caller: AiCallerSurface): AssignmentAnalysisLlmClient {
    return {
      isDeterministicMode0: this.isDeterministicMode0,
      complete: (req) => this.completeWithCaller(req, caller),
    }
  }

  /**
   * AssignmentAnalysisLlmClient implementation for SocraticTutorEngine & AssignmentBreakerEngine.
   * Preserves deterministic Mode 0 behavior and maps errors cleanly to AnalysisLlmError.
   */
  public async complete(req: LlmCompletionRequest): Promise<string> {
    return this.completeWithCaller(req, 'tutor')
  }

  private async completeWithCaller(
    req: LlmCompletionRequest,
    caller: AiCallerSurface
  ): Promise<string> {
    if (req.signal?.aborted) {
      throw new AnalysisLlmError('CANCELLED', 'Operation was aborted before starting')
    }

    const settings = this.configStorage.getSettings()
    const providerId = settings.activeProviderId

    try {
      let accumulated = ''
      const stream = this.stream({
        providerId,
        caller,
        request: {
          modelId: req.model,
          messages: req.messages,
          boundary: {
            maxContextTokens: Math.max(8192, estimateMessagesTokens(req.messages) + 2048),
            maxOutputTokens: 2048,
            allowPrivateDocuments: true,
            requireSourceCitations: true,
          },
          signal: req.signal,
        },
      })

      for await (const chunk of stream) {
        accumulated += chunk.delta
      }

      if (!accumulated.trim()) {
        throw new AnalysisLlmError('EMPTY_RESPONSE', 'Model returned an empty response')
      }
      return accumulated
    } catch (err: any) {
      if (err instanceof AnalysisLlmError) {
        throw err
      }
      if (err instanceof LocalOllamaStreamError) {
        if (err.code === 'MODEL_NOT_FOUND') {
          throw new AnalysisLlmError('MODEL_NOT_FOUND', err.message)
        }
        if (err.code === 'DAEMON_UNAVAILABLE') {
          throw new AnalysisLlmError('MODEL_UNAVAILABLE', err.message)
        }
        if (err.code === 'TIMEOUT') {
          throw new AnalysisLlmError('TIMEOUT', 'Model generation timed out')
        }
        if (err.code === 'CANCELLED') {
          throw new AnalysisLlmError('CANCELLED', 'Model generation was cancelled')
        }
        if (err.code === 'VALIDATION_FAILED') {
          throw new AnalysisLlmError('VALIDATION_FAILED', err.message)
        }
        throw new AnalysisLlmError('STREAM_ERROR', err.message)
      }
      if (err instanceof AiGatewayError) {
        if (err.code === 'CANCELLED') {
          throw new AnalysisLlmError('CANCELLED', err.message)
        }
        if (err.code === 'TIMEOUT') {
          throw new AnalysisLlmError('TIMEOUT', err.message)
        }
        if (err.code === 'UNAVAILABLE') {
          throw new AnalysisLlmError('MODEL_UNAVAILABLE', err.message)
        }
        throw new AnalysisLlmError(err.code, err.message)
      }
      if (err?.name === 'AbortError' || req.signal?.aborted) {
        throw new AnalysisLlmError('CANCELLED', 'Operation was cancelled')
      }
      throw new AnalysisLlmError('INTERNAL_ERROR', this.broker.redactSensitive(err?.message || String(err)))
    }
  }

  /**
   * CompanionAiSynthesisClient implementation for CompanionContextService.
   * Note: When activeProviderId is 'deterministic', returns empty string so
   * CompanionContextService uses its rich MODE_0_DETERMINISTIC grounded answer.
   */
  public async synthesize(params: {
    readonly systemPrompt: string
    readonly userPrompt: string
  }): Promise<string> {
    const settings = this.configStorage.getSettings()
    if (settings.activeProviderId === 'deterministic') {
      return ''
    }
    const res = await this.generate({
      caller: 'companion',
      request: {
        messages: [
          { role: 'system', content: params.systemPrompt },
          { role: 'user', content: params.userPrompt },
        ],
        temperature: 0.2,
        boundary: {
          maxContextTokens: 16000,
          maxOutputTokens: 1024,
          allowPrivateDocuments: true,
          requireSourceCitations: true,
        },
      },
    })
    return res.text
  }
}
