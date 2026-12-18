/**
 * Mode 0 Deterministic Offline Adapter
 *
 * Implements @portolan/domain AiProviderAdapter with zero network egress,
 * zero credentials, and zero external dependencies.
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

export const DETERMINISTIC_PROVIDER_ID = 'deterministic'
export const DETERMINISTIC_MODEL_ID = 'mode-0-deterministic'

export const DETERMINISTIC_MODELS: readonly AiModelDescriptor[] = [
  {
    id: DETERMINISTIC_MODEL_ID,
    displayName: 'Mode 0 Deterministic (Offline)',
    providerId: DETERMINISTIC_PROVIDER_ID,
    mode: 'DETERMINISTIC',
    capabilities: ['CHAT_COMPLETION', 'STREAMING', 'STRUCTURED_JSON'],
    contextWindowTokens: 32000,
  },
]

export class DeterministicMode0Adapter implements AiProviderAdapter {
  public readonly providerId = DETERMINISTIC_PROVIDER_ID
  public readonly mode = 'DETERMINISTIC' as const
  public readonly privacyPolicy: AiPrivacyPolicy = {
    egressAllowed: false,
    requiresExplicitUserConsent: false,
    providerRetainsData: false,
    trainingOptOutGuaranteed: true,
    piiRedactionRequired: false,
  }

  public async checkHealth(): Promise<AiProviderHealth> {
    return {
      providerId: this.providerId,
      mode: this.mode,
      available: true,
      models: DETERMINISTIC_MODELS,
    }
  }

  public async generate(request: AiRequest): Promise<AiResponse> {
    if (request.signal?.aborted) {
      const err = new Error('CANCELLED: Deterministic request was aborted')
      err.name = 'AbortError'
      throw err
    }
    const lastUser = [...request.messages].reverse().find((m) => m.role === 'user')?.content ?? ''
    const summary = lastUser.trim()
      ? `Offline Mode 0 active. Your request ("${lastUser.trim().slice(0, 140)}${lastUser.trim().length > 140 ? '...' : ''}") is handled locally using deterministic workspace grounding.`
      : 'Offline Mode 0 active. Deterministic workspace grounding is enabled.'

    return {
      text: summary,
      modelId: request.modelId || DETERMINISTIC_MODEL_ID,
      providerId: this.providerId,
      usage: {
        promptTokens: 0,
        completionTokens: 0,
      },
      latencyMs: 1,
    }
  }

  public async *stream(request: AiRequest): AsyncIterable<AiStreamChunk> {
    const res = await this.generate(request)
    yield { delta: res.text, done: false }
    yield { delta: '', done: true }
  }
}
