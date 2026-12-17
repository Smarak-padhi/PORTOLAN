/**
 * Shared Companion & Learning Evidence Domain Model (Phase 2 Foundation)
 *
 * Strictly zero Electron, Node.js, SQLite, or vendor SDK dependencies.
 */

export type AssistanceLevel = 0 | 1 | 2 | 3
// 0 = Unassisted (Exam / Cold-Start)
// 1 = Minimal Hint
// 2 = Scaffolded (Parsons / Faded Example)
// 3 = Full Guided Walkthrough

export type LearningEvidenceLevel =
  | 'SEEN'
  | 'PRACTICED'
  | 'AI_ASSISTED'
  | 'INDEPENDENTLY_DEMONSTRATED'
  | 'EXPLAINED'
  | 'RETAINED'
  | 'APPLIED_UNFAMILIAR'

export interface LearnerProfile {
  readonly id: string
  readonly displayName: string
  readonly academicBackground: string
  readonly targetRole?: string
  readonly weeklyAvailableHours: number
  readonly preferredExplanationStyle: 'concise' | 'socratic' | 'visual' | 'example-first'
  readonly lightweightMode: boolean
  readonly updatedAt: string
}

export interface LearningGoal {
  readonly id: string
  readonly title: string
  readonly domain: string
  readonly targetDate?: string
  readonly status: 'ACTIVE' | 'PAUSED' | 'COMPLETED'
  readonly linkedSkillIds: readonly string[]
}

export interface UserInterest {
  readonly topic: string
  readonly domain: string
  readonly weight: number
}

export interface ConceptNode {
  readonly id: string
  readonly title: string
  readonly domain: string
  readonly sourceCourseId?: string
  readonly prerequisites: readonly string[]
}

export interface SkillRecord {
  readonly id: string
  readonly name: string
  readonly domain: string
  readonly evidenceLevel: LearningEvidenceLevel
  readonly confidenceCalibrationGap?: number
  readonly lastDemonstratedAt?: string
}

export interface DemonstratedAbility {
  readonly id: string
  readonly skillId: string
  readonly evidenceLevel: LearningEvidenceLevel
  readonly assistanceLevel: AssistanceLevel
  readonly artifactRef: string
  readonly verifiedAt: string
  readonly delayDaysSinceExposure?: number
}

export interface LearningActivity {
  readonly id: string
  readonly kind: 'STUDY' | 'TUTOR' | 'FLASHCARD' | 'DSA' | 'PROJECT' | 'PREP'
  readonly targetId: string
  readonly assistanceLevel: AssistanceLevel
  readonly durationMinutes: number
  readonly occurredAt: string
}

export interface MistakeRecord {
  readonly id: string
  readonly domain: 'DSA' | 'ACADEMIC' | 'SYSTEM_DESIGN' | 'CODE_REVIEW'
  readonly category: string
  readonly description: string
  readonly conceptId?: string
  readonly resolvedUnassisted: boolean
  readonly occurredAt: string
}

export interface ProjectRecord {
  readonly id: string
  readonly title: string
  readonly domain: string
  readonly stage: 'EXPLORING' | 'DESIGNING' | 'BUILDING' | 'DEFENDED'
  readonly repositoryPath?: string
  readonly decisionIds: readonly string[]
}

export interface ArchitecturalDecisionRecord {
  readonly id: string
  readonly projectId: string
  readonly title: string
  readonly context: string
  readonly chosenOption: string
  readonly rejectedAlternatives: readonly string[]
  readonly tradeOffs: string
  readonly defendedAt?: string
}

export interface OpportunityRecord {
  readonly id: string
  readonly title: string
  readonly kind: 'HACKATHON' | 'INTERNSHIP' | 'JOB' | 'CONTEST' | 'RESEARCH' | 'SCHOLARSHIP' | 'OPEN_SOURCE'
  readonly deadline?: string
  readonly url: string
  readonly matchedSkillIds: readonly string[]
}

export interface CareerGoal {
  readonly id: string
  readonly targetTitle: string
  readonly targetDomains: readonly string[]
  readonly targetLocations: readonly string[]
  readonly timelineMonths: number
}

export interface PersonalPreferences {
  readonly theme: 'slate' | 'vellum'
  readonly examModeDefault: boolean
  readonly dailyNewCardsCap: number
  readonly suppressFlowInterruptions: boolean
}

export interface RecommendationRecord {
  readonly id: string
  readonly kind: 'STUDY_NEXT' | 'DSA_DRILL' | 'PROJECT_IDEA' | 'OPPORTUNITY' | 'REVISION'
  readonly title: string
  readonly rationale: string
  readonly createdAt: string
  readonly disposition: 'PENDING' | 'ACCEPTED' | 'DISMISSED'
}

/**
 * Computes the highest verified LearningEvidenceLevel from a set of demonstrations.
 * Never infers mastery purely from time spent, AI-assisted completion, or self-reported confidence.
 */
export function computeVerifiedEvidenceLevel(
  demonstrations: readonly DemonstratedAbility[]
): LearningEvidenceLevel {
  if (demonstrations.length === 0) return 'SEEN'

  const hasTransfer = demonstrations.some(
    (d) => d.evidenceLevel === 'APPLIED_UNFAMILIAR' && d.assistanceLevel === 0
  )
  if (hasTransfer) return 'APPLIED_UNFAMILIAR'

  const hasRetained = demonstrations.some(
    (d) =>
      (d.evidenceLevel === 'RETAINED' || (d.delayDaysSinceExposure ?? 0) >= 7) &&
      d.assistanceLevel === 0
  )
  if (hasRetained) return 'RETAINED'

  const hasExplained = demonstrations.some((d) => d.evidenceLevel === 'EXPLAINED')
  if (hasExplained) return 'EXPLAINED'

  const hasIndependent = demonstrations.some(
    (d) => d.evidenceLevel === 'INDEPENDENTLY_DEMONSTRATED' && d.assistanceLevel === 0
  )
  if (hasIndependent) return 'INDEPENDENTLY_DEMONSTRATED'

  const hasAiAssisted = demonstrations.some((d) => d.assistanceLevel > 0)
  if (hasAiAssisted) return 'AI_ASSISTED'

  return 'PRACTICED'
}

/**
 * Detects "crutch velocity": high assisted practice accuracy paired with low unassisted recall.
 */
export function detectCrutchVelocity(params: {
  assistedAccuracy: number
  unassistedDelayedRecall: number
}): boolean {
  return params.assistedAccuracy >= 0.85 && params.unassistedDelayedRecall < 0.6
}
