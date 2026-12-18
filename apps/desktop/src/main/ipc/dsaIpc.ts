import { randomUUID } from 'node:crypto'
import type { IpcMainInvokeEvent, BrowserWindow } from 'electron'
import {
  classifyDsaMistakeProfile,
  DSA_CURRICULUM_TOPICS,
  DSA_PROBLEMS,
  getDsaProblemById,
  mapDsaOutcomeToEvidenceLevel,
  recommendAdaptiveRemediation,
  type AssistanceLevel,
  type DsaAttemptRecord,
  type DsaDifficulty,
  type ExternalPlatformId,
} from '@portolan/domain'
import { getDsaStorage, getEvidenceStorage } from '../academicServices.js'
import { SandboxedPythonRunner } from '../../dsa/sandboxedPythonRunner.js'
import { analyzeSolutionAndCoach } from '../../dsa/optimizationMentor.js'
import {
  createManualExternalLink,
  fetchCodeforcesSubmissions,
} from '../../dsa/externalPlatforms.js'

import type { SqliteDsaStorage } from '../../dsa/dsaStorage.js'
import type { SqliteEvidenceStorage } from '../../companion/evidenceStorage.js'

export interface DsaIpcDeps {
  handle: (channel: string, listener: (event: IpcMainInvokeEvent, ...args: any[]) => Promise<unknown> | unknown) => void
  validateSender: (
    event: IpcMainInvokeEvent,
    targetWindow: BrowserWindow,
    companionWindow?: BrowserWindow
  ) => { valid: true } | { valid: false; code: string; message: string }
  winGetter: () => BrowserWindow | null
  companionWinGetter: () => BrowserWindow | null
  dsaStorageGetter?: () => SqliteDsaStorage
  evidenceStorageGetter?: () => SqliteEvidenceStorage
}

const pythonRunner = new SandboxedPythonRunner()

function clampAssistanceLevel(val: unknown): AssistanceLevel {
  const num = typeof val === 'number' ? Math.round(val) : 0
  if (num <= 0) return 0
  if (num === 1) return 1
  if (num === 2) return 2
  return 3
}

export function computeDsaFsrsGrade(params: {
  assistanceLevel: AssistanceLevel
  optimizationRecommended: boolean
}): 1 | 2 | 3 | 4 {
  const rawGrade: 1 | 2 | 3 | 4 = params.optimizationRecommended ? 3 : 4
  if (params.assistanceLevel >= 2) {
    return Math.min(rawGrade, 2) as 1 | 2 | 3 | 4
  }
  if (params.assistanceLevel >= 1) {
    return Math.min(rawGrade, 3) as 1 | 2 | 3 | 4
  }
  return rawGrade
}

