/**
 * Portolan Phase 11F — Mistake Intelligence & Adaptive Learning
 *
 * Pure TypeScript, zero Electron/Node/SQLite/AI-SDK dependencies.
 * Distinguishes conceptual, implementation, edge-case, complexity,
 * hint-dependence, algorithm-misunderstanding, and uncertainty signals,
 * and recommends PRIMM/Parsons/self-explanation/transfer activities
 * without promoting AI-assisted work to verified independent mastery.
 */

import type { AssistanceLevel } from '../companion/types.js'
import type { ComplexityObservation, DsaProblem, DsaTestCaseResult, MistakeCategory } from './types.js'

export type MistakeClassificationKind =
  | 'CONCEPTUAL_GAP'
  | 'IMPLEMENTATION_ERROR'
  | 'EDGE_CASE_FAILURE'
  | 'COMPLEXITY_ISSUE'
  | 'REPEATED_HINT_DEPENDENCE'
  | 'ALGORITHM_MISUNDERSTANDING'
  | 'SELF_REPORTED_UNCERTAINTY'

export interface MistakeSignal {
  readonly kind: MistakeClassificationKind
  readonly severity: 'HIGH' | 'MEDIUM' | 'LOW'
  readonly rationale: string
}

export interface AdaptiveRemediationActivity {
  readonly kind: 'PRIMM_PREDICT' | 'PARSONS_REORDER' | 'SELF_EXPLANATION' | 'RETRIEVAL_PRACTICE' | 'TRANSFER_PROBLEM'
  readonly title: string
  readonly prompt: string
  readonly targetProblemId?: string
}

export interface MistakeIntelligenceReport {
  readonly problemId: string
  readonly signals: readonly MistakeSignal[]
  readonly primaryKind: MistakeClassificationKind | null
  readonly allowDirectExplanation: true
  readonly eligibleForIndependentMastery: boolean
  readonly nonPromotionReason?: string
  readonly activities: readonly AdaptiveRemediationActivity[]
}

export function classifyDsaMistakeProfile(input: {
  readonly problem: DsaProblem
  readonly passed: boolean
  readonly testResults: readonly DsaTestCaseResult[]
  readonly stderr?: string
  readonly assistanceLevel: AssistanceLevel
  readonly hintsRevealed?: number
  readonly solutionRevealed?: boolean
  readonly selfReportedUncertain?: boolean
  readonly complexity?: ComplexityObservation | null
  readonly detectedMistakes?: readonly MistakeCategory[]
  readonly recurringMistakes?: readonly { readonly category: MistakeCategory; readonly count: number }[]
}): MistakeIntelligenceReport {
  const signals: MistakeSignal[] = []
  const failedTests = input.testResults.filter((r) => !r.passed)
  const failedEdgeCases = failedTests.filter((r) => r.isEdgeCase)
  const failedNonEdge = failedTests.filter((r) => !r.isEdgeCase)
  const hasSyntaxOrRuntime =
    Boolean(input.stderr && /SyntaxError|NameError|TypeError|IndexError|RecursionError|IndentationError/i.test(input.stderr)) ||
    (input.detectedMistakes ?? []).includes('SYNTAX_OR_RUNTIME_ERROR')

  if (input.selfReportedUncertain) {
    signals.push({
      kind: 'SELF_REPORTED_UNCERTAINTY',
      severity: 'MEDIUM',
      rationale: 'You flagged uncertainty on this concept; scheduling low-friction retrieval practice.',
    })
  }

  if (input.solutionRevealed || input.assistanceLevel >= 3 || (input.hintsRevealed ?? 0) >= 3) {
    signals.push({
      kind: 'REPEATED_HINT_DEPENDENCE',
      severity: 'HIGH',
      rationale: 'Multiple hints or reference solution were used; an independent transfer check is needed before mastery.',
    })
  }

  if (hasSyntaxOrRuntime) {
    signals.push({
      kind: 'IMPLEMENTATION_ERROR',
      severity: 'HIGH',
      rationale: 'Syntax or runtime error prevented clean execution across test cases.',
    })
  }

  if (failedEdgeCases.length > 0 && failedNonEdge.length === 0) {
    signals.push({
      kind: 'EDGE_CASE_FAILURE',
      severity: 'MEDIUM',
      rationale: `Core cases passed, but ${failedEdgeCases.length} boundary/edge case(s) failed.`,
    })
  } else if (!input.passed && failedNonEdge.length > 0 && !hasSyntaxOrRuntime) {
    const recurringCount = (input.recurringMistakes ?? []).reduce((sum, m) => sum + m.count, 0)
    if (recurringCount >= 2 || (input.detectedMistakes ?? []).includes('INAPPROPRIATE_ALGORITHM')) {
      signals.push({
        kind: 'ALGORITHM_MISUNDERSTANDING',
        severity: 'HIGH',
        rationale: 'Recurring pattern mismatch or algorithm selection error detected.',
      })
    } else {
      signals.push({
        kind: 'CONCEPTUAL_GAP',
        severity: 'HIGH',
        rationale: `${failedNonEdge.length} core test case(s) failed; revisit the underlying invariant.`,
      })
    }
  }

  if (input.complexity?.heuristicCategory === 'QUADRATIC_OR_HIGHER') {
    signals.push({
      kind: 'COMPLEXITY_ISSUE',
      severity: 'MEDIUM',
      rationale: 'Solution passed correctness checks but empirical scaling suggests quadratic or higher growth.',
    })
  }

  const assisted = Boolean(input.solutionRevealed) || input.assistanceLevel > 0
  const eligibleForIndependentMastery = input.passed && !assisted

  return {
    problemId: input.problem.id,
    signals,
    primaryKind: signals[0]?.kind ?? null,
    allowDirectExplanation: true,
    eligibleForIndependentMastery,
    ...(assisted
      ? {
          nonPromotionReason:
            'AI-assisted or solution-revealed attempts are recorded as GUIDED_SOLVED and never promoted to independent mastery.',
        }
      : {}),
    activities: [],
  }
}

