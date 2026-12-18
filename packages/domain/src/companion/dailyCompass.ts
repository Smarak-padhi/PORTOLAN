/**
 * Deterministic Daily Compass Planner
 *
 * Aggregates due FSRS flashcards, learning evidence gaps, unfinished sessions,
 * upcoming deadlines, and user-defined priorities into calm, explainable recommendations.
 * Zero AI dependency, zero punitive streaks, zero fabricated modules.
 */

import type { SkillEvidenceSummary } from './types.js'

export type CompassDisposition =
  | 'PENDING'
  | 'ACCEPTED'
  | 'COMPLETED'
  | 'DISMISSED'
  | 'POSTPONED'
  | 'PRIORITIZED'

export type DailyCompassItemKind =
  | 'FLASHCARD_REVISION'
  | 'DSA_REVISION'
  | 'WEAK_CONCEPT'
  | 'UNFINISHED_SESSION'
  | 'DEADLINE'
  | 'USER_PRIORITY'
  | 'PROJECT_PREREQUISITE'
  | 'PROJECT_RESCUE'
  | 'RADAR_DEADLINE'
  | 'RADAR_PREP'
  | 'CAREER_MILESTONE'
  | 'RESCUE_MODE'

export interface DailyCompassRecommendation {
  readonly id: string
  readonly kind: DailyCompassItemKind
  readonly title: string
  readonly rationale: string
  readonly targetSurface: 'ADA_FOLIO' | 'SESSIONS' | 'COURSES' | 'COMPASS' | 'DSA' | 'PROJECTS' | 'RADAR' | 'CAREER'
  readonly priorityScore: number
  readonly disposition: CompassDisposition
  readonly estimatedMinutes: number
  readonly fitsInBudget?: boolean
}

export interface DailyCommitment {
  readonly id: string
  readonly title: string
  readonly startIso: string
  readonly endIso: string
}

export interface DailyCompassTimeConflict {
  readonly kind: 'OVERLAPPING_COMMITMENTS' | 'BUDGET_EXCEEDED'
  readonly message: string
  readonly involvedIds: readonly string[]
  readonly autoRescheduled: false
}

export interface DailyCompassInput {
  readonly dueFlashcardsCount: number
  readonly dueSubjects: readonly string[]
  readonly evidenceSummaries: readonly SkillEvidenceSummary[]
  readonly recentSessions: readonly { id: string; title: string; updatedAt: string }[]
  readonly upcomingAssignments: readonly { id: string; title: string; courseId?: string }[]
  readonly userPriorities: readonly string[]
  readonly dispositions: Record<string, CompassDisposition>
  readonly dueDsaReviews?: readonly { problemId: string; title: string; dueAt: string }[]
  readonly recurringDsaMistakes?: readonly { category: string; count: number }[]
  readonly projectPrerequisites?: readonly {
    readonly projectId: string
    readonly projectTitle: string
    readonly conceptTitle: string
  }[]
  readonly stalledProjects?: readonly {
    readonly projectId: string
    readonly projectTitle: string
    readonly daysInactive: number
    readonly nextAction: string
  }[]
  readonly radarDeadlines?: readonly {
    readonly opportunityId: string
    readonly title: string
    readonly kind: string
    readonly deadlineIso: string
    readonly daysRemaining: number
  }[]
  readonly radarPrepItems?: readonly {
    readonly opportunityId: string
    readonly title: string
    readonly nextStep: string
  }[]
  readonly availableMinutesToday?: number
  readonly commitments?: readonly DailyCommitment[]
  readonly activeCareerMilestones?: readonly {
    readonly milestoneId: string
    readonly roadmapId: string
    readonly roleTitle: string
    readonly title: string
    readonly rationale: string
    readonly priority: 'HIGH' | 'MEDIUM' | 'LOW'
  }[]
  readonly examRescue?: {
    readonly enabled: boolean
    readonly paused?: boolean
    readonly exams: readonly {
      readonly id: string
      readonly courseTitle: string
      readonly examDateIso: string
      readonly daysRemaining: number
      readonly dailyBudgetMinutes: number
      readonly prerequisites?: readonly string[]
      readonly masteryRatio: number
      readonly backlogCount: number
      readonly priorityWeight?: number
    }[]
  }
}

