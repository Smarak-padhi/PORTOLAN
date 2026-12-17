/**
 * Portolan Career Domain — Adaptive Career Roadmap Engine
 *
 * Adapts to academic year, discipline, demonstrated skills, goal kind,
 * weekly available hours, existing portfolio projects, and weak areas.
 * Supports pause/resume and goal transitions, linking milestones across
 * COURSES, DSA, PROJECTS, RADAR, and CAREER.
 */

import type { LearningEvidenceLevel } from '../companion/types.js'
import { getRoleById, ROLE_CATALOGUE } from './roleCatalogue.js'
import type {
  AcademicYearStage,
  CareerGoal,
  CareerMilestone,
  CareerProfile,
  CareerRoadmap,
  RoleProfile,
} from './types.js'

const INDEPENDENT_LEVELS: ReadonlySet<LearningEvidenceLevel> = new Set([
  'INDEPENDENTLY_DEMONSTRATED',
  'EXPLAINED',
  'RETAINED',
  'APPLIED_UNFAMILIAR',
])

export interface BuildCareerRoadmapInput {
  readonly profile: CareerProfile
  readonly goal: CareerGoal
  readonly role?: RoleProfile
  readonly nowIso?: string
}

function isEarlyStage(year: AcademicYearStage): boolean {
  return year === 'YEAR_1' || year === 'YEAR_2'
}

