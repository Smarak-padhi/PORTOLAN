/**
 * Portolan — Learning Session Contracts & Types
 *
 * Defines the types for persistent, source-grounded Socratic learning sessions:
 * - Session Modes (Concept, Guided Problem Solving, Code Debugging, Exam Prep, Concept Connection)
 * - Session Lifecycle States (Active, Paused, Completed, Archived)
 * - Entry Points & Multi-Context Assembly
 * - Response Grounding Classification (Source Grounded, General Knowledge, Mixed, Insufficient Context)
 */

import type { TutorHelpLevel, TutorCitation } from './types.js'

export type LearningSessionMode =
  | 'CONCEPT'          // Mode A: Understand a Concept
  | 'GUIDED_PROBLEM'  // Mode B: Guided Problem Solving
  | 'DEBUG_CODE'       // Mode C: Debug My Code
  | 'EXAM_PREP'        // Mode D: Exam Preparation
  | 'CONNECT_TOPICS'   // Mode E: Connect What I Learned

export type LearningSessionStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'ARCHIVED'

export type LearningSessionEntryPointType =
  | 'COURSE'
  | 'DOCUMENT'
  | 'EXCERPT'
  | 'TOPIC'
  | 'NOTE'
  | 'ASSIGNMENT'
  | 'MILESTONE'
  | 'MAP_PLACE'
  | 'SEARCH'
  | 'GENERAL'

export type GroundingBasis =
  | 'SOURCE_GROUNDED'
  | 'GENERAL_KNOWLEDGE'
  | 'MIXED'
  | 'INSUFFICIENT_CONTEXT'

export interface SourceReference {
  readonly type: 'DOCUMENT' | 'NOTE' | 'TOPIC' | 'CITATION' | 'ASSIGNMENT'
  readonly id: string
  readonly title: string
  readonly documentId?: string
  readonly courseId?: string
  readonly pageNumber?: number
  readonly excerpt?: string
}

export interface LearningSessionRecord {
  readonly id: string
  readonly title: string
  readonly courseId?: string | null
  readonly courseName?: string | null
  readonly learningObjective: string
  readonly mode: LearningSessionMode
  readonly status: LearningSessionStatus
  readonly entryPointType: LearningSessionEntryPointType
  readonly entryPointId?: string | null
  readonly entryPointTitle?: string | null
  readonly sourceReferences: readonly SourceReference[]
  readonly savedNoteIds: readonly string[]
  readonly createdAt: string
  readonly updatedAt: string
  readonly lastActivityAt: string
}

export interface LearningSessionMessageRecord {
  readonly id: string
  readonly sessionId: string
  readonly role: 'student' | 'tutor' | 'system_transition'
  readonly content: string
  readonly helpLevel?: TutorHelpLevel
  readonly groundingBasis: GroundingBasis
  readonly citations: readonly TutorCitation[]
  readonly anchorInfo?: string | null
  readonly timestamp: string
}

export interface CreateSessionInput {
  readonly title: string
  readonly courseId?: string | null
  readonly courseName?: string | null
  readonly learningObjective: string
  readonly mode?: LearningSessionMode
  readonly entryPointType?: LearningSessionEntryPointType
  readonly entryPointId?: string | null
  readonly entryPointTitle?: string | null
  readonly sourceReferences?: readonly SourceReference[]
}

export interface UpdateSessionInput {
  readonly title?: string
  readonly learningObjective?: string
  readonly mode?: LearningSessionMode
  readonly status?: LearningSessionStatus
  readonly sourceReferences?: readonly SourceReference[]
}

export interface AssembledContextItem {
  readonly sourceKind: 'DOCUMENT' | 'NOTE' | 'ASSIGNMENT' | 'TOPIC' | 'CONNECTION'
  readonly sourceId: string
  readonly title: string
  readonly courseId?: string | null
  readonly pageNumber?: number | null
  readonly excerpt: string
  readonly priority: number
}

export interface AssembledLearningContext {
  readonly formattedContextBlock: string
  readonly items: readonly AssembledContextItem[]
  readonly candidateCitations: readonly TutorCitation[]
  readonly totalTokenEstimate: number
}

export interface QuerySessionInput {
  readonly sessionId: string
  readonly studentMessage: string
  readonly mode?: LearningSessionMode
  readonly helpLevel?: TutorHelpLevel
  readonly studentAction?: 'HINT' | 'SIMPLER' | 'EXAMPLE' | 'DEEPER' | 'WORKED_SOLUTION' | 'CHALLENGE' | 'RETRY'
  readonly model?: string
  readonly requestId?: string
  readonly assistanceStage?: import('@portolan/domain').AssistanceStage
  readonly interactionPreference?: import('@portolan/domain').AssistanceInteractionPreference
  readonly requestedDirectSolution?: boolean
  readonly independentPracticeMode?: boolean
}

export interface QuerySessionResult {
  readonly success: boolean
  readonly response?: string
  readonly citations?: readonly TutorCitation[]
  readonly retrievedSources?: readonly TutorCitation[]
  readonly groundingBasis: GroundingBasis
  readonly helpLevel: TutorHelpLevel
  readonly mode: LearningSessionMode
  readonly assistanceStageSpec?: import('@portolan/domain').AssistanceStageSpec
  readonly errorCode?: string
  readonly errorMessage?: string
}

export interface SaveSessionNoteInput {
  readonly sessionId: string
  readonly title: string
  readonly content: string
  readonly origin: 'STUDENT_AUTHORED' | 'AI_EXPLANATION'
  readonly subject?: string
  readonly tags?: readonly string[]
}
