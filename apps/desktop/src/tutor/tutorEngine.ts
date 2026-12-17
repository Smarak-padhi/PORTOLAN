/**
 * Portolan — Socratic Tutor Core Engine
 *
 * Implements Socratic tutoring coordination:
 * - Legacy single-turn and anchor-bound assignment query (`queryTutor`)
 * - Persistent, multi-turn, multi-source Learning Sessions (`queryLearningSession`)
 * - Session CRUD, dialogue persistence, and student/AI note vault saving
 * - Grounding classification, citation extraction, cancellation, and activity recording
 */

import { randomUUID } from 'node:crypto'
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
import type {
  LearningSessionRecord,
  LearningSessionMessageRecord,
  CreateSessionInput,
  UpdateSessionInput,
  QuerySessionInput,
  QuerySessionResult,
  SaveSessionNoteInput,
  LearningSessionStatus,
} from './sessionTypes.js'
import { retrieveTutorContext } from './retrieval.js'
import {
  buildTutorMessages,
  buildSessionTutorMessages,
  extractCitationsFromResponse,
  classifyGroundingBasis,
} from './prompts.js'
import { IDEAS_VAULT_DDL } from '../assistant/ideasVault.js'
import { LearningSessionStorage } from './sessionStorage.js'
import { ContextAssemblyService } from './contextAssemblyService.js'
import { RecentActivityService } from '../activity/recentActivityService.js'
import { SqliteEvidenceStorage } from '../companion/evidenceStorage.js'
import { selectNextAssistanceStage } from '@portolan/domain'

export class SocraticTutorEngine {
  private readonly storage: IngestionStorage
  private readonly llmClient: AssignmentAnalysisLlmClient
  private readonly sessionStorage: LearningSessionStorage
  private readonly contextAssemblyService: ContextAssemblyService
  private readonly recentActivityService: RecentActivityService
  private readonly evidenceStorage: SqliteEvidenceStorage

  public constructor(storage: IngestionStorage, llmClient?: AssignmentAnalysisLlmClient) {
    this.storage = storage
    this.llmClient = llmClient || new OllamaAnalysisLlmClient()
    const db = storage.getDatabase()
    this.sessionStorage = new LearningSessionStorage(db)
    this.contextAssemblyService = new ContextAssemblyService(db)
    this.recentActivityService = new RecentActivityService(db)
    this.evidenceStorage = new SqliteEvidenceStorage(db)
  }

  public getStorage(): IngestionStorage {
    return this.storage
  }

  public getLlmClient(): AssignmentAnalysisLlmClient {
    return this.llmClient
  }

  public getSessionStorage(): LearningSessionStorage {
    return this.sessionStorage
  }

  public getContextAssemblyService(): ContextAssemblyService {
    return this.contextAssemblyService
  }

  public getRecentActivityService(): RecentActivityService {
    return this.recentActivityService
  }

  // ── Learning Session CRUD & Note Operations ──

  public createSession(input: CreateSessionInput): LearningSessionRecord {
    const session = this.sessionStorage.createSession(input)
    this.recentActivityService.recordActivity({
      activityType: 'SESSION',
      entityId: session.id,
      title: session.title,
      subtitle: session.mode,
      courseId: session.courseId || undefined,
    })
    return session
  }

  public getSession(id: string): LearningSessionRecord | null {
    return this.sessionStorage.getSession(id)
  }

  public listSessions(filter?: {
    courseId?: string
    status?: LearningSessionStatus
    limit?: number
  }): LearningSessionRecord[] {
    return this.sessionStorage.listSessions(filter)
  }

  public updateSession(id: string, input: UpdateSessionInput): LearningSessionRecord | null {
    return this.sessionStorage.updateSession(id, input)
  }

  public deleteSession(id: string): boolean {
    return this.sessionStorage.deleteSession(id)
  }

  public getSessionMessages(sessionId: string): LearningSessionMessageRecord[] {
    return this.sessionStorage.getMessages(sessionId)
  }

