/**
 * Portolan Career Domain — Pure TypeScript Contracts
 *
 * Covers Career Exploration, Role Catalogue, Roadmaps, Resume Vault,
 * Job Alignment, Application Prep, and Interview Practice.
 *
 * Strictly zero Electron, Node.js, SQLite, or vendor AI SDK dependencies.
 */

import type { AssistanceLevel, LearningEvidenceLevel } from '../companion/types.js'
import type { ProjectPortfolioRecord } from '../projects/types.js'
import type { ApplicationStatus, Opportunity } from '../radar/types.js'

// ── Core Career Profile & Goals ─────────────────────────────────────────────

export type CareerGoalKind =
  | 'EXPLORATION'
  | 'INTERNSHIP'
  | 'GRADUATE_ROLE'
  | 'RESEARCH'
  | 'SKILL_FOUNDATION'

export type CareerTimeline = '3_MONTHS' | '6_MONTHS' | '12_MONTHS' | 'FLEXIBLE'

export type CareerGoalStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'ARCHIVED'

export interface CareerGoal {
  readonly id: string
  readonly targetRoleId: string
  readonly targetRoleTitle: string
  readonly goalKind: CareerGoalKind
  readonly targetTimeline: CareerTimeline
  readonly weeklyHours: number
  readonly status: CareerGoalStatus
  readonly notes?: string
  readonly createdAt: string
  readonly updatedAt: string
  readonly pausedAt?: string
}

export type SkillCategory =
  | 'FUNDAMENTAL'
  | 'TOOLING'
  | 'SYSTEMS'
  | 'DOMAIN'
  | 'COMMUNICATION'

export type SkillImportance = 'CORE' | 'HELPFUL' | 'OPTIONAL'

export interface SkillRequirement {
  readonly skillId: string
  readonly skillName: string
  readonly category: SkillCategory
  readonly importance: SkillImportance
  readonly targetEvidenceLevel: LearningEvidenceLevel
  readonly description: string
}

export type RoleDomain =
  | 'SOFTWARE'
  | 'BACKEND'
  | 'FRONTEND'
  | 'FULL_STACK'
  | 'AI_ML'
  | 'DATA_SCIENCE'
  | 'DATA_ENGINEERING'
  | 'CYBERSECURITY'
  | 'CLOUD_DEVOPS'
  | 'IOT'
  | 'EMBEDDED'
  | 'ELECTRONICS'
  | 'ROBOTICS'
  | 'RESEARCH'

export interface RoleProfile {
  readonly id: string
  readonly title: string
  readonly domain: RoleDomain
  readonly summary: string
  readonly responsibilities: readonly string[]
  readonly prerequisites: readonly string[]
  readonly technologies: readonly string[]
  readonly coreConcepts: readonly string[]
  readonly skillRequirements: readonly SkillRequirement[]
  readonly exampleProjects: readonly string[]
  readonly adjacentRoleIds: readonly string[]
  readonly beginnerPath: readonly string[]
  readonly assessmentFormats: readonly string[]
  readonly regionalMarketUncertainties: readonly string[]
  readonly tags: readonly string[]
}

export type CareerEvidenceKind =
  | 'PROJECT'
  | 'DSA'
  | 'COURSEWORK'
  | 'INTERVIEW'
  | 'CONTRIBUTION'
  | 'STUDENT_ENTRY'

export interface CareerEvidence {
  readonly id: string
  readonly title: string
  readonly kind: CareerEvidenceKind
  readonly skillIds: readonly string[]
  readonly evidenceLevel: LearningEvidenceLevel
  readonly assistanceLevel: AssistanceLevel
  readonly sourceRef: string
  readonly verifiedAt: string
  readonly summary: string
  readonly isAiAssisted: boolean
}

export type AcademicYearStage =
  | 'YEAR_1'
  | 'YEAR_2'
  | 'YEAR_3'
  | 'YEAR_4'
  | 'GRADUATE'
  | 'SELF_TAUGHT'
  | 'CAREER_SWITCHER'

export interface CareerProfileSkill {
  readonly skillId: string
  readonly skillName: string
  readonly domain: string
  readonly evidenceLevel: LearningEvidenceLevel
}

export interface CareerProfile {
  readonly id: string
  readonly displayName: string
  readonly academicYear: AcademicYearStage
  readonly discipline: string
  readonly interests: readonly string[]
  readonly weeklyAvailableHours: number
  readonly activeGoal: CareerGoal | null
  readonly skills: readonly CareerProfileSkill[]
  readonly weakAreas: readonly string[]
  readonly portfolioProjects: readonly ProjectPortfolioRecord[]
  readonly evidences: readonly CareerEvidence[]
  readonly updatedAt: string
}

