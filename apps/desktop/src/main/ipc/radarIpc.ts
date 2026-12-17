/**
 * Portolan Opportunity Radar — IPC Handlers
 *
 * All channels guarded by assertSender.
 * Integrates with PersonalCompassStorage, EvidenceStorage, DsaStorage,
 * ProjectStorage, and SqliteRadarStorage.
 */

import { randomUUID } from 'node:crypto'
import type { IpcMainInvokeEvent, BrowserWindow } from 'electron'
import {
  assessOpportunityReadiness,
  buildCareerFoundationsSeed,
  buildHackathonBriefMarkdown,
  buildReverseRoadmap,
  createDefaultHackathonWorkspace,
  deduplicateAndMergeOpportunities,
  generateIcsCalendarEvent,
  generatePreparationSprint,
  matchOpportunity,
  rankOpportunities,
  type ApplicationRecord,
  type ApplicationStatus,
  type HackathonWorkspaceState,
  type LearnerOpportunityProfile,
  type OpportunityKind,
  type RadarSourceConfig,
  type RadarSourceKind,
  type ReverseRoadmap,
} from '@portolan/domain'
import {
  getDsaStorage,
  getEvidenceStorage,
  getPersonalCompassStorage,
  getProjectStorage,
  getRadarStorage,
} from '../academicServices.js'
import type { SqliteRadarStorage } from '../../radar/radarStorage.js'
import type { SqliteEvidenceStorage } from '../../companion/evidenceStorage.js'
import {
  buildManualOpportunity,
  exportRadarFeedEnvelope,
  parseRadarFeedEnvelope,
  RadarIngestionManager,
  type ManualOpportunityInput,
} from '../../radar/sourceAdapters.js'
import { validatePublicUrl, type DnsLookupFn } from '../../radar/urlSecurity.js'

export interface RadarIpcDeps {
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
  radarStorageGetter?: () => SqliteRadarStorage
  evidenceStorageGetter?: () => SqliteEvidenceStorage
  dnsLookup?: DnsLookupFn
}

const VALID_APPLICATION_STATUSES = new Set<ApplicationStatus>([
  'DISCOVERED',
  'SAVED',
  'CONSIDERING',
  'PREPARING',
  'APPLIED',
  'INTERVIEWING',
  'ACCEPTED',
  'REJECTED',
  'WITHDRAWN',
  'EXPIRED',
  'ARCHIVED',
])

const VALID_SOURCE_KINDS = new Set<RadarSourceKind>([
  'HACKATHON_RADAR_ENVELOPE',
  'GREENHOUSE_ATS',
  'LEVER_ATS',
  'ASHBY_ATS',
  'CODEFORCES_CONTEST',
  'RSS_ATOM_FEED',
  'JSON_FEED',
  'MANUAL_IMPORT',
])

const VALID_OPPORTUNITY_KINDS = new Set<OpportunityKind>([
  'HACKATHON',
  'INTERNSHIP',
  'GRADUATE_JOB',
  'RESEARCH_INTERNSHIP',
  'FELLOWSHIP',
  'SCHOLARSHIP',
  'OPEN_SOURCE_PROGRAM',
  'TECHNICAL_COMPETITION',
  'WORKSHOP',
  'CONFERENCE',
  'MENTORSHIP_PROGRAM',
])

let activeSyncController: AbortController | null = null