export function recommendAdaptiveRemediation(
  report: MistakeIntelligenceReport,
  problem: DsaProblem,
  allProblems: readonly DsaProblem[],
  solvedProblemIds: ReadonlySet<string>
): MistakeIntelligenceReport {
  const activities: AdaptiveRemediationActivity[] = []

  if (problem.primmPredict && (report.primaryKind === 'CONCEPTUAL_GAP' || report.primaryKind === 'ALGORITHM_MISUNDERSTANDING')) {
    activities.push({
      kind: 'PRIMM_PREDICT',
      title: `Predict output before coding (${problem.title})`,
      prompt: problem.primmPredict.question,
      targetProblemId: problem.id,
    })
  }

  if (problem.parsons && (report.primaryKind === 'IMPLEMENTATION_ERROR' || report.primaryKind === 'EDGE_CASE_FAILURE')) {
    activities.push({
      kind: 'PARSONS_REORDER',
      title: `Reorder core steps (${problem.title})`,
      prompt: problem.parsons.prompt,
      targetProblemId: problem.id,
    })
  }

  if (report.signals.some((s) => s.kind === 'COMPLEXITY_ISSUE' || s.kind === 'EDGE_CASE_FAILURE')) {
    activities.push({
      kind: 'SELF_EXPLANATION',
      title: 'Explain invariant and boundary behavior',
      prompt: `In 2-3 sentences, explain why your approach handles (${problem.edgeCases[0] ?? 'empty/single-element inputs'}) and what bottleneck limits its time complexity.`,
      targetProblemId: problem.id,
    })
  }

  if (report.signals.some((s) => s.kind === 'REPEATED_HINT_DEPENDENCE' || s.kind === 'SELF_REPORTED_UNCERTAINTY')) {
    const transfer =
      allProblems.find(
        (p) =>
          p.id !== problem.id &&
          !solvedProblemIds.has(p.id) &&
          (p.topicId === problem.topicId || p.isAppliedTransfer)
      ) ?? allProblems.find((p) => p.id !== problem.id && p.topicId === problem.topicId)
    if (transfer) {
      activities.push({
        kind: 'TRANSFER_PROBLEM',
        title: `Independent transfer check: ${transfer.title}`,
        prompt: `Attempt ${transfer.title} without hints to verify independent transfer.`,
        targetProblemId: transfer.id,
      })
    } else {
      activities.push({
        kind: 'RETRIEVAL_PRACTICE',
        title: `Delayed retrieval check (${problem.title})`,
        prompt: 'Re-implement the solution from memory after a 24h+ interval.',
        targetProblemId: problem.id,
      })
    }
  }

  return {
    ...report,
    activities,
  }
}
