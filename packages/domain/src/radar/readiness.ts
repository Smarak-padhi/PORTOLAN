import { computeDeterministicHash } from './dedup.js'
import { matchOpportunity } from './matcher.js'
import type {
  ApplicationRecord,
  CareerArtifactEntry,
  CareerFoundationsSeed,
  HackathonWorkspaceState,
  LearnerOpportunityProfile,
  Opportunity,
  OpportunityKind,
  OpportunityMatchResult,
  PreparationSprintPlan,
  PrepSprintTask,
  ReadinessAssessment,
  ReadinessTargetSurface,
  ReverseRoadmap,
  ReverseRoadmapMilestone,
} from './types.js'

function inferSurfaceForSkill(skill: string, kind: OpportunityKind): ReadinessTargetSurface {
  const s = skill.toLowerCase()
  if (
    kind === 'TECHNICAL_COMPETITION' ||
    /\b(dsa|algorithm|graph|dp|dynamic programming|tree|binary search|sorting|leetcode|codeforces)\b/.test(s)
  ) {
    return 'DSA'
  }
  if (/\b(react|node|python|rust|docker|sql|api|system design|web|ml|pytorch|embedded|git)\b/.test(s)) {
    return 'PROJECTS'
  }
  return 'COURSES'
}

export function assessOpportunityReadiness(
  opportunity: Opportunity,
  profile: LearnerOpportunityProfile,
  existingMatch?: OpportunityMatchResult,
  nowIso = new Date().toISOString()
): ReadinessAssessment {
  const match = existingMatch ?? matchOpportunity(opportunity, profile, nowIso)
  const coveredSkills = match.supportingEvidence
    .filter((e) => e.sourceKind !== 'SELF_REPORTED')
    .map((e) => e.label)
  const unverifiedClaims = match.supportingEvidence
    .filter((e) => e.sourceKind === 'SELF_REPORTED' || e.sourceKind === 'GUIDED_EVIDENCE')
    .map((e) => e.label)
  const gapSkills = [...match.missingPrerequisites]

  if (match.eligibilityStatus === 'INELIGIBLE') {
    return {
      opportunityId: opportunity.id,
      readinessBand: 'ELIGIBILITY_BLOCKED',
      readinessScore: match.suitabilityScore,
      coveredSkills,
      gapSkills,
      unverifiedClaims,
      summary: match.exclusionReasons[0] || 'Blocked by eligibility criteria.',
    }
  }

  const totalReqs = coveredSkills.length + gapSkills.length + unverifiedClaims.length
  const readinessScore =
    totalReqs === 0
      ? Math.max(50, match.suitabilityScore)
      : Math.round(((coveredSkills.length + unverifiedClaims.length * 0.4) / totalReqs) * 100)

  const readinessBand =
    readinessScore >= 75 && gapSkills.length === 0
      ? 'READY_TO_APPLY'
      : readinessScore >= 40
      ? 'CLOSE_WITH_PREP'
      : 'FOUNDATION_BUILDING'

  const summary =
    readinessBand === 'READY_TO_APPLY'
      ? 'Core prerequisites are backed by independent evidence or completed project work.'
      : readinessBand === 'CLOSE_WITH_PREP'
      ? `Close to ready: ${gapSkills.length} gap skill(s) and ${unverifiedClaims.length} unverified claim(s) to address.`
      : 'Foundation building stage: use the preparation sprint to build verified evidence.'

  return {
    opportunityId: opportunity.id,
    readinessBand,
    readinessScore,
    coveredSkills,
    gapSkills,
    unverifiedClaims,
    summary,
  }
}

