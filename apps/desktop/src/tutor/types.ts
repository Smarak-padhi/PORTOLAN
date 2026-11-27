/**
 * REBASE-IMPLEMENTATION-005: Socratic Tutor & Contextual Progressive Assistance
 * Socratic Tutor Contracts & Types
 */

export type TutorHelpLevel = 'NUDGE' | 'CONCEPT_STRATEGY' | 'DEEP_HELP'

export type TutorContextAnchorType = 'GENERAL' | 'REQUIREMENT' | 'MILESTONE' | 'CONCEPT'

export interface TutorContextAnchor {
  readonly type: TutorContextAnchorType
  readonly id?: string
  readonly title: string
  readonly excerpt?: string
}

export type CitationVerificationStatus = 'VERIFIED' | 'MENTIONED_UNVERIFIED'

export interface TutorCitation {
  readonly documentId?: string
  readonly chunkId?: string
  readonly fileName: string
  readonly pageNumber: number
  readonly textSnippet: string
  readonly relevanceScore?: number
  readonly verificationStatus?: CitationVerificationStatus
  readonly claimSupported?: boolean
}

export interface TutorQueryInput {
  readonly courseId: string
  readonly courseName?: string
  readonly courseCode?: string
  readonly assignmentId?: string
  readonly assignmentTitle?: string
  readonly assignmentSummary?: string
  readonly requirements?: readonly { readonly id: string; readonly title: string; readonly description?: string }[]
  readonly deliverables?: readonly { readonly id: string; readonly title: string }[]
  readonly constraints?: readonly string[]
  readonly concepts?: readonly string[]
  readonly anchor?: TutorContextAnchor
  readonly helpLevel: TutorHelpLevel
  readonly studentMessage: string
  readonly history?: readonly { readonly role: 'student' | 'tutor'; readonly content: string }[]
  readonly model?: string
  readonly requestId?: string
}

export type TutorErrorCode =
  | 'VALIDATION_FAILED'
  | 'MODEL_UNAVAILABLE'
  | 'MODEL_NOT_FOUND'
  | 'TIMEOUT'
  | 'CANCELLED'
  | 'INTERNAL_ERROR'

export interface TutorQueryResult {
  readonly success: boolean
  readonly response?: string
  readonly citations?: readonly TutorCitation[]
  readonly helpLevel: TutorHelpLevel
  readonly errorCode?: TutorErrorCode
  readonly errorMessage?: string
}

export interface TutorMessage {
  readonly id: string
  readonly role: 'student' | 'tutor' | 'system_transition'
  readonly content: string
  readonly helpLevel?: TutorHelpLevel
  readonly citations?: readonly TutorCitation[]
  readonly timestamp: string
  readonly anchorInfo?: string
}