// ── Resume Vault & Claim Provenance ─────────────────────────────────────────

export type ClaimProvenance =
  | 'VERIFIED_PROJECT'
  | 'DEMONSTRATED_SKILL'
  | 'STUDENT_PROVIDED'
  | 'AI_ASSISTED'
  | 'UNVERIFIED_CLAIM'

export type ResumeSectionKind =
  | 'SUMMARY'
  | 'EXPERIENCE'
  | 'PROJECT'
  | 'SKILL'
  | 'EDUCATION'
  | 'ACHIEVEMENT'

export interface ResumeClaimRevision {
  readonly revisedAt: string
  readonly previousStatement: string
  readonly previousProvenance: ClaimProvenance
  readonly reason: string
}

export interface ResumeClaim {
  readonly id: string
  readonly section: ResumeSectionKind
  readonly statement: string
  readonly provenance: ClaimProvenance
  readonly evidenceLevel?: LearningEvidenceLevel
  readonly assistanceLevel?: AssistanceLevel
  readonly sourceRef?: string
  readonly verifiedByStudent: boolean
  readonly confirmedAt?: string
  readonly createdAt: string
  readonly updatedAt: string
  readonly revisionHistory: readonly ResumeClaimRevision[]
}

export type ResumeTemplateId = 'classic-technical' | 'compact-engineering'

export interface ResumeVersion {
  readonly id: string
  readonly versionNumber: number
  readonly label: string
  readonly templateId: ResumeTemplateId
  readonly targetRoleTitle?: string
  readonly opportunityId?: string
  readonly claims: readonly ResumeClaim[]
  readonly createdAt: string
  readonly notes?: string
}

export interface ResumeLink {
  readonly label: string
  readonly url: string
}

export interface ResumeEducationEntry {
  readonly institution: string
  readonly degree: string
  readonly period: string
  readonly highlights: readonly string[]
}

export interface ResumeDocument {
  readonly id: string
  readonly ownerName: string
  readonly headline?: string
  readonly contact: {
    readonly email?: string
    readonly location?: string
    readonly links: readonly ResumeLink[]
  }
  readonly education: readonly ResumeEducationEntry[]
  readonly claims: readonly ResumeClaim[]
  readonly versions: readonly ResumeVersion[]
  readonly updatedAt: string
}

export type ResumeImportFormat = 'JSON_RESUME' | 'MARKDOWN' | 'PLAIN_TEXT'

export interface ResumeImportPreview {
  readonly sourceFormat: ResumeImportFormat
  readonly extractedName?: string
  readonly extractedHeadline?: string
  readonly extractedSkills: readonly string[]
  readonly extractedEducation: readonly string[]
  readonly extractedClaims: readonly ResumeClaim[]
  readonly warnings: readonly string[]
  readonly requiresExplicitConfirmation: true
}

// ── Job Alignment & Application Preparation ─────────────────────────────────

export interface JobAlignmentStrength {
  readonly requirement: string
  readonly matchedClaimIds: readonly string[]
  readonly evidenceSummary: string
  readonly provenance: ClaimProvenance
}

export interface JobAlignmentGap {
  readonly requirement: string
  readonly severity: 'CORE' | 'NICE_TO_HAVE'
  readonly suggestedAction: string
}

export interface JobAlignmentUnverifiedMatch {
  readonly requirement: string
  readonly claimId: string
  readonly warning: string
}

export interface JobAlignment {
  readonly opportunityId?: string
  readonly roleTitle: string
  readonly companyName?: string
  readonly normalizedRequirements: readonly string[]
  readonly matchedStrengths: readonly JobAlignmentStrength[]
  readonly genuineGaps: readonly JobAlignmentGap[]
  readonly unverifiedMatches: readonly JobAlignmentUnverifiedMatch[]
  readonly honestSummary: string
}

export type CompanySourceLabel =
  | 'OFFICIALLY_SOURCED'
  | 'PUBLIC_THIRD_PARTY'
  | 'USER_PROVIDED'
  | 'HISTORICAL_STALE'
  | 'UNKNOWN'