export function generatePreparationSprint(
  opportunity: Opportunity,
  readiness: ReadinessAssessment,
  weeklyHours: number,
  nowIso = new Date().toISOString()
): PreparationSprintPlan {
  const tasks: PrepSprintTask[] = []
  const kind = opportunity.sourceFacts.kind

  for (const gap of readiness.gapSkills.slice(0, 4)) {
    const surface = inferSurfaceForSkill(gap, kind)
    tasks.push({
      id: `sprint_gap_${computeDeterministicHash(`${opportunity.id}:${gap}`)}`,
      title: `Build ${gap} capability`,
      rationale: `Listed in requirements for ${opportunity.sourceFacts.title} with no current Portolan evidence.`,
      targetSurface: surface,
      estimatedHours: surface === 'PROJECTS' ? 6 : 4,
      priority: 'HIGH',
      completed: false,
    })
  }

  for (const claim of readiness.unverifiedClaims.slice(0, 3)) {
    const surface = inferSurfaceForSkill(claim, kind)
    tasks.push({
      id: `sprint_verify_${computeDeterministicHash(`${opportunity.id}:${claim}`)}`,
      title: `Verify ${claim} unassisted`,
      rationale: 'Currently self-reported or guided; complete an independent check to strengthen evidence.',
      targetSurface: surface,
      estimatedHours: 2,
      priority: 'MEDIUM',
      completed: false,
    })
  }

  if (kind === 'HACKATHON') {
    tasks.push({
      id: `sprint_hack_${opportunity.id}`,
      title: 'Prepare Hackathon Command Center brief & Project Studio workspace',
      rationale: 'Review rules, team skill coverage, and starter architecture before kickoff.',
      targetSurface: 'PROJECTS',
      estimatedHours: 2,
      priority: 'MEDIUM',
      completed: false,
    })
  } else if (kind === 'TECHNICAL_COMPETITION') {
    tasks.push({
      id: `sprint_dsa_${opportunity.id}`,
      title: 'Run timed DSA Lab drill set',
      rationale: 'Sharpen problem-solving speed and edge-case verification for contest format.',
      targetSurface: 'DSA',
      estimatedHours: 3,
      priority: 'HIGH',
      completed: false,
    })
  }

  if (tasks.length === 0) {
    tasks.push({
      id: `sprint_review_${opportunity.id}`,
      title: 'Review official requirements and assemble application artifacts',
      rationale: 'Prerequisites are covered; verify deadline, timezone, and submission checklist.',
      targetSurface: 'RADAR',
      estimatedHours: 2,
      priority: 'MEDIUM',
      completed: false,
    })
  }

  const totalEstimatedHours = tasks.reduce((acc, t) => acc + t.estimatedHours, 0)
  let weeksAvailable = 2
  if (opportunity.sourceFacts.deadlineIso) {
    const diffMs = Date.parse(opportunity.sourceFacts.deadlineIso) - Date.parse(nowIso)
    if (!Number.isNaN(diffMs) && diffMs > 0) {
      weeksAvailable = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24 * 7)))
    }
  } else if (weeklyHours > 0) {
    weeksAvailable = Math.max(1, Math.ceil(totalEstimatedHours / weeklyHours))
  }

  return {
    opportunityId: opportunity.id,
    opportunityTitle: opportunity.sourceFacts.title,
    totalEstimatedHours,
    weeksAvailable,
    tasks,
  }
}