  public saveSessionNote(input: SaveSessionNoteInput): { success: boolean; noteId: string } {
    const session = this.sessionStorage.getSession(input.sessionId)
    if (!session) {
      throw new Error(`Session ${input.sessionId} not found`)
    }

    const noteId = `note_sess_${randomUUID().replace(/-/g, '').slice(0, 12)}`
    const now = new Date().toISOString()
    const tags = Array.isArray(input.tags) ? [...input.tags] : []
    if (session.courseName) tags.push(session.courseName)
    if (session.courseId) tags.push(session.courseId)
    tags.push('learning_session')
    tags.push(input.sessionId)

    const category = input.origin === 'AI_EXPLANATION' ? 'ai_explanation' : 'student_synthesis'
    const prefix = input.origin === 'AI_EXPLANATION'
      ? `> [AI Tutor Explanation — Mode: ${session.mode} — Date: ${now.split('T')[0]}]\n\n`
      : ''
    const fullText = `${prefix}${input.content.trim()}`

    const db = this.storage.getDatabase()
    db.exec(IDEAS_VAULT_DDL)
    db.prepare(`
      INSERT INTO ideas_vault (
        id, collection, title, original_text, category, subject, tags_json, persistence_status, created_at, updated_at
      ) VALUES (?, 'STUDY_NOTE', ?, ?, ?, ?, ?, 'PERSISTED', ?, ?);
    `).run(
      noteId,
      input.title.trim() || 'Session Note',
      fullText,
      category,
      input.subject || session.courseName || 'General',
      JSON.stringify(tags),
      now,
      now
    )

    this.sessionStorage.linkSavedNote(input.sessionId, noteId)

    this.recentActivityService.recordActivity({
      activityType: 'NOTE',
      entityId: noteId,
      title: input.title.trim() || 'Session Note',
      subtitle: input.subject || session.courseName || undefined,
      courseId: session.courseId || undefined,
    })

    return { success: true, noteId }
  }

  // ── Learning Session Execution ──

