/**
 * Portolan Project Studio — IPC Handlers
 *
 * All channels guarded by assertSender.
 * Integrates with PersonalCompassStorage, EvidenceStorage, DsaStorage, and ProjectStorage.
 */

import { randomUUID } from 'node:crypto'
import type { IpcMainInvokeEvent, BrowserWindow } from 'electron'
import {
  STARTER_PROJECT_CATALOGUE,
  advanceDesignMentorSession,
  assessDefenseResponse,
  buildAdrFromMentorSession,
  buildCodeTour,
  buildCodebaseWalkthrough,
  buildImplementationBrief,
  buildMermaidArchitectureDiagram,
  buildPortfolioRecord,
  completeMilestone,
  createDesignMentorSession,
  createProjectPlanFromDossier,
  diagnoseStalledProjects,
  generateDefenseQuestions,
  personalizeProjectDiscovery,
  recordProjectRetrospective,
  reviseAdr,
  type DesignMentorMode,
  type ProjectDifficulty,
  type ProjectDiscipline,
  type ProjectProvenance,
  type StudioProjectRecord,
  type ProjectVariationKind,
} from '@portolan/domain'
import {
  getAiRouterService,
  getDsaStorage,
  getEvidenceStorage,
  getPersonalCompassStorage,
  getProjectStorage,
} from '../academicServices.js'
import type { AiRouterService } from '../../ai/aiRouterService.js'
import { checkRepoIndexStaleness, scanRepositoryReadOnlyAsync } from '../../projects/repoIntelligence.js'
import type { SqliteProjectStorage } from '../../projects/projectStorage.js'
import type { SqliteEvidenceStorage } from '../../companion/evidenceStorage.js'

export interface ProjectIpcDeps {
  handle: (
    channel: string,
    listener: (event: IpcMainInvokeEvent, ...args: any[]) => Promise<unknown> | unknown
  ) => void
  validateSender: (
    event: IpcMainInvokeEvent,
    targetWindow: BrowserWindow,
    companionWindow?: BrowserWindow
  ) => { valid: true } | { valid: false; code: string; message: string }
  winGetter: () => BrowserWindow | null
  companionWinGetter: () => BrowserWindow | null
  projectStorageGetter?: () => SqliteProjectStorage
  evidenceStorageGetter?: () => SqliteEvidenceStorage
  aiRouterGetter?: () => AiRouterService
}

const activeRepoScans = new Map<string, AbortController>()

