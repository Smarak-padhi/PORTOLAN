import { describe, it, expect } from 'vitest'
import {
  classifyDsaMistakeProfile,
  DSA_PROBLEMS,
  mapDsaOutcomeToEvidenceLevel,
  recommendAdaptiveRemediation,
} from '@portolan/domain'

describe('Phase 11F — Mistake Intelligence & Adaptive Learning', () => {
  const twoSum = DSA_PROBLEMS[0]

  it('distinguishes edge-case failures, implementation errors, complexity issues, hint dependence, and uncertainty', () => {
    const edgeCaseReport = classifyDsaMistakeProfile({
      problem: twoSum,
      passed: false,
      testResults: [
        { testId: 't1', description: 'basic', passed: true, isEdgeCase: false },
        { testId: 't2', description: 'duplicate elements', passed: false, isEdgeCase: true },
      ],
      assistanceLevel: 0,
    })
    expect(edgeCaseReport.primaryKind).toBe('EDGE_CASE_FAILURE')
    expect(edgeCaseReport.allowDirectExplanation).toBe(true)
    expect(edgeCaseReport.eligibleForIndependentMastery).toBe(false)

    const syntaxReport = classifyDsaMistakeProfile({
      problem: twoSum,
      passed: false,
      testResults: [{ testId: 't1', description: 'basic', passed: false }],
      stderr: 'SyntaxError: invalid syntax',
      assistanceLevel: 0,
    })
    expect(syntaxReport.signals.some((s) => s.kind === 'IMPLEMENTATION_ERROR')).toBe(true)

    const assistedComplexityReport = classifyDsaMistakeProfile({
      problem: twoSum,
      passed: true,
      testResults: [{ testId: 't1', description: 'basic', passed: true }],
      assistanceLevel: 3,
      solutionRevealed: true,
      selfReportedUncertain: true,
      complexity: {
        astObservations: ['Nested loop'],
        observedTimings: [],
        empiricalGrowthRatio: 4.1,
        heuristicCategory: 'QUADRATIC_OR_HIGHER',
        disclaimer: 'Empirical scaling only',
      },
    })
    expect(assistedComplexityReport.signals.some((s) => s.kind === 'REPEATED_HINT_DEPENDENCE')).toBe(true)
    expect(assistedComplexityReport.signals.some((s) => s.kind === 'COMPLEXITY_ISSUE')).toBe(true)
    expect(assistedComplexityReport.signals.some((s) => s.kind === 'SELF_REPORTED_UNCERTAINTY')).toBe(true)
    expect(assistedComplexityReport.eligibleForIndependentMastery).toBe(false)
    expect(assistedComplexityReport.nonPromotionReason).toContain('GUIDED_SOLVED')
    expect(
      mapDsaOutcomeToEvidenceLevel({
        passed: true,
        assistanceLevel: 3,
        isTransferProblem: true,
        delayDays: 10,
      })
    ).toBe('GUIDED_SOLVED')

    const withRemediation = recommendAdaptiveRemediation(
      assistedComplexityReport,
      twoSum,
      DSA_PROBLEMS,
      new Set([twoSum.id])
    )
    expect(withRemediation.activities.some((a) => a.kind === 'SELF_EXPLANATION')).toBe(true)
    expect(withRemediation.activities.some((a) => a.kind === 'TRANSFER_PROBLEM')).toBe(true)
  })
})
