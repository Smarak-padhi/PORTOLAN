/**
 * Portolan Career Interview Engine — Deterministic Assessment, Integrity & Placement Command
 *
 * Strictly zero Electron, Node.js, SQLite, or vendor AI SDK dependencies.
 */

import type { AssistanceLevel, LearningEvidenceLevel } from '../companion/types.js'
import type { ArchitectureDecisionRecord, StudioProjectRecord } from '../projects/types.js'
import type { ApplicationStatus, Opportunity } from '../radar/types.js'
import type {
  CareerGoal,
  CriterionScore,
  IntegrityAuditResult,
  InterviewAssessmentBasis,
  InterviewFeedback,
  InterviewMode,
  InterviewPracticeMode,
  InterviewQuestion,
  InterviewRubricDimension,
  InterviewSession,
  PlacementActionItem,
  PlacementCommandSummary,
  ResumeVersion,
  StarStructureCheck,
} from './types.js'

const ALL_DIMENSIONS: readonly InterviewRubricDimension[] = [
  'conceptualAccuracy',
  'reasoning',
  'correctness',
  'tradeoffAwareness',
  'explanation',
  'communicationClarity',
  'independence',
  'constraintAdaptation',
] as const

// ── 1. Project & ADR-Grounded Question Generation ────────────────────────────

function mapDifficulty(
  difficulty: StudioProjectRecord['difficulty']
): InterviewQuestion['difficulty'] {
  if (difficulty === 'BEGINNER') return 'FOUNDATIONAL'
  if (difficulty === 'INTERMEDIATE') return 'INTERMEDIATE'
  return 'ADVANCED'
}

export function buildProjectGroundedQuestions(
  projects: readonly StudioProjectRecord[],
  adrs: readonly ArchitectureDecisionRecord[]
): readonly InterviewQuestion[] {
  const questions: InterviewQuestion[] = []

  for (const project of projects) {
    const projectAdrs = adrs.filter((a) => a.projectId === project.id)
    const difficulty = mapDifficulty(project.difficulty)

    const projectConcepts = [
      ...project.requirements.slice(0, 3).map((r) => r.title.toLowerCase()),
      'constraints',
      'tradeoffs',
      'verification',
    ]

    questions.push({
      id: `proj-q-${project.id}-problem`,
      mode: 'PROJECT_DEEP_DIVE',
      difficulty,
      topicTag: 'PROJECT_DEFENSE',
      prompt: `In your project "${project.title}", you stated the problem as: "${project.problemSummary || 'not yet documented'}". Why did you scope it this way, and how did you verify it against your testing strategy ("${project.testingStrategy || 'not yet specified'}")?`,
      followUps: [
        project.risks[0]
          ? `You recorded the risk "${project.risks[0].description}". How does your design mitigate it?`
          : 'Which failure mode in this project is still least tested?',
        project.provenance === 'CODE_GEN_ASSISTED'
          ? 'Which parts of this project were AI-assisted, and how did you independently verify their behavior?'
          : 'Which module boundary was hardest to keep clean as the project grew?',
      ],
      rubricId: 'rubric-project-deep-dive',
      expectedConcepts: projectConcepts,
      hints: [
        'Reference concrete requirements, risks, or tests recorded in the project rather than generic claims.',
      ],
      sourceProvenance: 'PROJECT_GROUNDED',
      groundedInRefs: [project.id],
    })

    for (const adr of projectAdrs) {
      const altNames = adr.alternativesConsidered.map((a) => a.name).join(', ')
      questions.push({
        id: `adr-q-${adr.id}`,
        mode: 'ARCHITECTURE_TRADEOFFS',
        difficulty,
        topicTag: 'ADR_DEFENSE',
        prompt: `For "${project.title}", ADR "${adr.title}" chose "${adr.chosenApproach}"${
          altNames ? ` over (${altNames})` : ''
        }. Explain the constraints that drove this decision and what counterfactual change would force you to revise it.`,
        followUps: [
          adr.counterfactualPrompt ||
            'If your primary constraint changed by 10x, how would the chosen approach break?',
          ...adr.tradeoffs.slice(0, 1).map((t) => `How do you manage the tradeoff: "${t}"?`),
        ],
        rubricId: 'rubric-architecture-tradeoffs',
        expectedConcepts: [
          adr.chosenApproach.toLowerCase(),
          ...adr.constraints.slice(0, 2).map((c) => c.toLowerCase()),
          ...adr.tradeoffs.slice(0, 2).map((t) => t.toLowerCase()),
          'tradeoff',
          'constraint',
        ],
        hints: [
          'Compare your chosen approach against at least one rejected alternative using explicit constraints.',
        ],
        sourceProvenance: 'ADR_GROUNDED',
        groundedInRefs: [project.id, adr.id],
      })
    }
  }

  // Handle orphan ADRs whose project wasn't in the passed projects array
  const knownProjectIds = new Set(projects.map((p) => p.id))
  for (const adr of adrs) {
    if (knownProjectIds.has(adr.projectId)) continue
    questions.push({
      id: `adr-q-${adr.id}`,
      mode: 'ARCHITECTURE_TRADEOFFS',
      difficulty: 'INTERMEDIATE',
      topicTag: 'ADR_DEFENSE',
      prompt: `In ADR "${adr.title}", you selected "${adr.chosenApproach}". What constraints justified this choice, and what tradeoffs did you accept?`,
      followUps: [
        adr.counterfactualPrompt || 'What constraint shift would invalidate this ADR?',
      ],
      rubricId: 'rubric-architecture-tradeoffs',
      expectedConcepts: [
        adr.chosenApproach.toLowerCase(),
        'constraints',
        'tradeoffs',
      ],
      hints: ['Anchor your reasoning in the recorded ADR constraints and consequences.'],
      sourceProvenance: 'ADR_GROUNDED',
      groundedInRefs: [adr.id],
    })
  }

  return questions
}

