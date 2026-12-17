import { describe, it, expect } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { buildDailyCompass, getDsaProblemById, mapDsaOutcomeToEvidenceLevel } from '@portolan/domain'
import { SqliteDsaStorage } from '../dsaStorage.js'
import { computeDsaFsrsGrade, registerDsaIpcHandlers } from '../../main/ipc/dsaIpc.js'
import { SqliteEvidenceStorage } from '../../companion/evidenceStorage.js'
import {
  createManualExternalLink,
  fetchCodeforcesSubmissions,
  validateExternalProblemUrl,
} from '../externalPlatforms.js'

describe('Slice 6 & 7: DSA SQLite Storage, FSRS, Evidence, Daily Compass & External Platforms', () => {
  it('persists drafts, attempts, recurring mistakes, FSRS reviews, and Daily Compass recommendations', async () => {
    const db = new DatabaseSync(':memory:')
    const dsa = new SqliteDsaStorage(db)
    const evidence = new SqliteEvidenceStorage(db)

    // Draft persistence
    dsa.saveDraft('two-sum', 'def two_sum(nums, target):\n  return []')
    expect(dsa.getDraft('two-sum')).toContain('def two_sum')

    // Record failed attempt with recurring mistake
    dsa.recordAttempt({
      id: 'att_1',
      problemId: 'two-sum',
      topicId: 'hashing',
      language: 'python',
      code: 'def two_sum(nums, target): return []',
      passed: false,
      passedCount: 0,
      totalCount: 3,
      assistanceLevel: 0,
      durationMs: 12,
      detectedMistakes: ['MISSING_BASE_CASE', 'REPEATED_REDUNDANT_SEARCH'],
      complexityCategory: 'INCONCLUSIVE',
      createdAt: new Date().toISOString(),
    })

    const mistakes = dsa.listMistakes()
    expect(mistakes.length).toBe(2)
    expect(mistakes[0].count).toBe(1)

    // Schedule FSRS review in the past so it is due
    const past = new Date(Date.now() - 86_400_000 * 5)
    const rev = dsa.scheduleFsrsReview('two-sum', 'Two Sum', 1, past)
    expect(rev.problemId).toBe('two-sum')

    // Verify due query
    const due = dsa.getDueReviews(new Date(Date.now() + 86_400_000).toISOString())
    expect(due.some((d) => d.problemId === 'two-sum')).toBe(true)

    // Evidence mapping honors assistance level (assisted pass -> GUIDED_SOLVED, unassisted transfer -> APPLIED_UNFAMILIAR)
    expect(
      mapDsaOutcomeToEvidenceLevel({
        passed: true,
        assistanceLevel: 7,
        isTransferProblem: true,
      })
    ).toBe('GUIDED_SOLVED')

    expect(
      mapDsaOutcomeToEvidenceLevel({
        passed: true,
        assistanceLevel: 0,
        isTransferProblem: true,
      })
    ).toBe('APPLIED_UNFAMILIAR')

    expect(
      mapDsaOutcomeToEvidenceLevel({
        passed: true,
        assistanceLevel: 0,
        isTransferProblem: false,
      })
    ).toBe('INDEPENDENTLY_DEMONSTRATED')

    await evidence.recordAbility({
      id: 'ev_1',
      skillId: 'dsa_hashing',
      skillName: 'DSA: hashing',
      domain: 'dsa',
      evidenceLevel: 'INDEPENDENTLY_DEMONSTRATED',
      assistanceLevel: 0,
      outcome: 'PASS',
      sourceKind: 'INDEPENDENT_ASSESSMENT',
      artifactRef: 'two-sum',
      assessmentContext: 'Two Sum passed',
      verifiedAt: new Date().toISOString(),
    })

    const summaries = await evidence.listSkillEvidenceSummaries()
    expect(summaries.length).toBe(1)
    expect(summaries[0].verifiedLevel).toBe('INDEPENDENTLY_DEMONSTRATED')

    const compass = buildDailyCompass({
      dueFlashcardsCount: 0,
      dueSubjects: [],
      evidenceSummaries: summaries,
      recentSessions: [],
      upcomingAssignments: [],
      userPriorities: [],
      dispositions: {},
      dueDsaReviews: due,
      recurringDsaMistakes: mistakes,
    })
    expect(
      compass.recommendations.some((r) => r.targetSurface === 'DSA' && r.kind === 'DSA_REVISION')
    ).toBe(true)
    expect(
      compass.recommendations.some((r) => r.targetSurface === 'DSA' && r.kind === 'WEAK_CONCEPT')
    ).toBe(true)
    db.close()
  })

  it('validates external platform URLs, tracks provenance, and fetches Codeforces API cleanly via mock transport', async () => {
    expect(() => validateExternalProblemUrl('leetcode', 'http://leetcode.com/problems/two-sum')).toThrow(
      /INSECURE_URL/
    )
    expect(() => validateExternalProblemUrl('leetcode', 'https://evil.example.com/two-sum')).toThrow(
      /HOST_MISMATCH/
    )

    const link = createManualExternalLink({
      platform: 'leetcode',
      title: 'Two Sum',
      url: 'https://leetcode.com/problems/two-sum/',
      topicId: 'hashing',
      selfReportedStatus: 'SOLVED_SELF_REPORTED',
    })
    expect(link.provenanceOrigin).toBe('USER_IMPORTED')
    expect(link.selfReportedStatus).toBe('SOLVED_SELF_REPORTED')

    const db = new DatabaseSync(':memory:')
    const dsa = new SqliteDsaStorage(db)
    dsa.saveExternalLink(link)
    expect(dsa.listExternalLinks().length).toBe(1)
    dsa.deleteExternalLink(link.id)
    expect(dsa.listExternalLinks().length).toBe(0)
    db.close()

    const mockFetch = (async () => ({
      ok: true,
      json: async () => ({
        status: 'OK',
        result: [
          {
            id: 999111,
            verdict: 'OK',
            programmingLanguage: 'Python 3',
            problem: { contestId: 4, index: 'A', name: 'Watermelon' },
          },
        ],
      }),
    })) as unknown as typeof fetch

    const subs = await fetchCodeforcesSubmissions('tourist', mockFetch)
    expect(subs.length).toBe(1)
    expect(subs[0].name).toBe('Watermelon')
    expect(subs[0].url).toBe('https://codeforces.com/problemset/problem/4/A')
  })

  it('persists disclosures to prevent INDEPENDENTLY_DEMONSTRATED, enables RETAINED after >=7 days, and caps FSRS grades', () => {
    const db = new DatabaseSync(':memory:')
    const dsa = new SqliteDsaStorage(db)

    // 1. Disclosure persistence caps future unassisted claims
    dsa.recordDisclosure({
      problemId: 'two-sum',
      assistanceLevel: 1,
      hintsRevealed: 1,
    })
    dsa.recordDisclosure({
      problemId: 'two-sum',
      assistanceLevel: 3,
      solutionRevealed: true,
    })
    // Even if a later call passes level 0, max_assistance_level & solution_revealed stay latched
    const disc = dsa.recordDisclosure({
      problemId: 'two-sum',
      assistanceLevel: 0,
      hintsRevealed: 0,
      solutionRevealed: false,
    })
    expect(disc.maxAssistanceLevel).toBe(3)
    expect(disc.hintsRevealed).toBe(1)
    expect(disc.solutionRevealed).toBe(true)

    const effectiveAssistance = Math.max(0, disc.maxAssistanceLevel, disc.solutionRevealed ? 3 : 0) as 0 | 1 | 2 | 3
    expect(
      mapDsaOutcomeToEvidenceLevel({
        passed: true,
        assistanceLevel: effectiveAssistance,
        delayDays: 14,
      })
    ).toBe('GUIDED_SOLVED')

    // 2. RETAINED reachability when unassisted & delayDays >= 7 from first attempt / review
    const tenDaysAgo = new Date(Date.now() - 10 * 86_400_000).toISOString()
    dsa.recordAttempt({
      id: 'att_old',
      problemId: 'valid-palindrome',
      topicId: 'two-pointers',
      language: 'python',
      code: 'def is_palindrome(s): return True',
      passed: true,
      passedCount: 4,
      totalCount: 4,
      assistanceLevel: 0,
      durationMs: 10,
      detectedMistakes: [],
      complexityCategory: 'LINEAR_OR_NLOGN',
      createdAt: tenDaysAgo,
    })
    const delayDays = dsa.getRetentionDelayDays('valid-palindrome')
    expect(delayDays).toBeGreaterThanOrEqual(9)
    expect(
      mapDsaOutcomeToEvidenceLevel({
        passed: true,
        assistanceLevel: 0,
        delayDays,
      })
    ).toBe('RETAINED')

    // 3. FSRS grade capping by assistance level
    expect(computeDsaFsrsGrade({ assistanceLevel: 0, optimizationRecommended: false })).toBe(4)
    expect(computeDsaFsrsGrade({ assistanceLevel: 0, optimizationRecommended: true })).toBe(3)
    expect(computeDsaFsrsGrade({ assistanceLevel: 1, optimizationRecommended: false })).toBe(3)
    expect(computeDsaFsrsGrade({ assistanceLevel: 2, optimizationRecommended: false })).toBe(2)
    expect(computeDsaFsrsGrade({ assistanceLevel: 3, optimizationRecommended: false })).toBe(2)

    db.close()
  })

  it('enforces disclosure capping, Trusted Local Code opt-in, and FSRS/evidence honesty end-to-end through registerDsaIpcHandlers', async () => {
    const db = new DatabaseSync(':memory:')
    const dsa = new SqliteDsaStorage(db)
    const evidence = new SqliteEvidenceStorage(db)
    const handlers = new Map<string, (event: any, ...args: any[]) => Promise<unknown> | unknown>()
    const fakeWin = {} as any
    const fakeEvent = {} as any

    registerDsaIpcHandlers({
      handle: (channel, listener) => {
        handlers.set(channel, listener)
      },
      validateSender: () => ({ valid: true }),
      winGetter: () => fakeWin,
      companionWinGetter: () => null,
      dsaStorageGetter: () => dsa,
      evidenceStorageGetter: () => evidence,
    })

    const twoSum = getDsaProblemById('two-sum')!

    // 1. Without Trusted Local Code opt-in, run-code must reject execution
    const runBlocked = (await handlers.get('portolan:dsa:run-code')!(fakeEvent, {
      problemId: twoSum.id,
      code: twoSum.referenceSolutionPython,
      trustedLocalCodeOptIn: false,
    })) as any
    expect(runBlocked.execution.passed).toBe(false)
    expect(runBlocked.execution.securityRejected).toBe(true)

    // 2. Record reference disclosure, then submit claiming assistanceLevel: 0 -> must still cap at GUIDED_SOLVED
    await handlers.get('portolan:dsa:record-disclosure')!(fakeEvent, {
      problemId: twoSum.id,
      assistanceLevel: 3,
      solutionRevealed: true,
    })
    const submitRes = (await handlers.get('portolan:dsa:submit-attempt')!(fakeEvent, {
      problemId: twoSum.id,
      code: twoSum.referenceSolutionPython,
      assistanceLevel: 0,
      trustedLocalCodeOptIn: true,
    })) as any

    expect(submitRes.execution.passed).toBe(true)
    expect(submitRes.attempt.assistanceLevel).toBe(3)
    expect(submitRes.evidenceLevel).toBe('GUIDED_SOLVED')
    expect(submitRes.evidenceRecorded).toBe(true)

    const summaries = await evidence.listSkillEvidenceSummaries()
    expect(summaries[0]?.verifiedLevel).toBe('GUIDED_SOLVED')

    db.close()
  }, 20000)
})
