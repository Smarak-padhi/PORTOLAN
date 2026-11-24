/**
 * REBASE-IMPLEMENTATION-002: Assignment Breaker Engine & Grounded Analysis
 * Assignment Breaker Core Engine
 */

import type { IngestionStorage } from '../ingestion/ingestionStorage.js'
import { retrieveDocumentContext } from './retrieval.js'
import {
  ASSIGNMENT_ANALYSIS_SYSTEM_PROMPT,
  buildAssignmentUserPrompt,
  buildJsonRepairPrompt,
} from './prompts.js'
import { validateAssignmentAnalysis } from './schema.js'
import { groundAndValidateAnalysis } from './evidenceValidator.js'
import {
  type AssignmentAnalysisLlmClient,
  type LlmCompletionRequest,
  OllamaAnalysisLlmClient,
  AnalysisLlmError,
} from './llmClient.js'
import type {
  AssignmentAnalysis,
  AnalyzeAssignmentInput,
  AssignmentAnalysisResult,
} from './types.js'

/**
 * Safely extracts a JSON string from a model response, stripping any surrounding
 * markdown fences (```json ... ``` or ``` ... ```) or conversational preamble.
 */
export function extractJsonFromResponse(raw: string): string {
  if (!raw || typeof raw !== 'string') {
    return ''
  }

  const trimmed = raw.trim()

  // Match markdown code fence with or without 'json' language tag
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trim()
  }

  // If no fences, find the outermost curly braces { ... }
  const firstBrace = trimmed.indexOf('{')
  const lastBrace = trimmed.lastIndexOf('}')
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.substring(firstBrace, lastBrace + 1).trim()
  }

  return trimmed
}

export class AssignmentBreakerEngine {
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

  /**
   * Retrieves an already-analyzed assignment breakdown from storage.
   */
  public getStoredAnalysis(documentId: string): AssignmentAnalysis | null {
    return this.storage.getAssignmentAnalysis(documentId)
  }

  /**
   * Deletes a stored analysis breakdown.
   */
  public deleteAnalysis(documentId: string): boolean {
    return this.storage.deleteAssignmentAnalysis(documentId)
  }

  /**
   * Analyzes an imported course document:
   * 1. Retrieves document context with page markers
   * 2. Prompts local LLM for educational interpretation
   * 3. Parses and validates schema with bounded repair retry
   * 4. Grounds all citations against real document page text
   * 5. Saves grounded analysis to SQLite and returns result
   */
  public async analyzeAssignment(
    input: AnalyzeAssignmentInput,
    options?: { readonly signal?: AbortSignal }
  ): Promise<AssignmentAnalysisResult> {
    if (options?.signal?.aborted) {
      return {
        success: false,
        errorCode: 'CANCELLED',
        error: 'Operation was cancelled before starting',
      }
    }

    // 1. Check cached analysis if forceRefresh is not requested
    if (!input.forceRefresh) {
      const existing = this.storage.getAssignmentAnalysis(input.documentId)
      if (existing) {
        return {
          success: true,
          analysis: existing,
        }
      }
    }

    // 2. Retrieve document context
    const retrieval = retrieveDocumentContext(this.storage, input.documentId)
    if (!retrieval.success || !retrieval.document || !retrieval.pages) {
      return {
        success: false,
        errorCode: retrieval.errorCode || 'INTERNAL_ERROR',
        error: retrieval.error || 'Failed to retrieve document context',
      }
    }

    const doc = retrieval.document
    const courseId = input.courseId || doc.courseId
    const course = retrieval.course

    // 3. Assemble prompt
    const userPrompt = buildAssignmentUserPrompt({
      documentId: doc.id,
      courseId,
      courseCode: course?.code,
      fileName: doc.fileName,
      formattedContext: retrieval.formattedContext || '',
    })

    const initialMessages: LlmCompletionRequest['messages'] = [
      { role: 'system', content: ASSIGNMENT_ANALYSIS_SYSTEM_PROMPT },
      { role: 'user', content: userPrompt },
    ]

    // 4. Model invocation
    let rawResponse = ''
    try {
      rawResponse = await this.llmClient.complete({
        messages: initialMessages,
        model: input.model,
        signal: options?.signal,
      })
    } catch (err: any) {
      return this.handleLlmError(err)
    }

    // 5. Parse JSON & Validate Schema with Bounded (1x) Repair
    let parsedJson: any = null
    let parseError = ''

    try {
      const extracted = extractJsonFromResponse(rawResponse)
      parsedJson = JSON.parse(extracted)
    } catch (err: any) {
      parseError = `JSON parse failed: ${err.message}`
    }

    let validation = parsedJson ? validateAssignmentAnalysis(parsedJson) : { success: false, error: parseError }

    // If initial parsing or schema validation failed, attempt ONE bounded repair pass
    if (!validation.success) {
      if (options?.signal?.aborted) {
        return { success: false, errorCode: 'CANCELLED', error: 'Operation was cancelled' }
      }

      try {
        const repairPrompt = buildJsonRepairPrompt(validation.error || parseError, rawResponse)
        const repairedRaw = await this.llmClient.complete({
          messages: [
            ...initialMessages,
            { role: 'assistant', content: rawResponse },
            { role: 'user', content: repairPrompt },
          ],
          model: input.model,
          signal: options?.signal,
        })

        const repairedExtracted = extractJsonFromResponse(repairedRaw)
        parsedJson = JSON.parse(repairedExtracted)
        validation = validateAssignmentAnalysis(parsedJson)
      } catch (repairErr: any) {
        // If repair fails, fall through to schema validation failure report
        return {
          success: false,
          errorCode: 'SCHEMA_VALIDATION_FAILED',
          error: `Model returned invalid schema: ${validation.error || parseError}. Repair failed: ${repairErr?.message || repairErr}`,
        }
      }

      if (!validation.success) {
        return {
          success: false,
          errorCode: 'SCHEMA_VALIDATION_FAILED',
          error: `Model output failed schema validation after repair: ${validation.error}`,
        }
      }
    }

    const validRaw = validation.data!

    // 6. Grounding & Evidence Verification against true page texts
    const groundedAnalysis = groundAndValidateAnalysis(
      validRaw,
      doc.id,
      courseId,
      retrieval.pages
    )

    // 7. Persist analysis to SQLite
    try {
      this.storage.saveAssignmentAnalysis(groundedAnalysis)
    } catch (dbErr: any) {
      console.warn('Failed to cache assignment analysis:', dbErr)
    }

    return {
      success: true,
      analysis: groundedAnalysis,
    }
  }

  private handleLlmError(err: any): AssignmentAnalysisResult {
    if (err instanceof AnalysisLlmError) {
      if (err.code === 'CANCELLED') {
        return { success: false, errorCode: 'CANCELLED', error: 'Operation was cancelled' }
      }
      if (err.code === 'TIMEOUT') {
        return { success: false, errorCode: 'TIMEOUT', error: 'Analysis timed out' }
      }
      if (err.code === 'MODEL_UNAVAILABLE') {
        return { success: false, errorCode: 'MODEL_UNAVAILABLE', error: err.message }
      }
    }
    return {
      success: false,
      errorCode: 'INTERNAL_ERROR',
      error: err?.message || String(err),
    }
  }
}
