/**
 * Portolan Phase 3 — DSA & Coding Lab Domain Contracts
 *
 * Pure TypeScript, zero Electron/Node/SQLite/AI-SDK dependencies.
 */

import type { AssistanceLevel, LearningEvidenceLevel } from '../companion/types.js'

export type DsaDifficulty = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'

export type DsaActivityKind =
  | 'IMPLEMENT'
  | 'PRIMM_PREDICT'
  | 'PARSONS_REORDER'
  | 'DEBUG_FIX'
  | 'OPTIMIZE'
  | 'APPLIED_TRANSFER'

export type ProgrammingLanguageId = 'python' | 'javascript' | 'cpp' | 'java'

export interface DsaTopic {
  readonly id: string
  readonly order: number
  readonly title: string
  readonly summary: string
  readonly prerequisites: readonly string[]
  readonly targetDifficulty: DsaDifficulty
  readonly hasVerifiedExercises: boolean
}

export interface DsaTestCase {
  readonly id: string
  readonly description: string
  readonly args: readonly unknown[]
  readonly expected: unknown
  readonly isEdgeCase?: boolean
}

export interface DsaParsonsActivity {
  readonly prompt: string
  readonly orderedLines: readonly string[]
  readonly distractorLines: readonly string[]
}

export interface DsaPrimmPredictActivity {
  readonly codeSnippet: string
  readonly question: string
  readonly expectedOutput: string
  readonly explanation: string
}

export interface DsaProblem {
  readonly id: string
  readonly topicId: string
  readonly title: string
  readonly difficulty: DsaDifficulty
  readonly prerequisites: readonly string[]
  readonly learningObjective: string
  readonly statement: string
  readonly inputContract: string
  readonly outputContract: string
  readonly constraints: readonly string[]
  readonly examples: readonly { readonly input: string; readonly output: string; readonly explanation?: string }[]
  readonly edgeCases: readonly string[]
  readonly progressiveHints: readonly string[]
  readonly functionName: string
  readonly starterCodePython: string
  readonly referenceSolutionPython: string
  readonly inefficientSolutionPython?: string
  readonly explanation: string
  readonly complexityDiscussion: {
    readonly optimalTime: string
    readonly optimalSpace: string
    readonly notes: string
  }
  readonly testCases: readonly DsaTestCase[]
  readonly primmPredict?: DsaPrimmPredictActivity
  readonly parsons?: DsaParsonsActivity
  readonly isAppliedTransfer?: boolean
  readonly engineeringContext?: {
    readonly scenario: string
    readonly requirementPrompt: string
    readonly tradeOffs: string
    readonly changedRequirementPrompt: string
  }
}

export interface DsaTestCaseResult {
  readonly testId: string
  readonly description: string
  readonly passed: boolean
  readonly actual?: unknown
  readonly expected?: unknown
  readonly error?: string
  readonly isEdgeCase?: boolean
}

export interface DsaExecutionResult {
  readonly language: ProgrammingLanguageId
  readonly passed: boolean
  readonly passedCount: number
  readonly totalCount: number
  readonly results: readonly DsaTestCaseResult[]
  readonly stdout: string
  readonly stderr: string
  readonly durationMs: number
  readonly timedOut: boolean
  readonly securityRejected?: boolean
  readonly securityReason?: string
}

export interface ComplexityObservation {
  readonly astObservations: readonly string[]
  readonly observedTimings: readonly { readonly n: number; readonly durationMs: number }[]
  readonly empiricalGrowthRatio: number | null
  readonly heuristicCategory: 'CONSTANT_OR_LOG' | 'LINEAR_OR_NLOGN' | 'QUADRATIC_OR_HIGHER' | 'INCONCLUSIVE'
  readonly disclaimer: string
}

export type MistakeCategory =
  | 'OFF_BY_ONE'
  | 'INCORRECT_LOOP_BOUNDARY'
  | 'MISSING_BASE_CASE'
  | 'INCORRECT_STATE_INIT'
  | 'UNSAFE_POINTER_ASSUMPTION'
  | 'REPEATED_REDUNDANT_SEARCH'
  | 'INAPPROPRIATE_ALGORITHM'
  | 'SYNTAX_OR_RUNTIME_ERROR'

export interface DsaAttemptRecord {
  readonly id: string
  readonly problemId: string
  readonly topicId: string
  readonly language: ProgrammingLanguageId
  readonly code: string
  readonly passed: boolean
  readonly passedCount: number
  readonly totalCount: number
  readonly assistanceLevel: AssistanceLevel
  readonly durationMs: number
  readonly detectedMistakes: readonly MistakeCategory[]
  readonly complexityCategory?: ComplexityObservation['heuristicCategory']
  readonly createdAt: string
}

export type ExternalPlatformId =
  | 'leetcode'
  | 'codeforces'
  | 'atcoder'
  | 'cses'
  | 'neetcode'
  | 'takeuforward'

export interface ExternalProblemLink {
  readonly id: string
  readonly platform: ExternalPlatformId
  readonly title: string
  readonly url: string
  readonly topicId: string
  readonly difficulty: DsaDifficulty
  readonly notes?: string
  readonly userSolutionCode?: string
  readonly selfReportedStatus: 'TODO' | 'SOLVED_SELF_REPORTED' | 'NEEDS_REVIEW'
  readonly provenanceOrigin: 'USER_IMPORTED' | 'OFFICIAL_CODEFORCES_API'
  readonly dueAt: string
  readonly stability: number
  readonly difficultyFsrs: number
  readonly reps: number
  readonly lapses: number
  readonly state: number
  readonly lastReviewAt: string | null
  readonly createdAt: string
}

export interface DsaRuntimeAdapter {
  readonly language: ProgrammingLanguageId
  readonly isAvailable: () => Promise<boolean>
  executeTests(params: {
    code: string
    functionName: string
    testCases: readonly DsaTestCase[]
    timeoutMs: number
    signal?: AbortSignal
  }): Promise<DsaExecutionResult>
}

export function mapDsaOutcomeToEvidenceLevel(params: {
  passed: boolean
  assistanceLevel: AssistanceLevel
  isTransferProblem?: boolean
  delayDays?: number
}): LearningEvidenceLevel {
  if (!params.passed) return 'EXPOSED'
  if (params.assistanceLevel > 0) return 'GUIDED_SOLVED'
  if (params.isTransferProblem) return 'APPLIED_UNFAMILIAR'
  if ((params.delayDays ?? 0) >= 7) return 'RETAINED'
  return 'INDEPENDENTLY_DEMONSTRATED'
}
