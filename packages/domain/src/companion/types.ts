/**
 * Shared Companion & Learning Evidence Domain Model
 *
 * Strictly zero Electron, Node.js, SQLite, or vendor SDK dependencies.
 */

export type AssistanceLevel = 0 | 1 | 2 | 3
// 0 = Unassisted (Independent / Exam Practice)
// 1 = Minimal Hint (Micro-nudge)
// 2 = Scaffolded (Parsons / Faded Example)
// 3 = Full Guided Walkthrough / Direct Solution

export type LearningEvidenceLevel =
  | 'EXPOSED'
  | 'RECOGNIZED'
  | 'RECALLED'
  | 'GUIDED_SOLVED'
  | 'INDEPENDENTLY_DEMONSTRATED'
  | 'EXPLAINED'
  | 'RETAINED'
  | 'APPLIED_UNFAMILIAR'

export type EvidenceOutcome = 'PASS' | 'PARTIAL' | 'FAIL'

export type EvidenceSourceKind =
  | 'COURSE_DOC'
  | 'FLASHCARD'
  | 'TUTOR'
  | 'ASSESSMENT'
  | 'DSA'
  | 'PROJECT'

export interface PassportCourseEntry {
  readonly id: string
  readonly code?: string
  readonly title: string
  readonly credits?: number
  readonly syllabusId?: string
}

export interface PassportExamEntry {
  readonly id: string
  readonly title: string
  readonly courseId?: string
  readonly dateIso: string
  readonly kind?: 'MIDTERM' | 'FINAL' | 'QUIZ' | 'LAB' | 'OTHER'
  readonly syllabusUnitIds?: readonly string[]
}

export type ResourceFormatPreference =
  | 'PDF'
  | 'MARKDOWN'
  | 'VIDEO'
  | 'INTERACTIVE'
  | 'TEXTBOOK'

export interface ResourcePreferences {
  readonly preferredFormats?: readonly ResourceFormatPreference[]
  readonly localFoldersOnly?: boolean
  readonly maxImportSizeMb?: number
  readonly autoTagByCourse?: boolean
}

export type OnboardingStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED'

export interface OnboardingState {
  readonly status: OnboardingStatus
  readonly currentStepId?: string
  readonly completedStepIds: readonly string[]
  readonly dismissedTourIds: readonly string[]
  readonly replayCount: number
  readonly lastUpdatedAt?: string
}

export interface ExtendedEngineeringPassport {
  readonly preferredName?: string | null
  readonly university?: string | null
  readonly programme?: string | null
  readonly academicYear?: string | null
  readonly semester?: string | null
  readonly currentCourses?: readonly PassportCourseEntry[]
  readonly upcomingExams?: readonly PassportExamEntry[]
  readonly resourcePreferences?: ResourcePreferences | null
  readonly onboardingState?: OnboardingState | null
}

export interface LearnerProfile extends ExtendedEngineeringPassport {
  readonly id: string
  readonly displayName: string
  readonly engineeringDomain: string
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
  readonly skillName?: string
  readonly domain?: string
  readonly evidenceLevel: LearningEvidenceLevel
  readonly assistanceLevel: AssistanceLevel
  readonly outcome: EvidenceOutcome
  readonly sourceKind: EvidenceSourceKind
  readonly artifactRef: string
  readonly assessmentContext?: string
  readonly dedupKey?: string
  readonly verifiedAt: string
  readonly delayDaysSinceExposure?: number
}

export interface EvidenceOverrideRecord {
  readonly id: string
  readonly skillId: string
  readonly previousVerifiedLevel: LearningEvidenceLevel
  readonly overriddenLevel: LearningEvidenceLevel
  readonly reason: string
  readonly overriddenAt: string
  readonly revertedAt?: string | null
}

export interface SkillEvidenceSummary {
  readonly skillId: string
  readonly skillName: string
  readonly domain: string
  readonly verifiedLevel: LearningEvidenceLevel
  readonly effectiveLevel: LearningEvidenceLevel
  readonly activeOverride: EvidenceOverrideRecord | null
  readonly attemptCount: number
  readonly unassistedPassCount: number
  readonly crutchVelocityDetected: boolean
  readonly lastAssessedAt: string | null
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
  readonly disposition: 'PENDING' | 'ACCEPTED' | 'DISMISSED' | 'POSTPONED' | 'PRIORITIZED'
}

export interface EvidenceStoragePort {
  recordAbility(ability: DemonstratedAbility): Promise<{ inserted: boolean; id: string }>
  listAbilities(skillId?: string): Promise<readonly DemonstratedAbility[]>
  recordOverride(input: {
    skillId: string
    overriddenLevel: LearningEvidenceLevel
    reason: string
  }): Promise<EvidenceOverrideRecord>
  revertOverride(overrideId: string): Promise<void>
  listSkillEvidenceSummaries(): Promise<readonly SkillEvidenceSummary[]>
}

/**
 * Computes the highest verified LearningEvidenceLevel from a set of demonstrations.
 * Strictly requires outcome === 'PASS' and assistanceLevel === 0 for independent/retained/transfer levels.
 * Never infers mastery from passive exposure, failed attempts, or AI-assisted completion.
 */
export function computeVerifiedEvidenceLevel(
  demonstrations: readonly DemonstratedAbility[]
): LearningEvidenceLevel {
  if (demonstrations.length === 0) return 'EXPOSED'

  const independentPasses = demonstrations.filter(
    (d) => d.outcome === 'PASS' && d.assistanceLevel === 0
  )

  if (independentPasses.some((d) => d.evidenceLevel === 'APPLIED_UNFAMILIAR')) {
    return 'APPLIED_UNFAMILIAR'
  }

  if (
    independentPasses.some(
      (d) => d.evidenceLevel === 'RETAINED' || (d.delayDaysSinceExposure ?? 0) >= 7
    )
  ) {
    return 'RETAINED'
  }

  if (independentPasses.some((d) => d.evidenceLevel === 'EXPLAINED')) {
    return 'EXPLAINED'
  }

  if (independentPasses.some((d) => d.evidenceLevel === 'INDEPENDENTLY_DEMONSTRATED')) {
    return 'INDEPENDENTLY_DEMONSTRATED'
  }

  if (demonstrations.some((d) => d.outcome === 'PASS' && d.assistanceLevel > 0)) {
    return 'GUIDED_SOLVED'
  }

  if (
    independentPasses.some(
      (d) => d.evidenceLevel === 'RECALLED' || d.sourceKind === 'FLASHCARD'
    )
  ) {
    return 'RECALLED'
  }

  if (independentPasses.some((d) => d.evidenceLevel === 'RECOGNIZED')) {
    return 'RECOGNIZED'
  }

  return 'EXPOSED'
}

/**
 * Detects "crutch velocity": high assisted practice accuracy paired with low unassisted delayed recall.
 */
export function detectCrutchVelocity(params: {
  assistedAccuracy: number
  unassistedDelayedRecall: number
}): boolean {
  return params.assistedAccuracy >= 0.85 && params.unassistedDelayedRecall < 0.6
}