export function registerDsaIpcHandlers(deps: DsaIpcDeps): void {
  const { handle, validateSender, winGetter, companionWinGetter } = deps
  const dsaStorage = () => (deps.dsaStorageGetter ? deps.dsaStorageGetter() : getDsaStorage())
  const evidenceStorage = () => (deps.evidenceStorageGetter ? deps.evidenceStorageGetter() : getEvidenceStorage())

  const assertSender = (event: IpcMainInvokeEvent) => {
    const win = winGetter()
    if (!win) {
      throw new Error('NO_MAIN_WINDOW')
    }
    const check = validateSender(event, win, companionWinGetter() ?? undefined)
    if (check.valid === false) {
      throw new Error(check.code)
    }
  }

  handle('portolan:dsa:get-curriculum', async (event) => {
    assertSender(event)
    const runtimeAvailable = await pythonRunner.isAvailable()
    return {
      topics: DSA_CURRICULUM_TOPICS,
      problems: DSA_PROBLEMS,
      runtimeAvailable,
    }
  })

  handle('portolan:dsa:get-draft', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { problemId?: unknown } | undefined
    if (!p || typeof p.problemId !== 'string' || !p.problemId) {
      throw new Error('INVALID_PAYLOAD: problemId is required')
    }
    return { code: dsaStorage().getDraft(p.problemId) }
  })

  handle('portolan:dsa:save-draft', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { problemId?: unknown; code?: unknown } | undefined
    if (!p || typeof p.problemId !== 'string' || typeof p.code !== 'string') {
      throw new Error('INVALID_PAYLOAD: problemId and code are required')
    }
    dsaStorage().saveDraft(p.problemId, p.code)
    return { ok: true }
  })

  handle('portolan:dsa:get-disclosure', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { problemId?: unknown } | undefined
    if (!p || typeof p.problemId !== 'string' || !p.problemId) {
      throw new Error('INVALID_PAYLOAD: problemId is required')
    }
    return dsaStorage().getDisclosure(p.problemId)
  })

  handle('portolan:dsa:record-disclosure', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as {
      problemId?: unknown
      assistanceLevel?: unknown
      hintsRevealed?: unknown
      solutionRevealed?: unknown
    } | undefined
    if (!p || typeof p.problemId !== 'string' || !p.problemId) {
      throw new Error('INVALID_PAYLOAD: problemId is required')
    }
    return dsaStorage().recordDisclosure({
      problemId: p.problemId,
      assistanceLevel: clampAssistanceLevel(p.assistanceLevel),
      hintsRevealed: typeof p.hintsRevealed === 'number' ? p.hintsRevealed : undefined,
      solutionRevealed: p.solutionRevealed === true,
    })
  })

  handle('portolan:dsa:run-code', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as {
      problemId?: unknown
      code?: unknown
      timeoutMs?: unknown
      trustedLocalCodeOptIn?: unknown
      codeOrigin?: unknown
    } | undefined
    if (!p || typeof p.problemId !== 'string' || typeof p.code !== 'string') {
      throw new Error('INVALID_PAYLOAD: problemId and code are required')
    }
    const problem = getDsaProblemById(p.problemId)
    if (!problem) {
      throw new Error(`NOT_FOUND: Unknown DSA problem ${p.problemId}`)
    }
    const timeoutMs =
      typeof p.timeoutMs === 'number' && p.timeoutMs >= 500 && p.timeoutMs <= 10000
        ? p.timeoutMs
        : 3000
    const trustedLocalCodeOptIn = p.trustedLocalCodeOptIn === true
    const codeOrigin =
      p.codeOrigin === 'IMPORTED' || p.codeOrigin === 'UNTRUSTED' ? p.codeOrigin : 'LOCAL_USER'

    const execution = await pythonRunner.executeTests({
      code: p.code,
      functionName: problem.functionName,
      testCases: problem.testCases,
      timeoutMs,
      trustedLocalCodeOptIn,
      codeOrigin,
    })

    const coaching = await analyzeSolutionAndCoach({
      problem,
      code: p.code,
      execResult: execution,
      runScalingBench: execution.passed,
      runner: pythonRunner,
      trustedLocalCodeOptIn,
      codeOrigin,
    })

    return { execution, coaching }
  })

  handle('portolan:dsa:submit-attempt', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as {
      problemId?: unknown
      code?: unknown
      assistanceLevel?: unknown
      trustedLocalCodeOptIn?: unknown
      codeOrigin?: unknown
      selfReportedUncertain?: unknown
    } | undefined
    if (!p || typeof p.problemId !== 'string' || typeof p.code !== 'string') {
      throw new Error('INVALID_PAYLOAD: problemId and code are required')
    }
    const problem = getDsaProblemById(p.problemId)
    if (!problem) {
      throw new Error(`NOT_FOUND: Unknown DSA problem ${p.problemId}`)
    }
    const dsaStore = dsaStorage()
    const priorDisclosure = dsaStore.getDisclosure(problem.id)
    const requestedAssistance = clampAssistanceLevel(p.assistanceLevel)
    const effectiveAssistanceLevel = Math.max(
      requestedAssistance,
      priorDisclosure?.maxAssistanceLevel ?? 0,
      priorDisclosure?.solutionRevealed ? 3 : 0
    ) as AssistanceLevel

    if (requestedAssistance > 0) {
      dsaStore.recordDisclosure({
        problemId: problem.id,
        assistanceLevel: requestedAssistance,
      })
    }

    const trustedLocalCodeOptIn = p.trustedLocalCodeOptIn === true
    const codeOrigin =
      p.codeOrigin === 'IMPORTED' || p.codeOrigin === 'UNTRUSTED' ? p.codeOrigin : 'LOCAL_USER'

    const execution = await pythonRunner.executeTests({
      code: p.code,
      functionName: problem.functionName,
      testCases: problem.testCases,
      timeoutMs: 3000,
      trustedLocalCodeOptIn,
      codeOrigin,
    })

    const coaching = await analyzeSolutionAndCoach({
      problem,
      code: p.code,
      execResult: execution,
      runScalingBench: execution.passed,
      runner: pythonRunner,
      trustedLocalCodeOptIn,
      codeOrigin,
    })

    const nowDate = new Date()
    const nowIso = nowDate.toISOString()
    const delayDays = dsaStore.getRetentionDelayDays(problem.id, nowDate)

    const attempt: DsaAttemptRecord = {
      id: `att_${randomUUID()}`,
      problemId: problem.id,
      topicId: problem.topicId,
      language: 'python',
      code: p.code,
      passed: execution.passed,
      passedCount: execution.passedCount,
      totalCount: execution.totalCount,
      assistanceLevel: effectiveAssistanceLevel,
      durationMs: execution.durationMs,
      detectedMistakes: coaching.mistakes,
      complexityCategory: coaching.complexity.heuristicCategory,
      createdAt: nowIso,
    }

    dsaStore.saveDraft(problem.id, p.code)
    dsaStore.recordAttempt(attempt)

    let fsrsReview = null
    if (execution.passed) {
      const grade = computeDsaFsrsGrade({
        assistanceLevel: effectiveAssistanceLevel,
        optimizationRecommended: coaching.optimizationRecommended,
      })
      fsrsReview = dsaStore.scheduleFsrsReview(problem.id, problem.title, grade, nowDate)
    }

    const evidenceLevel = mapDsaOutcomeToEvidenceLevel({
      passed: execution.passed,
      assistanceLevel: effectiveAssistanceLevel,
      isTransferProblem: problem.isAppliedTransfer,
      delayDays,
    })

    const evidenceStore = evidenceStorage()
    const evidenceRes = await evidenceStore.recordAbility({
      id: `ev_dsa_${attempt.id}`,
      skillId: `dsa_${problem.topicId}`,
      skillName: `DSA: ${problem.topicId.replace(/-/g, ' ')}`,
      domain: 'dsa',
      evidenceLevel,
      assistanceLevel: effectiveAssistanceLevel,
      outcome: execution.passed ? 'PASS' : 'FAIL',
      sourceKind: 'DSA',
      artifactRef: problem.id,
      assessmentContext: `DSA ${problem.title} (${execution.passedCount}/${execution.totalCount} tests, optimize=${coaching.optimizationRecommended})`,
      dedupKey: `dsa_${attempt.id}`,
      verifiedAt: nowIso,
      delayDaysSinceExposure: delayDays,
    })

    const recurringMistakes = dsaStore.listMistakes()
    const solvedIds = new Set(
      dsaStore
        .listAttempts()
        .filter((a) => a.passed)
        .map((a) => a.problemId)
    )
    const mistakeReport = classifyDsaMistakeProfile({
      problem,
      passed: execution.passed,
      testResults: execution.results,
      stderr: execution.stderr,
      assistanceLevel: effectiveAssistanceLevel,
      hintsRevealed: priorDisclosure?.hintsRevealed,
      solutionRevealed: priorDisclosure?.solutionRevealed,
      selfReportedUncertain: p.selfReportedUncertain === true,
      complexity: coaching.complexity,
      detectedMistakes: coaching.mistakes,
      recurringMistakes,
    })
    const mistakeIntelligence = recommendAdaptiveRemediation(
      mistakeReport,
      problem,
      DSA_PROBLEMS,
      solvedIds
    )

    return {
      attempt,
      execution,
      coaching,
      mistakeIntelligence,
      fsrsReview,
      evidenceLevel,
      evidenceRecorded: evidenceRes.inserted,
    }
  })

  handle('portolan:dsa:list-attempts', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { problemId?: unknown } | undefined
    const problemId = typeof p?.problemId === 'string' ? p.problemId : undefined
    return dsaStorage().listAttempts(problemId)
  })

  handle('portolan:dsa:list-mistakes', async (event) => {
    assertSender(event)
    return dsaStorage().listMistakes()
  })

  handle('portolan:dsa:list-reviews', async (event) => {
    assertSender(event)
    const store = dsaStorage()
    return {
      due: store.getDueReviews(),
      all: store.listAllReviews(),
    }
  })

  handle('portolan:dsa:review-fsrs', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { problemId?: unknown; title?: unknown; grade?: unknown } | undefined
    if (
      !p ||
      typeof p.problemId !== 'string' ||
      typeof p.title !== 'string' ||
      (p.grade !== 1 && p.grade !== 2 && p.grade !== 3 && p.grade !== 4)
    ) {
      throw new Error('INVALID_PAYLOAD: problemId, title, and grade (1..4) are required')
    }
    return dsaStorage().scheduleFsrsReview(p.problemId, p.title, p.grade)
  })

  handle('portolan:dsa:list-external', async (event) => {
    assertSender(event)
    return dsaStorage().listExternalLinks()
  })

  handle('portolan:dsa:save-external', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as {
      id?: string
      platform: ExternalPlatformId
      title: string
      url: string
      topicId: string
      difficulty?: DsaDifficulty
      selfReportedStatus?: 'TODO' | 'SOLVED_SELF_REPORTED' | 'NEEDS_REVIEW'
      provenanceOrigin?: 'USER_IMPORTED' | 'OFFICIAL_CODEFORCES_API'
      notes?: string
      userSolutionCode?: string
    }
    const link = createManualExternalLink(p)
    dsaStorage().saveExternalLink(link)
    return link
  })

  handle('portolan:dsa:delete-external', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { id?: unknown } | undefined
    if (!p || typeof p.id !== 'string') {
      throw new Error('INVALID_PAYLOAD: id is required')
    }
    dsaStorage().deleteExternalLink(p.id)
    return { ok: true }
  })

  handle('portolan:dsa:fetch-codeforces', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { handle?: unknown } | undefined
    if (!p || typeof p.handle !== 'string') {
      throw new Error('INVALID_PAYLOAD: handle is required')
    }
    return fetchCodeforcesSubmissions(p.handle)
  })
}