  public async queryLearningSession(
    input: QuerySessionInput,
    options?: { readonly signal?: AbortSignal }
  ): Promise<QuerySessionResult> {
    const session = this.sessionStorage.getSession(input.sessionId)
    if (!session) {
      return {
        success: false,
        groundingBasis: 'INSUFFICIENT_CONTEXT',
        helpLevel: input.helpLevel || 'NUDGE',
        mode: input.mode || 'CONCEPT',
        errorCode: 'SESSION_NOT_FOUND',
        errorMessage: `Learning session ${input.sessionId} not found.`,
      }
    }

    const mode = input.mode || session.mode
    const helpLevel =
      input.requestedDirectSolution
        ? 'DEEP_HELP'
        : input.helpLevel || 'NUDGE'
    const stageSpec = selectNextAssistanceStage({
      currentStage: input.assistanceStage ?? 1,
      preference: input.interactionPreference ?? 'GUIDED_SOCRATIC',
      requestedDirectSolution: input.requestedDirectSolution,
      attemptSubmitted: Boolean(input.studentMessage?.trim()),
      independentPracticeMode: input.independentPracticeMode,
    })

    // Immediate cancellation check
    if (options?.signal?.aborted) {
      return {
        success: false,
        groundingBasis: 'INSUFFICIENT_CONTEXT',
        helpLevel,
        mode,
        errorCode: 'CANCELLED',
        errorMessage: 'Learning session query was cancelled before starting.',
      }
    }

    // Input validation
    if (!input.studentMessage?.trim()) {
      return {
        success: false,
        groundingBasis: 'INSUFFICIENT_CONTEXT',
        helpLevel,
        mode,
        errorCode: 'VALIDATION_FAILED',
        errorMessage: 'Student message must not be empty.',
      }
    }

    // 1. Record student message in session storage
    this.sessionStorage.addMessage(session.id, {
      role: 'student',
      content: input.studentMessage.trim(),
    })

    // 2. Assemble multi-source context
    const assembledContext = await this.contextAssemblyService.assembleContext({
      session,
      studentMessage: input.studentMessage,
    })

    // Independent Practice Mode: generative AI disabled, deterministic self-assessment recorded
    if (input.independentPracticeMode) {
      const practiceMsg = [
        `Independent Practice Mode (Generative AI Disabled):`,
        `Your attempt for "${session.learningObjective || session.title}" has been logged without AI assistance.`,
        assembledContext.candidateCitations.length > 0
          ? `Review your own notes/sources (${assembledContext.candidateCitations.slice(0, 2).map((c) => c.documentId).join(', ')}) to verify your reasoning.`
          : 'Verify your reasoning against your course materials or test cases.',
      ].join('\n\n')
      this.sessionStorage.addMessage(session.id, {
        role: 'tutor',
        content: practiceMsg,
        helpLevel: 'NUDGE',
        groundingBasis: 'INSUFFICIENT_CONTEXT',
        citations: assembledContext.candidateCitations.slice(0, 3),
      })
      try {
        const skillId = (session.courseId || session.title || 'general')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
        await this.evidenceStorage.recordAbility({
          id: '',
          skillId,
          skillName: session.title,
          domain: session.courseName || 'General',
          evidenceLevel: 'INDEPENDENTLY_DEMONSTRATED',
          assistanceLevel: 0,
          outcome: 'PASS',
          sourceKind: 'TUTOR',
          artifactRef: session.id,
          assessmentContext: 'Independent Practice Mode (no AI)',
          verifiedAt: new Date().toISOString(),
        })
      } catch {}
      return {
        success: true,
        response: practiceMsg,
        citations: assembledContext.candidateCitations.slice(0, 3),
        groundingBasis: 'INSUFFICIENT_CONTEXT',
        helpLevel,
        mode,
        assistanceStageSpec: stageSpec,
      }
    }

    // 3. Fetch prior conversation turns for prompt
    const allMessages = this.sessionStorage.getMessages(session.id)
    const history = allMessages
      .filter((m) => m.role === 'student' || m.role === 'tutor')
      .slice(0, -1) // Exclude the message just added
      .map((m) => ({ role: m.role as 'student' | 'tutor', content: m.content }))

    // 4. Build prompt messages
    const promptMessages = buildSessionTutorMessages(
      mode,
      helpLevel,
      input.studentMessage.trim(),
      history,
      assembledContext.formattedContextBlock,
      input.studentAction
    )

    try {
      // 5. Execute LLM completion
      const responseText = await this.llmClient.complete({
        messages: promptMessages,
        model: input.model,
        signal: options?.signal,
        timeoutMs: 105000,
      })

      // 6. Extract cited sources
      const citedSources = extractCitationsFromResponse(responseText, assembledContext.candidateCitations)

      // 7. Classify grounding basis
      const hasCourseDocs = assembledContext.items.some((i) => i.sourceKind === 'DOCUMENT')
      const groundingBasis = classifyGroundingBasis(responseText, citedSources, hasCourseDocs)

      // 8. Record tutor response in session storage
      this.sessionStorage.addMessage(session.id, {
        role: 'tutor',
        content: responseText,
        helpLevel,
        groundingBasis,
        citations: citedSources,
      })

      // 9. Record session in recent learning activity & transparent evidence
      this.recentActivityService.recordActivity({
        activityType: 'SESSION',
        entityId: session.id,
        title: session.title,
        subtitle: mode,
        courseId: session.courseId || undefined,
      })
      try {
        const skillId = (session.courseId || session.title || 'general')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
        await this.evidenceStorage.recordAbility({
          id: '',
          skillId,
          skillName: session.title,
          domain: session.courseName || 'General',
          evidenceLevel: stageSpec.recordedAssistanceLevel > 0 ? 'GUIDED_SOLVED' : 'EXPOSED',
          assistanceLevel: stageSpec.recordedAssistanceLevel,
          outcome: 'PASS',
          sourceKind: 'TUTOR',
          artifactRef: session.id,
          assessmentContext: `Stage ${stageSpec.stage}: ${stageSpec.name}`,
          verifiedAt: new Date().toISOString(),
        })
      } catch {}

      const retrievedSources =
        citedSources.length === 0 && assembledContext.candidateCitations.length > 0
          ? assembledContext.candidateCitations.slice(0, 3)
          : undefined

      return {
        success: true,
        response: responseText,
        citations: citedSources,
        ...(retrievedSources ? { retrievedSources } : {}),
        groundingBasis,
        helpLevel,
        mode,
        assistanceStageSpec: stageSpec,
      }
    } catch (err: any) {
      if (options?.signal?.aborted || err?.name === 'AbortError' || err?.code === 'CANCELLED') {
        return {
          success: false,
          groundingBasis: 'INSUFFICIENT_CONTEXT',
          helpLevel,
          mode,
          errorCode: 'CANCELLED',
          errorMessage: 'Learning session query was cancelled.',
        }
      }

      if (err instanceof AnalysisLlmError) {
        return {
          success: false,
          groundingBasis: 'INSUFFICIENT_CONTEXT',
          helpLevel,
          mode,
          errorCode: err.code,
          errorMessage: err.message,
        }
      }

      return {
        success: false,
        groundingBasis: 'INSUFFICIENT_CONTEXT',
        helpLevel,
        mode,
        errorCode: 'INTERNAL_ERROR',
        errorMessage: err?.message || 'Unexpected error while querying learning session.',
      }
    }
  }

  // ── Legacy Single Query Support (for AssignmentBreakdownView) ──

  public async queryTutor(
    input: TutorQueryInput,
    options?: { readonly signal?: AbortSignal }
  ): Promise<TutorQueryResult> {
    const helpLevel: TutorHelpLevel = input.helpLevel || 'NUDGE'

    if (options?.signal?.aborted) {
      return {
        success: false,
        helpLevel,
        errorCode: 'CANCELLED',
        errorMessage: 'Tutor query was cancelled before starting.',
      }
    }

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
      const { formattedExcerpts, citations: candidateCitations } = await retrieveTutorContext(
        this.storage,
        input
      )

      const messages = buildTutorMessages(input, formattedExcerpts)

      const responseText = await this.llmClient.complete({
        messages,
        model: input.model,
        signal: options?.signal,
        timeoutMs: 105000,
      })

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
        if (err.code === 'MODEL_NOT_FOUND') {
          return {
            success: false,
            helpLevel,
            errorCode: 'MODEL_NOT_FOUND',
            errorMessage: err.message,
          }
        }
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
