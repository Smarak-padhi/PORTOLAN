/**
 * Portolan Project Studio — Execution, Milestone Planning & Project Rescue
 *
 * Pure domain logic for turning dossiers/ADRs into execution plans,
 * enforcing manual + evidence-linked milestone completion,
 * and diagnosing stalled projects (Project Rescue).
 */

import type {
  ArchitectureDecisionRecord,
  LearningPrerequisite,
  ProjectDossier,
  ProjectMilestone,
  ProjectProvenance,
  StudioProjectRecord,
  ProjectRequirement,
  ProjectRescueDiagnosis,
  ProjectRetrospective,
  ProjectRisk,
  ProjectVariationKind,
} from './types.js'

export function createProjectPlanFromDossier(params: {
  id: string
  dossier: ProjectDossier
  variation: ProjectVariationKind
  provenance?: ProjectProvenance
  adrs?: readonly ArchitectureDecisionRecord[]
  nowIso?: string
}): StudioProjectRecord {
  const now = params.nowIso ?? new Date().toISOString()
  const chosenVariation = params.dossier.variations[params.variation]

  const requirements: ProjectRequirement[] = [
    ...params.dossier.evaluationCriteria.map((crit, idx) => ({
      id: `req-${idx + 1}`,
      title: crit,
      kind: 'FUNCTIONAL' as const,
      priority: 'MUST' as const,
      acceptanceCriteria: [crit],
      verified: false,
    })),
    {
      id: `req-nfr-constraints`,
      title: `Operate within hardware/cost bounds: ${params.dossier.hardwareCostConstraints}`,
      kind: 'NON_FUNCTIONAL',
      priority: 'MUST',
      acceptanceCriteria: ['Verified in local test environment'],
      verified: false,
    },
  ]

  const m1Id = `${params.id}-m1`
  const m2Id = `${params.id}-m2`
  const m3Id = `${params.id}-m3`
  const m4Id = `${params.id}-m4`

  const milestones: ProjectMilestone[] = [
    {
      id: m1Id,
      title: '1. Architecture & Prerequisite Verification',
      description: `Lock initial ADR and verify prerequisites (${params.dossier.prerequisites.join(', ') || 'core concepts'}).`,
      status: params.adrs && params.adrs.length > 0 ? 'DONE' : 'IN_PROGRESS',
      dependsOn: [],
      acceptanceCriteria: ['Problem statement and constraints documented', 'Primary ADR recorded'],
      ...(params.adrs?.[0]?.id ? { evidenceRef: params.adrs[0].id } : {}),
      ...(params.adrs && params.adrs.length > 0 ? { completedManuallyAt: now } : {}),
    },
    {
      id: m2Id,
      title: `2. Core Engine (${chosenVariation.kind} Scope)`,
      description: chosenVariation.summary,
      status: 'TODO',
      dependsOn: [m1Id],
      acceptanceCriteria: chosenVariation.scopeAdjustments.length > 0
        ? [...chosenVariation.scopeAdjustments]
        : ['Core domain logic implemented without external bloat'],
    },
    {
      id: m3Id,
      title: '3. Verification & Edge-Case Test Suite',
      description: `Verify against evaluation criteria (${chosenVariation.deliverable}).`,
      status: 'TODO',
      dependsOn: [m2Id],
      acceptanceCriteria: [...params.dossier.evaluationCriteria.slice(0, 2)],
    },
    {
      id: m4Id,
      title: '4. Defense & Retrospective',
      description: 'Complete grounded project defense and record engineering retrospective.',
      status: 'TODO',
      dependsOn: [m3Id],
      acceptanceCriteria: ['At least one defense session completed', 'Retrospective recorded'],
    },
  ]

  const learningPrerequisites: LearningPrerequisite[] = [
    ...params.dossier.prerequisites.map((pre, idx) => ({
      id: `pre-${idx + 1}`,
      conceptTitle: pre,
      skillId: pre,
      status: 'PENDING' as const,
    })),
    ...params.dossier.dsaTransferLinks.map((link, idx) => ({
      id: `dsa-pre-${idx + 1}`,
      conceptTitle: `${link.concept} (${link.problemId})`,
      dsaProblemId: link.problemId,
      status: 'PENDING' as const,
    })),
  ]

  const risks: ProjectRisk[] = params.dossier.risks.map((r, idx) => ({
    id: `risk-${idx + 1}`,
    description: r,
    likelihood: 'MEDIUM',
    impact: 'MEDIUM',
    mitigation: 'Address during milestone review and add targeted tests.',
    status: 'OPEN',
  }))

  return {
    id: params.id,
    title: params.dossier.title,
    discipline: params.dossier.discipline,
    difficulty: params.dossier.difficulty,
    status: 'ACTIVE',
    variation: params.variation,
    dossierId: params.dossier.id,
    provenance: params.provenance ?? 'INDEPENDENT',
    problemSummary: params.dossier.problem,
    requirements,
    milestones,
    learningPrerequisites,
    risks,
    techDebt: [],
    testingStrategy: `Verify edge cases and evaluation criteria: ${params.dossier.evaluationCriteria.join('; ')}`,
    createdAt: now,
    updatedAt: now,
    lastActivityAt: now,
  }
}

