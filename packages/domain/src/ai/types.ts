/**
 * Provider-Independent AI Foundation Interfaces
 *
 * Strictly zero Electron, Node.js, SQLite, or vendor SDK dependencies.
 */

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

export interface AiMessage {
  readonly role: 'system' | 'user' | 'assistant'
  readonly content: string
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
  | 'CANCELLED'
  | 'TIMEOUT'
  | 'INVALID_RESPONSE'

export interface AiProviderError {
  readonly code: AiProviderErrorCode
  readonly message: string
  readonly retryable: boolean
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