export interface DailyCompassRescueSummary {
  readonly active: boolean
  readonly paused: boolean
  readonly notice: string
  readonly reversibleFsrsNotice: string
  readonly allocatedMinutes: number
  readonly itemIds: readonly string[]
}

export interface DailyCompassSummary {
  readonly recommendations: readonly DailyCompassRecommendation[]
  readonly genuineProgress: {
    readonly independentOrHigherCount: number
    readonly retainedCount: number
    readonly totalTrackedSkills: number
  }
  readonly timeBudget: {
    readonly availableMinutesToday: number | null
    readonly allocatedMinutes: number
    readonly totalRecommendedMinutes: number
    readonly allocatedItemIds: readonly string[]
    readonly deferredItemIds: readonly string[]
    readonly withinBudget: boolean
  }
  readonly timeConflicts: readonly DailyCompassTimeConflict[]
  readonly rescuePlan?: DailyCompassRescueSummary
}

export function buildDailyCompass(input: DailyCompassInput): DailyCompassSummary {
  const items: DailyCompassRecommendation[] = []

  if (input.dueFlashcardsCount > 0) {
    const id = 'compass_due_flashcards'
    const subjects = input.dueSubjects.slice(0, 3).join(', ')
    items.push({
      id,
      kind: 'FLASHCARD_REVISION',
      title: `Review ${input.dueFlashcardsCount} due spaced-repetition card${input.dueFlashcardsCount === 1 ? '' : 's'}`,
      rationale: subjects
        ? `Scheduled by FSRS for optimal retention across ${subjects}.`
        : 'Scheduled by FSRS for optimal long-term recall.',
      targetSurface: 'ADA_FOLIO',
      priorityScore: 90,
      disposition: input.dispositions[id] ?? 'PENDING',
      estimatedMinutes: Math.min(30, Math.max(10, input.dueFlashcardsCount * 2)),
    })
  }

  const weakSkills = input.evidenceSummaries.filter(
    (s) =>
      s.crutchVelocityDetected ||
      s.effectiveLevel === 'EXPOSED' ||
      s.effectiveLevel === 'GUIDED_SOLVED'
  )
  for (const skill of weakSkills.slice(0, 2)) {
    const id = `compass_weak_${skill.skillId}`
    items.push({
      id,
      kind: 'WEAK_CONCEPT',
      title: `Strengthen ${skill.skillName} (${skill.effectiveLevel})`,
      rationale: skill.crutchVelocityDetected
        ? 'High assisted accuracy paired with a delayed unassisted miss — try an unassisted practice check.'
        : `Currently at ${skill.effectiveLevel} (${skill.unassistedPassCount} unassisted passes).`,
      targetSurface: 'SESSIONS',
      priorityScore: skill.crutchVelocityDetected ? 88 : 72,
      disposition: input.dispositions[id] ?? 'PENDING',
      estimatedMinutes: 25,
    })
  }

  if (input.dueDsaReviews && input.dueDsaReviews.length > 0) {
    const id = 'compass_due_dsa_reviews'
    const titles = input.dueDsaReviews
      .slice(0, 2)
      .map((r) => r.title)
      .join(', ')
    items.push({
      id,
      kind: 'DSA_REVISION',
      title: `Revise ${input.dueDsaReviews.length} due DSA problem${input.dueDsaReviews.length === 1 ? '' : 's'}`,
      rationale: `Scheduled by FSRS for spaced algorithm retention (${titles}).`,
      targetSurface: 'DSA',
      priorityScore: 86,
      disposition: input.dispositions[id] ?? 'PENDING',
      estimatedMinutes: Math.min(45, Math.max(20, input.dueDsaReviews.length * 15)),
    })
  }

  const topMistake = input.recurringDsaMistakes?.[0]
  if (topMistake) {
    const id = `compass_dsa_mistake_${topMistake.category.toLowerCase()}`
    items.push({
      id,
      kind: 'WEAK_CONCEPT',
      title: `Targeted DSA practice: ${topMistake.category.replace(/_/g, ' ')}`,
      rationale: `Observed ${topMistake.count} recurring occurrence${topMistake.count === 1 ? '' : 's'} in recent coding attempts.`,
      targetSurface: 'DSA',
      priorityScore: 84,
      disposition: input.dispositions[id] ?? 'PENDING',
      estimatedMinutes: 25,
    })
  }

  for (const sess of input.recentSessions.slice(0, 2)) {
    const id = `compass_session_${sess.id}`
    items.push({
      id,
      kind: 'UNFINISHED_SESSION',
      title: `Resume "${sess.title}"`,
      rationale: `Recent learning session updated on ${sess.updatedAt.slice(0, 10)}.`,
      targetSurface: 'SESSIONS',
      priorityScore: 65,
      disposition: input.dispositions[id] ?? 'PENDING',
      estimatedMinutes: 20,
    })
  }

  for (const asn of input.upcomingAssignments.slice(0, 2)) {
    const id = `compass_assignment_${asn.id}`
    items.push({
      id,
      kind: 'DEADLINE',
      title: `Continue assignment: ${asn.title}`,
      rationale: 'Active course assignment with milestone breakdown available.',
      targetSurface: 'COURSES',
      priorityScore: 78,
      disposition: input.dispositions[id] ?? 'PENDING',
      estimatedMinutes: 30,
    })
  }

  for (const prio of input.userPriorities.slice(0, 2)) {
    const id = `compass_priority_${prio.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`
    items.push({
      id,
      kind: 'USER_PRIORITY',
      title: `Focus goal: ${prio}`,
      rationale: 'Explicitly listed in your Engineering Passport priorities.',
      targetSurface: 'COMPASS',
      priorityScore: 80,
      disposition: input.dispositions[id] ?? 'PENDING',
      estimatedMinutes: 20,
    })
  }

  for (const prereq of (input.projectPrerequisites ?? []).slice(0, 2)) {
    const id = `compass_project_prereq_${prereq.projectId}_${prereq.conceptTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`
    items.push({
      id,
      kind: 'PROJECT_PREREQUISITE',
      title: `Project prerequisite: ${prereq.conceptTitle}`,
      rationale: `Unlocks progress on project "${prereq.projectTitle}".`,
      targetSurface: 'PROJECTS',
      priorityScore: 82,
      disposition: input.dispositions[id] ?? 'PENDING',
      estimatedMinutes: 25,
    })
  }

  for (const stalled of (input.stalledProjects ?? []).slice(0, 2)) {
    const id = `compass_project_rescue_${stalled.projectId}`
    items.push({
      id,
      kind: 'PROJECT_RESCUE',
      title: `Project Rescue: ${stalled.projectTitle}`,
      rationale: `${stalled.daysInactive}d inactive — ${stalled.nextAction}`,
      targetSurface: 'PROJECTS',
      priorityScore: 83,
      disposition: input.dispositions[id] ?? 'PENDING',
      estimatedMinutes: 30,
    })
  }

  for (const radar of (input.radarDeadlines ?? []).slice(0, 2)) {
    const id = `compass_radar_deadline_${radar.opportunityId}`
    items.push({
      id,
      kind: 'RADAR_DEADLINE',
      title: `Opportunity deadline: ${radar.title}`,
      rationale: `${radar.kind} closes in ${radar.daysRemaining}d (${radar.deadlineIso.slice(0, 10)}).`,
      targetSurface: 'RADAR',
      priorityScore: radar.daysRemaining <= 3 ? 89 : 79,
      disposition: input.dispositions[id] ?? 'PENDING',
      estimatedMinutes: 20,
    })
  }

  for (const prep of (input.radarPrepItems ?? []).slice(0, 2)) {
    const id = `compass_radar_prep_${prep.opportunityId}`
    items.push({
      id,
      kind: 'RADAR_PREP',
      title: `Radar prep: ${prep.title}`,
      rationale: prep.nextStep,
      targetSurface: 'RADAR',
      priorityScore: 76,
      disposition: input.dispositions[id] ?? 'PENDING',
      estimatedMinutes: 20,
    })
  }

  for (const milestone of (input.activeCareerMilestones ?? []).slice(0, 2)) {
    const id = `compass_career_milestone_${milestone.milestoneId}`
    items.push({
      id,
      kind: 'CAREER_MILESTONE',
      title: `Career milestone (${milestone.roleTitle}): ${milestone.title}`,
      rationale: milestone.rationale,
      targetSurface: 'CAREER',
      priorityScore: milestone.priority === 'HIGH' ? 81 : milestone.priority === 'MEDIUM' ? 75 : 68,
      disposition: input.dispositions[id] ?? 'PENDING',
      estimatedMinutes: 25,
    })
  }

  let rescuePlan: DailyCompassRescueSummary | undefined
  if (input.examRescue?.enabled && input.examRescue.exams.length > 0) {
    const paused = Boolean(input.examRescue.paused)
    const rescueIds: string[] = []
    let rescueMinutes = 0
    if (!paused) {
      const sortedExams = [...input.examRescue.exams].sort(
        (a, b) => a.daysRemaining - b.daysRemaining || (b.priorityWeight ?? 1) - (a.priorityWeight ?? 1)
      )
      for (const exam of sortedExams.slice(0, 3)) {
        const budget = Math.max(15, Math.min(180, Math.round(exam.dailyBudgetMinutes || 45)))
        if ((exam.prerequisites ?? []).length > 0 && exam.masteryRatio < 0.5) {
          const id = `compass_rescue_prereq_${exam.id}`
          rescueIds.push(id)
          rescueMinutes += Math.min(25, budget)
          items.push({
            id,
            kind: 'RESCUE_MODE',
            title: `Rescue (${exam.courseTitle}): Foundation prerequisite ${exam.prerequisites![0]}`,
            rationale: `${Math.max(0, exam.daysRemaining)}d to exam (${Math.round(exam.masteryRatio * 100)}% verified mastery). Clearing prerequisites first improves downstream recall.`,
            targetSurface: 'COURSES',
            priorityScore: 95,
            disposition: input.dispositions[id] ?? 'PENDING',
            estimatedMinutes: Math.min(25, budget),
          })
        }
        if (exam.backlogCount > 0) {
          const id = `compass_rescue_backlog_${exam.id}`
          const mins = Math.min(30, budget)
          rescueIds.push(id)
          rescueMinutes += mins
          items.push({
            id,
            kind: 'RESCUE_MODE',
            title: `Rescue (${exam.courseTitle}): Clear ${exam.backlogCount} revision backlog item(s)`,
            rationale: `Calm, bounded ${mins}m recovery block (${Math.max(0, exam.daysRemaining)}d remaining). FSRS intervals remain reversible.`,
            targetSurface: 'ADA_FOLIO',
            priorityScore: 93,
            disposition: input.dispositions[id] ?? 'PENDING',
            estimatedMinutes: mins,
          })
        } else {
          const id = `compass_rescue_practice_${exam.id}`
          const mins = Math.min(35, budget)
          rescueIds.push(id)
          rescueMinutes += mins
          items.push({
            id,
            kind: 'RESCUE_MODE',
            title: `Rescue (${exam.courseTitle}): High-value PYQ & derivation practice`,
            rationale: `${Math.max(0, exam.daysRemaining)}d to exam. Focus on high-yield units within a ${budget}m/day realistic budget.`,
            targetSurface: 'COURSES',
            priorityScore: 91,
            disposition: input.dispositions[id] ?? 'PENDING',
            estimatedMinutes: mins,
          })
        }
      }
    }
    rescuePlan = {
      active: true,
      paused,
      notice: paused
        ? 'Rescue Mode is paused; your FSRS intervals remain unchanged.'
        : 'Rescue Mode prioritizes prerequisites, revision backlog, and high-value practice within realistic time budgets.',
      reversibleFsrsNotice: 'All Rescue Mode FSRS scheduling adjustments are reversible and never penalize missed days.',
      allocatedMinutes: rescueMinutes,
      itemIds: rescueIds,
    }
  }

  const adjusted = items
    .filter((item) => item.disposition !== 'DISMISSED')
    .map((item) => ({
      ...item,
      priorityScore:
        item.disposition === 'PRIORITIZED'
          ? item.priorityScore + 100
          : item.disposition === 'ACCEPTED'
          ? item.priorityScore + 40
          : item.disposition === 'POSTPONED'
          ? item.priorityScore - 50
          : item.disposition === 'COMPLETED'
          ? item.priorityScore - 1000
          : item.priorityScore,
    }))
    .sort((a, b) => b.priorityScore - a.priorityScore)

  const timeConflicts: DailyCompassTimeConflict[] = []
  const commitments = input.commitments ?? []
  const sortedCommitments = [...commitments].sort((a, b) =>
    a.startIso.localeCompare(b.startIso)
  )
  let maxEndCommitment: DailyCommitment | null = null
  for (const current of sortedCommitments) {
    if (maxEndCommitment && current.startIso < maxEndCommitment.endIso) {
      timeConflicts.push({
        kind: 'OVERLAPPING_COMMITMENTS',
        message: `Commitments "${maxEndCommitment.title}" and "${current.title}" overlap; commitments are never auto-rescheduled.`,
        involvedIds: [maxEndCommitment.id, current.id],
        autoRescheduled: false,
      })
    }
    if (!maxEndCommitment || current.endIso > maxEndCommitment.endIso) {
      maxEndCommitment = current
    }
  }

  const availableMinutesToday =
    input.availableMinutesToday !== undefined && Number.isFinite(input.availableMinutesToday)
      ? Math.max(0, Math.floor(input.availableMinutesToday))
      : null

  const activeItems = adjusted.filter((item) => item.disposition !== 'COMPLETED')
  const totalRecommendedMinutes = activeItems.reduce(
    (sum, item) => sum + item.estimatedMinutes,
    0
  )

  let remainingMinutes = availableMinutesToday ?? Number.POSITIVE_INFINITY
  let allocatedMinutes = 0
  const allocatedItemIds: string[] = []
  const deferredItemIds: string[] = []

  const budgetedRecommendations: DailyCompassRecommendation[] = adjusted.map((item) => {
    if (item.disposition === 'COMPLETED') {
      return { ...item, fitsInBudget: true }
    }
    if (availableMinutesToday === null) {
      allocatedMinutes += item.estimatedMinutes
      allocatedItemIds.push(item.id)
      return { ...item, fitsInBudget: true }
    }
    if (item.estimatedMinutes <= remainingMinutes) {
      remainingMinutes -= item.estimatedMinutes
      allocatedMinutes += item.estimatedMinutes
      allocatedItemIds.push(item.id)
      return { ...item, fitsInBudget: true }
    }
    deferredItemIds.push(item.id)
    return { ...item, fitsInBudget: false }
  })

  const withinBudget =
    availableMinutesToday === null || totalRecommendedMinutes <= availableMinutesToday

  if (availableMinutesToday !== null && totalRecommendedMinutes > availableMinutesToday) {
    timeConflicts.push({
      kind: 'BUDGET_EXCEEDED',
      message: `Recommended items require ${totalRecommendedMinutes}m, exceeding today's ${availableMinutesToday}m budget; ${deferredItemIds.length} item(s) deferred.`,
      involvedIds: deferredItemIds,
      autoRescheduled: false,
    })
  }

  const independentLevels = new Set([
    'INDEPENDENTLY_DEMONSTRATED',
    'EXPLAINED',
    'RETAINED',
    'APPLIED_UNFAMILIAR',
  ])

  const independentOrHigherCount = input.evidenceSummaries.filter((s) =>
    independentLevels.has(s.verifiedLevel)
  ).length
  const retainedCount = input.evidenceSummaries.filter(
    (s) => s.verifiedLevel === 'RETAINED' || s.verifiedLevel === 'APPLIED_UNFAMILIAR'
  ).length

  return {
    recommendations: budgetedRecommendations,
    genuineProgress: {
      independentOrHigherCount,
      retainedCount,
      totalTrackedSkills: input.evidenceSummaries.length,
    },
    timeBudget: {
      availableMinutesToday,
      allocatedMinutes,
      totalRecommendedMinutes,
      allocatedItemIds,
      deferredItemIds,
      withinBudget,
    },
    timeConflicts,
    ...(rescuePlan ? { rescuePlan } : {}),
  }
}