export function completeMilestone(
  project: StudioProjectRecord,
  milestoneId: string,
  options: {
    evidenceRef: string
    manualVerificationConfirmed: boolean
    aiAssistedOnly?: boolean
    nowIso?: string
  }
): StudioProjectRecord {
  if (options.aiAssistedOnly || !options.manualVerificationConfirmed) {
    throw new Error(
      'EVIDENCE_HONESTY_VIOLATION: Milestones cannot be marked complete solely from AI-generated code; manual verification and evidence are required.'
    )
  }
  if (!options.evidenceRef.trim()) {
    throw new Error('EVIDENCE_REQUIRED: Provide a concrete evidenceRef (commit, test output, or file note).')
  }

  const target = project.milestones.find((m) => m.id === milestoneId)
  if (!target) {
    throw new Error(`MILESTONE_NOT_FOUND: ${milestoneId}`)
  }

  const incompleteDep = target.dependsOn.find((depId) => {
    const dep = project.milestones.find((m) => m.id === depId)
    return dep && dep.status !== 'DONE'
  })
  if (incompleteDep) {
    throw new Error(`DEPENDENCY_INCOMPLETE: Milestone depends on "${incompleteDep}" which is not DONE.`)
  }

  const now = options.nowIso ?? new Date().toISOString()
  const updatedMilestones = project.milestones.map((m) =>
    m.id === milestoneId
      ? {
          ...m,
          status: 'DONE' as const,
          evidenceRef: options.evidenceRef.trim(),
          completedManuallyAt: now,
          aiAssistedOnly: false,
        }
      : m
  )

  const allDone = updatedMilestones.every((m) => m.status === 'DONE')
  return {
    ...project,
    milestones: updatedMilestones,
    status: allDone ? 'COMPLETED' : project.status === 'STALLED' ? 'ACTIVE' : project.status,
    updatedAt: now,
    lastActivityAt: now,
  }
}

export function recordProjectRetrospective(
  project: StudioProjectRecord,
  retro: Omit<ProjectRetrospective, 'recordedAt'>,
  nowIso?: string
): StudioProjectRecord {
  const now = nowIso ?? new Date().toISOString()
  return {
    ...project,
    retrospective: {
      ...retro,
      recordedAt: now,
    },
    updatedAt: now,
    lastActivityAt: now,
  }
}

export function diagnoseStalledProjects(
  projects: readonly StudioProjectRecord[],
  nowIso: string = new Date().toISOString(),
  staleDaysThreshold = 5
): ProjectRescueDiagnosis[] {
  const nowMs = Date.parse(nowIso)
  const diagnoses: ProjectRescueDiagnosis[] = []

  for (const project of projects) {
    if (project.status === 'COMPLETED' || project.status === 'ARCHIVED') {
      continue
    }

    const lastMs = Date.parse(project.lastActivityAt || project.updatedAt)
    const daysInactive = Number.isFinite(lastMs)
      ? Math.max(0, Math.floor((nowMs - lastMs) / (1000 * 60 * 60 * 24)))
      : 0

    const blockedMilestone = project.milestones.find((m) => m.status === 'BLOCKED')
    const pendingPrereq = project.learningPrerequisites.find((p) => p.status === 'PENDING')
    const nextTodo = project.milestones.find(
      (m) =>
        m.status !== 'DONE' &&
        m.dependsOn.every((depId) => project.milestones.find((d) => d.id === depId)?.status === 'DONE')
    )

    if (project.status !== 'STALLED' && daysInactive < staleDaysThreshold && !blockedMilestone) {
      continue
    }

    let stalledReason = `No recorded activity for ${daysInactive} day${daysInactive === 1 ? '' : 's'}.`
    let nextManageableAction = nextTodo
      ? `Spend 20 minutes on "${nextTodo.title}": ${nextTodo.acceptanceCriteria[0] ?? nextTodo.description}`
      : 'Review project milestones and log one concrete next step.'

    if (blockedMilestone) {
      stalledReason = `Milestone "${blockedMilestone.title}" is marked BLOCKED.`
      nextManageableAction = pendingPrereq
        ? `Unblock by reviewing prerequisite "${pendingPrereq.conceptTitle}" first.`
        : `Break "${blockedMilestone.title}" into a 15-minute spike or record the blocker in Tech Debt.`
    } else if (pendingPrereq) {
      nextManageableAction = `Bridge theory first: study/solve "${pendingPrereq.conceptTitle}" before resuming "${nextTodo?.title ?? project.title}".`
    }

    diagnoses.push({
      projectId: project.id,
      projectTitle: project.title,
      daysInactive,
      stalledReason,
      nextManageableAction,
      ...(blockedMilestone?.id ? { blockedMilestoneId: blockedMilestone.id } : {}),
      ...(pendingPrereq?.conceptTitle ? { missingPrerequisite: pendingPrereq.conceptTitle } : {}),
    })
  }

  return diagnoses.sort((a, b) => b.daysInactive - a.daysInactive)
}
