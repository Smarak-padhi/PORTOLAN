/**
 * Portolan Companion Workflows A-E
 *
 * Pure, deterministic, zero-dependency domain workflows.
 * Strictly grounded in recorded evidence; zero fabricated citations or artificial productivity scores.
 */

import type {
  ArchitecturalDecisionRecord,
  DemonstratedAbility,
  LearningActivity,
  LearningEvidenceLevel,
  LearningGoal,
  MistakeRecord,
  ProjectRecord,
  SkillEvidenceSummary,
} from './types.js'

// ---------------------------------------------------------------------------
// Workflow A: Exam Preparation
// ---------------------------------------------------------------------------

export interface ExamSyllabusConceptInput {
  readonly conceptId: string
  readonly title: string
  readonly skillId?: string
  readonly weight?: number
}

export interface ExamPreparationInput {
  readonly examTitle: string
  readonly examDateIso: string
  readonly daysRemaining: number
  readonly availableMinutesPerDay: number
  readonly syllabusConcepts: readonly ExamSyllabusConceptInput[]
  readonly evidenceSummaries: readonly SkillEvidenceSummary[]
  readonly dueFlashcardsCount: number
  readonly mistakes?: readonly MistakeRecord[]
}

export interface ExamStudyBlock {
  readonly conceptId: string
  readonly title: string
  readonly focusMode: 'UNASSISTED_RECALL' | 'MISTAKE_REMEDIATION' | 'SPACED_REVIEW'
  readonly estimatedMinutes: number
  readonly rationale: string
  readonly targetSurface: 'ADA_FOLIO' | 'SESSIONS'
}

export interface ExamPreparationWorkflow {
  readonly workflowKind: 'EXAM_PREPARATION'
  readonly examTitle: string
  readonly examDateIso: string
  readonly daysRemaining: number
  readonly totalAvailableMinutes: number
  readonly urgentGaps: readonly {
    readonly conceptId: string
    readonly title: string
    readonly currentLevel: LearningEvidenceLevel | 'UNASSESSED'
    readonly reason: string
  }[]
  readonly studyBlocks: readonly ExamStudyBlock[]
  readonly flashcardReviewMinutes: number
  readonly honestyNotes: readonly string[]
}