export function registerRadarIpcHandlers(deps: RadarIpcDeps): void {
  const { handle, validateSender, winGetter, companionWinGetter } = deps
  const radarStorage = () => (deps.radarStorageGetter ? deps.radarStorageGetter() : getRadarStorage())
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

  async function buildLearnerProfile(): Promise<LearnerOpportunityProfile> {
    let engineeringDomain: string | undefined
    let graduationYear: number | undefined
    let degreeLevel: string | undefined
    let preferredLocations: string[] = []
    let interests: string[] = []
    let selfReportedSkills: string[] = []
    let weeklyAvailableHours = 8

    try {
      const compass = getPersonalCompassStorage().getProfile()
      engineeringDomain = compass.engineeringDomain || compass.branch || undefined
      if (compass.year && /20\d{2}/.test(compass.year)) {
        const m = compass.year.match(/(20\d{2})/)
        if (m) graduationYear = Number(m[1])
      }
      degreeLevel = compass.degree || undefined
      interests = [...compass.learningInterests, ...compass.academicInterests]
      selfReportedSkills = [
        ...compass.programmingLanguages,
        ...compass.existingKnowledge,
        ...compass.goals.map((g) => g.title),
      ]
      weeklyAvailableHours = compass.weeklyAvailableHours || 8
    } catch {}

    let evidenceSummaries: LearnerOpportunityProfile['evidenceSummaries'] = []
    try {
      const summaries = await evidenceStorage().listSkillEvidenceSummaries()
      evidenceSummaries = summaries.map((s) => ({
        skillId: s.skillId,
        skillName: s.skillName,
        effectiveLevel: s.effectiveLevel,
        verifiedLevel: s.verifiedLevel,
        unassistedPassCount: s.unassistedPassCount,
      }))
    } catch {}

    let solvedDsaTopics: string[] = []
    let solvedDsaCount = 0
    try {
      const attempts = getDsaStorage().listAttempts()
      const passed = attempts.filter((a) => a.passed)
      solvedDsaCount = new Set(passed.map((a) => a.problemId)).size
      solvedDsaTopics = Array.from(new Set(passed.map((a) => a.problemId)))
    } catch {}

    let projects: LearnerOpportunityProfile['projects'] = []
    try {
      const projs = getProjectStorage().listProjects()
      projects = projs.map((p) => ({
        id: p.id,
        title: p.title,
        discipline: p.discipline,
        status: p.status,
        provenance: p.provenance,
        techStack: [p.discipline],
        completedMilestones: p.milestones.filter((m) => m.status === 'DONE').length,
        totalMilestones: p.milestones.length,
      }))
    } catch {}

    return {
      engineeringDomain,
      graduationYear,
      degreeLevel,
      preferredLocations,
      interests,
      selfReportedSkills,
      weeklyAvailableHours,
      evidenceSummaries,
      solvedDsaTopics,
      solvedDsaCount,
      projects,
    }
  }

  // ── Opportunities & Matching ──────────────────────────────────────────────
  handle('portolan:radar:list-opportunities', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as {
      kind?: unknown
      search?: unknown
      eligibility?: unknown
    }
    const store = radarStorage()
    const profile = await buildLearnerProfile()
    let ranked = rankOpportunities(store.listOpportunities(), profile)

    if (typeof p.kind === 'string' && p.kind !== 'ALL') {
      ranked = ranked.filter((r) => r.opportunity.sourceFacts.kind === p.kind)
    }
    if (typeof p.eligibility === 'string' && p.eligibility !== 'ALL') {
      ranked = ranked.filter((r) => r.match.eligibilityStatus === p.eligibility)
    }
    if (typeof p.search === 'string' && p.search.trim()) {
      const q = p.search.trim().toLowerCase()
      ranked = ranked.filter(
        (r) =>
          r.opportunity.sourceFacts.title.toLowerCase().includes(q) ||
          r.opportunity.sourceFacts.organizer.toLowerCase().includes(q) ||
          r.opportunity.sourceFacts.tags.some((t) => t.toLowerCase().includes(q))
      )
    }

    const appsByOppId = new Map(store.listApplications().map((a) => [a.opportunityId, a]))
    return {
      items: ranked.map((r) => ({
        opportunity: r.opportunity,
        match: r.match,
        application: appsByOppId.get(r.opportunity.id) ?? null,
      })),
    }
  })

  handle('portolan:radar:get-opportunity', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { opportunityId?: unknown } | undefined
    if (!p || typeof p.opportunityId !== 'string' || !p.opportunityId) {
      throw new Error('INVALID_PAYLOAD: opportunityId is required')
    }
    const store = radarStorage()
    const opportunity = store.getOpportunity(p.opportunityId)
    if (!opportunity) return null

    const profile = await buildLearnerProfile()
    const match = matchOpportunity(opportunity, profile)
    const readiness = assessOpportunityReadiness(opportunity, profile, match)
    const sprint = generatePreparationSprint(opportunity, readiness, profile.weeklyAvailableHours)
    const application = store.getApplication(opportunity.id)
    const changeLog = store.listChangeLog(opportunity.id)
    const hackathonWorkspace =
      opportunity.sourceFacts.kind === 'HACKATHON'
        ? store.getHackathonWorkspace(opportunity.id) ?? createDefaultHackathonWorkspace(opportunity)
        : null

    return {
      opportunity,
      match,
      readiness,
      sprint,
      application,
      changeLog,
      hackathonWorkspace,
    }
  })

  handle('portolan:radar:import-envelope', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { jsonText?: unknown } | undefined
    if (!p || typeof p.jsonText !== 'string' || !p.jsonText.trim()) {
      throw new Error('INVALID_PAYLOAD: jsonText is required')
    }
    const incoming = parseRadarFeedEnvelope(p.jsonText)
    const store = radarStorage()
    const merged = deduplicateAndMergeOpportunities(store.listOpportunities(), incoming)
    store.saveOpportunitiesWithChangeLog(merged.opportunities, merged.changeLog)
    return {
      addedCount: merged.addedCount,
      mergedCount: merged.mergedCount,
      totalCount: merged.opportunities.length,
    }
  })

  handle('portolan:radar:import-manual', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as Partial<ManualOpportunityInput> | undefined
    if (!p || typeof p.title !== 'string' || !p.title.trim() || typeof p.url !== 'string' || !p.url.trim()) {
      throw new Error('INVALID_PAYLOAD: title and url are required')
    }
    if (p.kind !== undefined && (typeof p.kind !== 'string' || !VALID_OPPORTUNITY_KINDS.has(p.kind as OpportunityKind))) {
      throw new Error(`INVALID_PAYLOAD: invalid OpportunityKind (${String(p.kind)})`)
    }
    const opp = buildManualOpportunity({
      title: p.title.trim(),
      organizer: typeof p.organizer === 'string' && p.organizer.trim() ? p.organizer.trim() : 'Manual Entry',
      kind: (typeof p.kind === 'string' ? p.kind : 'HACKATHON') as OpportunityKind,
      url: p.url.trim(),
      summary: typeof p.summary === 'string' ? p.summary.trim() : p.title.trim(),
      deadlineIso: typeof p.deadlineIso === 'string' && p.deadlineIso.trim() ? p.deadlineIso.trim() : undefined,
      deadlineTimezone: typeof p.deadlineTimezone === 'string' ? p.deadlineTimezone.trim() : undefined,
      locationText: typeof p.locationText === 'string' ? p.locationText.trim() : undefined,
      isRemote: typeof p.isRemote === 'boolean' ? p.isRemote : true,
      compensationOrPrize: typeof p.compensationOrPrize === 'string' ? p.compensationOrPrize.trim() : undefined,
      requiredSkills: Array.isArray(p.requiredSkills) ? p.requiredSkills.map(String) : [],
      tags: Array.isArray(p.tags) ? p.tags.map(String) : [],
    })
    const store = radarStorage()
    const merged = deduplicateAndMergeOpportunities(store.listOpportunities(), [opp])
    store.saveOpportunitiesWithChangeLog(merged.opportunities, merged.changeLog)
    return opp
  })

  handle('portolan:radar:export-envelope', async (event) => {
    assertSender(event)
    const opps = radarStorage().listOpportunities()
    return exportRadarFeedEnvelope(opps)
  })

  // ── Sources & Sync ────────────────────────────────────────────────────────
  handle('portolan:radar:list-sources', async (event) => {
    assertSender(event)
    return radarStorage().listSources()
  })

  handle('portolan:radar:save-source', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as
      | {
          id?: unknown
          name?: unknown
          kind?: unknown
          url?: unknown
          enabled?: unknown
          rateLimitMs?: unknown
          defaultOpportunityKind?: unknown
        }
      | undefined
    if (!p || typeof p.name !== 'string' || !p.name.trim() || typeof p.url !== 'string' || !p.url.trim()) {
      throw new Error('INVALID_PAYLOAD: name and url are required')
    }
    if (p.kind !== undefined && (typeof p.kind !== 'string' || !VALID_SOURCE_KINDS.has(p.kind as RadarSourceKind))) {
      throw new Error(`INVALID_PAYLOAD: invalid RadarSourceKind (${String(p.kind)})`)
    }
    if (
      p.defaultOpportunityKind !== undefined &&
      (typeof p.defaultOpportunityKind !== 'string' ||
        !VALID_OPPORTUNITY_KINDS.has(p.defaultOpportunityKind as OpportunityKind))
    ) {
      throw new Error(`INVALID_PAYLOAD: invalid OpportunityKind (${String(p.defaultOpportunityKind)})`)
    }
    // Validate public URL upfront to prevent SSRF configuration
    await validatePublicUrl(p.url.trim(), deps.dnsLookup)
    const now = new Date().toISOString()
    const id = typeof p.id === 'string' && p.id.trim() ? p.id.trim() : `src_${randomUUID().slice(0, 8)}`
    const store = radarStorage()
    const existing = store.getSource(id)
    const config: RadarSourceConfig = {
      id,
      name: p.name.trim(),
      kind: (typeof p.kind === 'string' ? p.kind : 'RSS_ATOM_FEED') as RadarSourceKind,
      url: p.url.trim(),
      enabled: typeof p.enabled === 'boolean' ? p.enabled : true,
      rateLimitMs: typeof p.rateLimitMs === 'number' && p.rateLimitMs >= 1000 ? p.rateLimitMs : 60_000,
      defaultOpportunityKind:
        typeof p.defaultOpportunityKind === 'string'
          ? (p.defaultOpportunityKind as OpportunityKind)
          : undefined,
      createdAt: existing?.config.createdAt ?? now,
      updatedAt: now,
    }
    return store.saveSource(config)
  })

  handle('portolan:radar:toggle-source', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { sourceId?: unknown; enabled?: unknown } | undefined
    if (!p || typeof p.sourceId !== 'string' || typeof p.enabled !== 'boolean') {
      throw new Error('INVALID_PAYLOAD: sourceId and enabled are required')
    }
    const updated = radarStorage().setSourceEnabled(p.sourceId, p.enabled)
    if (!updated) throw new Error(`SOURCE_NOT_FOUND: ${p.sourceId}`)
    return updated
  })

  handle('portolan:radar:sync-sources', async (event, payload: unknown) => {
    assertSender(event)
    const p = (payload && typeof payload === 'object' ? payload : {}) as { sourceId?: unknown }
    if (activeSyncController) {
      activeSyncController.abort(new Error('SUPERSEDED'))
    }
    const controller = new AbortController()
    activeSyncController = controller

    const manager = new RadarIngestionManager({ storage: radarStorage() })
    try {
      if (typeof p.sourceId === 'string' && p.sourceId) {
        return [await manager.syncSource(p.sourceId, { signal: controller.signal })]
      }
      return await manager.syncAllEnabledSources({ signal: controller.signal })
    } finally {
      if (activeSyncController === controller) {
        activeSyncController = null
      }
    }
  })

  handle('portolan:radar:cancel-sync', async (event) => {
    assertSender(event)
    if (activeSyncController) {
      activeSyncController.abort(new Error('USER_CANCELLED'))
      activeSyncController = null
      return true
    }
    return false
  })

  // ── Application Lifecycle & .ics Export ───────────────────────────────────
  handle('portolan:radar:update-application', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as
      | {
          opportunityId?: unknown
          status?: unknown
          confirmedByUser?: unknown
          notes?: unknown
          nextActionDateIso?: unknown
          checklist?: unknown
        }
      | undefined
    if (!p || typeof p.opportunityId !== 'string' || !p.opportunityId) {
      throw new Error('INVALID_PAYLOAD: opportunityId is required')
    }
    const store = radarStorage()
    const opp = store.getOpportunity(p.opportunityId)
    if (!opp) throw new Error(`OPPORTUNITY_NOT_FOUND: ${p.opportunityId}`)

    const now = new Date().toISOString()
    const existing = store.getApplication(p.opportunityId)
    if (p.status !== undefined && (typeof p.status !== 'string' || !VALID_APPLICATION_STATUSES.has(p.status as ApplicationStatus))) {
      throw new Error(`INVALID_PAYLOAD: invalid ApplicationStatus (${String(p.status)})`)
    }
    const nextStatus = (typeof p.status === 'string' ? p.status : existing?.status ?? 'SAVED') as ApplicationStatus
    const confirmedByUser = p.confirmedByUser === true

    if (nextStatus === 'APPLIED' && !confirmedByUser && !existing?.confirmedByUser) {
      throw new Error('USER_CONFIRMATION_REQUIRED: Marking APPLIED requires explicit user confirmation')
    }

    const history = [...(existing?.statusHistory ?? [])]
    if (!existing || existing.status !== nextStatus) {
      history.push({
        from: existing?.status ?? null,
        to: nextStatus,
        changedAt: now,
        confirmedByUser,
      })
    }

    const record: ApplicationRecord = {
      opportunityId: p.opportunityId,
      status: nextStatus,
      statusHistory: history,
      checklist: Array.isArray(p.checklist) ? (p.checklist as any) : existing?.checklist ?? [],
      confirmedByUser: confirmedByUser || existing?.confirmedByUser || false,
      confirmedSubmittedAt:
        nextStatus === 'APPLIED' && confirmedByUser
          ? existing?.confirmedSubmittedAt ?? now
          : existing?.confirmedSubmittedAt,
      nextActionDateIso:
        typeof p.nextActionDateIso === 'string'
          ? p.nextActionDateIso
          : existing?.nextActionDateIso,
      notes: typeof p.notes === 'string' ? p.notes : existing?.notes ?? '',
      updatedAt: now,
    }
    return store.saveApplication(record)
  })

  handle('portolan:radar:export-ics', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { opportunityId?: unknown } | undefined
    if (!p || typeof p.opportunityId !== 'string' || !p.opportunityId) {
      throw new Error('INVALID_PAYLOAD: opportunityId is required')
    }
    const store = radarStorage()
    const opp = store.getOpportunity(p.opportunityId)
    if (!opp) throw new Error(`OPPORTUNITY_NOT_FOUND: ${p.opportunityId}`)
    const app = store.getApplication(p.opportunityId) ?? undefined
    return generateIcsCalendarEvent(opp, app)
  })

  // ── Hackathon Command Center ──────────────────────────────────────────────
  handle('portolan:radar:save-hackathon-workspace', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as HackathonWorkspaceState | undefined
    if (!p || typeof p.opportunityId !== 'string' || !p.opportunityId) {
      throw new Error('INVALID_PAYLOAD: opportunityId is required')
    }
    const updated: HackathonWorkspaceState = {
      ...p,
      updatedAt: new Date().toISOString(),
    }
    return radarStorage().saveHackathonWorkspace(updated)
  })

  handle('portolan:radar:export-hackathon-brief', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { opportunityId?: unknown } | undefined
    if (!p || typeof p.opportunityId !== 'string' || !p.opportunityId) {
      throw new Error('INVALID_PAYLOAD: opportunityId is required')
    }
    const store = radarStorage()
    const opp = store.getOpportunity(p.opportunityId)
    if (!opp) throw new Error(`OPPORTUNITY_NOT_FOUND: ${p.opportunityId}`)
    const ws = store.getHackathonWorkspace(p.opportunityId) ?? createDefaultHackathonWorkspace(opp)
    let linkedTitle: string | undefined
    if (ws.linkedProjectId) {
      try {
        linkedTitle = getProjectStorage().getProject(ws.linkedProjectId)?.title
      } catch {}
    }
    return buildHackathonBriefMarkdown(opp, ws, linkedTitle)
  })

  // ── Reverse Roadmapping & Career Foundations ──────────────────────────────
  handle('portolan:radar:build-roadmap', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as
      | {
          opportunityId?: unknown
          targetTitle?: unknown
          targetKind?: unknown
          targetDateIso?: unknown
          requiredSkills?: unknown
        }
      | undefined
    const store = radarStorage()
    const opp =
      typeof p?.opportunityId === 'string' && p.opportunityId
        ? store.getOpportunity(p.opportunityId) ?? undefined
        : undefined
    const targetTitle =
      typeof p?.targetTitle === 'string' && p.targetTitle.trim()
        ? p.targetTitle.trim()
        : opp?.sourceFacts.title ?? 'Target Engineering Role'
    if (
      p?.targetKind !== undefined &&
      (typeof p.targetKind !== 'string' || !VALID_OPPORTUNITY_KINDS.has(p.targetKind as OpportunityKind))
    ) {
      throw new Error(`INVALID_PAYLOAD: invalid OpportunityKind (${String(p.targetKind)})`)
    }
    const targetKind = (
      typeof p?.targetKind === 'string' ? p.targetKind : opp?.sourceFacts.kind ?? 'INTERNSHIP'
    ) as OpportunityKind
    const requiredSkills = Array.isArray(p?.requiredSkills)
      ? p.requiredSkills.map(String)
      : opp?.sourceFacts.eligibility.requiredSkills ?? []

    const profile = await buildLearnerProfile()
    const roadmap = buildReverseRoadmap({
      opportunity: opp,
      targetTitle,
      targetKind,
      targetDateIso: typeof p?.targetDateIso === 'string' ? p.targetDateIso : undefined,
      requiredSkills,
      profile,
    })
    return store.saveRoadmap(roadmap)
  })

  handle('portolan:radar:save-roadmap', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as ReverseRoadmap | undefined
    if (!p || typeof p.id !== 'string' || !Array.isArray(p.milestones)) {
      throw new Error('INVALID_PAYLOAD: valid roadmap is required')
    }
    const totalEstimatedHours = p.milestones.reduce(
      (acc, m) => acc + (m.userAdjustedHours ?? m.estimatedHours),
      0
    )
    return radarStorage().saveRoadmap({
      ...p,
      totalEstimatedHours,
      updatedAt: new Date().toISOString(),
    })
  })

  handle('portolan:radar:list-roadmaps', async (event) => {
    assertSender(event)
    return radarStorage().listRoadmaps()
  })

  handle('portolan:radar:career-foundations', async (event) => {
    assertSender(event)
    const profile = await buildLearnerProfile()
    const applications = radarStorage().listApplications()
    return buildCareerFoundationsSeed({ profile, applications })
  })
}