export function buildReverseRoadmap(params: {
  id?: string
  opportunity?: Opportunity
  targetTitle: string
  targetKind: OpportunityKind
  targetDateIso?: string
  requiredSkills: readonly string[]
  profile: LearnerOpportunityProfile
  nowIso?: string
}): ReverseRoadmap {
  const nowIso = params.nowIso ?? new Date().toISOString()
  const weeklyHours = Math.max(1, params.profile.weeklyAvailableHours || 6)
  const milestones: ReverseRoadmapMilestone[] = []

  const knownSkills = new Set(
    params.profile.evidenceSummaries
      .filter((e) => e.unassistedPassCount > 0)
      .map((e) => e.skillName.toLowerCase())
  )

  const missingSkills = params.requiredSkills.filter((s) => !knownSkills.has(s.toLowerCase()))

  let order = 1
  if (missingSkills.length > 0) {
    const m1Id = `rm_m_${order}`
    milestones.push({
      id: m1Id,
      order: order++,
      title: `Close core skill gaps (${missingSkills.slice(0, 3).join(', ')})`,
      description: `Focus on Study Folio & DSA Lab fundamentals for ${missingSkills.slice(0, 3).join(', ')}.`,
      targetSurface: inferSurfaceForSkill(missingSkills[0]!, params.targetKind),
      estimatedHours: Math.max(4, missingSkills.slice(0, 3).length * 4),
      isUserAdjustable: true,
      dependencies: [],
      status: 'TODO',
    })
  }

  const m2Id = `rm_m_${order}`
  milestones.push({
    id: m2Id,
    order: order++,
    title: 'DSA & Technical Problem-Solving Readiness',
    description: 'Complete targeted unassisted problems and review recurring mistake patterns in DSA Lab.',
    targetSurface: 'DSA',
    estimatedHours: params.targetKind === 'TECHNICAL_COMPETITION' ? 12 : 8,
    isUserAdjustable: true,
    dependencies: milestones.map((m) => m.id),
    status: 'TODO',
  })

  const m3Id = `rm_m_${order}`
  milestones.push({
    id: m3Id,
    order: order++,
    title: 'Verified Portfolio Artifact in Project Studio',
    description: `Ship and defend an independent project aligned with ${params.targetTitle}.`,
    targetSurface: 'PROJECTS',
    estimatedHours: 14,
    isUserAdjustable: true,
    dependencies: [m2Id],
    status: 'TODO',
  })

  const m4Id = `rm_m_${order}`
  milestones.push({
    id: m4Id,
    order: order++,
    title: 'Application Package & Final Verification',
    description: 'Verify eligibility, deadlines, and provenance-backed claims before user-confirmed submission.',
    targetSurface: 'RADAR',
    estimatedHours: 3,
    isUserAdjustable: true,
    dependencies: [m3Id],
    status: 'TODO',
  })

  const totalEstimatedHours = milestones.reduce(
    (acc, m) => acc + (m.userAdjustedHours ?? m.estimatedHours),
    0
  )

  const targetDateIso = params.targetDateIso ?? params.opportunity?.sourceFacts.deadlineIso
  return {
    id: params.id ?? `roadmap_${computeDeterministicHash(`${params.targetTitle}:${nowIso}`)}`,
    ...(params.opportunity?.id ? { opportunityId: params.opportunity.id } : {}),
    targetTitle: params.targetTitle,
    targetKind: params.targetKind,
    ...(targetDateIso ? { targetDateIso } : {}),
    weeklyAvailableHours: weeklyHours,
    totalEstimatedHours,
    milestones,
    createdAt: nowIso,
    updatedAt: nowIso,
  }
}

export function createDefaultHackathonWorkspace(
  opportunity: Opportunity,
  nowIso = new Date().toISOString()
): HackathonWorkspaceState {
  return {
    opportunityId: opportunity.id,
    rulesSummary: opportunity.sourceFacts.summary || 'Review official hackathon rules and judging criteria.',
    eligibilityNotes: opportunity.sourceFacts.eligibility.studentEligible
      ? 'Student participation permitted per source facts.'
      : 'Verify eligibility requirements on official page.',
    registrationChecklist: [
      { id: 'reg_1', label: 'Confirm team size & eligibility rules', completed: false },
      { id: 'reg_2', label: 'Register on official hackathon platform', completed: false },
      { id: 'reg_3', label: 'Verify submission deadline & timezone', completed: false },
    ],
    teamSkillsChecklist: (opportunity.sourceFacts.eligibility.requiredSkills.length > 0
      ? opportunity.sourceFacts.eligibility.requiredSkills
      : ['Frontend / UI', 'Backend / API', 'Pitch & Demo']
    ).map((skill, idx) => ({
      id: `team_${idx + 1}`,
      label: `Team coverage: ${skill}`,
      completed: false,
    })),
    submissionChecklist: [
      { id: 'sub_1', label: 'Public or permitted repository with README', completed: false },
      { id: 'sub_2', label: 'Working demo / reproducible run instructions', completed: false },
      { id: 'sub_3', label: 'Architecture diagram & problem statement', completed: false },
    ],
    pitchChecklist: [
      { id: 'pitch_1', label: '2-3 minute demo video / live script rehearsed', completed: false },
      { id: 'pitch_2', label: 'Honest limitations & future work noted', completed: false },
    ],
    retrospective: '',
    updatedAt: nowIso,
  }
}