export function buildExamPreparationWorkflow(
  input: ExamPreparationInput
): ExamPreparationWorkflow {
  const days = Math.max(0, Math.floor(input.daysRemaining))
  const minsPerDay = Math.max(0, Math.floor(input.availableMinutesPerDay))
  const totalAvailableMinutes = days * minsPerDay

  const evidenceBySkill = new Map<string, SkillEvidenceSummary>()
  for (const summary of input.evidenceSummaries) {
    evidenceBySkill.set(summary.skillId, summary)
    evidenceBySkill.set(summary.skillName.toLowerCase(), summary)
  }

  const unresolvedMistakesByConcept = new Map<string, number>()
  for (const m of input.mistakes ?? []) {
    if (!m.resolvedUnassisted && m.conceptId) {
      unresolvedMistakesByConcept.set(
        m.conceptId,
        (unresolvedMistakesByConcept.get(m.conceptId) ?? 0) + 1
      )
    }
  }

  const urgentGaps: ExamPreparationWorkflow['urgentGaps'][number][] = []
  const candidateBlocks: (ExamStudyBlock & { score: number })[] = []

  for (const concept of input.syllabusConcepts) {
    const summary =
      (concept.skillId ? evidenceBySkill.get(concept.skillId) : undefined) ??
      evidenceBySkill.get(concept.conceptId) ??
      evidenceBySkill.get(concept.title.toLowerCase())

    const mistakeCount = unresolvedMistakesByConcept.get(concept.conceptId) ?? 0
    const weight = concept.weight ?? 1

    if (!summary) {
      urgentGaps.push({
        conceptId: concept.conceptId,
        title: concept.title,
        currentLevel: 'UNASSESSED',
        reason: 'No verified practice or recall evidence recorded yet.',
      })
      candidateBlocks.push({
        conceptId: concept.conceptId,
        title: concept.title,
        focusMode: 'UNASSISTED_RECALL',
        estimatedMinutes: 30,
        rationale: 'Unassessed syllabus concept; run an unassisted recall check.',
        targetSurface: 'SESSIONS',
        score: 90 * weight + mistakeCount * 10,
      })
      continue
    }

    const isWeak =
      summary.crutchVelocityDetected ||
      summary.effectiveLevel === 'EXPOSED' ||
      summary.effectiveLevel === 'RECOGNIZED' ||
      summary.effectiveLevel === 'GUIDED_SOLVED'

    if (isWeak || mistakeCount > 0) {
      urgentGaps.push({
        conceptId: concept.conceptId,
        title: concept.title,
        currentLevel: summary.effectiveLevel,
        reason: summary.crutchVelocityDetected
          ? 'Crutch velocity detected — requires unassisted delayed recall.'
          : mistakeCount > 0
          ? `${mistakeCount} unresolved mistake(s) recorded.`
          : `Currently at ${summary.effectiveLevel}; needs independent demonstration.`,
      })
      candidateBlocks.push({
        conceptId: concept.conceptId,
        title: concept.title,
        focusMode: mistakeCount > 0 ? 'MISTAKE_REMEDIATION' : 'UNASSISTED_RECALL',
        estimatedMinutes: 30,
        rationale:
          mistakeCount > 0
            ? `Resolve ${mistakeCount} recorded mistake(s) without assistance.`
            : `Strengthen from ${summary.effectiveLevel} via unassisted practice.`,
        targetSurface: 'SESSIONS',
        score: (summary.crutchVelocityDetected ? 95 : 80) * weight + mistakeCount * 15,
      })
    } else {
      candidateBlocks.push({
        conceptId: concept.conceptId,
        title: concept.title,
        focusMode: 'SPACED_REVIEW',
        estimatedMinutes: 15,
        rationale: `Verified at ${summary.effectiveLevel}; short spaced retention check.`,
        targetSurface: 'ADA_FOLIO',
        score: 40 * weight,
      })
    }
  }

  candidateBlocks.sort((a, b) => b.score - a.score)

  const flashcardReviewMinutes =
    input.dueFlashcardsCount > 0
      ? Math.min(totalAvailableMinutes, Math.min(30, input.dueFlashcardsCount * 2))
      : 0
  let remainingBudget = Math.max(0, totalAvailableMinutes - flashcardReviewMinutes)

  const studyBlocks: ExamStudyBlock[] = []
  let omittedBlocks = 0
  for (const block of candidateBlocks) {
    if (block.estimatedMinutes <= remainingBudget) {
      studyBlocks.push({
        conceptId: block.conceptId,
        title: block.title,
        focusMode: block.focusMode,
        estimatedMinutes: block.estimatedMinutes,
        rationale: block.rationale,
        targetSurface: block.targetSurface,
      })
      remainingBudget -= block.estimatedMinutes
    } else {
      omittedBlocks += 1
    }
  }

  const honestyNotes: string[] = []
  if (input.syllabusConcepts.length === 0) {
    honestyNotes.push('No syllabus concepts provided; add course topics for targeted prep.')
  }
  if (totalAvailableMinutes === 0) {
    honestyNotes.push('Available preparation time is 0 minutes; no study blocks could be scheduled.')
  } else if (omittedBlocks > 0) {
    honestyNotes.push(
      `${omittedBlocks} lower-priority study block(s) omitted to fit ${totalAvailableMinutes} available minutes.`
    )
  }

  return {
    workflowKind: 'EXAM_PREPARATION',
    examTitle: input.examTitle,
    examDateIso: input.examDateIso,
    daysRemaining: days,
    totalAvailableMinutes,
    urgentGaps,
    studyBlocks,
    flashcardReviewMinutes,
    honestyNotes,
  }
}

// ---------------------------------------------------------------------------
// Workflow B: Theory to Project
// ---------------------------------------------------------------------------

export interface TheoryToProjectInput {
  readonly conceptId: string
  readonly conceptTitle: string
  readonly domain: string
  readonly verifiedLevel: LearningEvidenceLevel
  readonly candidateProjects: readonly ProjectRecord[]
  readonly existingAdrs?: readonly ArchitecturalDecisionRecord[]
}

export interface TheoryToProjectWorkflow {
  readonly workflowKind: 'THEORY_TO_PROJECT'
  readonly conceptId: string
  readonly conceptTitle: string
  readonly readyForApplication: boolean
  readonly prerequisiteWarning: string | null
  readonly matchedProjects: readonly {
    readonly projectId: string
    readonly title: string
    readonly stage: ProjectRecord['stage']
    readonly existingAdrCount: number
    readonly suggestedAction: string
  }[]
  readonly adrPromptQuestions: readonly string[]
}

