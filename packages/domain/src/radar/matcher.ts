import type {
  EligibilityStatus,
  LearnerOpportunityProfile,
  MatchSupportingEvidence,
  Opportunity,
  OpportunityMatchResult,
} from './types.js'

const INDEPENDENT_LEVELS = new Set([
  'INDEPENDENTLY_DEMONSTRATED',
  'EXPLAINED',
  'RETAINED',
  'APPLIED_UNFAMILIAR',
])

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').trim()
}

function skillMatches(required: string, candidate: string): boolean {
  const req = normalizeToken(required)
  const cand = normalizeToken(candidate)
  if (!req || !cand) return false
  return cand === req || cand.includes(req) || req.includes(cand)
}

/**
 * Deterministic, explainable opportunity matching.
 * Eligibility checks always precede suitability ranking.
 * Never fabricates hiring probabilities or promotes guided/AI-assisted work to independent mastery.
 */
export function matchOpportunity(
  opportunity: Opportunity,
  profile: LearnerOpportunityProfile,
  nowIso = new Date().toISOString()
): OpportunityMatchResult {
  const facts = opportunity.sourceFacts
  const explainableReasons: string[] = []
  const missingPrerequisites: string[] = []
  const prepSteps: string[] = []
  const supportingEvidence: MatchSupportingEvidence[] = []
  const uncertainties: string[] = []
  const exclusionReasons: string[] = []

  // ── 1. Eligibility Gate (precedes suitability ranking) ──────────────────────
  let eligibilityStatus: EligibilityStatus = 'ELIGIBLE'

  const effectiveDeadline = opportunity.userProvidedInfo.customDeadlineIso || facts.deadlineIso
  if (opportunity.freshness.status === 'REMOVED') {
    eligibilityStatus = 'INELIGIBLE'
    exclusionReasons.push('Opportunity was marked removed at the upstream source.')
  } else if (
    (opportunity.freshness.status === 'EXPIRED' && !opportunity.userProvidedInfo.customDeadlineIso) ||
    (effectiveDeadline &&
      !Number.isNaN(Date.parse(effectiveDeadline)) &&
      Date.parse(effectiveDeadline) < Date.parse(nowIso))
  ) {
    eligibilityStatus = 'INELIGIBLE'
    exclusionReasons.push(`Application deadline (${effectiveDeadline ?? 'past'}) has passed.`)
  }

  // Graduation year check
  const gradYears = facts.eligibility.graduationYears
  if (gradYears && gradYears.length > 0) {
    if (profile.graduationYear === undefined) {
      if (eligibilityStatus === 'ELIGIBLE') eligibilityStatus = 'UNKNOWN_ELIGIBILITY'
      uncertainties.push(
        `Requires graduation year in [${gradYears.join(', ')}]; your Engineering Passport does not specify a graduation year.`
      )
    } else if (!gradYears.includes(profile.graduationYear)) {
      eligibilityStatus = 'INELIGIBLE'
      exclusionReasons.push(
        `Requires graduation year in [${gradYears.join(', ')}], but profile specifies ${profile.graduationYear}.`
      )
    } else {
      explainableReasons.push(`Graduation year ${profile.graduationYear} matches eligibility cohort.`)
    }
  }

  // Location & remote check
  const locs = facts.eligibility.locations.map((l) => l.toLowerCase())
  if (!facts.eligibility.remoteAllowed && !facts.isRemote) {
    if (profile.remoteOnly) {
      eligibilityStatus = 'INELIGIBLE'
      exclusionReasons.push('Listing is not remote-friendly, while profile preference is remote-only.')
    } else if (locs.length > 0 && profile.preferredLocations.length > 0) {
      const hasLocMatch = locs.some(
        (l) =>
          l === 'global' ||
          l === 'anywhere' ||
          profile.preferredLocations.some((p) => l.includes(p.toLowerCase()) || p.toLowerCase().includes(l))
      )
      if (!hasLocMatch) {
        if (eligibilityStatus === 'ELIGIBLE') eligibilityStatus = 'UNKNOWN_ELIGIBILITY'
        uncertainties.push(
          `Locations (${facts.eligibility.locations.join(', ')}) do not directly match preferred locations (${profile.preferredLocations.join(', ')}).`
        )
      } else {
        explainableReasons.push('Location matches your Engineering Passport preferences.')
      }
    } else if (locs.length === 0) {
      if (eligibilityStatus === 'ELIGIBLE') eligibilityStatus = 'UNKNOWN_ELIGIBILITY'
      uncertainties.push('Location and remote eligibility are not specified in source facts.')
    }
  } else {
    explainableReasons.push('Remote participation is permitted.')
  }

  if (facts.eligibility.studentEligible === undefined) {
    if (eligibilityStatus === 'ELIGIBLE') eligibilityStatus = 'UNKNOWN_ELIGIBILITY'
    uncertainties.push('Student eligibility is not explicitly stated in the listing.')
  }

  if (opportunity.userProvidedInfo.manualEligibilityOverride) {
    eligibilityStatus = opportunity.userProvidedInfo.manualEligibilityOverride
    explainableReasons.push(
      `Manual eligibility override applied by user (${opportunity.userProvidedInfo.manualEligibilityOverride}).`
    )
  }

  // ── 2. Skill & Evidence Matching ──────────────────────────────────────────
  const requiredSkills = Array.from(
    new Set([
      ...facts.eligibility.requiredSkills,
      ...(facts.eligibility.requiredSkills.length === 0
        ? opportunity.inferredAttributes.inferredSkills.slice(0, 4)
        : []),
    ])
  )

  let weightedSkillPoints = 0
  let maxSkillPoints = Math.max(requiredSkills.length * 10, 10)

  if (requiredSkills.length === 0) {
    // Beginner-friendly / open-ended opportunity with no hard skill prerequisites
    weightedSkillPoints = 6
    explainableReasons.push('No strict prerequisite skills listed; accessible to beginners.')
  } else {
    for (const req of requiredSkills) {
      const indEvidence = profile.evidenceSummaries.find(
        (e) =>
          (INDEPENDENT_LEVELS.has(e.effectiveLevel) || INDEPENDENT_LEVELS.has(e.verifiedLevel)) &&
          skillMatches(req, e.skillName)
      )
      if (indEvidence) {
        weightedSkillPoints += 10
        supportingEvidence.push({
          label: req,
          sourceKind: 'INDEPENDENT_EVIDENCE',
          detail: `${indEvidence.skillName}: ${indEvidence.verifiedLevel} (${indEvidence.unassistedPassCount} unassisted passes)`,
        })
        continue
      }

      const projMatch = profile.projects.find(
        (p) =>
          p.provenance !== 'CODE_GEN_ASSISTED' &&
          p.completedMilestones > 0 &&
          p.techStack.some((t) => skillMatches(req, t))
      )
      if (projMatch) {
        weightedSkillPoints += 8
        supportingEvidence.push({
          label: req,
          sourceKind: 'PROJECT',
          detail: `Used in Project Studio "${projMatch.title}" (${projMatch.provenance})`,
        })
        continue
      }

      const dsaMatch = profile.solvedDsaTopics.find((t) => skillMatches(req, t))
      if (dsaMatch) {
        weightedSkillPoints += 8
        supportingEvidence.push({
          label: req,
          sourceKind: 'DSA',
          detail: `Verified DSA Lab practice in "${dsaMatch}"`,
        })
        continue
      }

      const guidedEvidence = profile.evidenceSummaries.find((e) => skillMatches(req, e.skillName))
      if (guidedEvidence) {
        weightedSkillPoints += 5
        supportingEvidence.push({
          label: req,
          sourceKind: 'GUIDED_EVIDENCE',
          detail: `${guidedEvidence.skillName}: ${guidedEvidence.effectiveLevel} (needs unassisted verification)`,
        })
        prepSteps.push(`Complete an unassisted check for "${req}" to verify independent mastery.`)
        continue
      }

      const selfMatch = profile.selfReportedSkills.find((s) => skillMatches(req, s))
      if (selfMatch) {
        weightedSkillPoints += 3
        supportingEvidence.push({
          label: req,
          sourceKind: 'SELF_REPORTED',
          detail: `Listed in Engineering Passport (${selfMatch}), not yet verified by Portolan evidence.`,
        })
        prepSteps.push(`Build or verify "${req}" in DSA Lab or Project Studio to substantiate this claim.`)
        continue
      }

      missingPrerequisites.push(req)
      prepSteps.push(`Study and practice "${req}" before applying.`)
    }
  }

  // ── 3. Domain, Kind, Project & DSA Alignment ──────────────────────────────
  let alignmentPoints = 0

  const tagPool = [...facts.tags, ...opportunity.inferredAttributes.inferredDomains, facts.summary]
    .join(' ')
    .toLowerCase()

  const matchedInterests = profile.interests.filter((i) => tagPool.includes(i.toLowerCase()))
  if (matchedInterests.length > 0) {
    alignmentPoints += Math.min(15, matchedInterests.length * 5)
    explainableReasons.push(`Aligns with interests: ${matchedInterests.slice(0, 3).join(', ')}.`)
  }

  if (profile.engineeringDomain && tagPool.includes(profile.engineeringDomain.toLowerCase())) {
    alignmentPoints += 10
    explainableReasons.push(`Matches engineering domain (${profile.engineeringDomain}).`)
  }

  if (profile.preferredKinds && profile.preferredKinds.includes(facts.kind)) {
    alignmentPoints += 5
  }

  if (facts.kind === 'TECHNICAL_COMPETITION' && profile.solvedDsaCount > 0) {
    alignmentPoints += Math.min(15, Math.round(profile.solvedDsaCount * 1.5))
    explainableReasons.push(`${profile.solvedDsaCount} solved DSA Lab problems support contest readiness.`)
  }

  const independentProjects = profile.projects.filter((p) => p.provenance === 'INDEPENDENT')
  if (
    (facts.kind === 'INTERNSHIP' || facts.kind === 'GRADUATE_JOB' || facts.kind === 'HACKATHON') &&
    independentProjects.length > 0
  ) {
    alignmentPoints += Math.min(15, independentProjects.length * 5)
    explainableReasons.push(
      `${independentProjects.length} independent Project Studio build(s) provide concrete portfolio evidence.`
    )
  }

  // Beginner support: if learner has minimal evidence, surface constructive starter guidance
  if (
    profile.evidenceSummaries.length === 0 &&
    profile.projects.length === 0 &&
    profile.solvedDsaCount === 0
  ) {
    uncertainties.push(
      'Minimal verified Portolan evidence so far; suitability is based on stated interests and baseline eligibility.'
    )
    if (
      facts.kind === 'HACKATHON' ||
      facts.kind === 'WORKSHOP' ||
      facts.kind === 'MENTORSHIP_PROGRAM' ||
      facts.kind === 'OPEN_SOURCE_PROGRAM'
    ) {
      alignmentPoints += 10
      explainableReasons.push('Beginner-accessible format: great starting point to build initial evidence.')
    }
  }

  const skillComponent = Math.round((weightedSkillPoints / maxSkillPoints) * 60)
  let rawScore = Math.min(100, Math.max(0, skillComponent + alignmentPoints))

  if (eligibilityStatus === 'INELIGIBLE') {
    rawScore = Math.min(rawScore, 15)
  } else if (eligibilityStatus === 'UNKNOWN_ELIGIBILITY') {
    rawScore = Math.min(rawScore, 85)
  }

  if (supportingEvidence.length > 0 && explainableReasons.length === 0) {
    explainableReasons.push(`Matched ${supportingEvidence.length} relevant skill/evidence item(s).`)
  }

  return {
    opportunityId: opportunity.id,
    eligibilityStatus,
    suitabilityScore: rawScore,
    explainableReasons,
    missingPrerequisites,
    prepSteps: Array.from(new Set(prepSteps)),
    supportingEvidence,
    uncertainties,
    exclusionReasons,
  }
}

const ELIGIBILITY_RANK: Record<EligibilityStatus, number> = {
  ELIGIBLE: 0,
  UNKNOWN_ELIGIBILITY: 1,
  INELIGIBLE: 2,
}

/**
 * Ranks opportunities with Eligibility Gate strictly preceding Suitability Score.
 */
export function rankOpportunities(
  opportunities: readonly Opportunity[],
  profile: LearnerOpportunityProfile,
  nowIso = new Date().toISOString()
): readonly { opportunity: Opportunity; match: OpportunityMatchResult }[] {
  return opportunities
    .map((opportunity) => ({
      opportunity,
      match: matchOpportunity(opportunity, profile, nowIso),
    }))
    .sort((a, b) => {
      const eligDiff =
        ELIGIBILITY_RANK[a.match.eligibilityStatus] - ELIGIBILITY_RANK[b.match.eligibilityStatus]
      if (eligDiff !== 0) return eligDiff
      return b.match.suitabilityScore - a.match.suitabilityScore
    })
}
