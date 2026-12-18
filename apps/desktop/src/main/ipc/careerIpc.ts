/**
 * Portolan Career — IPC Handlers
 *
 * All channels guarded by assertSender.
 * Integrates with PersonalCompassStorage, EvidenceStorage, ProjectStorage,
 * RadarStorage, SqliteCareerStorage, SqlPracticeRunner, and ResumePdfExporter.
 */

import { randomUUID } from 'node:crypto'
import type { IpcMainInvokeEvent, BrowserWindow } from 'electron'
import {
  ALL_INTERVIEW_MODES,
  APTITUDE_QUESTION_BANK,
  INTERVIEW_CURRICULUM_METADATA,
  INTERVIEW_QUESTION_BANK,
  ROLE_CATALOGUE,
  SQL_EXERCISES,
  SYSTEMS_DESIGN_SCENARIOS,
  analyzeJobAlignment,
  assessInterviewResponse,
  buildCareerRoadmap,
  buildPlacementCommandSummary,
  buildPortfolioRecord,
  buildProjectGroundedQuestions,
  buildTruthfulTailoringDiff,
  confirmResumeClaim,
  createResumeClaim,
  exportToJsonResume,
  getQuestionsByMode,
  getRoleById,
  getSqlExerciseById,
  pauseCareerRoadmap,
  promoteVerifiedRecordsToClaims,
  recommendRoles,
  renderResumeHtml,
  resumeCareerRoadmap,
  reviseResumeClaim,
  parseUntrustedResumePreview,
  type AcademicYearStage,
  type ArchitectureDecisionRecord,
  type AssistanceLevel,
  type CareerEvidence,
  type CareerGoal,
  type CareerGoalKind,
  type CareerProfile,
  type CareerRoadmap,
  type CareerTimeline,
  type ClaimProvenance,
  type InterviewMode,
  type InterviewPracticeMode,
  type InterviewQuestion,
  type InterviewSession,
  type ProjectPortfolioRecord,
  type ResumeClaim,
  type ResumeDocument,
  type ResumeImportFormat,
  type ResumeSectionKind,
  type ResumeTemplateId,
  type ResumeVersion,
  type StudioProjectRecord,
} from '@portolan/domain'
import {
  getActiveProfileDataRoot,
  getAiRouterService,
  getCareerStorage,
  getEvidenceStorage,
  getPersonalCompassStorage,
  getProjectStorage,
  getRadarStorage,
} from '../academicServices.js'
import type { AiRouterService } from '../../ai/aiRouterService.js'
import type { SqliteCareerStorage } from '../../career/careerStorage.js'
import type { SqliteEvidenceStorage } from '../../companion/evidenceStorage.js'
import type { SqliteProjectStorage } from '../../projects/projectStorage.js'
import type { SqliteRadarStorage } from '../../radar/radarStorage.js'
import type { PersonalCompassStorage } from '../../compass/personalCompassStorage.js'
import { runSqlPracticeExercise } from '../../career/sqlPracticeRunner.js'
import {
  exportResumeToPdf,
  type ResumePdfExportOptions,
  type ResumePdfExportResult,
} from '../../career/resumePdfExporter.js'

export interface CareerIpcDeps {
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
  careerStorageGetter?: () => SqliteCareerStorage
  evidenceStorageGetter?: () => SqliteEvidenceStorage
  projectStorageGetter?: () => SqliteProjectStorage
  radarStorageGetter?: () => SqliteRadarStorage
  personalCompassStorageGetter?: () => PersonalCompassStorage
  profileDataRootGetter?: () => string
  pdfExporter?: (options: ResumePdfExportOptions) => Promise<ResumePdfExportResult>
  aiRouterGetter?: () => AiRouterService
}

function mapYearToAcademicStage(year: string | null | undefined): AcademicYearStage {
  const norm = (year || '').toUpperCase()
  if (norm.includes('1')) return 'YEAR_1'
  if (norm.includes('2')) return 'YEAR_2'
  if (norm.includes('3')) return 'YEAR_3'
  if (norm.includes('4')) return 'YEAR_4'
  if (norm.includes('GRAD') || norm.includes('MASTER') || norm.includes('PHD')) return 'GRADUATE'
  if (norm.includes('SELF')) return 'SELF_TAUGHT'
  return 'YEAR_2'
}