const INDEPENDENT_OR_HIGHER = new Set<LearningEvidenceLevel>([
  'INDEPENDENTLY_DEMONSTRATED',
  'EXPLAINED',
  'RETAINED',
  'APPLIED_UNFAMILIAR',
])

export function buildTheoryToProjectWorkflow(
  input: TheoryToProjectInput
): TheoryToProjectWorkflow {
  const readyForApplication = INDEPENDENT_OR_HIGHER.has(input.verifiedLevel)
  const prerequisiteWarning = readyForApplication
    ? null
    : `Concept "${input.conceptTitle}" is currently at ${input.verifiedLevel}. Complete an unassisted check before treating project usage as independent mastery.`

  const adrsByProject = new Map<string, number>()
  for (const adr of input.existingAdrs ?? []) {
    adrsByProject.set(adr.projectId, (adrsByProject.get(adr.projectId) ?? 0) + 1)
  }

  const domainLower = input.domain.trim().toLowerCase()
  const matchedProjects = input.candidateProjects
    .filter(
      (p) =>
        p.domain.trim().toLowerCase() === domainLower ||
        p.title.toLowerCase().includes(input.conceptTitle.toLowerCase()) ||
        input.candidateProjects.length <= 3
    )
    .map((p) => {
      const adrCount = adrsByProject.get(p.id) ?? p.decisionIds.length
      return {
        projectId: p.id,
        title: p.title,
        stage: p.stage,
        existingAdrCount: adrCount,
        suggestedAction:
          p.stage === 'EXPLORING'
            ? `Draft an ADR showing how ${input.conceptTitle} shapes ${p.title}'s architecture.`
            : p.stage === 'DESIGNING'
            ? `Document trade-offs of applying ${input.conceptTitle} in ${p.title}.`
            : `Implement or verify ${input.conceptTitle} in ${p.title} and record an ADR/walkthrough.`,
      }
    })

  const adrPromptQuestions = [
    `What concrete constraint in the project requires ${input.conceptTitle}?`,
    `What simpler alternative did you reject, and what trade-off does ${input.conceptTitle} introduce?`,
    `How will you verify ${input.conceptTitle} works under failure or edge-case conditions?`,
  ]

  return {
    workflowKind: 'THEORY_TO_PROJECT',
    conceptId: input.conceptId,
    conceptTitle: input.conceptTitle,
    readyForApplication,
    prerequisiteWarning,
    matchedProjects,
    adrPromptQuestions,
  }
}

// ---------------------------------------------------------------------------
// Workflow C: Opportunity Preparation
// ---------------------------------------------------------------------------

export interface OpportunityPreparationInput {
  readonly opportunityId: string
  readonly title: string
  readonly kind: string
  readonly deadlineIso?: string
  readonly daysRemaining?: number
  readonly requiredSkillIds: readonly string[]
  readonly evidenceSummaries: readonly SkillEvidenceSummary[]
  readonly matchingProjects?: readonly ProjectRecord[]
  readonly availableMinutesTotal: number
}

export interface OpportunityPreparationWorkflow {
  readonly workflowKind: 'OPPORTUNITY_PREPARATION'
  readonly opportunityId: string
  readonly title: string
  readonly readinessLevel: 'READY' | 'PARTIAL' | 'EARLY_STAGE'
  readonly verifiedSkillIds: readonly string[]
  readonly skillGaps: readonly {
    readonly skillId: string
    readonly currentLevel: LearningEvidenceLevel | 'UNASSESSED'
  }[]
  readonly proofProjectIds: readonly string[]
  readonly prepSteps: readonly {
    readonly title: string
    readonly estimatedMinutes: number
    readonly rationale: string
  }[]
  readonly honestyNotes: readonly string[]
}

