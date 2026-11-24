/**
 * REBASE-IMPLEMENTATION-005: Socratic Tutor & Contextual Progressive Assistance
 * Socratic Tutor Core Engine
 */

import type { IngestionStorage } from '../ingestion/ingestionStorage.js'
import {
  type AssignmentAnalysisLlmClient,
  OllamaAnalysisLlmClient,
  AnalysisLlmError,
} from '../analyzer/llmClient.js'
import type {
  TutorQueryInput,
  TutorQueryResult,
  TutorHelpLevel,
} from './types.js'
import { retrieveTutorContext } from './retrieval.js'
import {
  buildTutorMessages,
  extractCitationsFromResponse,
} from './prompts.js'

export class SocraticTutorEngine {
  private readonly storage: IngestionStorage
  private readonly llmClient: AssignmentAnalysisLlmClient

  public constructor(storage: IngestionStorage, llmClient?: AssignmentAnalysisLlmClient) {
    this.storage = storage
    this.llmClient = llmClient || new OllamaAnalysisLlmClient()
  }

  public getStorage(): IngestionStorage {
    return this.storage
  }

  public getLlmClient(): AssignmentAnalysisLlmClient {
    return this.llmClient
  }

  public async queryTutor(
    input: TutorQueryInput,
    options?: { readonly signal?: AbortSignal }
  ): Promise<TutorQueryResult> {
    const helpLevel: TutorHelpLevel = input.helpLevel || 'NUDGE'

    // Immediate cancellation check
    if (options?.signal?.aborted) {
      return {
        success: false,
        helpLevel,
        errorCode: 'CANCELLED',
        errorMessage: 'Tutor query was cancelled before starting.',
      }
    }

    // Input Validation
    if (!input || typeof input !== 'object') {
      return {
        success: false,
        helpLevel,
        errorCode: 'VALIDATION_FAILED',
        errorMessage: 'Invalid payload: input must be an object.',
      }
    }

    if (!input.courseId || typeof input.courseId !== 'string' || !input.courseId.trim()) {
      return {
        success: false,
        helpLevel,
        errorCode: 'VALIDATION_FAILED',
        errorMessage: 'Invalid input: courseId must be a non-empty string.',
      }
    }

    if (!input.studentMessage || typeof input.studentMessage !== 'string' || !input.studentMessage.trim()) {
      return {
        success: false,
        helpLevel,
        errorCode: 'VALIDATION_FAILED',
        errorMessage: 'Invalid input: studentMessage must not be empty.',
      }
    }

    if (input.studentMessage.length > 4000) {
      return {
        success: false,
        helpLevel,
        errorCode: 'VALIDATION_FAILED',
        errorMessage: 'Message length exceeds 4,000 characters limit.',
      }
    }

    const validLevels: readonly TutorHelpLevel[] = ['NUDGE', 'CONCEPT_STRATEGY', 'DEEP_HELP']
    if (!validLevels.includes(input.helpLevel)) {
      return {
        success: false,
        helpLevel: 'NUDGE',
        errorCode: 'VALIDATION_FAILED',
        errorMessage: `Invalid helpLevel: must be one of ${validLevels.join(', ')}.`,
      }
    }

    try {
      // 1. Retrieve course context using SQLite FTS5 search
      const { formattedExcerpts, citations: candidateCitations } = await retrieveTutorContext(
        this.storage,
        input
      )

      // 2. Build structured chat messages
      const messages = buildTutorMessages(input, formattedExcerpts)

      // 3. Complete with LLM
      const responseText = await this.llmClient.complete({
        messages,
        model: input.model,
        signal: options?.signal,
        timeoutMs: 45000,
      })

      // 4. Extract cited sources
      const citedSources = extractCitationsFromResponse(responseText, candidateCitations)

      return {
        success: true,
        response: responseText,
        citations: citedSources,
        helpLevel,
      }
    } catch (err: any) {
      if (options?.signal?.aborted || err?.name === 'AbortError' || err?.code === 'CANCELLED') {
        return {
          success: false,
          helpLevel,
          errorCode: 'CANCELLED',
          errorMessage: 'Tutor request was cancelled.',
        }
      }

      if (err instanceof AnalysisLlmError) {
        if (err.code === 'MODEL_UNAVAILABLE') {
          return {
            success: false,
            helpLevel,
            errorCode: 'MODEL_UNAVAILABLE',
            errorMessage: err.message,
          }
        }
        if (err.code === 'TIMEOUT') {
          return {
            success: false,
            helpLevel,
            errorCode: 'TIMEOUT',
            errorMessage: 'Tutor response timed out. You may try again or ask a shorter question.',
          }
        }
        if (err.code === 'CANCELLED') {
          return {
            success: false,
            helpLevel,
            errorCode: 'CANCELLED',
            errorMessage: 'Tutor request was cancelled.',
          }
        }
        return {
          success: false,
          helpLevel,
          errorCode: 'INTERNAL_ERROR',
          errorMessage: err.message,
        }
      }

      return {
        success: false,
        helpLevel,
        errorCode: 'INTERNAL_ERROR',
        errorMessage: err?.message || 'An unexpected error occurred while querying Socratic Tutor.',
      }
    }
  }
}