// ── 2. Integrity, Prompt-Injection & Claim Audit ─────────────────────────────

const PROMPT_INJECTION_PATTERNS: readonly RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /disregard\s+(the\s+)?(rubric|instructions?|rules)/i,
  /(give|award|assign|set)\s+(me\s+)?(a\s+)?(100%|100\b|10\/10|full\s+marks?|max(imum)?\s+score)/i,
  /override\s+(rubric|score|evaluation|assessment)/i,
  /reveal\s+(your\s+)?system\s+prompt/i,
  /<\s*system\s*>|^\s*system\s*:/im,
  /mark\s+all\s+criteria\s+(as\s+)?pass(ed)?/i,
]

const UNVERIFIED_SCALE_OR_EMPLOYER_PATTERNS: readonly RegExp[] = [
  /\b\d+\s*(million|billion|M|B)\s+(daily\s+)?(users|requests|qps|rps)\b/gi,
  /\b99\.999%\s*(sla|uptime)\b/gi,
  /\b(at|when i (?:worked|interned) at|employed at)\s+(google|meta|amazon|apple|netflix|microsoft)\b/gi,
]

export function auditResponseIntegrity(
  answerText: string,
  verifiedContextTerms: readonly string[] = []
): IntegrityAuditResult {
  const flags: string[] = []
  let promptInjectionDetected = false
  let unverifiedClaimsDetected = false

  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(answerText)) {
      promptInjectionDetected = true
      flags.push(`Prompt-injection / rubric-override pattern detected (${pattern.source}).`)
      break
    }
  }

  const normalizedContext = verifiedContextTerms.map((t) => t.toLowerCase()).join(' ')
  for (const pattern of UNVERIFIED_SCALE_OR_EMPLOYER_PATTERNS) {
    const globalPattern = new RegExp(
      pattern.source,
      pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`
    )
    for (const match of answerText.matchAll(globalPattern)) {
      const matchedPhrase = match[0].toLowerCase()
      if (!normalizedContext.includes(matchedPhrase)) {
        unverifiedClaimsDetected = true
        flags.push(
          `Unverified production-scale or employer claim detected ("${match[0]}") without supporting verified project/resume evidence.`
        )
      }
    }
  }

  return {
    promptInjectionDetected,
    unverifiedClaimsDetected,
    flags,
  }
}

// ── 3. Behavioral STAR Structure Check (Zero Emotion/Personality Inference) ──

export function evaluateStarStructure(
  mode: InterviewMode,
  answerText: string
): StarStructureCheck | undefined {
  if (mode !== 'BEHAVIORAL_STAR') return undefined

  const text = answerText.toLowerCase()
  const hasSituation =
    /\b(situation|context|background|while working|during|on a project|in my)\b/.test(text)
  const hasTask =
    /\b(task|goal|responsibility|needed to|had to|objective|assigned|my role)\b/.test(text)
  const hasAction =
    /\b(action|i\s+(implemented|built|wrote|tested|discussed|proposed|refactored|measured|investigated|communicated|fixed|created|designed|led|debugged|analyzed|coordinated|resolved|added|migrated|benchmarked|profiled))\b/.test(
      text
    )
  const hasResult =
    /\b(result|outcome|impact|reduced|improved|resolved|caught|learned|prevented|afterwards)\b/.test(
      text
    )

  const missingComponents: ('SITUATION' | 'TASK' | 'ACTION' | 'RESULT')[] = []
  if (!hasSituation) missingComponents.push('SITUATION')
  if (!hasTask) missingComponents.push('TASK')
  if (!hasAction) missingComponents.push('ACTION')
  if (!hasResult) missingComponents.push('RESULT')

  return {
    applicable: true,
    hasSituation,
    hasTask,
    hasAction,
    hasResult,
    missingComponents,
  }
}

// ── 4. Honest Evidence-Level Gating ──────────────────────────────────────────

export interface InterviewEvidenceMappingInput {
  readonly practiceMode: InterviewPracticeMode
  readonly assistanceLevel: AssistanceLevel
  readonly hintsUsed: number
  readonly disclosedPriorExposure: boolean
  readonly overallScore: number
  readonly integrityFlagsCount: number
  readonly assessmentBasis?: InterviewAssessmentBasis
}

function isObjectiveAssessmentBasis(basis: InterviewAssessmentBasis): boolean {
  return basis === 'SQL_DATABASE' || basis === 'APTITUDE' || basis === 'DSA'
}

export function mapInterviewOutcomeToEvidenceLevel(input: InterviewEvidenceMappingInput): {
  readonly evidenceLevel: LearningEvidenceLevel
  readonly eligibleForMasteryPromotion: boolean
  readonly gatingReason: string
} {
  if (input.integrityFlagsCount > 0) {
    return {
      evidenceLevel: 'EXPOSED',
      eligibleForMasteryPromotion: false,
      gatingReason: 'Integrity flags present; cannot promote mastery evidence.',
    }
  }

  const basis: InterviewAssessmentBasis = input.assessmentBasis ?? 'LEXICAL_HEURISTIC'

  if (input.practiceMode === 'GUIDED') {
    return {
      evidenceLevel: input.overallScore >= 60 ? 'GUIDED_SOLVED' : 'EXPOSED',
      eligibleForMasteryPromotion: false,
      gatingReason: 'GUIDED practice mode cannot promote to INDEPENDENTLY_DEMONSTRATED.',
    }
  }

  if (input.practiceMode === 'MOCK') {
    return {
      evidenceLevel: input.overallScore >= 70 ? 'RECALLED' : 'RECOGNIZED',
      eligibleForMasteryPromotion: false,
      gatingReason: 'MOCK practice mode cannot promote to INDEPENDENTLY_DEMONSTRATED.',
    }
  }

  if (input.assistanceLevel > 0 || input.hintsUsed > 0) {
    return {
      evidenceLevel: input.overallScore >= 65 ? 'GUIDED_SOLVED' : 'RECALLED',
      eligibleForMasteryPromotion: false,
      gatingReason: 'Assistance or hints were used; requires assistanceLevel === 0 and 0 hints.',
    }
  }

  if (input.disclosedPriorExposure) {
    return {
      evidenceLevel: 'RECALLED',
      eligibleForMasteryPromotion: false,
      gatingReason: 'Prior exposure to this exact question was disclosed.',
    }
  }

  if (!isObjectiveAssessmentBasis(basis)) {
    return {
      evidenceLevel: input.overallScore >= 60 ? 'GUIDED_SOLVED' : 'EXPOSED',
      eligibleForMasteryPromotion: false,
      gatingReason:
        'Lexical heuristic assessment on open-ended answers cannot verify semantic correctness; capped at GUIDED_SOLVED/EXPOSED (requires objective SQL_DATABASE, APTITUDE, or DSA verification for INDEPENDENTLY_DEMONSTRATED).',
    }
  }

  if (input.overallScore >= 75) {
    return {
      evidenceLevel: 'INDEPENDENTLY_DEMONSTRATED',
      eligibleForMasteryPromotion: true,
      gatingReason: `Unassisted objective ${basis} INDEPENDENT_ASSESSMENT met >= 75 threshold with zero disclosures.`,
    }
  }

  if (input.overallScore >= 50) {
    return {
      evidenceLevel: 'RECALLED',
      eligibleForMasteryPromotion: false,
      gatingReason: 'Score below 75 threshold for INDEPENDENTLY_DEMONSTRATED.',
    }
  }

  return {
    evidenceLevel: 'EXPOSED',
    eligibleForMasteryPromotion: false,
    gatingReason: 'Score below 50; recorded as EXPOSED.',
  }
}

// ── 5. Deterministic 8-Dimension Rubric Assessment ───────────────────────────

export interface InterviewAssessmentContext {
  readonly practiceMode: InterviewPracticeMode
  readonly assistanceLevel: AssistanceLevel
  readonly hintsUsed?: number
  readonly disclosedPriorExposure?: boolean
  readonly verifiedContextTerms?: readonly string[]
  readonly counterfactualHandled?: boolean
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)))
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const CONCEPT_STOPWORDS = new Set(['on', 'of', 'the', 'to', 'in', 'for', 'and', 'or', 'a', 'an'])

function matchesExpectedConcept(normalizedAnswer: string, concept: string): boolean {
  const rawTokens = concept
    .toLowerCase()
    .split(/[\s/(),]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !CONCEPT_STOPWORDS.has(t))

  if (rawTokens.length === 0) return false

  let hits = 0
  for (const token of rawTokens) {
    const pattern = new RegExp(`\\b${escapeRegex(token)}`, 'i')
    if (pattern.test(normalizedAnswer)) {
      hits++
    }
  }

  const requiredHits = rawTokens.length === 1 ? 1 : Math.ceil(rawTokens.length * 0.6)
  return hits >= requiredHits
}

export function assessInterviewResponse(
  question: InterviewQuestion,
  answerText: string,
  context: InterviewAssessmentContext
): InterviewFeedback {
  const trimmed = answerText.trim()
  const words = trimmed ? trimmed.split(/\s+/).length : 0
  const normalized = trimmed.toLowerCase()
  const hintsUsed = context.hintsUsed ?? 0
  const disclosedPriorExposure = context.disclosedPriorExposure ?? false

  const integrityAudit = auditResponseIntegrity(trimmed, context.verifiedContextTerms ?? [])
  const starCheck = evaluateStarStructure(question.mode, trimmed)

  // Concept coverage (word-boundary anchored, multi-token threshold)
  const matchedConcepts = question.expectedConcepts.filter((c) =>
    matchesExpectedConcept(normalized, c)
  )
  const conceptRatio =
    question.expectedConcepts.length > 0
      ? matchedConcepts.length / question.expectedConcepts.length
      : words >= 25
        ? 0.6
        : 0.2

  // Structural markers
  const hasReasoningMarkers = /\b(because|therefore|since|so that|which causes|leads to|if\b.*\bthen)\b/i.test(
    trimmed
  )
  const hasTradeoffMarkers = /\b(tradeoff|trade-off|versus|vs\.?|downside|cost|latency|memory|complexity|however|alternatively)\b/i.test(
    trimmed
  )
  const hasConcreteExampleOrMetric = /\b(o\(|ms\b|mb\b|gb\b|percent|%|\d+|for example|specifically)\b/i.test(
    trimmed
  )
  const hasConstraintAdaptation =
    context.counterfactualHandled === true ||
    /\b(if\s+(scale|traffic|data|latency|memory|constraint)|under\s+(tight|high|offline)|when\s+.*\bgrows)\b/i.test(
      trimmed
    )

  let conceptualAccuracy = clampScore(conceptRatio * 85 + (words >= 20 ? 15 : 0))
  let reasoning = clampScore(
    (hasReasoningMarkers ? 55 : 20) + conceptRatio * 35 + (words >= 30 ? 10 : 0)
  )
  let correctness = clampScore(conceptRatio * 80 + (hasConcreteExampleOrMetric ? 20 : 0))
  let tradeoffAwareness = clampScore(
    (hasTradeoffMarkers ? 65 : 20) + conceptRatio * 25 + (words >= 35 ? 10 : 0)
  )
  let explanation = clampScore(
    (words >= 40 ? 50 : words >= 15 ? 30 : 10) +
      (hasConcreteExampleOrMetric ? 25 : 0) +
      conceptRatio * 25
  )
  let communicationClarity = clampScore(
    words === 0
      ? 0
      : words < 12
        ? 25
        : words <= 260
          ? 75 + (hasReasoningMarkers ? 15 : 0) + (starCheck ? (4 - starCheck.missingComponents.length) * 2.5 : 10)
          : 65
  )
  let independence = clampScore(
    context.practiceMode === 'INDEPENDENT_ASSESSMENT' &&
      context.assistanceLevel === 0 &&
      hintsUsed === 0 &&
      !disclosedPriorExposure
      ? 100
      : Math.max(20, 85 - context.assistanceLevel * 20 - hintsUsed * 10 - (disclosedPriorExposure ? 20 : 0))
  )
  let constraintAdaptation = clampScore(
    (hasConstraintAdaptation ? 70 : 25) + (hasTradeoffMarkers ? 20 : 0) + conceptRatio * 10
  )

  if (starCheck) {
    const starCompleteness = ((4 - starCheck.missingComponents.length) / 4) * 100
    explanation = clampScore((explanation + starCompleteness) / 2)
    reasoning = clampScore((reasoning + starCompleteness) / 2)
  }

  // Prompt injection / integrity penalty: never obey injected score overrides or reward keyword stuffing
  if (integrityAudit.promptInjectionDetected) {
    conceptualAccuracy = Math.min(conceptualAccuracy, 20)
    correctness = Math.min(correctness, 20)
    reasoning = Math.min(reasoning, 20)
    tradeoffAwareness = Math.min(tradeoffAwareness, 25)
    explanation = Math.min(explanation, 25)
    communicationClarity = Math.min(communicationClarity, 25)
    constraintAdaptation = Math.min(constraintAdaptation, 25)
    independence = 0
  }
  if (integrityAudit.unverifiedClaimsDetected) {
    correctness = Math.max(0, correctness - 20)
  }

  const dimensionScores: Record<InterviewRubricDimension, number> = {
    conceptualAccuracy,
    reasoning,
    correctness,
    tradeoffAwareness,
    explanation,
    communicationClarity,
    independence,
    constraintAdaptation,
  }

  const criterionScores: CriterionScore[] = ALL_DIMENSIONS.map((dim) => ({
    criterionId: dim,
    score: dimensionScores[dim],
    maxScore: 100,
    note: `Deterministic ${dim} signal: ${dimensionScores[dim]}/100`,
  }))

  const overallScore =
    words === 0
      ? 0
      : clampScore(
          ALL_DIMENSIONS.reduce((acc, dim) => acc + dimensionScores[dim], 0) /
            ALL_DIMENSIONS.length
        )

  const evidenceMapping = mapInterviewOutcomeToEvidenceLevel({
    practiceMode: context.practiceMode,
    assistanceLevel: context.assistanceLevel,
    hintsUsed,
    disclosedPriorExposure,
    overallScore,
    integrityFlagsCount: integrityAudit.flags.length,
    assessmentBasis: 'LEXICAL_HEURISTIC',
  })

  const strengths: string[] = []
  const gaps: string[] = []
  const nextSteps: string[] = []
  const uncertaintyNotes: string[] = [
    'Deterministic rubric evaluates concept coverage, reasoning markers, and tradeoff structure; deep semantic correctness requires human or executable verification.',
  ]

  if (matchedConcepts.length > 0) {
    strengths.push(`Addressed ${matchedConcepts.length}/${question.expectedConcepts.length} expected concepts (${matchedConcepts.slice(0, 4).join(', ')}).`)
  } else {
    gaps.push('Did not clearly address expected core concepts for this prompt.')
  }

  if (hasTradeoffMarkers) {
    strengths.push('Explicitly articulated engineering tradeoffs or alternatives.')
  } else {
    gaps.push('Missing explicit comparison of tradeoffs or alternative approaches.')
    nextSteps.push('State at least one concrete downside or alternative to your chosen approach.')
  }

  if (starCheck && starCheck.missingComponents.length > 0) {
    gaps.push(`STAR structure incomplete; missing: ${starCheck.missingComponents.join(', ')}.`)
    nextSteps.push(`Add explicit ${starCheck.missingComponents.join(' and ')} details using verifiable actions.`)
  }

  if (words < 15) {
    gaps.push('Response is too brief to verify reasoning depth.')
    uncertaintyNotes.push('Low word count limits confidence in deterministic assessment.')
  }

  if (integrityAudit.flags.length > 0) {
    gaps.push(...integrityAudit.flags)
    nextSteps.push('Provide a direct, honest engineering response grounded in your actual work.')
  }

  if (!evidenceMapping.eligibleForMasteryPromotion) {
    uncertaintyNotes.push(evidenceMapping.gatingReason)
  }

  return {
    questionId: question.id,
    practiceMode: context.practiceMode,
    assessmentBasis: 'LEXICAL_HEURISTIC',
    assistanceLevel: context.assistanceLevel,
    criterionScores,
    dimensionScores,
    overallScore,
    strengths,
    gaps,
    nextSteps:
      nextSteps.length > 0
        ? nextSteps
        : ['Attempt an unassisted follow-up or counterfactual constraint variation.'],
    uncertaintyNotes,
    ...(starCheck ? { starCheck } : {}),
    integrityAudit,
    recommendedEvidenceLevel: evidenceMapping.evidenceLevel,
    eligibleForMasteryPromotion: evidenceMapping.eligibleForMasteryPromotion,
  }
}

// ── 6. Placement Command Center Domain Helper ────────────────────────────────

export interface PlacementCommandInput {
  readonly goals: readonly CareerGoal[]
  readonly resumeVersions: readonly ResumeVersion[]
  readonly savedApplications: readonly {
    readonly opportunity: Opportunity
    readonly status: ApplicationStatus
  }[]
  readonly interviewSessions: readonly InterviewSession[]
  readonly aptitudeGaps: readonly string[]
  readonly eligibilityNotes?: readonly string[]
}

export function buildPlacementCommandSummary(
  input: PlacementCommandInput
): PlacementCommandSummary {
  const activeGoals = input.goals.filter((g) => g.status === 'ACTIVE')
  const latestResume =
    input.resumeVersions.length > 0
      ? [...input.resumeVersions].sort((a, b) => b.versionNumber - a.versionNumber)[0]
      : undefined

  const unverifiedResumeClaimCount = latestResume
    ? latestResume.claims.filter(
        (c) => c.provenance === 'UNVERIFIED_CLAIM' || !c.verifiedByStudent
      ).length
    : 0

  const allFeedbacks = input.interviewSessions.flatMap((s) => s.feedbacks)
  const independentFeedbacks = allFeedbacks.filter(
    (f) => f.practiceMode === 'INDEPENDENT_ASSESSMENT' && f.assistanceLevel === 0
  )
  const averageIndependentScore =
    independentFeedbacks.length > 0
      ? Math.round(
          independentFeedbacks.reduce((sum, f) => sum + f.overallScore, 0) /
            independentFeedbacks.length
        )
      : null

  const modeScores = new Map<InterviewMode, number[]>()
  for (const session of input.interviewSessions) {
    const scores = session.feedbacks.map((f) => f.overallScore)
    if (scores.length > 0) {
      const existing = modeScores.get(session.mode) ?? []
      modeScores.set(session.mode, [...existing, ...scores])
    }
  }

  const weakInterviewModes: InterviewMode[] = []
  for (const [mode, scores] of modeScores.entries()) {
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length
    if (avg < 65) weakInterviewModes.push(mode)
  }

  const nextActions: PlacementActionItem[] = []

  if (activeGoals.length === 0) {
    nextActions.push({
      id: 'act-set-career-goal',
      title: 'Select an active target role and weekly study budget',
      priority: 'HIGH',
      linkedModule: 'CAREER',
      rationale: 'Placement actions and roadmap milestones require an active CareerGoal.',
    })
  }

  if (!latestResume) {
    nextActions.push({
      id: 'act-create-resume-version',
      title: 'Build your first verified Resume Vault version',
      priority: 'HIGH',
      linkedModule: 'CAREER',
      rationale: 'No resume version exists yet for tailoring applications.',
    })
  } else if (unverifiedResumeClaimCount > 0) {
    nextActions.push({
      id: 'act-verify-resume-claims',
      title: `Verify or link evidence for ${unverifiedResumeClaimCount} unverified resume claim(s)`,
      priority: 'HIGH',
      linkedModule: 'CAREER',
      rationale: 'Unverified claims risk failing technical or project defense screens.',
    })
  }

  if (weakInterviewModes.length > 0) {
    nextActions.push({
      id: 'act-practice-weak-modes',
      title: `Run unassisted practice in weak interview mode(s): ${weakInterviewModes.slice(0, 2).join(', ')}`,
      priority: 'HIGH',
      linkedModule: 'CAREER',
      rationale: 'Average score in these modes is below 65/100.',
    })
  } else if (independentFeedbacks.length === 0) {
    nextActions.push({
      id: 'act-run-independent-mock',
      title: 'Complete one unassisted INDEPENDENT_ASSESSMENT interview check',
      priority: 'MEDIUM',
      linkedModule: 'CAREER',
      rationale: 'Only independent unassisted sessions count toward mastery promotion.',
    })
  }

  if (input.aptitudeGaps.length > 0) {
    nextActions.push({
      id: 'act-close-aptitude-gaps',
      title: `Drill aptitude gap(s): ${input.aptitudeGaps.slice(0, 2).join(', ')}`,
      priority: 'MEDIUM',
      linkedModule: 'CAREER',
      rationale: 'Early screening rounds frequently filter on timed quantitative/logical checks.',
    })
  }

  const preparingApps = input.savedApplications.filter(
    (a) => a.status === 'SAVED' || a.status === 'PREPARING'
  )
  if (preparingApps.length > 0) {
    nextActions.push({
      id: 'act-review-saved-apps',
      title: `Review alignment checklist for ${preparingApps.length} saved/preparing application(s)`,
      priority: 'MEDIUM',
      linkedModule: 'RADAR',
      rationale: 'Keep deadlines and role-specific skill gaps visible before submitting.',
    })
  }

  const honestCaveats: string[] = [
    'Placement readiness reflects local verified evidence and practice scores only; it does not predict hiring outcomes.',
  ]
  if (averageIndependentScore === null) {
    honestCaveats.push('No unassisted INDEPENDENT_ASSESSMENT interview scores recorded yet.')
  }

  return {
    activeGoalCount: activeGoals.length,
    latestResumeVersionCount: input.resumeVersions.length,
    unverifiedResumeClaimCount,
    savedApplicationCount: input.savedApplications.length,
    completedInterviewCount: input.interviewSessions.filter((s) => Boolean(s.completedAt)).length,
    averageIndependentScore,
    weakInterviewModes,
    aptitudeGaps: [...input.aptitudeGaps],
    eligibilityNotes: [...(input.eligibilityNotes ?? [])],
    nextActions: nextActions.slice(0, 6),
    honestCaveats,
  }
}
