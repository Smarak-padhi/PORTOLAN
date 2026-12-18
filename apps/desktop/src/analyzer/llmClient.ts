/**
 * REBASE-IMPLEMENTATION-002: Assignment Breaker Engine & Grounded Analysis
 * LLM Client Abstraction & Local Ollama Implementation
 */

import { LocalOllamaAdapter, LocalOllamaStreamError } from '@gravitas/gateways'

export interface LlmChatMessage {
  readonly role: 'system' | 'user' | 'assistant'
  readonly content: string
}

export interface LlmCompletionRequest {
  readonly messages: readonly LlmChatMessage[]
  readonly model?: string
  readonly signal?: AbortSignal
  readonly timeoutMs?: number
}

export interface AssignmentAnalysisLlmClient {
  complete(req: LlmCompletionRequest): Promise<string>
  isDeterministicMode0?: () => boolean
}

export class AnalysisLlmError extends Error {
  public readonly code: string
  public constructor(code: string, message: string) {
    super(message)
    this.name = 'AnalysisLlmError'
    this.code = code
  }
}

/**
 * Production implementation using local Ollama adapter.
 * Streams local tokens and accumulates full response in memory.
 */
export class OllamaAnalysisLlmClient implements AssignmentAnalysisLlmClient {
  private readonly adapter: LocalOllamaAdapter

  public constructor(adapter?: LocalOllamaAdapter) {
    this.adapter = adapter || new LocalOllamaAdapter()
  }

  public async complete(req: LlmCompletionRequest): Promise<string> {
    if (req.signal?.aborted) {
      throw new AnalysisLlmError('CANCELLED', 'Operation was aborted before starting')
    }

    try {
      let modelToUse = req.model
      if (!modelToUse && !process.env['LOCAL_LLM_MODEL']) {
        const discovered = await this.adapter.listModels()
        if (discovered.daemonAvailable) {
          if (discovered.models.length === 0) {
            throw new AnalysisLlmError(
              'MODEL_NOT_FOUND',
              'Ollama is running, but no local models are installed yet.'
            )
          }
          if (!discovered.models.some((m) => m === 'llama3.2' || m.startsWith('llama3.2:'))) {
            modelToUse = discovered.models[0]
          } else {
            const exact = discovered.models.find((m) => m === 'llama3.2')
            modelToUse = exact || discovered.models.find((m) => m.startsWith('llama3.2:'))
          }
        }
      }

      let accumulated = ''
      const stream = this.adapter.streamChat(
        {
          messages: req.messages as any,
          model: modelToUse,
        },
        {
          signal: req.signal,
          initialLoadTimeoutMs: Math.max(req.timeoutMs ?? 45000, 90000),
          timeoutMs: req.timeoutMs ?? 20000,
          absoluteDeadlineMs: 120000,
        }
      )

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
          throw new AnalysisLlmError(
            'MODEL_UNAVAILABLE',
            `Local Ollama service is unavailable. Please ensure Ollama is running. (${err.message})`
          )
        }
        if (err.code === 'TIMEOUT') {
          throw new AnalysisLlmError('TIMEOUT', 'Model generation timed out')
        }
        if (err.code === 'CANCELLED') {
          throw new AnalysisLlmError('CANCELLED', 'Model generation was cancelled')
        }
        throw new AnalysisLlmError('STREAM_ERROR', `Stream error: ${err.message}`)
      }
      if (err?.name === 'AbortError' || req.signal?.aborted) {
        throw new AnalysisLlmError('CANCELLED', 'Operation was cancelled')
      }
      throw new AnalysisLlmError('INTERNAL_ERROR', `Unexpected LLM error: ${err?.message || err}`)
    }
  }
}

/**
 * Mock implementation for deterministic offline testing.
 */
export class MockAnalysisLlmClient implements AssignmentAnalysisLlmClient {
  private handler: (req: LlmCompletionRequest) => Promise<string> | string

  public constructor(initialResponseOrHandler?: string | ((req: LlmCompletionRequest) => Promise<string> | string)) {
    if (typeof initialResponseOrHandler === 'function') {
      this.handler = initialResponseOrHandler
    } else if (typeof initialResponseOrHandler === 'string') {
      this.handler = () => initialResponseOrHandler
    } else {
      this.handler = () => '{}'
    }
  }

  public setResponse(response: string): void {
    this.handler = () => response
  }

  public setHandler(handler: (req: LlmCompletionRequest) => Promise<string> | string): void {
    this.handler = handler
  }

  public async complete(req: LlmCompletionRequest): Promise<string> {
    if (req.signal?.aborted) {
      throw new AnalysisLlmError('CANCELLED', 'Operation cancelled')
    }
    return this.handler(req)
  }
}
