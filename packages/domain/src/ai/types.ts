/**
 * Provider-Independent AI Foundation Interfaces
 *
 * Strictly zero Electron, Node.js, SQLite, or vendor SDK dependencies.
 */

export type AiProviderId =
  | 'deterministic'
  | 'local-ollama'
  | 'chatgpt-siwc'
  | 'openai'
  | 'groq'
  | 'openrouter'
  | 'gemini'
  | 'anthropic'

export type AiMode =
  | 'DETERMINISTIC'
  | 'LOCAL_MICRO'
  | 'LOCAL_LLM'
  | 'BYOK_CLOUD'
  | 'MANAGED'

export type AiCapability =
  | 'CHAT_COMPLETION'
  | 'STREAMING'
  | 'EMBEDDINGS'
  | 'TOOL_CALLING'
  | 'STRUCTURED_JSON'
  | 'REASONING'
  | 'RESPONSES_API'
  | 'VISION'

export interface AiPrivacyPolicy {
  readonly egressAllowed: boolean
  readonly requiresExplicitUserConsent: boolean
  readonly providerRetainsData: boolean
  readonly trainingOptOutGuaranteed: boolean
  readonly piiRedactionRequired: boolean
}

export interface AiModelDescriptor {
  readonly id: string
  readonly displayName: string
  readonly providerId: string
  readonly mode: AiMode
  readonly capabilities: readonly AiCapability[]
  readonly contextWindowTokens: number
  readonly estimatedRamMb?: number
}

export interface AiContextBoundary {
  readonly maxContextTokens: number
  readonly maxOutputTokens: number
  readonly allowPrivateDocuments: boolean
  readonly requireSourceCitations: boolean
}

export type AiImageMimeType = 'image/png' | 'image/jpeg' | 'image/webp'

export type AiContentPart =
  | { readonly type: 'text'; readonly text: string }
  | {
      readonly type: 'image_base64'
      readonly mimeType: AiImageMimeType
      readonly dataBase64: string
      readonly label?: string
    }

export interface AiMessage {
  readonly role: 'system' | 'user' | 'assistant'
  readonly content: string
  readonly parts?: readonly AiContentPart[]
}

export interface AiRequest {
  readonly modelId: string
  readonly messages: readonly AiMessage[]
  readonly temperature?: number
  readonly boundary: AiContextBoundary
  readonly signal?: AbortSignal
}

export interface AiResponse {
  readonly text: string
  readonly modelId: string
  readonly providerId: string
  readonly usage?: {
    readonly promptTokens: number
    readonly completionTokens: number
  }
  readonly latencyMs: number
}

export interface AiStreamChunk {
  readonly delta: string
  readonly done: boolean
}

export type AiProviderErrorCode =
  | 'UNAVAILABLE'
  | 'AUTH_REQUIRED'
  | 'RATE_LIMITED'
  | 'CONTEXT_EXCEEDED'
  | 'EGRESS_BLOCKED'
  | 'SPENDING_LIMIT_EXCEEDED'
  | 'CANCELLED'
  | 'TIMEOUT'
  | 'INVALID_RESPONSE'

export interface AiProviderError {
  readonly code: AiProviderErrorCode
  readonly message: string
  readonly retryable: boolean
  readonly retryAfterMs?: number
}

export interface AiProviderHealth {
  readonly providerId: string
  readonly mode: AiMode
  readonly available: boolean
  readonly models: readonly AiModelDescriptor[]
  readonly reason?: string
}

export interface AiProviderAdapter {
  readonly providerId: string
  readonly mode: AiMode
  readonly privacyPolicy: AiPrivacyPolicy
  checkHealth(): Promise<AiProviderHealth>
  generate(request: AiRequest): Promise<AiResponse>
  stream?(request: AiRequest): AsyncIterable<AiStreamChunk>
}

export interface AiProviderProfileSettings {
  readonly activeProviderId: AiProviderId
  readonly activeModelId: string
  readonly consentByProvider: Readonly<Partial<Record<AiProviderId, boolean>>>
  readonly multimodalConsent?: boolean
  readonly monthlySpendLimitUsd: number | null
  readonly sessionSpendLimitUsd: number | null
  readonly allowExplicitFallback: boolean
  readonly updatedAt: string
}

export interface AiUsageRecord {
  readonly id: string
  readonly providerId: AiProviderId
  readonly modelId: string
  readonly caller: string
  readonly promptTokens: number
  readonly completionTokens: number
  readonly estimatedCostUsd: number
  readonly latencyMs: number
  readonly createdAt: string
}

export interface AiUsageSummary {
  readonly totalPromptTokens: number
  readonly totalCompletionTokens: number
  readonly totalEstimatedCostUsd: number
  readonly monthlyEstimatedCostUsd: number
  readonly sessionEstimatedCostUsd: number
  readonly requestCount: number
  readonly byProvider: Readonly<
    Record<
      string,
      {
        readonly requestCount: number
        readonly promptTokens: number
        readonly completionTokens: number
        readonly estimatedCostUsd: number
      }
    >
  >
}

export interface AiContextBudgetResult {
  readonly messages: readonly AiMessage[]
  readonly estimatedInputTokens: number
  readonly truncated: boolean
  readonly omittedMessagesCount: number
}