export interface CompanyPreparationProfile {
  readonly companyName: string
  readonly sourceLabel: CompanySourceLabel
  readonly sourceUrl?: string
  readonly lastVerifiedAt?: string
  readonly engineeringFocus: readonly string[]
  readonly interviewStages: readonly string[]
  readonly preparationNotes: readonly string[]
  readonly uncertaintyNotes: readonly string[]
}

export type PortolanModuleLink = 'COURSES' | 'DSA' | 'PROJECTS' | 'RADAR' | 'CAREER'

export interface ApplicationChecklistItem {
  readonly id: string
  readonly label: string
  readonly completed: boolean
  readonly linkedModule: PortolanModuleLink
}

export interface ApplicationPreparationPlan {
  readonly id: string
  readonly opportunityId?: string
  readonly opportunity?: Opportunity
  readonly roleTitle: string
  readonly companyName: string
  readonly status: ApplicationStatus
  readonly alignment: JobAlignment
  readonly companyProfile: CompanyPreparationProfile
  readonly checklist: readonly ApplicationChecklistItem[]
  readonly targetDateIso?: string
  readonly updatedAt: string
}

// ── Career Roadmap ──────────────────────────────────────────────────────────

export type CareerMilestoneStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'PAUSED'

export interface CareerMilestone {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly linkedModule: PortolanModuleLink
  readonly targetRef?: string
  readonly estimatedHours: number
  readonly priority: 'HIGH' | 'MEDIUM' | 'LOW'
  readonly status: CareerMilestoneStatus
  readonly rationale: string
  readonly prerequisites: readonly string[]
}

export interface CareerRoadmap {
  readonly id: string
  readonly goalId: string
  readonly roleId: string
  readonly roleTitle: string
  readonly status: 'ACTIVE' | 'PAUSED' | 'COMPLETED'
  readonly weeklyHours: number
  readonly estimatedTotalWeeks: number
  readonly adaptationNotes: readonly string[]
  readonly milestones: readonly CareerMilestone[]
  readonly generatedAt: string
  readonly updatedAt: string
}

// ── Interview & Technical Assessment Contracts (Sections 13–19) ─────────────

export type InterviewMode =
  | 'BEHAVIORAL_STAR'
  | 'PROJECT_DEEP_DIVE'
  | 'DSA_PROBLEM_SOLVING'
  | 'CODE_REVIEW_DEBUGGING'
  | 'SYSTEMS_DESIGN'
  | 'SQL_DATA_MODELING'
  | 'CONCEPTUAL_FUNDAMENTALS'
  | 'APTITUDE_QUANTITATIVE'
  | 'ARCHITECTURE_TRADEOFFS'
  | 'RAPID_TECHNICAL_SCREEN'

export type InterviewPracticeMode = 'GUIDED' | 'MOCK' | 'INDEPENDENT_ASSESSMENT'

export type InterviewAssessmentBasis =
  | 'LEXICAL_HEURISTIC'
  | 'SQL_DATABASE'
  | 'APTITUDE'
  | 'DSA'

export type QuestionSourceProvenance =
  | 'CURATED_STARTER_BANK'
  | 'PROJECT_GROUNDED'
  | 'ADR_GROUNDED'
  | 'USER_PROVIDED'

export interface CurriculumBreadthMetadata {
  readonly totalModesCovered: number
  readonly starterBankNote: string
  readonly perModeCounts: Readonly<Record<InterviewMode, number>>
  readonly limitations: readonly string[]
}

export interface RubricCriterion {
  readonly id: string
  readonly name: string
  readonly weight: number
  readonly description: string
}

export interface AssessmentRubric {
  readonly id: string
  readonly mode: InterviewMode
  readonly criteria: readonly RubricCriterion[]
  readonly maxScore: number
}

export interface InterviewQuestion {
  readonly id: string
  readonly mode: InterviewMode
  readonly difficulty: 'FOUNDATIONAL' | 'INTERMEDIATE' | 'ADVANCED'
  readonly prompt: string
  readonly followUps: readonly string[]
  readonly rubricId: string
  readonly expectedConcepts: readonly string[]
  readonly hints: readonly string[]
  readonly sourceProvenance: QuestionSourceProvenance
  readonly topicTag?: string
  readonly specialization?: string
  readonly groundedInRefs?: readonly string[]
}

export interface CriterionScore {
  readonly criterionId: string
  readonly score: number
  readonly maxScore: number
  readonly note: string
}

export type InterviewRubricDimension =
  | 'conceptualAccuracy'
  | 'reasoning'
  | 'correctness'
  | 'tradeoffAwareness'
  | 'explanation'
  | 'communicationClarity'
  | 'independence'
  | 'constraintAdaptation'