export function buildCareerRoadmap(input: BuildCareerRoadmapInput): CareerRoadmap {
  const nowIso = input.nowIso ?? new Date().toISOString()
  const resolvedRole = input.role ?? getRoleById(input.goal.targetRoleId)
  const role = resolvedRole ?? ROLE_CATALOGUE[0]!

  const rawGoalHours =
    Number.isFinite(input.goal.weeklyHours) && input.goal.weeklyHours > 0
      ? input.goal.weeklyHours
      : undefined
  const rawProfileHours =
    Number.isFinite(input.profile.weeklyAvailableHours) && input.profile.weeklyAvailableHours > 0
      ? input.profile.weeklyAvailableHours
      : undefined
  const effectiveWeeklyHours = Math.max(1, Math.round(rawGoalHours ?? rawProfileHours ?? 6))

  const milestones: CareerMilestone[] = []
  const adaptationNotes: string[] = []

  if (!resolvedRole) {
    adaptationNotes.push(
      `Target role "${input.goal.targetRoleId}" was not found in the catalogue; defaulted to ${role.title}.`,
    )
  }

  const skillMap = new Map(
    input.profile.skills.map((s) => [s.skillId.toLowerCase(), s]),
  )

  const earlyStage = isEarlyStage(input.profile.academicYear)
  adaptationNotes.push(
    earlyStage
      ? `Calibrated for ${input.profile.academicYear}: emphasizing core concepts and first verified project before heavy interview drilling.`
      : `Calibrated for ${input.profile.academicYear} (${input.profile.discipline}): balancing portfolio proof, technical assessment readiness, and targeted applications.`,
  )
  adaptationNotes.push(`Paced at ${effectiveWeeklyHours} hours/week.`)

  // 1. Weak-area remediation milestones (always HIGH priority, case-insensitively deduplicated)
  const seenWeakAreas = new Set<string>()
  let weakIdx = 0
  for (const weakArea of input.profile.weakAreas) {
    const trimmed = weakArea.trim()
    if (!trimmed) continue
    const weakKey = trimmed.toLowerCase()
    if (seenWeakAreas.has(weakKey)) continue
    seenWeakAreas.add(weakKey)
    weakIdx += 1

    const linkedModule =
      weakKey.includes('dsa') || weakKey.includes('algorithm') || weakKey.includes('complexity')
        ? 'DSA'
        : weakKey.includes('project') || weakKey.includes('architecture')
          ? 'PROJECTS'
          : 'COURSES'

    milestones.push({
      id: `ms-weak-${weakIdx}`,
      title: `Remediate weak area: ${trimmed}`,
      description: `Close foundational gaps in "${trimmed}" through unassisted recall and worked verification.`,
      linkedModule,
      estimatedHours: earlyStage ? 8 : 6,
      priority: 'HIGH',
      status: input.goal.status === 'PAUSED' ? 'PAUSED' : 'PENDING',
      rationale: 'Identified in your profile weak areas; resolving this early prevents downstream blockers.',
      prerequisites: [],
    })
  }

  // 2. Role core skill requirements not yet independently demonstrated
  for (const req of role.skillRequirements) {
    const existing = skillMap.get(req.skillId.toLowerCase())
    const alreadyIndependent =
      existing !== undefined && INDEPENDENT_LEVELS.has(existing.evidenceLevel)

    if (alreadyIndependent) {
      adaptationNotes.push(
        `Skipped redundant drill for "${req.skillName}" (already ${existing.evidenceLevel}).`,
      )
      continue
    }

    const linkedModule =
      req.skillId.includes('dsa')
        ? 'DSA'
        : req.category === 'COMMUNICATION'
          ? 'CAREER'
          : 'COURSES'

    milestones.push({
      id: `ms-skill-${req.skillId}`,
      title: `Build ${req.skillName} to ${req.targetEvidenceLevel.toLowerCase().replace(/_/g, ' ')}`,
      description: req.description,
      linkedModule,
      targetRef: req.skillId,
      estimatedHours: req.importance === 'CORE' ? 12 : 8,
      priority: req.importance === 'CORE' ? 'HIGH' : 'MEDIUM',
      status: input.goal.status === 'PAUSED' ? 'PAUSED' : 'PENDING',
      rationale: `Core requirement for ${role.title} (${req.importance}).`,
      prerequisites: [],
    })
  }

  // 3. DSA readiness milestone for software/data/backend/research roles
  const needsDsa = [
    'SOFTWARE',
    'BACKEND',
    'FULL_STACK',
    'AI_ML',
    'DATA_ENGINEERING',
    'RESEARCH',
  ].includes(role.domain)
  if (needsDsa && !milestones.some((m) => m.linkedModule === 'DSA')) {
    milestones.push({
      id: 'ms-dsa-practice',
      title: `Unassisted DSA problem-solving for ${role.title}`,
      description:
        'Complete unassisted pattern practice (arrays, trees, graphs, dynamic programming) and explain time/space tradeoffs.',
      linkedModule: 'DSA',
      estimatedHours: earlyStage ? 10 : 14,
      priority: input.goal.goalKind === 'INTERNSHIP' || input.goal.goalKind === 'GRADUATE_ROLE' ? 'HIGH' : 'MEDIUM',
      status: input.goal.status === 'PAUSED' ? 'PAUSED' : 'PENDING',
      rationale: 'Technical screens for this role commonly evaluate unassisted algorithmic reasoning.',
      prerequisites: [],
    })
  }

  // 4. Verified Project milestone (CODE_GEN_ASSISTED never counts as independent proof)
  const verifiedProjects = input.profile.portfolioProjects.filter(
    (p) => p.verifiedMilestonesCompleted > 0 && p.provenance !== 'CODE_GEN_ASSISTED',
  )
  if (verifiedProjects.length === 0) {
    milestones.push({
      id: 'ms-project-build',
      title: `Complete & verify a ${role.title} portfolio project`,
      description:
        role.exampleProjects[0] ??
        `Scope, design (with ADR), build, and defend an end-to-end ${role.title} project.`,
      linkedModule: 'PROJECTS',
      estimatedHours: earlyStage ? 18 : 22,
      priority: 'HIGH',
      status: input.goal.status === 'PAUSED' ? 'PAUSED' : 'PENDING',
      rationale: 'No verified portfolio projects found yet; real artifact proof anchors resume claims and interviews.',
      prerequisites: [],
    })
  } else {
    milestones.push({
      id: 'ms-project-defense',
      title: 'Defend existing project architecture & export verified claims',
      description: `Run a Project Defense on "${verifiedProjects[0]!.title}" and promote verified milestones into your Resume Vault.`,
      linkedModule: 'PROJECTS',
      targetRef: verifiedProjects[0]!.projectId,
      estimatedHours: 4,
      priority: 'MEDIUM',
      status: input.goal.status === 'PAUSED' ? 'PAUSED' : 'PENDING',
      rationale: `You already have ${verifiedProjects.length} verified project(s); convert them into defensible interview stories.`,
      prerequisites: [],
    })
  }

  // 5. Opportunity & Resume / Interview readiness milestones
  if (!earlyStage || input.goal.goalKind === 'INTERNSHIP' || input.goal.goalKind === 'GRADUATE_ROLE') {
    milestones.push({
      id: 'ms-radar-shortlist',
      title: 'Shortlist grounded opportunities in Radar',
      description: `Filter verified ${role.title} internships/roles in Opportunity Radar and verify eligibility & deadlines.`,
      linkedModule: 'RADAR',
      estimatedHours: 3,
      priority: 'MEDIUM',
      status: input.goal.status === 'PAUSED' ? 'PAUSED' : 'PENDING',
      rationale: 'Links preparation directly to real listings with explicit eligibility checks.',
      prerequisites: [],
    })
  }

  milestones.push({
    id: 'ms-career-vault-interview',
    title: 'Assemble truthful Resume Vault & run mock interview',
    description: `Curate verified claims for ${role.title} and complete one unassisted interview practice session.`,
    linkedModule: 'CAREER',
    estimatedHours: 6,
    priority: input.goal.goalKind === 'EXPLORATION' ? 'LOW' : 'HIGH',
    status: input.goal.status === 'PAUSED' ? 'PAUSED' : 'PENDING',
    rationale: 'Validates that you can explain your own work under realistic interview constraints.',
    prerequisites: [],
  })

  const totalHours = milestones.reduce((acc, m) => acc + m.estimatedHours, 0)
  const estimatedTotalWeeks = Math.max(1, Math.ceil(totalHours / effectiveWeeklyHours))

  return {
    id: `roadmap-${input.goal.id}`,
    goalId: input.goal.id,
    roleId: role.id,
    roleTitle: role.title,
    status: input.goal.status === 'PAUSED' ? 'PAUSED' : input.goal.status === 'COMPLETED' ? 'COMPLETED' : 'ACTIVE',
    weeklyHours: effectiveWeeklyHours,
    estimatedTotalWeeks,
    adaptationNotes,
    milestones,
    generatedAt: nowIso,
    updatedAt: nowIso,
  }
}

export function pauseCareerRoadmap(roadmap: CareerRoadmap, nowIso = new Date().toISOString()): CareerRoadmap {
  if (roadmap.status === 'COMPLETED') return roadmap
  return {
    ...roadmap,
    status: 'PAUSED',
    milestones: roadmap.milestones.map((m) =>
      m.status === 'COMPLETED' ? m : { ...m, status: 'PAUSED' },
    ),
    updatedAt: nowIso,
  }
}

export function resumeCareerRoadmap(roadmap: CareerRoadmap, nowIso = new Date().toISOString()): CareerRoadmap {
  if (roadmap.status === 'COMPLETED') return roadmap
  return {
    ...roadmap,
    status: 'ACTIVE',
    milestones: roadmap.milestones.map((m) =>
      m.status === 'PAUSED' ? { ...m, status: 'PENDING' } : m,
    ),
    updatedAt: nowIso,
  }
}

export function changeRoadmapGoal(
  profile: CareerProfile,
  newGoal: CareerGoal,
  nowIso = new Date().toISOString(),
): CareerRoadmap {
  return buildCareerRoadmap({
    profile,
    goal: newGoal,
    nowIso,
  })
}