export function buildHackathonBriefMarkdown(
  opportunity: Opportunity,
  workspace: HackathonWorkspaceState,
  linkedProjectTitle?: string
): string {
  const fmtChecklist = (items: readonly { label: string; completed: boolean }[]) =>
    items.map((i) => `- [${i.completed ? 'x' : ' '}] ${i.label}`).join('\n')

  return [
    `# Hackathon Brief: ${opportunity.sourceFacts.title}`,
    `- **Organizer:** ${opportunity.sourceFacts.organizer}`,
    `- **Deadline:** ${opportunity.sourceFacts.deadlineIso ?? 'TBD'} (${opportunity.sourceFacts.deadlineTimezone ?? 'Local/UTC'})`,
    `- **Official Link:** ${opportunity.sourceFacts.officialSourceUrl || opportunity.sourceFacts.canonicalUrl}`,
    linkedProjectTitle ? `- **Linked Project Studio Build:** ${linkedProjectTitle}` : '',
    '',
    '## Rules & Eligibility',
    workspace.rulesSummary,
    '',
    workspace.eligibilityNotes,
    '',
    '## Registration Checklist',
    fmtChecklist(workspace.registrationChecklist),
    '',
    '## Team Skills Coverage',
    fmtChecklist(workspace.teamSkillsChecklist),
    '',
    '## Submission Checklist',
    fmtChecklist(workspace.submissionChecklist),
    '',
    '## Pitch Checklist',
    fmtChecklist(workspace.pitchChecklist),
    '',
    workspace.retrospective ? `## Retrospective\n${workspace.retrospective}\n` : '',
  ]
    .filter((line) => line !== undefined)
    .join('\n')
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
}

function toIcsUtcTimestamp(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) {
    return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
  }
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

/**
 * Generates a portable RFC 5545 .ics calendar event for an opportunity deadline or next action.
 */
export function generateIcsCalendarEvent(
  opportunity: Opportunity,
  application?: ApplicationRecord,
  nowIso = new Date().toISOString()
): string {
  const targetIso =
    application?.nextActionDateIso ||
    opportunity.userProvidedInfo.customDeadlineIso ||
    opportunity.sourceFacts.deadlineIso ||
    opportunity.sourceFacts.startIso ||
    nowIso

  const startDt = toIcsUtcTimestamp(targetIso)
  const endDate = new Date(Date.parse(targetIso) + 60 * 60 * 1000)
  const endDt = toIcsUtcTimestamp(
    Number.isNaN(endDate.getTime()) ? nowIso : endDate.toISOString()
  )
  const dtStamp = toIcsUtcTimestamp(nowIso)

  const summary = escapeIcsText(
    `[Portolan Radar] ${opportunity.sourceFacts.title} (${opportunity.sourceFacts.kind})`
  )
  const description = escapeIcsText(
    `Organizer: ${opportunity.sourceFacts.organizer}\nStatus: ${application?.status ?? 'DISCOVERED'}\nURL: ${opportunity.sourceFacts.officialSourceUrl || opportunity.sourceFacts.canonicalUrl}`
  )
  const url = opportunity.sourceFacts.officialSourceUrl || opportunity.sourceFacts.canonicalUrl

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Portolan//Opportunity Radar//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${opportunity.id}@portolan.local`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${startDt}`,
    `DTEND:${endDt}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    url ? `URL:${url}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n')
}

const INDEPENDENT_EVIDENCE_LEVELS = new Set([
  'INDEPENDENTLY_DEMONSTRATED',
  'EXPLAINED',
  'RETAINED',
  'APPLIED_UNFAMILIAR',
])

/**
 * Phase 6 Career Foundations & Resume Vault provenance seed.
 * Strictly separates verified project facts, independent skills, AI-assisted/guided work,
 * and unverified self-reported claims. Zero fabricated metrics.
 */
