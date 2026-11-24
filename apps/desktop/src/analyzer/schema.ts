/**
 * REBASE-IMPLEMENTATION-002: Assignment Breaker Engine & Grounded Analysis
 * Zod Runtime Validation Schemas
 */

import { z } from 'zod'

export const EvidenceClassificationSchema = z.enum(['explicit', 'inferred', 'suggested'])

export const EvidenceItemSchema = z.object({
  documentId: z.string().min(1, 'documentId is required'),
  pageNumber: z.number().int().min(1, 'pageNumber must be an integer >= 1'),
  excerpt: z.string().min(1, 'excerpt must not be empty'),
  classification: EvidenceClassificationSchema,
  verified: z.boolean().optional(),
})

export const DeliverableSchema = z.object({
  id: z.string().min(1, 'Deliverable id is required'),
  title: z.string().min(1, 'Deliverable title is required'),
  description: z.string().min(1, 'Deliverable description is required'),
  submissionFormat: z.string().nullable().optional(),
  classification: z.enum(['explicit', 'inferred']),
  evidence: z.array(EvidenceItemSchema).default([]),
})

export const RequirementCategorySchema = z.enum([
  'functional',
  'testing',
  'documentation',
  'style',
  'performance',
  'submission',
  'other',
])

export const RequirementImportanceSchema = z.enum(['mandatory', 'optional', 'extra_credit'])

export const RequirementSchema = z.object({
  id: z.string().min(1, 'Requirement id is required'),
  statement: z.string().min(1, 'Requirement statement is required'),
  category: RequirementCategorySchema,
  importance: RequirementImportanceSchema.nullable().optional(),
  classification: z.enum(['explicit', 'inferred']),
  evidence: z.array(EvidenceItemSchema).default([]),
})

export const ConstraintTypeSchema = z.enum([
  'language',
  'framework',
  'library',
  'disallowed_approach',
  'io_format',
  'submission_rule',
  'performance',
  'environment',
  'academic_integrity',
  'other',
])

export const ConstraintSchema = z.object({
  id: z.string().min(1, 'Constraint id is required'),
  type: ConstraintTypeSchema,
  description: z.string().min(1, 'Constraint description is required'),
  classification: z.enum(['explicit', 'inferred']),
  evidence: z.array(EvidenceItemSchema).default([]),
})

export const ConceptSchema = z.object({
  id: z.string().min(1, 'Concept id is required'),
  name: z.string().min(1, 'Concept name is required'),
  whyItMatters: z.string().min(1, 'whyItMatters explanation is required'),
  prerequisiteConcepts: z.array(z.string()).default([]),
  evidence: z.array(EvidenceItemSchema).default([]),
})

export const PrerequisiteSchema = z.object({
  id: z.string().min(1, 'Prerequisite id is required'),
  topic: z.string().min(1, 'Prerequisite topic is required'),
  description: z.string().min(1, 'Prerequisite description is required'),
  classification: z.enum(['explicit', 'inferred']),
  evidence: z.array(EvidenceItemSchema).default([]),
})

export const MilestoneSchema = z.object({
  id: z.string().min(1, 'Milestone id is required'),
  title: z.string().min(1, 'Milestone title is required'),
  goal: z.string().min(1, 'Milestone goal is required'),
  description: z.string().min(1, 'Milestone description is required'),
  completionCriteria: z.array(z.string()).default([]),
  relatedDeliverableIds: z.array(z.string()).default([]),
  relatedRequirementIds: z.array(z.string()).default([]),
  classification: z.literal('suggested').default('suggested'),
  evidence: z.array(EvidenceItemSchema).default([]),
})

export const AmbiguitySchema = z.object({
  id: z.string().min(1, 'Ambiguity id is required'),
  description: z.string().min(1, 'Ambiguity description is required'),
  impact: z.string().min(1, 'Ambiguity impact is required'),
  suggestedQuestionForInstructor: z.string().min(1, 'suggestedQuestionForInstructor is required'),
  evidence: z.array(EvidenceItemSchema).default([]),
})

export const SubmissionDeadlineSchema = z.object({
  explicit: z.boolean(),
  value: z.string().min(1),
  evidence: EvidenceItemSchema.nullable().optional(),
})

export const AssignmentOverviewSchema = z.object({
  assignmentTitle: z.string().min(1, 'assignmentTitle is required'),
  summary: z.string().min(1, 'summary is required'),
  assignmentType: z.string().nullable().optional(),
  courseId: z.string().min(1, 'courseId is required'),
  courseCode: z.string().nullable().optional(),
  confidenceScore: z.number().min(0).max(1),
  confidenceRationale: z.string().min(1, 'confidenceRationale is required'),
  submissionDeadline: SubmissionDeadlineSchema.nullable().optional(),
})

export const EvidenceValidationSummarySchema = z.object({
  totalCitations: z.number().int().nonnegative(),
  verifiedCitations: z.number().int().nonnegative(),
  unverifiedCitations: z.number().int().nonnegative(),
  correctedPageCitations: z.number().int().nonnegative(),
})

export const AssignmentAnalysisSchema = z.object({
  version: z.literal('1.0.0').default('1.0.0'),
  documentId: z.string().min(1),
  courseId: z.string().min(1),
  overview: AssignmentOverviewSchema,
  deliverables: z.array(DeliverableSchema).default([]),
  requirements: z.array(RequirementSchema).default([]),
  constraints: z.array(ConstraintSchema).default([]),
  conceptsToLearn: z.array(ConceptSchema).default([]),
  prerequisites: z.array(PrerequisiteSchema).default([]),
  suggestedMilestones: z.array(MilestoneSchema).default([]),
  ambiguities: z.array(AmbiguitySchema).default([]),
  metadata: z.object({
    analyzedAt: z.string(),
    modelUsed: z.string(),
    totalSourcePages: z.number().int().nonnegative(),
    validationSummary: EvidenceValidationSummarySchema,
  }),
})

export type AssignmentAnalysisRawOutput = z.infer<typeof AssignmentAnalysisSchema>

/**
 * Validates raw model output against the Zod schema, returning
 * structured errors with field paths if validation fails.
 */
export function validateAssignmentAnalysis(raw: unknown): {
  readonly success: boolean
  readonly data?: AssignmentAnalysisRawOutput
  readonly error?: string
  readonly fieldErrors?: Record<string, string>
} {
  const result = AssignmentAnalysisSchema.safeParse(raw)
  if (result.success) {
    return { success: true, data: result.data }
  }

  const fieldErrors: Record<string, string> = {}
  for (const issue of result.error.issues) {
    const path = issue.path.join('.') || 'root'
    fieldErrors[path] = issue.message
  }

  return {
    success: false,
    error: result.error.message,
    fieldErrors,
  }
}
