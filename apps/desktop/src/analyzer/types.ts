/**
 * REBASE-IMPLEMENTATION-002: Assignment Breaker Engine & Grounded Analysis
 * Types & Contracts
 */

export type EvidenceClassification = 'explicit' | 'inferred' | 'suggested'

export interface EvidenceItem {
  readonly documentId: string
  readonly pageNumber: number
  readonly excerpt: string
  readonly classification: EvidenceClassification
  readonly verified?: boolean
}

export interface DeliverableItem {
  readonly id: string // e.g., 'DELIV-1'
  readonly title: string
  readonly description: string
  readonly submissionFormat?: string | null
  readonly classification: 'explicit' | 'inferred'
  readonly evidence: readonly EvidenceItem[]
}

export type RequirementCategory =
  | 'functional'
  | 'testing'
  | 'documentation'
  | 'style'
  | 'performance'
  | 'submission'
  | 'other'

export type RequirementImportance = 'mandatory' | 'optional' | 'extra_credit'

export interface RequirementItem {
  readonly id: string // e.g., 'REQ-1'
  readonly statement: string
  readonly category: RequirementCategory
  readonly importance?: RequirementImportance | null
  readonly classification: 'explicit' | 'inferred'
  readonly evidence: readonly EvidenceItem[]
}

export type ConstraintType =
  | 'language'
  | 'framework'
  | 'library'
  | 'disallowed_approach'
  | 'io_format'
  | 'submission_rule'
  | 'performance'
  | 'environment'
  | 'academic_integrity'
  | 'other'

export interface ConstraintItem {
  readonly id: string // e.g., 'CONST-1'
  readonly type: ConstraintType
  readonly description: string
  readonly classification: 'explicit' | 'inferred'
  readonly evidence: readonly EvidenceItem[]
}

export interface ConceptItem {
  readonly id: string // e.g., 'CONC-1'
  readonly name: string
  readonly whyItMatters: string
  readonly prerequisiteConcepts: readonly string[]
  readonly evidence: readonly EvidenceItem[]
}

export interface PrerequisiteItem {
  readonly id: string // e.g., 'PREREQ-1'
  readonly topic: string
  readonly description: string
  readonly classification: 'explicit' | 'inferred'
  readonly evidence: readonly EvidenceItem[]
}

export interface MilestoneItem {
  readonly id: string // e.g., 'MILE-1'
  readonly title: string
  readonly goal: string
  readonly description: string
  readonly completionCriteria: readonly string[]
  readonly relatedDeliverableIds: readonly string[]
  readonly relatedRequirementIds: readonly string[]
  readonly classification: 'suggested'
  readonly evidence: readonly EvidenceItem[]
}

export interface AmbiguityItem {
  readonly id: string // e.g., 'AMBIG-1'
  readonly description: string
  readonly impact: string
  readonly suggestedQuestionForInstructor: string
  readonly evidence: readonly EvidenceItem[]
}

export interface SubmissionDeadlineInfo {
  readonly explicit: boolean
  readonly value: string
  readonly evidence?: EvidenceItem | null
}

export interface AssignmentOverview {
  readonly assignmentTitle: string
  readonly summary: string
  readonly assignmentType?: string | null
  readonly courseId: string
  readonly courseCode?: string | null
  readonly confidenceScore: number // 0.0 to 1.0 calibrated
  readonly confidenceRationale: string
  readonly submissionDeadline?: SubmissionDeadlineInfo | null
}

export interface EvidenceValidationSummary {
  readonly totalCitations: number
  readonly verifiedCitations: number
  readonly unverifiedCitations: number
  readonly correctedPageCitations: number
}

export interface AssignmentAnalysis {
  readonly version: '1.0.0'
  readonly documentId: string
  readonly courseId: string
  readonly overview: AssignmentOverview
  readonly deliverables: readonly DeliverableItem[]
  readonly requirements: readonly RequirementItem[]
  readonly constraints: readonly ConstraintItem[]
  readonly conceptsToLearn: readonly ConceptItem[]
  readonly prerequisites: readonly PrerequisiteItem[]
  readonly suggestedMilestones: readonly MilestoneItem[]
  readonly ambiguities: readonly AmbiguityItem[]
  readonly metadata: {
    readonly analyzedAt: string
    readonly modelUsed: string
    readonly totalSourcePages: number
    readonly validationSummary: EvidenceValidationSummary
  }
}

export interface AnalyzeAssignmentInput {
  readonly documentId: string
  readonly courseId?: string
  readonly model?: string
  readonly forceRefresh?: boolean
}

export interface AssignmentAnalysisResult {
  readonly success: boolean
  readonly analysis?: AssignmentAnalysis
  readonly error?: string
  readonly errorCode?:
    | 'DOCUMENT_NOT_FOUND'
    | 'NO_EXTRACTABLE_TEXT'
    | 'EXTRACTION_FAILED'
    | 'INSUFFICIENT_CONTEXT'
    | 'MODEL_UNAVAILABLE'
    | 'TIMEOUT'
    | 'CANCELLED'
    | 'SCHEMA_VALIDATION_FAILED'
    | 'INTERNAL_ERROR'
}