export function buildCareerFoundationsSeed(params: {
  profile: LearnerOpportunityProfile
  applications?: readonly ApplicationRecord[]
  nowIso?: string
}): CareerFoundationsSeed {
  const nowIso = params.nowIso ?? new Date().toISOString()
  const verifiedProjectFacts: CareerArtifactEntry[] = []
  const demonstratedSkills: CareerArtifactEntry[] = []
  const aiAssistedOrGuidedWork: CareerArtifactEntry[] = []
  const unverifiedClaims: CareerArtifactEntry[] = []

  for (const proj of params.profile.projects) {
    if (proj.provenance === 'INDEPENDENT' && proj.completedMilestones > 0) {
      verifiedProjectFacts.push({
        id: `cf_proj_${proj.id}`,
        title: proj.title,
        category: 'PROJECT',
        provenance: 'VERIFIED_PROJECT_FACT',
        evidenceDetail: `${proj.completedMilestones}/${proj.totalMilestones} milestones completed independently (${proj.techStack.join(', ') || proj.discipline}).`,
        sourceRef: `project:${proj.id}`,
      })
    } else {
      aiAssistedOrGuidedWork.push({
        id: `cf_proj_${proj.id}`,
        title: proj.title,
        category: 'PROJECT',
        provenance: 'GUIDED_OR_AI_ASSISTED',
        evidenceDetail: `Provenance: ${proj.provenance} (${proj.completedMilestones}/${proj.totalMilestones} milestones). Do not present as unassisted without defense.`,
        sourceRef: `project:${proj.id}`,
      })
    }
  }

  for (const ev of params.profile.evidenceSummaries) {
    if (INDEPENDENT_EVIDENCE_LEVELS.has(ev.verifiedLevel) || INDEPENDENT_EVIDENCE_LEVELS.has(ev.effectiveLevel)) {
      demonstratedSkills.push({
        id: `cf_skill_${ev.skillId}`,
        title: ev.skillName,
        category: 'SKILL',
        provenance: 'INDEPENDENTLY_DEMONSTRATED_SKILL',
        evidenceDetail: `Verified at ${ev.verifiedLevel} with ${ev.unassistedPassCount} unassisted pass(es).`,
        sourceRef: `evidence:${ev.skillId}`,
      })
    } else {
      aiAssistedOrGuidedWork.push({
        id: `cf_skill_${ev.skillId}`,
        title: ev.skillName,
        category: 'SKILL',
        provenance: 'GUIDED_OR_AI_ASSISTED',
        evidenceDetail: `Currently at ${ev.effectiveLevel}; requires unassisted verification before claiming independent mastery.`,
        sourceRef: `evidence:${ev.skillId}`,
      })
    }
  }

  const verifiedSkillNames = new Set(demonstratedSkills.map((s) => s.title.toLowerCase()))
  for (const selfSkill of params.profile.selfReportedSkills) {
    if (!verifiedSkillNames.has(selfSkill.toLowerCase())) {
      unverifiedClaims.push({
        id: `cf_self_${computeDeterministicHash(selfSkill)}`,
        title: selfSkill,
        category: 'SKILL',
        provenance: 'UNVERIFIED_SELF_REPORTED',
        evidenceDetail: 'Listed in Engineering Passport without Portolan assessment or project evidence.',
        sourceRef: 'passport:self_reported',
      })
    }
  }

  if (params.profile.solvedDsaCount > 0) {
    demonstratedSkills.push({
      id: 'cf_dsa_lab',
      title: `DSA Lab (${params.profile.solvedDsaCount} verified problems)`,
      category: 'DSA',
      provenance: 'INDEPENDENTLY_DEMONSTRATED_SKILL',
      evidenceDetail: `Topics practiced: ${params.profile.solvedDsaTopics.slice(0, 6).join(', ') || 'Core DSA'}.`,
      sourceRef: 'dsa:attempts',
    })
  }

  return {
    generatedAt: nowIso,
    verifiedProjectFacts,
    demonstratedSkills,
    aiAssistedOrGuidedWork,
    unverifiedClaims,
    integrityNotice:
      'All entries preserve Portolan provenance. Guided/AI-assisted work and self-reported claims are separated from independently verified facts; zero metrics are fabricated.',
  }
}