export function buildOpportunityPreparationWorkflow(
  input: OpportunityPreparationInput
): OpportunityPreparationWorkflow {
  const summaryMap = new Map<string, SkillEvidenceSummary>()
  for (const s of input.evidenceSummaries) {
    summaryMap.set(s.skillId, s)
  }

  const verifiedSkillIds: string[] = []
  const skillGaps: OpportunityPreparationWorkflow['skillGaps'][number][] = []

  for (const skillId of input.requiredSkillIds) {
    const summary = summaryMap.get(skillId)
    if (summary && INDEPENDENT_OR_HIGHER.has(summary.verifiedLevel)) {
      verifiedSkillIds.push(skillId)
    } else {
      skillGaps.push({
        skillId,
        currentLevel: summary?.verifiedLevel ?? 'UNASSESSED',
      })
    }
  }

  const totalRequired = input.requiredSkillIds.length
  const ratio = totalRequired > 0 ? verifiedSkillIds.length / totalRequired : 0
  const readinessLevel: OpportunityPreparationWorkflow['readinessLevel'] =
    totalRequired === 0 ? 'EARLY_STAGE' : ratio >= 0.75 ? 'READY' : ratio >= 0.35 ? 'PARTIAL' : 'EARLY_STAGE'

  const proofProjectIds = (input.matchingProjects ?? [])
    .filter((p) => p.stage === 'BUILDING' || p.stage === 'DEFENDED')
    .map((p) => p.id)

  let remainingMinutes = Math.max(0, Math.floor(input.availableMinutesTotal))
  const prepSteps: { title: string; estimatedMinutes: number; rationale: string }[] = []

  for (const gap of skillGaps) {
    if (remainingMinutes < 25) break
    prepSteps.push({
      title: `Close skill gap: ${gap.skillId}`,
      estimatedMinutes: 25,
      rationale: `Currently ${gap.currentLevel}; complete an unassisted drill or mini-implementation.`,
    })
    remainingMinutes -= 25
  }

  if (proofProjectIds.length > 0 && remainingMinutes >= 20) {
    prepSteps.push({
      title: 'Refine project proof summary & ADR talking points',
      estimatedMinutes: 20,
      rationale: `Connect ${proofProjectIds.length} verified project(s) directly to ${input.title}.`,
    })
    remainingMinutes -= 20
  }

  const honestyNotes: string[] = []
  if (totalRequired === 0) {
    honestyNotes.push('No required skills specified for this opportunity; readiness cannot be scored.')
  }
  if (proofProjectIds.length === 0) {
    honestyNotes.push('No BUILDING/DEFENDED proof projects linked yet.')
  }

  return {
    workflowKind: 'OPPORTUNITY_PREPARATION',
    opportunityId: input.opportunityId,
    title: input.title,
    readinessLevel,
    verifiedSkillIds,
    skillGaps,
    proofProjectIds,
    prepSteps,
    honestyNotes,
  }
}

// ---------------------------------------------------------------------------
// Workflow D: Resume to Interview
// ---------------------------------------------------------------------------

export interface ResumeClaimInput {
  readonly id: string
  readonly statement: string
  readonly verified: boolean
  readonly linkedProjectId?: string
}

export interface ResumeToInterviewInput {
  readonly targetRole: string
  readonly resumeClaims: readonly ResumeClaimInput[]
  readonly adrs: readonly ArchitecturalDecisionRecord[]
  readonly dsaWeaknesses: readonly { category: string; count: number }[]
  readonly interviewTopics: readonly string[]
}

export interface ResumeToInterviewWorkflow {
  readonly workflowKind: 'RESUME_TO_INTERVIEW'
  readonly targetRole: string
  readonly unverifiedClaims: readonly ResumeClaimInput[]
  readonly adrTalkingPoints: readonly {
    readonly adrId: string
    readonly title: string
    readonly tradeOffSummary: string
  }[]
  readonly dsaDrillTopics: readonly string[]
  readonly interviewFocusTopics: readonly string[]
  readonly honestyWarnings: readonly string[]
}

export function buildResumeToInterviewWorkflow(
  input: ResumeToInterviewInput
): ResumeToInterviewWorkflow {
  const unverifiedClaims = input.resumeClaims.filter((c) => !c.verified)
  const adrTalkingPoints = input.adrs.map((adr) => ({
    adrId: adr.id,
    title: adr.title,
    tradeOffSummary: `Chose "${adr.chosenOption}" over [${adr.rejectedAlternatives.join(', ')}]: ${adr.tradeOffs}`,
  }))

  const dsaDrillTopics = [...input.dsaWeaknesses]
    .sort((a, b) => b.count - a.count)
    .map((w) => w.category)

  const honestyWarnings: string[] = []
  if (unverifiedClaims.length > 0) {
    honestyWarnings.push(
      `${unverifiedClaims.length} resume claim(s) lack verified project/ADR or independent evidence — verify or soften before interviews.`
    )
  }
  if (adrTalkingPoints.length === 0) {
    honestyWarnings.push('No ADRs linked; prepare concrete architecture trade-off examples.')
  }

  return {
    workflowKind: 'RESUME_TO_INTERVIEW',
    targetRole: input.targetRole,
    unverifiedClaims,
    adrTalkingPoints,
    dsaDrillTopics,
    interviewFocusTopics: input.interviewTopics,
    honestyWarnings,
  }
}