export interface StarStructureCheck {
  readonly applicable: boolean
  readonly hasSituation: boolean
  readonly hasTask: boolean
  readonly hasAction: boolean
  readonly hasResult: boolean
  readonly missingComponents: readonly ('SITUATION' | 'TASK' | 'ACTION' | 'RESULT')[]
}

export interface IntegrityAuditResult {
  readonly promptInjectionDetected: boolean
  readonly unverifiedClaimsDetected: boolean
  readonly flags: readonly string[]
}

export interface InterviewFeedback {
  readonly questionId: string
  readonly practiceMode: InterviewPracticeMode
  readonly assessmentBasis?: InterviewAssessmentBasis
  readonly assistanceLevel: AssistanceLevel
  readonly criterionScores: readonly CriterionScore[]
  readonly dimensionScores: Readonly<Record<InterviewRubricDimension, number>>
  readonly overallScore: number
  readonly strengths: readonly string[]
  readonly gaps: readonly string[]
  readonly nextSteps: readonly string[]
  readonly uncertaintyNotes: readonly string[]
  readonly starCheck?: StarStructureCheck
  readonly integrityAudit: IntegrityAuditResult
  readonly recommendedEvidenceLevel: LearningEvidenceLevel
  readonly eligibleForMasteryPromotion: boolean
}

export interface InterviewSession {
  readonly id: string
  readonly roleId: string
  readonly mode: InterviewMode
  readonly practiceMode: InterviewPracticeMode
  readonly questions: readonly InterviewQuestion[]
  readonly feedbacks: readonly InterviewFeedback[]
  readonly startedAt: string
  readonly completedAt?: string
}

export interface SqlExercise {
  readonly id: string
  readonly title: string
  readonly difficulty: 'FOUNDATIONAL' | 'INTERMEDIATE' | 'ADVANCED'
  readonly topicTag?: string
  readonly schemaSql: string
  readonly seedSql: string
  readonly prompt: string
  readonly referenceSql: string
  readonly expectedRows: readonly Readonly<Record<string, unknown>>[]
  readonly orderSensitive?: boolean
  readonly expectedConcepts: readonly string[]
  readonly sampleSolutionOutline: string
  readonly commonPitfalls: readonly string[]
}

export interface SystemsDesignApproach {
  readonly name: string
  readonly summary: string
  readonly bestWhen: string
  readonly tradeoffs: readonly string[]
}

export interface SystemsDesignCounterfactual {
  readonly constraintChange: string
  readonly architecturalImpact: string
  readonly revisedFocus: string
}

export interface SystemsDesignScenario {
  readonly id: string
  readonly title: string
  readonly difficulty: 'FOUNDATIONAL' | 'INTERMEDIATE' | 'ADVANCED'
  readonly prompt: string
  readonly functionalRequirements: readonly string[]
  readonly nonFunctionalRequirements: readonly string[]
  readonly constraints: readonly string[]
  readonly keyTradeoffs: readonly string[]
  readonly rubricCriteria: readonly string[]
  readonly defensibleApproaches: readonly SystemsDesignApproach[]
  readonly counterfactuals: readonly SystemsDesignCounterfactual[]
}

export interface AptitudeQuestion {
  readonly id: string
  readonly category:
    | 'PROBABILITY'
    | 'COMPLEXITY_ESTIMATION'
    | 'LOGIC'
    | 'NUMERICAL_REASONING'
    | 'VERBAL_REASONING'
  readonly prompt: string
  readonly options?: readonly string[]
  readonly answer: string
  readonly explanation: string
}

export interface PlacementActionItem {
  readonly id: string
  readonly title: string
  readonly priority: 'HIGH' | 'MEDIUM' | 'LOW'
  readonly linkedModule: PortolanModuleLink
  readonly rationale: string
}

export interface PlacementCommandSummary {
  readonly activeGoalCount: number
  readonly latestResumeVersionCount: number
  readonly unverifiedResumeClaimCount: number
  readonly savedApplicationCount: number
  readonly completedInterviewCount: number
  readonly averageIndependentScore: number | null
  readonly weakInterviewModes: readonly InterviewMode[]
  readonly aptitudeGaps: readonly string[]
  readonly eligibilityNotes: readonly string[]
  readonly nextActions: readonly PlacementActionItem[]
  readonly honestCaveats: readonly string[]
}