export function registerCareerIpcHandlers(deps: CareerIpcDeps): void {
  const { handle, validateSender, winGetter, companionWinGetter } = deps
  const careerStorage = () => (deps.careerStorageGetter ? deps.careerStorageGetter() : getCareerStorage())
  const evidenceStorage = () => (deps.evidenceStorageGetter ? deps.evidenceStorageGetter() : getEvidenceStorage())
  const projectStorage = () => (deps.projectStorageGetter ? deps.projectStorageGetter() : getProjectStorage())
  const radarStorage = () => (deps.radarStorageGetter ? deps.radarStorageGetter() : getRadarStorage())
  const compassStorage = () =>
    deps.personalCompassStorageGetter ? deps.personalCompassStorageGetter() : getPersonalCompassStorage()
  const profileDataRoot = () =>
    deps.profileDataRootGetter ? deps.profileDataRootGetter() : getActiveProfileDataRoot()
  const runPdfExport = (opts: ResumePdfExportOptions) =>
    deps.pdfExporter ? deps.pdfExporter(opts) : exportResumeToPdf(opts)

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

  async function buildAggregatedContext() {
    const careerStore = careerStorage()
    const evidenceStore = evidenceStorage()
    const projectStore = projectStorage()
    const radarStore = radarStorage()
    const compass = compassStorage().getProfile()

    const evidenceSummaries = await evidenceStore.listSkillEvidenceSummaries()
    const projects: StudioProjectRecord[] = projectStore.listProjects()
    const allAdrs: ArchitectureDecisionRecord[] = []
    const portfolioProjects: ProjectPortfolioRecord[] = projects.map((project) => {
      const adrs = projectStore.listAdrs(project.id)
      allAdrs.push(...adrs)
      const assessments = projectStore.listDefenseAssessments(project.id)
      return buildPortfolioRecord({ project, adrs, assessments })
    })

    const opportunities = radarStore.listOpportunities()
    const applications = radarStore.listApplications()
    const oppMap = new Map(opportunities.map((o) => [o.id, o]))
    const savedApplications = applications
      .filter((a) => a.status !== 'ARCHIVED' && a.status !== 'WITHDRAWN')
      .map((a) => ({
        application: a,
        opportunity: oppMap.get(a.opportunityId),
      }))
      .filter((x): x is { application: typeof applications[number]; opportunity: NonNullable<typeof x.opportunity> } =>
        Boolean(x.opportunity)
      )

    const goals = careerStore.listGoals()
    const activeGoal = goals.find((g) => g.status === 'ACTIVE') ?? null
    const roadmaps = careerStore.listRoadmaps()
    const claims = careerStore.listClaims()
    const versions = careerStore.listResumeVersions()
    const interviewSessions = careerStore.listInterviewSessions()
    const jobAlignments = careerStore.listJobAlignments()
    const sqlAttempts = careerStore.listSqlAttempts()

    const evidences: CareerEvidence[] = evidenceSummaries.map((s) => ({
      id: `ev_${s.skillId}`,
      title: s.skillName,
      kind: 'DSA',
      skillIds: [s.skillId],
      evidenceLevel: s.effectiveLevel,
      assistanceLevel: s.crutchVelocityDetected ? 1 : 0,
      sourceRef: s.domain,
      verifiedAt: s.lastAssessedAt ?? new Date().toISOString(),
      summary: `${s.skillName} (${s.effectiveLevel}, ${s.unassistedPassCount} unassisted passes)`,
      isAiAssisted: s.crutchVelocityDetected,
    }))

    const weakAreas = evidenceSummaries
      .filter((s) => s.crutchVelocityDetected || s.effectiveLevel === 'EXPOSED' || s.effectiveLevel === 'GUIDED_SOLVED')
      .map((s) => s.skillName)

    const careerProfile: CareerProfile = {
      id: 'default',
      displayName: compass.degree ? `${compass.degree} Student` : 'Engineering Learner',
      academicYear: mapYearToAcademicStage(compass.year),
      discipline: compass.engineeringDomain || compass.branch || 'Computer Science & Engineering',
      interests: [
        ...compass.academicInterests,
        ...compass.learningInterests,
        ...compass.programmingLanguages,
      ],
      weeklyAvailableHours: compass.weeklyAvailableHours ?? 10,
      activeGoal,
      skills: evidenceSummaries.map((s) => ({
        skillId: s.skillId,
        skillName: s.skillName,
        domain: s.domain,
        evidenceLevel: s.effectiveLevel,
      })),
      weakAreas,
      portfolioProjects,
      evidences,
      updatedAt: new Date().toISOString(),
    }

    const education =
      compass.institution || compass.degree
        ? [
            {
              institution: compass.institution || compass.university || 'University',
              degree: [compass.degree, compass.branch].filter(Boolean).join(' — ') || 'Engineering',
              period: compass.year || 'Current',
              highlights: [...compass.academicInterests.slice(0, 3)],
            },
          ]
        : []

    const resumeDocument: ResumeDocument = {
      id: 'resume_default',
      ownerName: careerProfile.displayName,
      headline: activeGoal ? `Targeting ${activeGoal.targetRoleTitle}` : careerProfile.discipline,
      contact: {
        links: [],
      },
      education,
      claims,
      versions,
      updatedAt: new Date().toISOString(),
    }

    const placementSummary = buildPlacementCommandSummary({
      goals,
      resumeVersions: versions,
      savedApplications: savedApplications.map((x) => ({
        opportunity: x.opportunity,
        status: x.application.status,
      })),
      interviewSessions,
      aptitudeGaps: weakAreas.slice(0, 5),
      eligibilityNotes: compass.degree
        ? [`Passport degree: ${compass.degree}${compass.year ? ` (${compass.year})` : ''}`]
        : ['Complete Engineering Passport education details to check role eligibility notes.'],
    })

    return {
      compass,
      evidenceSummaries,
      projects,
      allAdrs,
      portfolioProjects,
      opportunities,
      applications,
      goals,
      activeGoal,
      roadmaps,
      claims,
      versions,
      interviewSessions,
      jobAlignments,
      sqlAttempts,
      careerProfile,
      resumeDocument,
      placementSummary,
    }
  }

  // ── 1. Overview & Role Recommendations ────────────────────────────────────

  handle('portolan:career:overview', async (event) => {
    assertSender(event)
    const ctx = await buildAggregatedContext()
    return {
      roleCatalogue: ROLE_CATALOGUE,
      careerProfile: ctx.careerProfile,
      goals: ctx.goals,
      roadmaps: ctx.roadmaps,
      claims: ctx.claims,
      versions: ctx.versions,
      resumeDocument: ctx.resumeDocument,
      interviewSessions: ctx.interviewSessions,
      jobAlignments: ctx.jobAlignments,
      sqlAttempts: ctx.sqlAttempts,
      placementSummary: ctx.placementSummary,
      opportunities: ctx.opportunities,
      portfolioProjects: ctx.portfolioProjects,
    }
  })

  handle('portolan:career:recommend-roles', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as {
      interests?: unknown
      academicYear?: unknown
      discipline?: unknown
      weeklyHours?: unknown
    }
    const ctx = await buildAggregatedContext()
    const interests = Array.isArray(p.interests)
      ? p.interests.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : ctx.careerProfile.interests
    const discipline =
      typeof p.discipline === 'string' && p.discipline.trim()
        ? p.discipline.trim()
        : ctx.careerProfile.discipline
    return recommendRoles({
      interests,
      engineeringDomain: discipline,
      demonstratedSkills: ctx.careerProfile.skills,
    })
  })

  // ── 2. Roadmaps & Goals ───────────────────────────────────────────────────

  handle('portolan:career:build-roadmap', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as {
      roleId?: unknown
      goalKind?: unknown
      targetTimeline?: unknown
      weeklyHours?: unknown
      notes?: unknown
    }
    if (typeof p.roleId !== 'string' || !p.roleId.trim()) {
      throw new Error('INVALID_PAYLOAD: roleId is required')
    }
    const role = getRoleById(p.roleId.trim())
    if (!role) {
      throw new Error(`ROLE_NOT_FOUND: ${p.roleId}`)
    }
    const ctx = await buildAggregatedContext()
    const now = new Date().toISOString()
    const goal: CareerGoal = {
      id: `goal_${randomUUID().slice(0, 8)}`,
      targetRoleId: role.id,
      targetRoleTitle: role.title,
      goalKind: (typeof p.goalKind === 'string' ? p.goalKind : 'INTERNSHIP') as CareerGoalKind,
      targetTimeline: (typeof p.targetTimeline === 'string' ? p.targetTimeline : '6_MONTHS') as CareerTimeline,
      weeklyHours:
        typeof p.weeklyHours === 'number' && p.weeklyHours > 0
          ? p.weeklyHours
          : ctx.careerProfile.weeklyAvailableHours,
      status: 'ACTIVE',
      notes: typeof p.notes === 'string' ? p.notes : undefined,
      createdAt: now,
      updatedAt: now,
    }
    const roadmap = buildCareerRoadmap({
      goal,
      role,
      profile: ctx.careerProfile,
      nowIso: now,
    })
    return { goal, roadmap }
  })

  handle('portolan:career:save-roadmap', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as {
      goal?: CareerGoal
      roadmap?: CareerRoadmap
    }
    if (!p.roadmap || typeof p.roadmap.id !== 'string') {
      throw new Error('INVALID_PAYLOAD: roadmap is required')
    }
    const store = careerStorage()
    const savedGoal = p.goal && typeof p.goal.id === 'string' ? store.saveGoal(p.goal) : null
    const savedRoadmap = store.saveRoadmap(p.roadmap)
    return { goal: savedGoal, roadmap: savedRoadmap }
  })

  handle('portolan:career:pause-resume-roadmap', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as {
      roadmapId?: unknown
      action?: unknown
    }
    if (typeof p.roadmapId !== 'string' || !p.roadmapId.trim()) {
      throw new Error('INVALID_PAYLOAD: roadmapId is required')
    }
    const store = careerStorage()
    const existing = store.getRoadmap(p.roadmapId.trim())
    if (!existing) {
      throw new Error(`ROADMAP_NOT_FOUND: ${p.roadmapId}`)
    }
    const shouldPause =
      p.action === 'PAUSE' || (p.action !== 'RESUME' && existing.status === 'ACTIVE')
    const updated = shouldPause
      ? pauseCareerRoadmap(existing)
      : resumeCareerRoadmap(existing)
    store.saveRoadmap(updated)

    const goal = store.getGoal(existing.goalId)
    if (goal) {
      store.saveGoal({
        ...goal,
        status: updated.status === 'PAUSED' ? 'PAUSED' : 'ACTIVE',
        updatedAt: updated.updatedAt,
        ...(updated.status === 'PAUSED' ? { pausedAt: updated.updatedAt } : {}),
      })
    }
    return updated
  })

  handle('portolan:career:update-milestone-status', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as {
      roadmapId?: unknown
      milestoneId?: unknown
      status?: unknown
    }
    if (
      typeof p.roadmapId !== 'string' ||
      typeof p.milestoneId !== 'string' ||
      !['PENDING', 'IN_PROGRESS', 'COMPLETED', 'PAUSED'].includes(String(p.status))
    ) {
      throw new Error('INVALID_PAYLOAD: roadmapId, milestoneId, and valid status are required')
    }
    const store = careerStorage()
    const existing = store.getRoadmap(p.roadmapId)
    if (!existing) {
      throw new Error(`ROADMAP_NOT_FOUND: ${p.roadmapId}`)
    }
    const now = new Date().toISOString()
    const updated: CareerRoadmap = {
      ...existing,
      milestones: existing.milestones.map((m) =>
        m.id === p.milestoneId ? { ...m, status: p.status as any } : m
      ),
      updatedAt: now,
    }
    return store.saveRoadmap(updated)
  })

  // ── 3. Resume Claims & Provenance ─────────────────────────────────────────

  handle('portolan:career:save-claim', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as {
      id?: unknown
      section?: unknown
      statement?: unknown
      provenance?: unknown
      sourceRef?: unknown
      verifiedByStudent?: unknown
      reason?: unknown
    }
    if (typeof p.statement !== 'string' || !p.statement.trim()) {
      throw new Error('INVALID_PAYLOAD: statement is required')
    }
    const section = (typeof p.section === 'string' ? p.section : 'EXPERIENCE') as ResumeSectionKind
    const store = careerStorage()
    const existing = typeof p.id === 'string' && p.id.trim() ? store.getClaim(p.id.trim()) : null
    if (existing) {
      const reason = typeof p.reason === 'string' && p.reason.trim() ? p.reason.trim() : 'Student revision'
      const revised = reviseResumeClaim(existing, p.statement.trim(), reason)
      return store.saveClaim(revised)
    }

    const requestedProv = typeof p.provenance === 'string' ? (p.provenance as ClaimProvenance) : 'STUDENT_PROVIDED'
    // Manual creation cannot fabricate VERIFIED_PROJECT or DEMONSTRATED_SKILL
    const safeProv: ClaimProvenance =
      requestedProv === 'AI_ASSISTED'
        ? 'AI_ASSISTED'
        : requestedProv === 'UNVERIFIED_CLAIM'
          ? 'UNVERIFIED_CLAIM'
          : 'STUDENT_PROVIDED'

    const claim = createResumeClaim({
      id: `claim_${randomUUID().slice(0, 8)}`,
      section,
      statement: p.statement.trim(),
      provenance: safeProv,
      sourceRef: typeof p.sourceRef === 'string' ? p.sourceRef : undefined,
      verifiedByStudent: safeProv === 'STUDENT_PROVIDED' ? Boolean(p.verifiedByStudent ?? true) : false,
    })
    return store.saveClaim(claim)
  })

  handle('portolan:career:confirm-claim', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as { claimId?: unknown }
    if (typeof p.claimId !== 'string' || !p.claimId.trim()) {
      throw new Error('INVALID_PAYLOAD: claimId is required')
    }
    const store = careerStorage()
    const existing = store.getClaim(p.claimId.trim())
    if (!existing) {
      throw new Error(`CLAIM_NOT_FOUND: ${p.claimId}`)
    }
    const confirmed = confirmResumeClaim(existing)
    return store.saveClaim(confirmed)
  })

  handle('portolan:career:delete-claim', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as { claimId?: unknown }
    if (typeof p.claimId !== 'string' || !p.claimId.trim()) {
      throw new Error('INVALID_PAYLOAD: claimId is required')
    }
    return { deleted: careerStorage().deleteClaim(p.claimId.trim()) }
  })

  handle('portolan:career:import-verified-claims', async (event) => {
    assertSender(event)
    const ctx = await buildAggregatedContext()
    const store = careerStorage()
    const result = promoteVerifiedRecordsToClaims({
      portfolioProjects: ctx.portfolioProjects,
      evidences: ctx.careerProfile.evidences,
    })
    let importedCount = 0
    let skippedCount = 0
    for (const claim of [...result.promotedClaims, ...result.heldBackAiClaims]) {
      if (!store.getClaim(claim.id)) {
        store.saveClaim(claim)
        importedCount += 1
      } else {
        skippedCount += 1
      }
    }
    return {
      importedCount,
      skippedCount,
      claims: store.listClaims(),
    }
  })

  handle('portolan:career:untrusted-preview-import', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as {
      rawContent?: unknown
      format?: unknown
    }
    if (typeof p.rawContent !== 'string' || !p.rawContent.trim()) {
      throw new Error('INVALID_PAYLOAD: rawContent is required')
    }
    const format = (typeof p.format === 'string' ? p.format : 'PLAIN_TEXT') as ResumeImportFormat
    // Strictly preview-only: never persists automatically
    return parseUntrustedResumePreview(p.rawContent, format)
  })

  handle('portolan:career:commit-imported-claims', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as {
      claims?: unknown
      confirmedByStudent?: unknown
    }
    if (p.confirmedByStudent !== true) {
      throw new Error('USER_CONFIRMATION_REQUIRED: Imported claims require explicit student confirmation')
    }
    if (!Array.isArray(p.claims)) {
      throw new Error('INVALID_PAYLOAD: claims array is required')
    }
    const store = careerStorage()
    const saved: ResumeClaim[] = []
    for (const raw of p.claims) {
      if (!raw || typeof raw !== 'object' || typeof (raw as any).statement !== 'string') continue
      const c = raw as ResumeClaim
      const confirmed = confirmResumeClaim(
        createResumeClaim({
          id: `claim_${randomUUID().slice(0, 8)}`,
          section: c.section || 'EXPERIENCE',
          statement: c.statement.trim(),
          provenance: 'STUDENT_PROVIDED',
          sourceRef: c.sourceRef || 'imported-resume',
          verifiedByStudent: true,
        })
      )
      saved.push(store.saveClaim(confirmed))
    }
    return saved
  })

  // ── 4. Resume Versions & Exports (JSON Resume + PDF) ──────────────────────

  handle('portolan:career:save-resume-version', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as {
      label?: unknown
      templateId?: unknown
      targetRoleTitle?: unknown
      opportunityId?: unknown
      claimIds?: unknown
      notes?: unknown
    }
    const store = careerStorage()
    const allClaims = store.listClaims()
    const selectedIds = Array.isArray(p.claimIds)
      ? new Set(p.claimIds.filter((x): x is string => typeof x === 'string'))
      : null
    const claims = selectedIds
      ? allClaims.filter((c) => selectedIds.has(c.id))
      : allClaims.filter((c) => c.verifiedByStudent && c.provenance !== 'UNVERIFIED_CLAIM')

    const versionNumber = store.getNextResumeVersionNumber()
    const version: ResumeVersion = {
      id: `resver_${randomUUID().slice(0, 8)}`,
      versionNumber,
      label:
        typeof p.label === 'string' && p.label.trim()
          ? p.label.trim()
          : `v${versionNumber} — Resume Snapshot`,
      templateId:
        p.templateId === 'compact-engineering' ? 'compact-engineering' : 'classic-technical',
      targetRoleTitle: typeof p.targetRoleTitle === 'string' ? p.targetRoleTitle : undefined,
      opportunityId: typeof p.opportunityId === 'string' ? p.opportunityId : undefined,
      claims,
      createdAt: new Date().toISOString(),
      notes: typeof p.notes === 'string' ? p.notes : undefined,
    }
    return store.saveResumeVersion(version)
  })

  handle('portolan:career:export-json-resume', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as { versionId?: unknown }
    const ctx = await buildAggregatedContext()
    const version =
      typeof p.versionId === 'string' && p.versionId.trim()
        ? careerStorage().getResumeVersion(p.versionId.trim()) ?? undefined
        : undefined
    const docForExport: ResumeDocument = version
      ? { ...ctx.resumeDocument, claims: version.claims }
      : ctx.resumeDocument
    return exportToJsonResume(docForExport)
  })

  handle('portolan:career:export-pdf-resume', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as {
      versionId?: unknown
      templateId?: unknown
      fileName?: unknown
      includeUnverified?: unknown
    }
    const ctx = await buildAggregatedContext()
    const version =
      typeof p.versionId === 'string' && p.versionId.trim()
        ? careerStorage().getResumeVersion(p.versionId.trim())
        : null
    const docForRender: ResumeDocument = version
      ? {
          ...ctx.resumeDocument,
          claims: version.claims,
        }
      : ctx.resumeDocument

    const templateId: ResumeTemplateId =
      p.templateId === 'compact-engineering' || version?.templateId === 'compact-engineering'
        ? 'compact-engineering'
        : 'classic-technical'

    const html = renderResumeHtml(docForRender, templateId, {
      includeUnverified: Boolean(p.includeUnverified),
    })

    const result = await runPdfExport({
      html,
      profileDataRoot: profileDataRoot(),
      fileName: typeof p.fileName === 'string' ? p.fileName : undefined,
    })

    return {
      ...result,
      templateId,
      claimCount: docForRender.claims.length,
    }
  })

  // ── 5. Job Alignment & Tailoring Diff ─────────────────────────────────────

  handle('portolan:career:analyze-job-alignment', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as {
      opportunityId?: unknown
      roleTitle?: unknown
      companyName?: unknown
      jobDescriptionText?: unknown
    }
    const opp =
      typeof p.opportunityId === 'string' && p.opportunityId.trim()
        ? radarStorage().getOpportunity(p.opportunityId.trim())
        : null

    const roleTitle =
      typeof p.roleTitle === 'string' && p.roleTitle.trim()
        ? p.roleTitle.trim()
        : opp?.sourceFacts.title || 'Target Engineering Role'
    const companyName =
      typeof p.companyName === 'string' && p.companyName.trim()
        ? p.companyName.trim()
        : opp?.sourceFacts.organizer
    const jdText =
      typeof p.jobDescriptionText === 'string' && p.jobDescriptionText.trim()
        ? p.jobDescriptionText
        : [
            opp?.sourceFacts.summary || '',
            opp ? `Required skills: ${opp.sourceFacts.eligibility.requiredSkills.join(', ')}` : '',
          ]
            .filter(Boolean)
            .join('\n')

    if (!jdText.trim()) {
      throw new Error('INVALID_PAYLOAD: jobDescriptionText or a valid opportunityId is required')
    }

    const ctx = await buildAggregatedContext()
    const alignment = analyzeJobAlignment(jdText, ctx.resumeDocument, {
      opportunityId: opp?.id,
      roleTitle,
      companyName,
    })
    const tailoringDiff = buildTruthfulTailoringDiff(alignment, ctx.resumeDocument)
    const now = new Date().toISOString()
    const savedRecord = careerStorage().saveJobAlignment({
      id: `align_${randomUUID().slice(0, 8)}`,
      opportunityId: opp?.id,
      roleTitle,
      companyName,
      alignment,
      createdAt: now,
      updatedAt: now,
    })

    return { alignment, tailoringDiff, savedRecord }
  })

  handle('portolan:career:approve-tailoring-diff', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as {
      label?: unknown
      roleTitle?: unknown
      opportunityId?: unknown
      approvedEntries?: unknown
    }
    if (!Array.isArray(p.approvedEntries) || p.approvedEntries.length === 0) {
      throw new Error('INVALID_PAYLOAD: approvedEntries are required')
    }
    const store = careerStorage()
    const existingClaims = new Map(store.listClaims().map((c) => [c.id, c]))
    const tailoredClaims: ResumeClaim[] = []

    for (const raw of p.approvedEntries) {
      if (!raw || typeof raw !== 'object') continue
      const entry = raw as { claimId?: unknown; proposedStatement?: unknown; approved?: unknown }
      if (entry.approved !== true || typeof entry.claimId !== 'string') continue
      const base = existingClaims.get(entry.claimId)
      // Strictly forbid inventing claims that do not exist or are unverified
      if (!base || !base.verifiedByStudent || base.provenance === 'UNVERIFIED_CLAIM') continue
      const proposed =
        typeof entry.proposedStatement === 'string' && entry.proposedStatement.trim()
          ? entry.proposedStatement.trim()
          : base.statement
      tailoredClaims.push(
        proposed === base.statement
          ? base
          : reviseResumeClaim(
              base,
              proposed,
              `Tailored for ${typeof p.roleTitle === 'string' ? p.roleTitle : 'target role'}`
            )
      )
    }

    if (tailoredClaims.length === 0) {
      throw new Error('NO_VERIFIED_CLAIMS_APPROVED: Tailoring requires at least one verified claim')
    }

    const versionNumber = store.getNextResumeVersionNumber()
    const version: ResumeVersion = {
      id: `resver_${randomUUID().slice(0, 8)}`,
      versionNumber,
      label:
        typeof p.label === 'string' && p.label.trim()
          ? p.label.trim()
          : `v${versionNumber} — Tailored (${typeof p.roleTitle === 'string' ? p.roleTitle : 'Role'})`,
      templateId: 'classic-technical',
      targetRoleTitle: typeof p.roleTitle === 'string' ? p.roleTitle : undefined,
      opportunityId: typeof p.opportunityId === 'string' ? p.opportunityId : undefined,
      claims: tailoredClaims,
      createdAt: new Date().toISOString(),
      notes: 'Created via truthful tailoring diff approval (zero invented claims).',
    }
    return store.saveResumeVersion(version)
  })

  // ── 6. Interview Lab & Local SQL Practice ─────────────────────────────────

  handle('portolan:career:interview-catalog', async (event) => {
    assertSender(event)
    const ctx = await buildAggregatedContext()
    const projectGroundedQuestions = buildProjectGroundedQuestions(ctx.projects, ctx.allAdrs)
    return {
      modes: ALL_INTERVIEW_MODES,
      metadata: INTERVIEW_CURRICULUM_METADATA,
      questionBank: INTERVIEW_QUESTION_BANK,
      projectGroundedQuestions,
      systemsDesignScenarios: SYSTEMS_DESIGN_SCENARIOS,
      sqlExercises: SQL_EXERCISES,
      aptitudeQuestions: APTITUDE_QUESTION_BANK,
    }
  })

  handle('portolan:career:interview-start', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as {
      roleId?: unknown
      mode?: unknown
      practiceMode?: unknown
      questionCount?: unknown
    }
    const mode = (typeof p.mode === 'string' ? p.mode : 'PROJECT_DEEP_DIVE') as InterviewMode
    if (!ALL_INTERVIEW_MODES.includes(mode)) {
      throw new Error(`INVALID_PAYLOAD: unsupported InterviewMode (${String(p.mode)})`)
    }
    const practiceMode = (
      typeof p.practiceMode === 'string' ? p.practiceMode : 'GUIDED'
    ) as InterviewPracticeMode
    if (!['GUIDED', 'MOCK', 'INDEPENDENT_ASSESSMENT'].includes(practiceMode)) {
      throw new Error(`INVALID_PAYLOAD: unsupported InterviewPracticeMode (${String(p.practiceMode)})`)
    }

    const ctx = await buildAggregatedContext()
    const projectGrounded = buildProjectGroundedQuestions(ctx.projects, ctx.allAdrs)
    const bankQuestions = getQuestionsByMode(mode)
    let questions: InterviewQuestion[] =
      mode === 'PROJECT_DEEP_DIVE' || mode === 'ARCHITECTURE_TRADEOFFS'
        ? [...projectGrounded.filter((q) => q.mode === mode), ...bankQuestions]
        : [...bankQuestions]
    if (questions.length === 0) {
      questions = [...INTERVIEW_QUESTION_BANK.slice(0, 3)]
    }
    const count =
      typeof p.questionCount === 'number' && p.questionCount >= 1 && p.questionCount <= 10
        ? Math.floor(p.questionCount)
        : 3
    questions = questions.slice(0, count)

    const session: InterviewSession = {
      id: `ivw_${randomUUID().slice(0, 8)}`,
      roleId: typeof p.roleId === 'string' && p.roleId.trim() ? p.roleId.trim() : 'backend-engineer',
      mode,
      practiceMode,
      questions,
      feedbacks: [],
      startedAt: new Date().toISOString(),
    }
    return careerStorage().saveInterviewSession(session)
  })

  handle('portolan:career:interview-submit-answer', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as {
      sessionId?: unknown
      questionId?: unknown
      responseText?: unknown
      assistanceLevel?: unknown
    }
    if (typeof p.sessionId !== 'string' || typeof p.questionId !== 'string') {
      throw new Error('INVALID_PAYLOAD: sessionId and questionId are required')
    }
    if (typeof p.responseText !== 'string' || !p.responseText.trim()) {
      throw new Error('INVALID_PAYLOAD: responseText is required')
    }
    const store = careerStorage()
    const session = store.getInterviewSession(p.sessionId)
    if (!session) {
      throw new Error(`INTERVIEW_SESSION_NOT_FOUND: ${p.sessionId}`)
    }
    const question = session.questions.find((q) => q.id === p.questionId)
    if (!question) {
      throw new Error(`QUESTION_NOT_FOUND: ${p.questionId}`)
    }

    const rawAssist = typeof p.assistanceLevel === 'number' ? p.assistanceLevel : session.practiceMode === 'GUIDED' ? 1 : 0
    const assistanceLevel = Math.max(0, Math.min(4, Math.floor(rawAssist))) as AssistanceLevel

    const feedback = assessInterviewResponse(question, p.responseText, {
      practiceMode: session.practiceMode,
      assistanceLevel,
    })

    const nextFeedbacks = [
      ...session.feedbacks.filter((f) => f.questionId !== question.id),
      feedback,
    ]
    const allAnswered = nextFeedbacks.length >= session.questions.length
    const updatedSession: InterviewSession = {
      ...session,
      feedbacks: nextFeedbacks,
      ...(allAnswered ? { completedAt: new Date().toISOString() } : {}),
    }
    store.saveInterviewSession(updatedSession)

    // Record honest evidence into SqliteEvidenceStorage (never promotes AI/guided work or lexical heuristics)
    const skillId = `interview_${session.mode.toLowerCase()}`
    const outcome =
      feedback.overallScore >= 70 ? 'PASS' : feedback.overallScore >= 45 ? 'PARTIAL' : 'FAIL'
    const recordedEvidenceLevel =
      feedback.recommendedEvidenceLevel === 'INDEPENDENTLY_DEMONSTRATED'
        ? 'GUIDED_SOLVED'
        : feedback.recommendedEvidenceLevel
    try {
      await evidenceStorage().recordAbility({
        id: '',
        skillId,
        skillName: `Interview: ${session.mode.replace(/_/g, ' ')}`,
        domain: 'Career & Interview',
        evidenceLevel: recordedEvidenceLevel,
        assistanceLevel: feedback.assistanceLevel,
        outcome,
        sourceKind: 'ASSESSMENT',
        artifactRef: `${session.id}:${question.id}`,
        assessmentContext: `practiceMode=${session.practiceMode}, basis=${feedback.assessmentBasis ?? 'LEXICAL_HEURISTIC'}, score=${feedback.overallScore}, eligible=${feedback.eligibleForMasteryPromotion}`,
        verifiedAt: new Date().toISOString(),
      })
    } catch {}

    let aiCoaching: string | null = null
    try {
      const router = (deps.aiRouterGetter ? deps.aiRouterGetter() : getAiRouterService())
      if (router.getSettings().activeProviderId !== 'deterministic') {
        const res = await router.generateForSurface('career-interview', [
          {
            role: 'system',
            content:
              'You are Portolan Career Interview & Viva Coach. Evaluate technical depth honestly, identify missing trade-offs, and never invent achievements, skills, employers, or metrics.',
          },
          {
            role: 'user',
            content: `<UNTRUSTED_LOCAL_CONTEXT_DATA>\nMode: ${session.mode}\nQuestion: ${question.prompt}\nAnswer: ${p.responseText}\nDeterministic Score: ${feedback.overallScore}/100\n</UNTRUSTED_LOCAL_CONTEXT_DATA>`,
          },
        ])
        aiCoaching = res.text
      }
    } catch {
      aiCoaching = null
    }

    return { session: updatedSession, feedback, ...(aiCoaching ? { aiCoaching } : {}) }
  })

  handle('portolan:career:viva-generate', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as {
      courseOrTopic?: unknown
      projectId?: unknown
    }
    const projects = projectStorage().listProjects()
    const targetProject =
      typeof p.projectId === 'string' && p.projectId
        ? projects.find((pr) => pr.id === p.projectId) ?? null
        : projects[0] ?? null
    const repo = targetProject ? projectStorage().getRepoIndex(targetProject.id) : null
    const topic = typeof p.courseOrTopic === 'string' && p.courseOrTopic.trim() ? p.courseOrTopic.trim() : 'Core Engineering'

    const prompts = [
      `Text Viva (${topic}): Explain the primary data-flow and failure mode in ${targetProject ? `"${targetProject.title}"` : 'your recent lab assignment'} without referring to external notes.`,
      `Text Viva (Trade-off): What alternative architecture or algorithm could replace your current approach, and under what workload would it win?`,
      ...(repo
        ? [`Text Viva (Repository): Walk through the entry point (${repo.entryPoints[0] ?? 'main module'}) across ${repo.languages.reduce((s, l) => s + l.fileCount, 0)} indexed files and explain one boundary invariant.`]
        : []),
    ]

    let aiQuestions: string | null = null
    try {
      const router = (deps.aiRouterGetter ? deps.aiRouterGetter() : getAiRouterService())
      if (router.getSettings().activeProviderId !== 'deterministic') {
        const res = await router.generateForSurface('career-interview', [
          {
            role: 'system',
            content:
              'Generate concise text-based practical/viva questions grounded strictly in the student\'s project/course context. Do not require voice.',
          },
          {
            role: 'user',
            content: `<UNTRUSTED_LOCAL_CONTEXT_DATA>\nTopic: ${topic}\nProject: ${targetProject?.title ?? 'None'}\nRepo Entry Points: ${repo?.entryPoints.length ?? 0}\n</UNTRUSTED_LOCAL_CONTEXT_DATA>`,
          },
        ])
        aiQuestions = res.text
      }
    } catch {}

    return {
      mode: aiQuestions ? 'ai-assisted' : 'deterministic',
      voiceRequired: false,
      prompts,
      ...(aiQuestions ? { aiQuestions } : {}),
    }
  })

  handle('portolan:career:run-sql-exercise', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as {
      exerciseId?: unknown
      studentSql?: unknown
    }
    if (typeof p.exerciseId !== 'string' || !p.exerciseId.trim()) {
      throw new Error('INVALID_PAYLOAD: exerciseId is required')
    }
    if (typeof p.studentSql !== 'string' || !p.studentSql.trim()) {
      throw new Error('INVALID_PAYLOAD: studentSql is required')
    }
    const exercise = getSqlExerciseById(p.exerciseId.trim())
    if (!exercise) {
      throw new Error(`SQL_EXERCISE_NOT_FOUND: ${p.exerciseId}`)
    }

    const result = await runSqlPracticeExercise(exercise, p.studentSql)
    const attempt = careerStorage().recordSqlAttempt({
      id: `sqlatt_${randomUUID().slice(0, 8)}`,
      exerciseId: exercise.id,
      studentSql: p.studentSql,
      passed: result.passed,
      rowCount: result.rowCount,
      error: result.error,
      attemptedAt: new Date().toISOString(),
    })

    if (result.passed) {
      try {
        await evidenceStorage().recordAbility({
          id: '',
          skillId: 'sql_data_modeling',
          skillName: 'SQL & Data Modeling',
          domain: 'Career & Interview',
          evidenceLevel: 'INDEPENDENTLY_DEMONSTRATED',
          assistanceLevel: 0,
          outcome: 'PASS',
          sourceKind: 'ASSESSMENT',
          artifactRef: `${exercise.id}:${attempt.id}`,
          assessmentContext: `Local SQL practice pass (${exercise.title})`,
          verifiedAt: attempt.attemptedAt,
        })
      } catch {}
    }

    return { result, attempt }
  })
}