// ---------------------------------------------------------------------------
// Workflow E: Weekly Reflection (NO artificial productivity scores)
// ---------------------------------------------------------------------------

export interface WeeklyReflectionInput {
  readonly weekStartIso: string
  readonly weekEndIso: string
  readonly activities: readonly LearningActivity[]
  readonly demonstrations: readonly DemonstratedAbility[]
  readonly mistakes: readonly MistakeRecord[]
  readonly completedCompassTitles: readonly string[]
  readonly activeGoals: readonly LearningGoal[]
}

export interface WeeklyReflectionWorkflow {
  readonly workflowKind: 'WEEKLY_REFLECTION'
  readonly weekStartIso: string
  readonly weekEndIso: string
  readonly totalMinutesInvested: number
  readonly activityCount: number
  readonly unassistedPassCount: number
  readonly assistedAttemptCount: number
  readonly resolvedMistakeCount: number
  readonly openMistakeCount: number
  readonly completedCompassTitles: readonly string[]
  readonly activeGoalTitles: readonly string[]
  readonly groundedHighlights: readonly string[]
  readonly calmNextWeekFocus: readonly string[]
}

/**
 * Builds a calm, honest weekly reflection grounded in actual learning evidence.
 * Deliberately omits artificial productivity scores, XP, or punitive streak metrics.
 */
export function buildWeeklyReflection(
  input: WeeklyReflectionInput
): WeeklyReflectionWorkflow {
  const totalMinutesInvested = input.activities.reduce(
    (sum, act) => sum + Math.max(0, act.durationMinutes),
    0
  )

  const unassistedPassCount = input.demonstrations.filter(
    (d) => d.outcome === 'PASS' && d.assistanceLevel === 0
  ).length
  const assistedAttemptCount = input.demonstrations.filter(
    (d) => d.assistanceLevel > 0
  ).length

  const resolvedMistakeCount = input.mistakes.filter((m) => m.resolvedUnassisted).length
  const openMistakeCount = input.mistakes.filter((m) => !m.resolvedUnassisted).length

  const groundedHighlights: string[] = []
  if (totalMinutesInvested > 0) {
    groundedHighlights.push(
      `Invested ${totalMinutesInvested} minutes across ${input.activities.length} recorded learning session(s).`
    )
  }
  if (unassistedPassCount > 0) {
    groundedHighlights.push(
      `Completed ${unassistedPassCount} unassisted PASS demonstration(s).`
    )
  }
  if (resolvedMistakeCount > 0) {
    groundedHighlights.push(
      `Resolved ${resolvedMistakeCount} previously recorded mistake(s) independently.`
    )
  }
  if (groundedHighlights.length === 0) {
    groundedHighlights.push('No recorded learning activities or demonstrations for this window.')
  }

  const calmNextWeekFocus: string[] = []
  if (openMistakeCount > 0) {
    calmNextWeekFocus.push(
      `Revisit ${openMistakeCount} open mistake(s) with unassisted practice.`
    )
  }
  if (assistedAttemptCount > unassistedPassCount && assistedAttemptCount > 0) {
    calmNextWeekFocus.push(
      'Convert assisted practice into independent recall checks before moving on.'
    )
  }
  for (const goal of input.activeGoals.filter((g) => g.status === 'ACTIVE').slice(0, 2)) {
    calmNextWeekFocus.push(`Continue steady progress toward goal: ${goal.title}.`)
  }

  return {
    workflowKind: 'WEEKLY_REFLECTION',
    weekStartIso: input.weekStartIso,
    weekEndIso: input.weekEndIso,
    totalMinutesInvested,
    activityCount: input.activities.length,
    unassistedPassCount,
    assistedAttemptCount,
    resolvedMistakeCount,
    openMistakeCount,
    completedCompassTitles: input.completedCompassTitles,
    activeGoalTitles: input.activeGoals
      .filter((g) => g.status === 'ACTIVE')
      .map((g) => g.title),
    groundedHighlights,
    calmNextWeekFocus,
  }
}