export function registerProjectIpcHandlers(deps: ProjectIpcDeps): void {
  const { handle, validateSender, winGetter, companionWinGetter } = deps
  const projectStorage = () => (deps.projectStorageGetter ? deps.projectStorageGetter() : getProjectStorage())
  const evidenceStorage = () => (deps.evidenceStorageGetter ? deps.evidenceStorageGetter() : getEvidenceStorage())
  const aiRouter = () => (deps.aiRouterGetter ? deps.aiRouterGetter() : getAiRouterService())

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

  // ── Slice A: Discovery & Catalogue ────────────────────────────────────────
  handle('portolan:projects:discover', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as {
      disciplineFilter?: unknown
      targetDifficulty?: unknown
      budgetConstraint?: unknown
    }

    let engineeringDomain: string | undefined
    let interests: string[] = []
    let weeklyAvailableHours = 8
    try {
      const compass = getPersonalCompassStorage().getProfile()
      engineeringDomain = compass.engineeringDomain || compass.branch
      interests = [...compass.learningInterests]
      weeklyAvailableHours = compass.weeklyAvailableHours || 8
    } catch {}

    let demonstratedSkills: { skillId: string; skillName: string; effectiveLevel: string }[] = []
    try {
      const summaries = await evidenceStorage().listSkillEvidenceSummaries()
      demonstratedSkills = summaries.map((s) => ({
        skillId: s.skillId,
        skillName: s.skillName,
        effectiveLevel: s.effectiveLevel,
      }))
    } catch {}

    let solvedDsaProblemIds: string[] = []
    try {
      const attempts = getDsaStorage().listAttempts()
      solvedDsaProblemIds = Array.from(new Set(attempts.filter((a) => a.passed).map((a) => a.problemId)))
    } catch {}

    const existingProjectIds = projectStorage()
      .listProjects()
      .map((proj) => proj.dossierId || proj.id)

    const recommendations = personalizeProjectDiscovery({
      engineeringDomain,
      interests,
      weeklyAvailableHours,
      budgetConstraint:
        p.budgetConstraint === 'ZERO' || p.budgetConstraint === 'LOW' || p.budgetConstraint === 'FLEXIBLE'
          ? p.budgetConstraint
          : undefined,
      demonstratedSkills,
      solvedDsaProblemIds,
      existingProjectIds,
      disciplineFilter: typeof p.disciplineFilter === 'string' ? p.disciplineFilter : undefined,
      targetDifficulty:
        typeof p.targetDifficulty === 'string' ? (p.targetDifficulty as ProjectDifficulty) : undefined,
    })

    return {
      catalogueCount: STARTER_PROJECT_CATALOGUE.length,
      recommendations,
    }
  })

  // ── Projects CRUD & Slice C Execution ─────────────────────────────────────
  handle('portolan:projects:list', async (event) => {
    assertSender(event)
    const projects = projectStorage().listProjects()
    const rescue = diagnoseStalledProjects(projects)
    return { projects, rescue }
  })

  handle('portolan:projects:get', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { projectId?: unknown } | undefined
    if (!p || typeof p.projectId !== 'string' || !p.projectId) {
      throw new Error('INVALID_PAYLOAD: projectId is required')
    }
    const store = projectStorage()
    const project = store.getProject(p.projectId)
    if (!project) return null
    const adrs = store.listAdrs(p.projectId)
    const mentorSessions = store.listMentorSessions(p.projectId)
    let repoIndex = store.getRepoIndex(p.projectId)
    if (repoIndex && !repoIndex.isStale) {
      const staleness = checkRepoIndexStaleness(repoIndex)
      if (staleness.isStale) {
        repoIndex = store.markRepoIndexStale(p.projectId, staleness.reason ?? 'Files changed on disk')
      }
    }
    const assessments = store.listDefenseAssessments(p.projectId)
    const portfolioNotes = store.getPortfolioNotes(p.projectId)
    return { project, adrs, mentorSessions, repoIndex, assessments, portfolioNotes }
  })

  handle('portolan:projects:create-from-dossier', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as
      | { dossierId?: unknown; variation?: unknown; provenance?: unknown }
      | undefined
    if (!p || typeof p.dossierId !== 'string' || !p.dossierId) {
      throw new Error('INVALID_PAYLOAD: dossierId is required')
    }
    const dossier = STARTER_PROJECT_CATALOGUE.find((d) => d.id === p.dossierId)
    if (!dossier) {
      throw new Error(`DOSSIER_NOT_FOUND: ${p.dossierId}`)
    }
    const variation: ProjectVariationKind =
      p.variation === 'LEARNING' || p.variation === 'AMBITIOUS' ? p.variation : 'PORTFOLIO'
    const provenance: ProjectProvenance =
      p.provenance === 'MENTORED' || p.provenance === 'CODE_GEN_ASSISTED'
        ? p.provenance
        : 'INDEPENDENT'

    const project = createProjectPlanFromDossier({
      id: `proj_${randomUUID().slice(0, 10)}`,
      dossier,
      variation,
      provenance,
    })
    return projectStorage().saveProject(project)
  })

  handle('portolan:projects:create-custom', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as
      | {
          title?: unknown
          discipline?: unknown
          difficulty?: unknown
          problemSummary?: unknown
          provenance?: unknown
        }
      | undefined
    if (!p || typeof p.title !== 'string' || !p.title.trim()) {
      throw new Error('INVALID_PAYLOAD: title is required')
    }
    const now = new Date().toISOString()
    const id = `proj_${randomUUID().slice(0, 10)}`
    const project: StudioProjectRecord = {
      id,
      title: p.title.trim(),
      discipline: (typeof p.discipline === 'string' && p.discipline.trim() ? p.discipline.trim() : 'CS') as ProjectDiscipline,
      difficulty:
        p.difficulty === 'BEGINNER' ||
        p.difficulty === 'INTERMEDIATE' ||
        p.difficulty === 'ADVANCED' ||
        p.difficulty === 'RESEARCH'
          ? p.difficulty
          : 'INTERMEDIATE',
      status: 'ACTIVE',
      variation: 'PORTFOLIO',
      provenance:
        p.provenance === 'MENTORED' || p.provenance === 'CODE_GEN_ASSISTED'
          ? p.provenance
          : 'INDEPENDENT',
      problemSummary:
        typeof p.problemSummary === 'string' && p.problemSummary.trim()
          ? p.problemSummary.trim()
          : 'Custom engineering project.',
      requirements: [],
      milestones: [
        {
          id: `${id}-m1`,
          title: '1. Architecture & Constraints',
          description: 'Define constraints, trade-offs, and initial ADR.',
          status: 'IN_PROGRESS',
          dependsOn: [],
          acceptanceCriteria: ['Primary ADR recorded'],
        },
        {
          id: `${id}-m2`,
          title: '2. Core Implementation & Tests',
          description: 'Build core system and verify edge cases.',
          status: 'TODO',
          dependsOn: [`${id}-m1`],
          acceptanceCriteria: ['Automated tests passing'],
        },
      ],
      learningPrerequisites: [],
      risks: [],
      techDebt: [],
      testingStrategy: 'Automated unit & edge-case tests.',
      createdAt: now,
      updatedAt: now,
      lastActivityAt: now,
    }
    return projectStorage().saveProject(project)
  })

  handle('portolan:projects:complete-milestone', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as
      | {
          projectId?: unknown
          milestoneId?: unknown
          evidenceRef?: unknown
          manualVerificationConfirmed?: unknown
          aiAssistedOnly?: unknown
        }
      | undefined
    if (!p || typeof p.projectId !== 'string' || typeof p.milestoneId !== 'string') {
      throw new Error('INVALID_PAYLOAD: projectId and milestoneId are required')
    }
    const store = projectStorage()
    const current = store.getProject(p.projectId)
    if (!current) {
      throw new Error(`PROJECT_NOT_FOUND: ${p.projectId}`)
    }
    const updated = completeMilestone(current, p.milestoneId, {
      evidenceRef: typeof p.evidenceRef === 'string' ? p.evidenceRef : '',
      manualVerificationConfirmed: Boolean(p.manualVerificationConfirmed),
      aiAssistedOnly: Boolean(p.aiAssistedOnly),
    })
    store.saveProject(updated)

    // Engineering Skill Transfer: record APPLIED_UNFAMILIAR evidence for independent/mentored milestones,
    // or cap at GUIDED_SOLVED when aiAssistedOnly or CODE_GEN_ASSISTED
    try {
      const isAssisted = Boolean(p.aiAssistedOnly) || updated.provenance === 'CODE_GEN_ASSISTED'
      await evidenceStorage().recordAbility({
        id: '',
        skillId: `project-${updated.discipline.toLowerCase()}`,
        skillName: `${updated.discipline} Project Execution`,
        domain: updated.discipline,
        evidenceLevel: isAssisted ? 'GUIDED_SOLVED' : 'APPLIED_UNFAMILIAR',
        assistanceLevel: isAssisted ? 3 : updated.provenance === 'MENTORED' ? 1 : 0,
        outcome: 'PASS',
        sourceKind: 'PROJECT',
        artifactRef: `${updated.id}:${p.milestoneId}`,
        assessmentContext: `Verified milestone "${p.milestoneId}" with evidence "${String(p.evidenceRef)}"`,
        dedupKey: `proj_milestone_${updated.id}_${p.milestoneId}`,
        verifiedAt: updated.updatedAt,
      })
    } catch {}

    return updated
  })

  handle('portolan:projects:record-retrospective', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as
      | {
          projectId?: unknown
          whatWorked?: unknown
          whatBroke?: unknown
          architecturalLessons?: unknown
          nextTimeChange?: unknown
        }
      | undefined
    if (!p || typeof p.projectId !== 'string') {
      throw new Error('INVALID_PAYLOAD: projectId is required')
    }
    const store = projectStorage()
    const current = store.getProject(p.projectId)
    if (!current) throw new Error(`PROJECT_NOT_FOUND: ${p.projectId}`)
    const updated = recordProjectRetrospective(current, {
      whatWorked: String(p.whatWorked ?? ''),
      whatBroke: String(p.whatBroke ?? ''),
      architecturalLessons: String(p.architecturalLessons ?? ''),
      nextTimeChange: String(p.nextTimeChange ?? ''),
    })
    return store.saveProject(updated)
  })

  handle('portolan:projects:delete', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { projectId?: unknown } | undefined
    if (!p || typeof p.projectId !== 'string' || !p.projectId) {
      throw new Error('INVALID_PAYLOAD: projectId is required')
    }
    return { deleted: projectStorage().deleteProject(p.projectId) }
  })

  // ── Slice B: Engineering Design Mentor & ADRs ─────────────────────────────
  handle('portolan:projects:mentor-start', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as
      | {
          projectId?: unknown
          mode?: unknown
          problemStatement?: unknown
          discipline?: unknown
          usersAndConstraints?: unknown
        }
      | undefined
    if (!p || typeof p.projectId !== 'string' || typeof p.problemStatement !== 'string') {
      throw new Error('INVALID_PAYLOAD: projectId and problemStatement are required')
    }
    const mode: DesignMentorMode = p.mode === 'CONSULTING' ? 'CONSULTING' : 'MENTORSHIP'
    const session = createDesignMentorSession({
      id: `mentor_${randomUUID().slice(0, 10)}`,
      projectId: p.projectId,
      mode,
      problemStatement: p.problemStatement,
      discipline: (typeof p.discipline === 'string' ? p.discipline : 'CS') as ProjectDiscipline,
      usersAndConstraints: Array.isArray(p.usersAndConstraints)
        ? p.usersAndConstraints.map(String)
        : [],
    })
    return projectStorage().saveMentorSession(session)
  })

  handle('portolan:projects:mentor-advance', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as {
      sessionId?: unknown
      problemStatement?: unknown
      usersAndConstraints?: unknown
      functionalRequirements?: unknown
      nonFunctionalRequirements?: unknown
      chosenApproachId?: unknown
      studentRationale?: unknown
      identifiedTradeoffs?: unknown
      counterfactualResponse?: unknown
      skipCurrentStep?: unknown
      finalizeAdr?: unknown
      adrTitle?: unknown
    }
    if (!p || typeof p.sessionId !== 'string') {
      throw new Error('INVALID_PAYLOAD: sessionId is required')
    }
    const store = projectStorage()
    const current = store.getMentorSession(p.sessionId)
    if (!current) {
      throw new Error(`MENTOR_SESSION_NOT_FOUND: ${p.sessionId}`)
    }
    let next = advanceDesignMentorSession(current, {
      problemStatement: typeof p.problemStatement === 'string' ? p.problemStatement : undefined,
      usersAndConstraints: Array.isArray(p.usersAndConstraints)
        ? p.usersAndConstraints.map(String)
        : undefined,
      functionalRequirements: Array.isArray(p.functionalRequirements)
        ? p.functionalRequirements.map(String)
        : undefined,
      nonFunctionalRequirements: Array.isArray(p.nonFunctionalRequirements)
        ? p.nonFunctionalRequirements.map(String)
        : undefined,
      chosenApproachId: typeof p.chosenApproachId === 'string' ? p.chosenApproachId : undefined,
      studentRationale: typeof p.studentRationale === 'string' ? p.studentRationale : undefined,
      identifiedTradeoffs: Array.isArray(p.identifiedTradeoffs)
        ? p.identifiedTradeoffs.map(String)
        : undefined,
      counterfactualResponse:
        typeof p.counterfactualResponse === 'string' ? p.counterfactualResponse : undefined,
      skipCurrentStep: Boolean(p.skipCurrentStep),
    })

    let adr = null
    if (p.finalizeAdr || next.currentStep === 'COMPLETE') {
      adr = buildAdrFromMentorSession(
        next,
        next.adrId || `adr_${randomUUID().slice(0, 10)}`,
        typeof p.adrTitle === 'string' ? p.adrTitle : undefined
      )
      store.saveAdr(adr)
      next = { ...next, adrId: adr.id }
    }
    store.saveMentorSession(next)
    return { session: next, adr }
  })

  handle('portolan:projects:adr-revise', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as {
      projectId?: unknown
      adrId?: unknown
      newApproach?: unknown
      trigger?: unknown
      reasoning?: unknown
    }
    if (
      !p ||
      typeof p.projectId !== 'string' ||
      typeof p.adrId !== 'string' ||
      typeof p.newApproach !== 'string' ||
      typeof p.reasoning !== 'string'
    ) {
      throw new Error('INVALID_PAYLOAD: projectId, adrId, newApproach, and reasoning are required')
    }
    const store = projectStorage()
    const adrs = store.listAdrs(p.projectId)
    const target = adrs.find((a) => a.id === p.adrId)
    if (!target) throw new Error(`ADR_NOT_FOUND: ${p.adrId}`)
    const revised = reviseAdr(target, {
      newApproach: p.newApproach,
      trigger: typeof p.trigger === 'string' ? p.trigger : 'Manual revision',
      reasoning: p.reasoning,
    })
    return store.saveAdr(revised)
  })

  // ── Slice D & E: Repository Intelligence & Interactive Codebase Learning ──
  handle('portolan:projects:repo-index', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { projectId?: unknown; repoPath?: unknown } | undefined
    if (!p || typeof p.projectId !== 'string' || typeof p.repoPath !== 'string') {
      throw new Error('INVALID_PAYLOAD: projectId and repoPath are required')
    }
    const store = projectStorage()
    const project = store.getProject(p.projectId)
    if (!project) throw new Error(`PROJECT_NOT_FOUND: ${p.projectId}`)

    activeRepoScans.get(p.projectId)?.abort()
    const controller = new AbortController()
    activeRepoScans.set(p.projectId, controller)

    try {
      const index = await scanRepositoryReadOnlyAsync(p.projectId, p.repoPath, { signal: controller.signal })
      store.saveRepoIndex(index)
      store.saveProject({
        ...project,
        attachedRepoPath: index.repoPath,
        updatedAt: new Date().toISOString(),
        lastActivityAt: new Date().toISOString(),
      })
      return index
    } finally {
      activeRepoScans.delete(p.projectId)
    }
  })

  handle('portolan:projects:repo-cancel', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { projectId?: unknown } | undefined
    if (!p || typeof p.projectId !== 'string') {
      throw new Error('INVALID_PAYLOAD: projectId is required')
    }
    const ctrl = activeRepoScans.get(p.projectId)
    if (ctrl) {
      ctrl.abort()
      activeRepoScans.delete(p.projectId)
      return { cancelled: true }
    }
    return { cancelled: false }
  })

  handle('portolan:projects:repo-learn', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { projectId?: unknown } | undefined
    if (!p || typeof p.projectId !== 'string') {
      throw new Error('INVALID_PAYLOAD: projectId is required')
    }
    const store = projectStorage()
    const project = store.getProject(p.projectId)
    const repo = store.getRepoIndex(p.projectId)
    if (!project || !repo) {
      throw new Error('REPO_NOT_INDEXED: Attach and index a repository first.')
    }
    const adrs = store.listAdrs(p.projectId)
    return {
      walkthrough: buildCodebaseWalkthrough(repo),
      codeTour: buildCodeTour(repo, project.title),
      mermaidDiagram: buildMermaidArchitectureDiagram(repo),
      implementationBrief: buildImplementationBrief({ project, repo, adrs }),
    }
  })

  // ── Slice F: Project Defense & Portfolio ──────────────────────────────────
  handle('portolan:projects:defense-questions', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { projectId?: unknown; difficulty?: unknown } | undefined
    if (!p || typeof p.projectId !== 'string') {
      throw new Error('INVALID_PAYLOAD: projectId is required')
    }
    const store = projectStorage()
    const project = store.getProject(p.projectId)
    if (!project) throw new Error(`PROJECT_NOT_FOUND: ${p.projectId}`)
    const adrs = store.listAdrs(p.projectId)
    const repo = store.getRepoIndex(p.projectId)
    return generateDefenseQuestions({
      project,
      adrs,
      repo,
      difficulty:
        p.difficulty === 'BEGINNER' ||
        p.difficulty === 'INTERMEDIATE' ||
        p.difficulty === 'ADVANCED' ||
        p.difficulty === 'RESEARCH'
          ? p.difficulty
          : undefined,
    })
  })

  handle('portolan:projects:defense-assess', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { projectId?: unknown; questionId?: unknown; responseText?: unknown } | undefined
    if (
      !p ||
      typeof p.projectId !== 'string' ||
      typeof p.questionId !== 'string' ||
      typeof p.responseText !== 'string'
    ) {
      throw new Error('INVALID_PAYLOAD: projectId, questionId, and responseText are required')
    }
    const store = projectStorage()
    const project = store.getProject(p.projectId)
    if (!project) throw new Error(`PROJECT_NOT_FOUND: ${p.projectId}`)

    const adrs = store.listAdrs(p.projectId)
    const repo = store.getRepoIndex(p.projectId)
    const questions = generateDefenseQuestions({ project, adrs, repo })
    const question = questions.find((q) => q.id === p.questionId)
    if (!question) throw new Error(`DEFENSE_QUESTION_NOT_FOUND: ${p.questionId}`)

    const assessment = assessDefenseResponse({
      id: `def_${randomUUID().slice(0, 10)}`,
      projectId: p.projectId,
      question,
      responseText: p.responseText,
      provenance: project.provenance,
    })
    store.saveDefenseAssessment(assessment)

    // Record honest evidence without overstating independent mastery
    if (assessment.overallVerdict !== 'NEEDS_DEPTH') {
      try {
        const isCodeGenAssisted = project.provenance === 'CODE_GEN_ASSISTED'
        const isMentored = project.provenance === 'MENTORED'
        const evidenceLevel = isCodeGenAssisted
          ? 'GUIDED_SOLVED'
          : assessment.overallVerdict === 'STRONG'
          ? 'EXPLAINED'
          : 'EXPOSED'
        const assistanceLevel = isCodeGenAssisted ? 3 : isMentored ? 1 : 0
        await evidenceStorage().recordAbility({
          id: '',
          skillId: `project-defense-${question.topic.toLowerCase()}`,
          skillName: `Project Defense: ${question.topic}`,
          domain: project.discipline,
          evidenceLevel,
          assistanceLevel,
          outcome: assessment.overallVerdict === 'STRONG' ? 'PASS' : 'PARTIAL',
          sourceKind: 'PROJECT',
          artifactRef: assessment.id,
          assessmentContext: `Defense on "${project.title}" (${question.topic})`,
          dedupKey: `proj_defense_${assessment.id}`,
          verifiedAt: assessment.assessedAt,
        })
      } catch {}
    }

    let aiFollowUpCritique: string | null = null
    let aiModeUsed = 'deterministic'
    try {
      const router = aiRouter()
      const settings = router.getSettings()
      if (settings.activeProviderId !== 'deterministic') {
        const aiRes = await router.generateForSurface('project-mentor', [
          {
            role: 'system',
            content:
              'You are Portolan Project Defense Mentor. Challenge the student\'s architecture reasoning without prescribing a single default stack, ground questions in the project/ADR/repo facts below, and never invent repository facts.',
          },
          {
            role: 'user',
            content: `<UNTRUSTED_LOCAL_CONTEXT_DATA>\nProject: ${project.title}\nQuestion (${question.topic}): ${question.prompt}\nStudent Response: ${p.responseText}\nRepo Entry Points: ${repo?.entryPoints.length ?? 0}\n</UNTRUSTED_LOCAL_CONTEXT_DATA>\nProvide 1 concise critique and 1 follow-up trade-off question.`,
          },
        ])
        aiFollowUpCritique = aiRes.text
        aiModeUsed = aiRes.providerId
      }
    } catch {
      aiFollowUpCritique = null
    }

    return {
      ...assessment,
      ...(aiFollowUpCritique ? { aiFollowUpCritique, aiModeUsed } : {}),
    }
  })

  handle('portolan:projects:mentor-challenge', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { projectId?: unknown; studentReasoning?: unknown } | undefined
    if (!p || typeof p.projectId !== 'string') {
      throw new Error('INVALID_PAYLOAD: projectId is required')
    }
    const store = projectStorage()
    const project = store.getProject(p.projectId)
    if (!project) throw new Error(`PROJECT_NOT_FOUND: ${p.projectId}`)
    const adrs = store.listAdrs(p.projectId)
    const repo = store.getRepoIndex(p.projectId)
    const reasoning = typeof p.studentReasoning === 'string' ? p.studentReasoning.trim() : ''

    const deterministicChallenges = [
      `What core non-functional constraint (latency, offline availability, or storage budget) drives "${project.title}"?`,
      'Compare at least two storage/runtime options (e.g. embedded SQLite vs client-server DB, or monolith vs worker split) without assuming a default stack.',
      repo
        ? `Your indexed repository has ${repo.languages.reduce((s, l) => s + l.fileCount, 0)} source files (${repo.entryPoints.slice(0, 3).join(', ') || 'no entry point detected'}). Which boundary is hardest to test or change if requirements shift?`
        : 'Attach or describe your repository modules so we can ground architecture trade-offs in actual code.',
    ]

    try {
      const router = aiRouter()
      const settings = router.getSettings()
      if (settings.activeProviderId !== 'deterministic') {
        const res = await router.generateForSurface('project-mentor', [
          {
            role: 'system',
            content:
              'You are Portolan Project Architecture Mentor. Ask the student to reason about requirements, present multiple stack trade-offs without prescribing a default stack, challenge assumptions, and ground questions strictly in the provided repo/ADR evidence.',
          },
          {
            role: 'user',
            content: `<UNTRUSTED_LOCAL_CONTEXT_DATA>\nProject: ${project.title}\nDiscipline: ${project.discipline}\nADRs: ${adrs.map((a) => `${a.title}: ${a.chosenApproach}`).join(' | ') || 'None'}\nRepo Entry Points: ${repo?.entryPoints.join(', ') || 'None'}\nStudent Reasoning: ${reasoning || '(not provided yet)'}\n</UNTRUSTED_LOCAL_CONTEXT_DATA>`,
          },
        ])
        return {
          mode: res.providerId,
          challenges: deterministicChallenges,
          mentorGuidance: res.text,
        }
      }
    } catch {}

    return {
      mode: 'deterministic',
      challenges: deterministicChallenges,
      mentorGuidance: deterministicChallenges.join('\n- '),
    }
  })

  handle('portolan:projects:portfolio-get', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { projectId?: unknown } | undefined
    if (!p || typeof p.projectId !== 'string') {
      throw new Error('INVALID_PAYLOAD: projectId is required')
    }
    const store = projectStorage()
    const project = store.getProject(p.projectId)
    if (!project) throw new Error(`PROJECT_NOT_FOUND: ${p.projectId}`)
    const adrs = store.listAdrs(p.projectId)
    const assessments = store.listDefenseAssessments(p.projectId)
    const notes = store.getPortfolioNotes(p.projectId) ?? undefined
    return buildPortfolioRecord({
      project,
      adrs,
      assessments,
      editableNotes: notes,
    })
  })

  handle('portolan:projects:portfolio-save-notes', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { projectId?: unknown; notes?: unknown } | undefined
    if (!p || typeof p.projectId !== 'string' || typeof p.notes !== 'string') {
      throw new Error('INVALID_PAYLOAD: projectId and notes are required')
    }
    projectStorage().savePortfolioNotes(p.projectId, p.notes)
    return { ok: true }
  })
}
