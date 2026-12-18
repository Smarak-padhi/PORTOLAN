import { type BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import path from 'node:path'
import { LocalProfileRegistry } from '@gravitas/core'
import { type ByokProviderId } from '@gravitas/gateways'
import {
  buildDailyCompass,
  diagnoseStalledProjects,
  type AiProviderId,
  type CompassDisposition,
} from '@portolan/domain'
import { extractPdfWithOcr } from '../../ingestion/ocrService.js'
import { IdeasVaultStore } from '../../assistant/ideasVault.js'
import type { SavePersonalCompassInput, CompassResetSection } from '../../compass/personalCompassStorage.js'
import { VALID_AI_PROVIDER_IDS } from '../../ai/aiConfigStorage.js'
import type { AiRouterService } from '../../ai/aiRouterService.js'
import {
  getAcademicIntelligenceStorage,
  getActiveProfileDataRoot,
  getAiRouterService,
  getBaseDataRoot,
  getCareerStorage,
  getDocumentIngestionService,
  getDsaStorage,
  getEvidenceStorage,
  getFlashcardService,
  getPersonalCompassStorage,
  getProjectStorage,
  getRadarStorage,
  getSocraticTutorEngine,
} from '../academicServices.js'
import type { DiscoveryStorage, TopicDiscoveryService, ConnectionSuggestionService } from '../../discovery/index.js'

export type IpcRegisterFn = (
  channel: string,
  listener: (event: IpcMainInvokeEvent, ...args: any[]) => Promise<any>
) => void

export interface StudyDataIpcDeps {
  readonly handle: IpcRegisterFn
  readonly validateSender: (
    event: IpcMainInvokeEvent,
    win: BrowserWindow | null,
    companionWin: BrowserWindow | null
  ) => { valid: true } | { valid: false; code: string; message: string }
  readonly winGetter: () => BrowserWindow | null
  readonly companionWinGetter: () => BrowserWindow | null
  readonly resolveDiscoveryStorage: () => DiscoveryStorage
  readonly resolveTopicDiscovery: () => TopicDiscoveryService
  readonly resolveSuggestions: () => ConnectionSuggestionService
  readonly resetAllProfileBoundServices: () => void
  readonly onProfileSwitched: (newDataRoot: string) => Promise<void>
  readonly resolveAiRouter?: () => AiRouterService
}

export function registerStudyDataIpcHandlers(deps: StudyDataIpcDeps): void {
  const { handle, validateSender, winGetter, companionWinGetter } = deps

  const assertSender = (event: IpcMainInvokeEvent) => {
    const res = validateSender(event, winGetter(), companionWinGetter())
    if (res.valid === false) {
      throw new Error(res.code)
    }
  }

  // ── FSRS Flashcards & Opt-In Local OCR ────────────────────────────────────
  handle('gravitas:flashcards-list', async (event, filter: unknown) => {
    assertSender(event)
    return getFlashcardService().listFlashcards(filter && typeof filter === 'object' ? (filter as any) : undefined)
  })

  handle('gravitas:flashcards-due', async (event) => {
    assertSender(event)
    return getFlashcardService().listDueFlashcards()
  })

  handle('gravitas:flashcards-create', async (event, input: unknown) => {
    assertSender(event)
    if (!input || typeof input !== 'object') throw new Error('INVALID_ARGUMENT: Flashcard payload required')
    return getFlashcardService().createFlashcard(input as any)
  })

  handle('gravitas:flashcards-review', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { id?: string; rating?: 'again' | 'hard' | 'good' | 'easy' } | undefined
    if (!p?.id || !p?.rating) throw new Error('INVALID_ARGUMENT: id and rating are required')
    const result = getFlashcardService().reviewFlashcard(p.id, p.rating)
    try {
      const skillId = (result.card.subject || 'general').toLowerCase().replace(/[^a-z0-9]+/g, '-')
      const isPass = p.rating === 'good' || p.rating === 'easy'
      await getEvidenceStorage().recordAbility({
        id: '',
        skillId,
        skillName: result.card.subject || 'General',
        domain: result.card.subject || 'General',
        evidenceLevel: result.card.elapsedDays >= 7 && isPass ? 'RETAINED' : 'RECALLED',
        assistanceLevel: 0,
        outcome: isPass ? 'PASS' : p.rating === 'hard' ? 'PARTIAL' : 'FAIL',
        sourceKind: 'FLASHCARD',
        artifactRef: result.card.id,
        assessmentContext: `FSRS review rating=${p.rating}`,
        delayDaysSinceExposure: result.card.elapsedDays,
        verifiedAt: result.card.lastReviewAt || new Date().toISOString(),
      })
    } catch {}
    return result
  })

  handle('gravitas:flashcards-edit', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { id?: string; updates?: { front?: string; back?: string; subject?: string } } | undefined
    if (!p?.id || typeof p.id !== 'string' || !p.updates || typeof p.updates !== 'object') {
      throw new Error('INVALID_ARGUMENT: id and updates are required')
    }
    return getFlashcardService().editFlashcard(p.id, p.updates)
  })

  handle('gravitas:flashcards-delete', async (event, id: unknown) => {
    assertSender(event)
    if (typeof id !== 'string' || !id) throw new Error('INVALID_ARGUMENT: id is required')
    return getFlashcardService().deleteFlashcard(id)
  })

  handle('gravitas:document-ocr-reindex', async (event, payload: unknown) => {
    assertSender(event)
    const docId = (payload as { documentId?: string } | undefined)?.documentId
    if (!docId) throw new Error('INVALID_ARGUMENT: documentId is required')
    const ingestionSvc = getDocumentIngestionService()
    const doc = ingestionSvc.getStorage().getDocument(docId)
    if (!doc) return { success: false, extractedChars: 0, status: 'NOT_FOUND', errorMessage: 'Document not found' }
    const ocrResult = await extractPdfWithOcr(doc.filePath, {
      cachePath: path.join(getBaseDataRoot(), 'ocr-tessdata'),
      offlineOnly: process.env['PORTOLAN_OCR_ALLOW_DOWNLOAD'] !== '1',
    })
    if (ocrResult.status !== 'EXTRACTED' || ocrResult.totalChars === 0) {
      return {
        success: false,
        extractedChars: 0,
        status: ocrResult.status,
        errorMessage: ocrResult.errorMessage || 'OCR found no extractable text.',
      }
    }
    const db = ingestionSvc.getStorage().getDatabase()
    db.prepare(`DELETE FROM document_chunks WHERE document_id = ?`).run(doc.id)
    const insertChunk = db.prepare(
      `INSERT INTO document_chunks (id, document_id, course_id, page_number, chunk_index, content, char_count)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    ocrResult.pages.forEach((p, idx) => {
      if (p.text.trim()) {
        insertChunk.run(`${doc.id}_ocr_${idx}`, doc.id, doc.courseId, p.pageNumber, idx, p.text, p.text.length)
      }
    })
    db.prepare(`UPDATE course_documents SET extraction_status = 'EXTRACTED' WHERE id = ?`).run(doc.id)
    return { success: true, extractedChars: ocrResult.totalChars, status: 'EXTRACTED' }
  })

  // ── Knowledge Discovery & Explainable Suggestions ─────────────────────────
  handle('gravitas:discovery-discover-topics', async (event, options: unknown) => {
    assertSender(event)
    return deps.resolveTopicDiscovery().discoverAllTopics(options as any)
  })

  handle('gravitas:discovery-list-topics', async (event, category: unknown) => {
    assertSender(event)
    return deps.resolveDiscoveryStorage().listTopics(typeof category === 'string' ? { category: category as any } : undefined)
  })

  handle('gravitas:discovery-generate-suggestions', async (event, options: unknown) => {
    assertSender(event)
    return deps.resolveSuggestions().generateSuggestions(options as any)
  })

  handle('gravitas:discovery-list-suggestions', async (event, filter: unknown) => {
    assertSender(event)
    return deps.resolveDiscoveryStorage().listSuggestions(filter as any)
  })

  handle('gravitas:discovery-accept-suggestion', async (event, payload: unknown) => {
    assertSender(event)
    if (!payload || typeof payload !== 'object' || typeof (payload as any).id !== 'string') {
      throw new Error('INVALID_ARGUMENT: payload.id must be a string')
    }
    return deps.resolveDiscoveryStorage().acceptSuggestion((payload as any).id, (payload as any).customRelationship)
  })

  handle('gravitas:discovery-dismiss-suggestion', async (event, id: unknown) => {
    assertSender(event)
    if (typeof id !== 'string' || !id.trim()) {
      throw new Error('INVALID_ARGUMENT: id must be a string')
    }
    return deps.resolveDiscoveryStorage().dismissSuggestion(id.trim())
  })

  handle('gravitas:discovery-cross-course', async (event) => {
    assertSender(event)
    return deps.resolveDiscoveryStorage().getCrossCourseConcepts()
  })

  // ── Data Sovereignty & Backup ─────────────────────────────────────────────
  handle('gravitas:backup-database', async (event, targetDirectory?: string) => {
    assertSender(event)
    const dataRoot = getActiveProfileDataRoot()
    const vault = new IdeasVaultStore(dataRoot)
    try {
      return vault.backupDatabase(targetDirectory)
    } finally {
      vault.close()
    }
  })

  handle(
    'gravitas:restore-database',
    async (event, payload?: { backupPath: string; options?: { verifyManifest?: boolean; manifestPath?: string } }) => {
      assertSender(event)
      if (!payload?.backupPath) {
        throw new Error('backupPath is required')
      }
      return IdeasVaultStore.restoreDatabase(payload.backupPath, getActiveProfileDataRoot(), payload.options)
    }
  )

  // ── Local Profiles & Personal Compass ─────────────────────────────────────
  handle('gravitas:profiles-list', async (event) => {
    assertSender(event)
    return new LocalProfileRegistry(getBaseDataRoot()).listProfiles()
  })

  handle('gravitas:profiles-active', async (event) => {
    assertSender(event)
    return new LocalProfileRegistry(getBaseDataRoot()).getActiveProfile()
  })

  handle('gravitas:profiles-create', async (event, input: unknown) => {
    assertSender(event)
    const p = input as { displayName?: unknown; avatarColor?: unknown } | undefined
    if (!p || typeof p.displayName !== 'string' || !p.displayName.trim() || p.displayName.length > 80) {
      throw new Error('INVALID_ARGUMENT: displayName must be a non-empty string (<= 80 chars)')
    }
    if (p.avatarColor !== undefined && typeof p.avatarColor !== 'string') {
      throw new Error('INVALID_ARGUMENT: avatarColor must be a string')
    }
    return new LocalProfileRegistry(getBaseDataRoot()).createProfile({
      displayName: p.displayName.trim(),
      avatarColor: typeof p.avatarColor === 'string' ? p.avatarColor : undefined,
    })
  })

  handle('gravitas:profiles-switch', async (event, profileId: unknown) => {
    assertSender(event)
    if (typeof profileId !== 'string' || !profileId.trim() || profileId.length > 128) {
      throw new Error('INVALID_ARGUMENT: profileId must be a non-empty string')
    }
    const switched = new LocalProfileRegistry(getBaseDataRoot()).switchProfile(profileId.trim())
    deps.resetAllProfileBoundServices()
    await deps.onProfileSwitched(switched.dataRoot)
    return switched
  })

  handle('gravitas:compass-get', async (event) => {
    assertSender(event)
    return getPersonalCompassStorage().getProfile()
  })

  handle('gravitas:compass-save', async (event, input: unknown) => {
    assertSender(event)
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new Error('INVALID_ARGUMENT: Compass profile payload must be an object')
    }
    return getPersonalCompassStorage().saveProfile(input as SavePersonalCompassInput)
  })

  handle('gravitas:compass-reset', async (event, section: unknown) => {
    assertSender(event)
    if (typeof section !== 'string' || !section.trim()) {
      throw new Error('INVALID_ARGUMENT: section must be a non-empty string')
    }
    return getPersonalCompassStorage().resetSection(section as CompassResetSection)
  })

  handle('gravitas:compass-export', async (event) => {
    assertSender(event)
    return getPersonalCompassStorage().exportProfileJson()
  })

  // ── Learning Evidence Engine (Phase 2 Slice 2) ────────────────────────────
  handle('gravitas:evidence-list', async (event) => {
    assertSender(event)
    return getEvidenceStorage().listSkillEvidenceSummaries()
  })

  handle('gravitas:evidence-abilities', async (event, skillId: unknown) => {
    assertSender(event)
    if (skillId !== undefined && typeof skillId !== 'string') {
      throw new Error('INVALID_ARGUMENT: skillId must be a string')
    }
    return getEvidenceStorage().listAbilities(typeof skillId === 'string' ? skillId : undefined)
  })

  handle('gravitas:evidence-record', async (event, input: unknown) => {
    assertSender(event)
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new Error('INVALID_ARGUMENT: Evidence payload must be an object')
    }
    const p = input as Record<string, unknown>
    if (typeof p.skillId !== 'string' || !p.skillId.trim()) {
      throw new Error('INVALID_ARGUMENT: skillId is required')
    }
    return getEvidenceStorage().recordAbility({
      id: typeof p.id === 'string' ? p.id : '',
      skillId: p.skillId.trim(),
      skillName: typeof p.skillName === 'string' ? p.skillName : p.skillId.trim(),
      domain: typeof p.domain === 'string' ? p.domain : 'General',
      evidenceLevel: String(p.evidenceLevel || 'EXPOSED') as any,
      assistanceLevel: (typeof p.assistanceLevel === 'number' ? p.assistanceLevel : 0) as any,
      outcome: String(p.outcome || 'PASS') as any,
      sourceKind: String(p.sourceKind || 'ASSESSMENT') as any,
      artifactRef: typeof p.artifactRef === 'string' ? p.artifactRef : 'manual',
      assessmentContext: typeof p.assessmentContext === 'string' ? p.assessmentContext : undefined,
      dedupKey: typeof p.dedupKey === 'string' ? p.dedupKey : undefined,
      delayDaysSinceExposure:
        typeof p.delayDaysSinceExposure === 'number' ? p.delayDaysSinceExposure : undefined,
      verifiedAt: typeof p.verifiedAt === 'string' ? p.verifiedAt : new Date().toISOString(),
    })
  })

  handle('gravitas:evidence-override', async (event, input: unknown) => {
    assertSender(event)
    const p = input as { skillId?: unknown; overriddenLevel?: unknown; reason?: unknown } | undefined
    if (
      !p ||
      typeof p.skillId !== 'string' ||
      !p.skillId.trim() ||
      typeof p.overriddenLevel !== 'string' ||
      typeof p.reason !== 'string' ||
      !p.reason.trim()
    ) {
      throw new Error('INVALID_ARGUMENT: skillId, overriddenLevel, and reason are required')
    }
    return getEvidenceStorage().recordOverride({
      skillId: p.skillId.trim(),
      overriddenLevel: p.overriddenLevel as any,
      reason: p.reason.trim(),
    })
  })

  handle('gravitas:evidence-revert', async (event, overrideId: unknown) => {
    assertSender(event)
    if (typeof overrideId !== 'string' || !overrideId.trim()) {
      throw new Error('INVALID_ARGUMENT: overrideId is required')
    }
    await getEvidenceStorage().revertOverride(overrideId.trim())
    return true
  })

  // ── Daily Compass Aggregation (Phase 2 Slice 3) ───────────────────────────
  handle('gravitas:daily-compass-get', async (event, payload?: { availableMinutesToday?: number; commitments?: any[] }) => {
    assertSender(event)
    const compass = getPersonalCompassStorage().getProfile()
    const dueCards = getFlashcardService().listDueFlashcards()
    const dueSubjects = Array.from(new Set(dueCards.map((c) => c.subject || 'General')))
    const evidenceSummaries = await getEvidenceStorage().listSkillEvidenceSummaries()

    let recentSessions: { id: string; title: string; updatedAt: string }[] = []
    try {
      const sessions = getSocraticTutorEngine().listSessions()
      recentSessions = sessions.slice(0, 3).map((s: any) => ({
        id: String(s.id),
        title: String(s.title || 'Learning Session'),
        updatedAt: String(s.updatedAt || s.createdAt || new Date().toISOString()),
      }))
    } catch {}

    let upcomingAssignments: { id: string; title: string; courseId?: string }[] = []
    try {
      const docs = getDocumentIngestionService().listDocuments()
      upcomingAssignments = docs
        .filter((d: any) => d.documentType === 'ASSIGNMENT' || /assign|hw|problem/i.test(String(d.title)))
        .slice(0, 3)
        .map((d: any) => ({
          id: String(d.id),
          title: String(d.title),
          courseId: d.courseId ? String(d.courseId) : undefined,
        }))
    } catch {}

    const userPriorities = [
      ...compass.goals.map((g) => g.title),
      ...compass.learningInterests.slice(0, 2),
    ].filter(Boolean)

    const dsaStore = getDsaStorage()
    const dueDsaReviews = dsaStore.getDueReviews()
    const recurringDsaMistakes = dsaStore.listMistakes().slice(0, 3)

    let projectPrerequisites: { projectId: string; projectTitle: string; conceptTitle: string }[] = []
    let stalledProjects: { projectId: string; projectTitle: string; daysInactive: number; nextAction: string }[] = []
    try {
      const projects = getProjectStorage().listProjects()
      for (const proj of projects) {
        if (proj.status === 'ACTIVE' || proj.status === 'DESIGNING') {
          for (const pre of proj.learningPrerequisites) {
            if (pre.status === 'PENDING') {
              projectPrerequisites.push({
                projectId: proj.id,
                projectTitle: proj.title,
                conceptTitle: pre.conceptTitle,
              })
            }
          }
        }
      }
      stalledProjects = diagnoseStalledProjects(projects).map((d) => ({
        projectId: d.projectId,
        projectTitle: d.projectTitle,
        daysInactive: d.daysInactive,
        nextAction: d.nextManageableAction,
      }))
    } catch {}

    let radarDeadlines: {
      opportunityId: string
      title: string
      kind: string
      deadlineIso: string
      daysRemaining: number
    }[] = []
    let radarPrepItems: { opportunityId: string; title: string; nextStep: string }[] = []
    try {
      const radarStore = getRadarStorage()
      const nowMs = Date.now()
      const apps = new Map(radarStore.listApplications().map((a) => [a.opportunityId, a]))
      for (const opp of radarStore.listOpportunities()) {
        const app = apps.get(opp.id)
        if (app && (app.status === 'ARCHIVED' || app.status === 'WITHDRAWN' || app.status === 'REJECTED')) {
          continue
        }
        const dl = opp.userProvidedInfo.customDeadlineIso || opp.sourceFacts.deadlineIso
        if (dl) {
          const dlMs = Date.parse(dl)
          if (!Number.isNaN(dlMs) && dlMs >= nowMs) {
            const daysRemaining = Math.ceil((dlMs - nowMs) / (1000 * 60 * 60 * 24))
            if (daysRemaining <= 14) {
              radarDeadlines.push({
                opportunityId: opp.id,
                title: opp.sourceFacts.title,
                kind: opp.sourceFacts.kind,
                deadlineIso: dl,
                daysRemaining,
              })
            }
          }
        }
        if (app && app.status === 'PREPARING') {
          radarPrepItems.push({
            opportunityId: opp.id,
            title: opp.sourceFacts.title,
            nextStep: app.notes || `Continue preparation checklist for ${opp.sourceFacts.title}.`,
          })
        }
      }
      radarDeadlines.sort((a, b) => a.daysRemaining - b.daysRemaining)
    } catch {}

    let activeCareerMilestones: {
      milestoneId: string
      roadmapId: string
      roleTitle: string
      title: string
      rationale: string
      priority: 'HIGH' | 'MEDIUM' | 'LOW'
    }[] = []
    try {
      const careerStore = getCareerStorage()
      for (const roadmap of careerStore.listRoadmaps()) {
        if (roadmap.status !== 'ACTIVE') continue
        for (const ms of roadmap.milestones) {
          if (ms.status === 'IN_PROGRESS' || ms.status === 'PENDING') {
            activeCareerMilestones.push({
              milestoneId: ms.id,
              roadmapId: roadmap.id,
              roleTitle: roadmap.roleTitle,
              title: ms.title,
              rationale: ms.rationale,
              priority: ms.priority,
            })
          }
        }
      }
    } catch {}

    let examRescue: Parameters<typeof buildDailyCompass>[0]['examRescue']
    try {
      const rescueCfg = getAcademicIntelligenceStorage().getExamRescueConfig()
      if (rescueCfg.enabled && rescueCfg.exams.length > 0) {
        const nowMs = Date.now()
        const independentCount = evidenceSummaries.filter(
          (s) => s.verifiedLevel === 'INDEPENDENTLY_DEMONSTRATED' || s.verifiedLevel === 'RETAINED' || s.verifiedLevel === 'APPLIED_UNFAMILIAR'
        ).length
        const masteryRatio =
          evidenceSummaries.length > 0 ? independentCount / evidenceSummaries.length : 0
        examRescue = {
          enabled: rescueCfg.enabled,
          paused: rescueCfg.paused,
          exams: rescueCfg.exams.map((ex) => {
            const diffDays = Math.ceil((new Date(ex.examDateIso).getTime() - nowMs) / (24 * 60 * 60 * 1000))
            return {
              id: ex.id,
              courseTitle: ex.courseTitle,
              examDateIso: ex.examDateIso,
              daysRemaining: Number.isFinite(diffDays) ? Math.max(0, diffDays) : 7,
              dailyBudgetMinutes: ex.dailyBudgetMinutes,
              prerequisites: ex.prerequisites,
              masteryRatio,
              backlogCount: dueCards.length,
              priorityWeight: ex.priorityWeight,
            }
          }),
        }
      }
    } catch {}

    return buildDailyCompass({
      dueFlashcardsCount: dueCards.length,
      dueSubjects,
      evidenceSummaries,
      recentSessions,
      upcomingAssignments,
      userPriorities,
      dispositions: compass.compassDispositions || {},
      dueDsaReviews,
      recurringDsaMistakes,
      projectPrerequisites,
      stalledProjects,
      radarDeadlines,
      radarPrepItems,
      activeCareerMilestones,
      examRescue,
      availableMinutesToday:
        typeof payload?.availableMinutesToday === 'number' &&
        Number.isFinite(payload.availableMinutesToday)
          ? payload.availableMinutesToday
          : undefined,
      commitments: Array.isArray(payload?.commitments) ? payload.commitments : undefined,
    })
  })

  handle('gravitas:daily-compass-disposition', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { itemId?: unknown; disposition?: unknown } | undefined
    if (
      !p ||
      typeof p.itemId !== 'string' ||
      !p.itemId.trim() ||
      !['PENDING', 'ACCEPTED', 'COMPLETED', 'DISMISSED', 'POSTPONED', 'PRIORITIZED'].includes(
        String(p.disposition)
      )
    ) {
      throw new Error('INVALID_ARGUMENT: itemId and valid disposition are required')
    }
    const storage = getPersonalCompassStorage()
    const current = storage.getProfile()
    const updatedDispositions = {
      ...(current.compassDispositions || {}),
      [p.itemId.trim()]: String(p.disposition) as CompassDisposition,
    }
    storage.saveProfile({ compassDispositions: updatedDispositions })
    return updatedDispositions
  })

  // ── Unified Production AI Gateway & Official Sign in with ChatGPT (11B/11C) ──
  const byokProviders: readonly ByokProviderId[] = ['openai', 'groq', 'openrouter', 'gemini', 'anthropic']
  const resolveRouter = (): AiRouterService =>
    deps.resolveAiRouter ? deps.resolveAiRouter() : getAiRouterService()

  handle('gravitas:ai-byok-status', async (event) => {
    assertSender(event)
    const router = resolveRouter()
    return Promise.all(byokProviders.map((id) => router.getAdapter(id).checkHealth()))
  })

  handle('gravitas:ai-byok-configure', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { providerId?: unknown; apiKey?: unknown; consentGranted?: unknown } | undefined
    if (
      !p ||
      typeof p.providerId !== 'string' ||
      !byokProviders.includes(p.providerId as ByokProviderId)
    ) {
      throw new Error('INVALID_ARGUMENT: valid BYOK providerId is required')
    }
    const providerId = p.providerId as ByokProviderId
    const router = resolveRouter()
    if (typeof p.consentGranted === 'boolean') {
      router.getConfigStorage().setProviderConsent(providerId, p.consentGranted)
    }
    if (typeof p.apiKey === 'string' && p.apiKey.trim()) {
      router.getBroker().registerSecret(providerId, p.apiKey.trim())
    }
    const handleInfo = router.getBroker().getCredentialHandle(providerId)
    return {
      providerId,
      consentGranted: router.getConfigStorage().isConsentGranted(providerId),
      hasCredential: handleInfo.isAvailable,
    }
  })

  handle('gravitas:ai-byok-clear', async (event, providerId: unknown) => {
    assertSender(event)
    if (typeof providerId !== 'string' || !byokProviders.includes(providerId as ByokProviderId)) {
      throw new Error('INVALID_ARGUMENT: valid BYOK providerId is required')
    }
    const router = resolveRouter()
    router.getConfigStorage().setProviderConsent(providerId as ByokProviderId, false)
    return router.getBroker().clearSecret(providerId)
  })

  handle('portolan:ai:get-state', async (event) => {
    assertSender(event)
    const router = resolveRouter()
    const providers = await router.listAllProviderHealth()
    return {
      settings: router.getSettings(),
      providers,
      usageSummary: router.getUsageSummary(),
      siwcStatus: router.getSiwcStatus(),
      safeStorageAvailable: router.isSafeStorageAvailable(),
    }
  })

  handle('portolan:ai:update-settings', async (event, payload: unknown) => {
    assertSender(event)
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('INVALID_ARGUMENT: settings payload must be an object')
    }
    const p = payload as Record<string, unknown>
    const patch: Record<string, unknown> = {}

    if (p.activeProviderId !== undefined) {
      if (
        typeof p.activeProviderId !== 'string' ||
        !VALID_AI_PROVIDER_IDS.includes(p.activeProviderId as AiProviderId)
      ) {
        throw new Error('INVALID_ARGUMENT: invalid activeProviderId')
      }
      patch.activeProviderId = p.activeProviderId
    }
    if (p.activeModelId !== undefined) {
      if (typeof p.activeModelId !== 'string' || !p.activeModelId.trim()) {
        throw new Error('INVALID_ARGUMENT: activeModelId must be a non-empty string')
      }
      patch.activeModelId = p.activeModelId.trim()
    }
    if (p.monthlySpendLimitUsd !== undefined) {
      if (
        p.monthlySpendLimitUsd !== null &&
        (typeof p.monthlySpendLimitUsd !== 'number' ||
          !Number.isFinite(p.monthlySpendLimitUsd) ||
          p.monthlySpendLimitUsd < 0)
      ) {
        throw new Error('INVALID_ARGUMENT: monthlySpendLimitUsd must be null or a non-negative number')
      }
      patch.monthlySpendLimitUsd = p.monthlySpendLimitUsd
    }
    if (p.sessionSpendLimitUsd !== undefined) {
      if (
        p.sessionSpendLimitUsd !== null &&
        (typeof p.sessionSpendLimitUsd !== 'number' ||
          !Number.isFinite(p.sessionSpendLimitUsd) ||
          p.sessionSpendLimitUsd < 0)
      ) {
        throw new Error('INVALID_ARGUMENT: sessionSpendLimitUsd must be null or a non-negative number')
      }
      patch.sessionSpendLimitUsd = p.sessionSpendLimitUsd
    }
    if (p.allowExplicitFallback !== undefined) {
      if (typeof p.allowExplicitFallback !== 'boolean') {
        throw new Error('INVALID_ARGUMENT: allowExplicitFallback must be a boolean')
      }
      patch.allowExplicitFallback = p.allowExplicitFallback
    }
    if (p.multimodalConsent !== undefined) {
      if (typeof p.multimodalConsent !== 'boolean') {
        throw new Error('INVALID_ARGUMENT: multimodalConsent must be a boolean')
      }
      patch.multimodalConsent = p.multimodalConsent
    }
    if (p.consentByProvider !== undefined) {
      if (!p.consentByProvider || typeof p.consentByProvider !== 'object' || Array.isArray(p.consentByProvider)) {
        throw new Error('INVALID_ARGUMENT: consentByProvider must be an object')
      }
      const validatedConsent: Partial<Record<AiProviderId, boolean>> = {}
      for (const [k, v] of Object.entries(p.consentByProvider as Record<string, unknown>)) {
        if (!VALID_AI_PROVIDER_IDS.includes(k as AiProviderId) || typeof v !== 'boolean') {
          throw new Error('INVALID_ARGUMENT: consentByProvider entries must map valid providerIds to booleans')
        }
        validatedConsent[k as AiProviderId] = v
      }
      patch.consentByProvider = validatedConsent
    }

    return resolveRouter().updateSettings(patch as any)
  })

  handle('portolan:ai:set-consent', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { providerId?: unknown; granted?: unknown } | undefined
    if (
      !p ||
      typeof p.providerId !== 'string' ||
      !VALID_AI_PROVIDER_IDS.includes(p.providerId as AiProviderId) ||
      typeof p.granted !== 'boolean'
    ) {
      throw new Error('INVALID_ARGUMENT: providerId and boolean granted are required')
    }
    return resolveRouter().getConfigStorage().setProviderConsent(p.providerId as AiProviderId, p.granted)
  })

  handle('portolan:ai:configure-byok', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { providerId?: unknown; apiKey?: unknown; consentGranted?: unknown } | undefined
    if (
      !p ||
      typeof p.providerId !== 'string' ||
      !byokProviders.includes(p.providerId as ByokProviderId)
    ) {
      throw new Error('INVALID_ARGUMENT: valid BYOK providerId is required')
    }
    const providerId = p.providerId as ByokProviderId
    const router = resolveRouter()
    if (typeof p.apiKey === 'string' && p.apiKey.trim()) {
      router.getBroker().registerSecret(providerId, p.apiKey.trim())
    }
    if (typeof p.consentGranted === 'boolean') {
      router.getConfigStorage().setProviderConsent(providerId, p.consentGranted)
    }
    const handleInfo = router.getBroker().getCredentialHandle(providerId)
    return {
      providerId,
      consentGranted: router.getConfigStorage().isConsentGranted(providerId),
      hasCredential: handleInfo.isAvailable,
      safeStorageAvailable: router.isSafeStorageAvailable(),
    }
  })

  handle('portolan:ai:clear-byok', async (event, providerId: unknown) => {
    assertSender(event)
    if (typeof providerId !== 'string' || !byokProviders.includes(providerId as ByokProviderId)) {
      throw new Error('INVALID_ARGUMENT: valid BYOK providerId is required')
    }
    const router = resolveRouter()
    router.getConfigStorage().setProviderConsent(providerId as ByokProviderId, false)
    return router.getBroker().clearSecret(providerId)
  })

  handle('portolan:ai:test-connection', async (event, providerId: unknown) => {
    assertSender(event)
    if (
      typeof providerId !== 'string' ||
      !VALID_AI_PROVIDER_IDS.includes(providerId as AiProviderId)
    ) {
      throw new Error('INVALID_ARGUMENT: valid providerId is required')
    }
    return resolveRouter().testConnection(providerId as AiProviderId)
  })

  handle('portolan:ai:siwc-connect', async (event) => {
    assertSender(event)
    const router = resolveRouter()
    const status = await router.getSiwcAuthService().connectInteractive()
    return status
  })

  handle('portolan:ai:siwc-disconnect', async (event) => {
    assertSender(event)
    const router = resolveRouter()
    await router.getSiwcAuthService().disconnect()
    router.getConfigStorage().setProviderConsent('chatgpt-siwc', false)
    if (router.getSettings().activeProviderId === 'chatgpt-siwc') {
      router.updateSettings({
        activeProviderId: 'deterministic',
        activeModelId: 'mode-0-deterministic',
      })
    }
    return router.getSiwcStatus()
  })

  handle('portolan:ai:siwc-refresh', async (event) => {
    assertSender(event)
    const router = resolveRouter()
    await router.getSiwcAuthService().refreshAccessToken()
    return router.getSiwcStatus()
  })

  handle('portolan:ai:usage-list', async (event, limit: unknown) => {
    assertSender(event)
    const router = resolveRouter()
    const safeLimit = typeof limit === 'number' && Number.isFinite(limit) ? limit : 25
    return {
      summary: router.getUsageSummary(),
      recent: router.getConfigStorage().listRecentUsage(safeLimit),
    }
  })

  handle('portolan:ai:set-multimodal-consent', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { granted?: unknown } | undefined
    if (!p || typeof p.granted !== 'boolean') {
      throw new Error('INVALID_ARGUMENT: boolean granted is required')
    }
    return resolveRouter().getConfigStorage().setMultimodalConsent(p.granted)
  })

  handle('portolan:ai:analyze-multimodal', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as {
      prompt?: unknown
      images?: unknown
      providerId?: unknown
      modelId?: unknown
      multimodalConsent?: unknown
      documentId?: unknown
      pageNumber?: unknown
    } | undefined
    if (!p || typeof p.prompt !== 'string' || !p.prompt.trim()) {
      throw new Error('INVALID_ARGUMENT: prompt is required')
    }
    if (!Array.isArray(p.images) || p.images.length === 0 || p.images.length > 6) {
      throw new Error('INVALID_ARGUMENT: 1 to 6 images are required')
    }
    const validMimes = new Set(['image/png', 'image/jpeg', 'image/webp'])
    const images: Array<{ mimeType: 'image/png' | 'image/jpeg' | 'image/webp'; dataBase64: string; label?: string }> = []
    for (const rawImg of p.images) {
      const img = rawImg as { mimeType?: unknown; dataBase64?: unknown; label?: unknown } | null
      if (
        !img ||
        typeof img.mimeType !== 'string' ||
        !validMimes.has(img.mimeType) ||
        typeof img.dataBase64 !== 'string' ||
        !img.dataBase64.trim() ||
        img.dataBase64.length > 14_000_000
      ) {
        throw new Error('INVALID_ARGUMENT: each image must have valid mimeType and bounded dataBase64')
      }
      images.push({
        mimeType: img.mimeType as 'image/png' | 'image/jpeg' | 'image/webp',
        dataBase64: img.dataBase64.trim(),
        ...(typeof img.label === 'string' ? { label: img.label.slice(0, 120) } : {}),
      })
    }

    if (
      p.providerId !== undefined &&
      (typeof p.providerId !== 'string' || !VALID_AI_PROVIDER_IDS.includes(p.providerId as AiProviderId))
    ) {
      throw new Error('INVALID_ARGUMENT: invalid providerId')
    }

    return resolveRouter().analyzeMultimodal({
      prompt: p.prompt.trim(),
      images,
      ...(p.providerId ? { providerId: p.providerId as AiProviderId } : {}),
      ...(typeof p.modelId === 'string' && p.modelId.trim() ? { modelId: p.modelId.trim() } : {}),
      ...(typeof p.multimodalConsent === 'boolean' ? { multimodalConsent: p.multimodalConsent } : {}),
      ...(typeof p.documentId === 'string' ? { documentId: p.documentId } : {}),
      ...(typeof p.pageNumber === 'number' && Number.isFinite(p.pageNumber)
        ? { pageNumber: p.pageNumber }
        : {}),
    })
  })
}
