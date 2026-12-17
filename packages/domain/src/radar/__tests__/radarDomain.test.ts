import { describe, expect, it } from 'vitest'
import {
  assessOpportunityReadiness,
  buildCareerFoundationsSeed,
  buildDailyCompass,
  buildHackathonBriefMarkdown,
  buildReverseRoadmap,
  canonicalizeUrl,
  computeIdentityKey,
  createDefaultHackathonWorkspace,
  deduplicateAndMergeOpportunities,
  generateIcsCalendarEvent,
  generatePreparationSprint,
  matchOpportunity,
  normalizeFromLegacyRadarOpportunity,
  rankOpportunities,
  withEvaluatedUncertainty,
  type LearnerOpportunityProfile,
  type Opportunity,
  type RadarOpportunity,
} from '../../index.js'

const NOW = '2026-06-01T12:00:00.000Z'

function makeLegacyOpp(overrides: Partial<RadarOpportunity> = {}): RadarOpportunity {
  return {
    id: 'opp_legacy_1',
    title: 'Global AI Hackathon 2026',
    organizer: 'OpenBuilders',
    kind: 'HACKATHON',
    summary: 'Build local-first engineering tools.',
    url: 'https://openbuilders.org/hack-2026/?utm_source=twitter',
    deadlineIso: '2026-08-15T23:59:00Z',
    startIso: '2026-08-20T09:00:00Z',
    prizeOrCompensation: '$10,000',
    tags: ['ai', 'systems'],
    eligibility: {
      locations: ['Global'],
      remoteAllowed: true,
      studentEligible: true,
      graduationYears: [2026, 2027],
      requiredSkills: ['TypeScript', 'SQLite'],
    },
    provenance: {
      sourceName: 'HACKATHON RADAR',
      sourceUrl: 'https://openbuilders.org/hack-2026/',
      fetchedAt: NOW,
    },
    ...overrides,
  }
}

describe('Phase 5 Radar Domain — Identity, Deduplication & Trust', () => {
  it('computes normalized identity keys preserving edition/cohort year', () => {
    const k2025 = computeIdentityKey('HackMIT 2025 Hackathon', '2025-09-15')
    const k2026 = computeIdentityKey('HackMIT 2026 Hackathon', '2026-09-15')
    expect(k2025).toContain('2025')
    expect(k2026).toContain('2026')
    expect(k2025).not.toBe(k2026)
  })

  it('canonicalizes URLs by stripping tracking params and trailing slashes', () => {
    expect(canonicalizeUrl('HTTPS://Example.COM/apply/?utm_source=x&ref=y')).toBe(
      'https://example.com/apply'
    )
  })

  it('merges duplicate listings across sources while preserving references, user notes, and change log', () => {
    const base = normalizeFromLegacyRadarOpportunity(makeLegacyOpp(), 'src_a', NOW)
    const withUserNotes: Opportunity = {
      ...base,
      userProvidedInfo: {
        userNotes: 'Check team rules',
        customTags: ['priority'],
      },
    }

    const incoming = normalizeFromLegacyRadarOpportunity(
      makeLegacyOpp({
        id: 'opp_src_b',
        url: 'https://openbuilders.org/hack-2026',
        deadlineIso: '2026-08-22T23:59:00Z',
        provenance: {
          sourceName: 'Devpost Mirror',
          sourceUrl: 'https://devpost.com/hack-2026',
          fetchedAt: '2026-06-02T12:00:00.000Z',
        },
      }),
      'src_b',
      '2026-06-02T12:00:00.000Z'
    )

    const merged = deduplicateAndMergeOpportunities([withUserNotes], [incoming], '2026-06-02T12:00:00.000Z')
    expect(merged.mergedCount).toBe(1)
    expect(merged.addedCount).toBe(0)
    expect(merged.opportunities).toHaveLength(1)

    const opp = merged.opportunities[0]!
    expect(opp.provenance.sourceReferences).toHaveLength(2)
    expect(opp.userProvidedInfo.userNotes).toBe('Check team rules')
    expect(merged.changeLog.some((c) => c.field === 'deadlineIso')).toBe(true)
    expect(opp.uncertainty.trustWarnings.some((w) => w.code === 'CONFLICTING_DEADLINE')).toBe(true)
  })

  it('never merges distinct cohorts/years', () => {
    const y2025 = normalizeFromLegacyRadarOpportunity(
      makeLegacyOpp({
        id: 'h25',
        title: 'HackMIT 2025',
        url: 'https://hackmit.org',
        deadlineIso: '2025-09-01T00:00:00Z',
        startIso: '2025-09-15T00:00:00Z',
      }),
      'src_a',
      NOW
    )
    const y2026 = normalizeFromLegacyRadarOpportunity(
      makeLegacyOpp({
        id: 'h26',
        title: 'HackMIT 2026',
        url: 'https://hackmit.org',
        deadlineIso: '2026-09-01T00:00:00Z',
        startIso: '2026-09-15T00:00:00Z',
      }),
      'src_a',
      NOW
    )
    const res = deduplicateAndMergeOpportunities([y2025], [y2026], NOW)
    expect(res.opportunities).toHaveLength(2)
    expect(res.addedCount).toBe(1)
  })

  it('flags suspicious fees, sensitive personal data, unverified orgs, and expired listings', () => {
    const suspicious = normalizeFromLegacyRadarOpportunity(
      makeLegacyOpp({
        organizer: 'Unknown',
        deadlineIso: '2025-01-01T00:00:00Z',
        summary: 'Registration fee $50 required. Submit SSN and bank account.',
      }),
      'src_x',
      NOW
    )
    const evaluated = withEvaluatedUncertainty(suspicious, NOW)
    const codes = evaluated.uncertainty.trustWarnings.map((w) => w.code)
    expect(codes).toContain('EXPIRED_LISTING')
    expect(codes).toContain('UNVERIFIED_ORGANIZATION')
    expect(codes).toContain('SUSPICIOUS_FEE_REQUEST')
    expect(codes).toContain('SENSITIVE_PERSONAL_DATA_REQUEST')
  })
})

describe('Phase 5 Radar Domain — Evaluated Opportunity Matching Dataset', () => {
  const opps: Opportunity[] = [
    normalizeFromLegacyRadarOpportunity(
      makeLegacyOpp({
        id: 'opp_eligible_match',
        title: 'Systems Internship 2026',
        kind: 'INTERNSHIP',
        eligibility: {
          locations: ['Remote'],
          remoteAllowed: true,
          studentEligible: true,
          graduationYears: [2027],
          requiredSkills: ['TypeScript', 'SQLite'],
        },
      }),
      'src',
      NOW
    ),
    normalizeFromLegacyRadarOpportunity(
      makeLegacyOpp({
        id: 'opp_ineligible_grad',
        title: 'Grad 2025 Only Role',
        kind: 'JOB',
        eligibility: {
          locations: ['Remote'],
          remoteAllowed: true,
          studentEligible: false,
          graduationYears: [2025],
          requiredSkills: ['TypeScript'],
        },
      }),
      'src',
      NOW
    ),
    normalizeFromLegacyRadarOpportunity(
      makeLegacyOpp({
        id: 'opp_beginner_workshop',
        title: 'Intro Open Source Sprint 2026',
        kind: 'OPEN_SOURCE',
        eligibility: {
          locations: ['Global'],
          remoteAllowed: true,
          studentEligible: true,
          requiredSkills: [],
        },
      }),
      'src',
      NOW
    ),
  ]

  it('ranks ELIGIBLE ahead of INELIGIBLE and weighs independent evidence above guided/self-reported', () => {
    const strongProfile: LearnerOpportunityProfile = {
      engineeringDomain: 'Systems',
      graduationYear: 2027,
      preferredLocations: ['Remote'],
      interests: ['systems', 'ai'],
      selfReportedSkills: [],
      weeklyAvailableHours: 10,
      evidenceSummaries: [
        {
          skillId: 'ts',
          skillName: 'TypeScript',
          effectiveLevel: 'INDEPENDENTLY_DEMONSTRATED',
          verifiedLevel: 'INDEPENDENTLY_DEMONSTRATED',
          unassistedPassCount: 3,
        },
      ],
      solvedDsaTopics: ['graphs'],
      solvedDsaCount: 5,
      projects: [
        {
          id: 'p1',
          title: 'Local DB',
          discipline: 'CS',
          status: 'COMPLETED',
          provenance: 'INDEPENDENT',
          techStack: ['SQLite'],
          completedMilestones: 3,
          totalMilestones: 3,
        },
      ],
    }

    const guidedProfile: LearnerOpportunityProfile = {
      ...strongProfile,
      evidenceSummaries: [
        {
          skillId: 'ts',
          skillName: 'TypeScript',
          effectiveLevel: 'GUIDED_SOLVED',
          verifiedLevel: 'GUIDED_SOLVED',
          unassistedPassCount: 0,
        },
      ],
      projects: [],
    }

    const ranked = rankOpportunities(opps, strongProfile, NOW)
    expect(ranked[0]!.opportunity.id).toBe('opp_eligible_match')
    expect(ranked[0]!.match.eligibilityStatus).toBe('ELIGIBLE')
    expect(ranked[ranked.length - 1]!.match.eligibilityStatus).toBe('INELIGIBLE')

    const strongMatch = matchOpportunity(opps[0]!, strongProfile, NOW)
    const guidedMatch = matchOpportunity(opps[0]!, guidedProfile, NOW)
    expect(strongMatch.suitabilityScore).toBeGreaterThan(guidedMatch.suitabilityScore)
  })

  it('supports beginners with minimal evidence without dead-end zero scores', () => {
    const beginner: LearnerOpportunityProfile = {
      preferredLocations: [],
      interests: ['open source'],
      selfReportedSkills: [],
      weeklyAvailableHours: 5,
      evidenceSummaries: [],
      solvedDsaTopics: [],
      solvedDsaCount: 0,
      projects: [],
    }
    const match = matchOpportunity(opps[2]!, beginner, NOW)
    expect(match.eligibilityStatus).toBe('ELIGIBLE')
    expect(match.suitabilityScore).toBeGreaterThan(30)
    expect(match.uncertainties.length).toBeGreaterThan(0)
  })
})

describe('Phase 5 Radar Domain — Readiness, Roadmaps, Hackathon, ICS, Career & Compass', () => {
  it('generates readiness assessment, prep sprint, reverse roadmap, hackathon brief, .ics, and career seed', () => {
    const opp = normalizeFromLegacyRadarOpportunity(makeLegacyOpp(), 'src', NOW)
    const profile: LearnerOpportunityProfile = {
      graduationYear: 2027,
      preferredLocations: ['Remote'],
      interests: ['ai'],
      selfReportedSkills: ['Rust'],
      weeklyAvailableHours: 8,
      evidenceSummaries: [
        {
          skillId: 'ts',
          skillName: 'TypeScript',
          effectiveLevel: 'INDEPENDENTLY_DEMONSTRATED',
          verifiedLevel: 'INDEPENDENTLY_DEMONSTRATED',
          unassistedPassCount: 2,
        },
      ],
      solvedDsaTopics: ['arrays'],
      solvedDsaCount: 4,
      projects: [
        {
          id: 'proj_ai',
          title: 'AI Assisted Demo',
          discipline: 'CS',
          status: 'ACTIVE',
          provenance: 'CODE_GEN_ASSISTED',
          techStack: ['Python'],
          completedMilestones: 1,
          totalMilestones: 3,
        },
      ],
    }

    const readiness = assessOpportunityReadiness(opp, profile, undefined, NOW)
    expect(readiness.gapSkills).toContain('SQLite')

    const sprint = generatePreparationSprint(opp, readiness, 8, NOW)
    expect(sprint.tasks.length).toBeGreaterThan(0)

    const roadmap = buildReverseRoadmap({
      opportunity: opp,
      targetTitle: opp.sourceFacts.title,
      targetKind: opp.sourceFacts.kind,
      requiredSkills: opp.sourceFacts.eligibility.requiredSkills,
      profile,
      nowIso: NOW,
    })
    expect(roadmap.milestones.every((m) => m.isUserAdjustable)).toBe(true)

    const ws = createDefaultHackathonWorkspace(opp, NOW)
    const md = buildHackathonBriefMarkdown(opp, ws, 'Portolan Companion')
    expect(md).toContain('# Hackathon Brief: Global AI Hackathon 2026')

    const ics = generateIcsCalendarEvent(opp, undefined, NOW)
    expect(ics).toContain('BEGIN:VCALENDAR')
    expect(ics).toContain('BEGIN:VEVENT')
    expect(ics).toContain('END:VCALENDAR')

    const career = buildCareerFoundationsSeed({ profile, nowIso: NOW })
    expect(career.demonstratedSkills.some((s) => s.title === 'TypeScript')).toBe(true)
    expect(career.aiAssistedOrGuidedWork.some((s) => s.title === 'AI Assisted Demo')).toBe(true)
    expect(career.unverifiedClaims.some((s) => s.title === 'Rust')).toBe(true)

    const compass = buildDailyCompass({
      dueFlashcardsCount: 0,
      dueSubjects: [],
      evidenceSummaries: [],
      recentSessions: [],
      upcomingAssignments: [],
      userPriorities: [],
      dispositions: {},
      radarDeadlines: [
        {
          opportunityId: opp.id,
          title: opp.sourceFacts.title,
          kind: 'HACKATHON',
          deadlineIso: '2026-06-03T12:00:00.000Z',
          daysRemaining: 2,
        },
      ],
    })
    expect(compass.recommendations.some((r) => r.kind === 'RADAR_DEADLINE' && r.targetSurface === 'RADAR')).toBe(
      true
    )
  })

  it('respects userProvidedInfo.customDeadlineIso when source deadline has passed', () => {
    const opp = normalizeFromLegacyRadarOpportunity(
      {
        id: 'custom_dl_1',
        title: 'Extended Deadline Hackathon',
        organizer: 'Org',
        kind: 'HACKATHON',
        summary: 'Extended',
        url: 'https://example.org/ext',
        deadlineIso: '2026-01-01T00:00:00.000Z',
        tags: [],
        eligibility: {
          locations: ['Global'],
          remoteAllowed: true,
          studentEligible: true,
          requiredSkills: [],
        },
        provenance: {
          sourceName: 'Test',
          sourceUrl: 'https://example.org/ext',
          fetchedAt: NOW,
        },
      },
      'src_1',
      NOW
    )
    const withCustom = withEvaluatedUncertainty(
      {
        ...opp,
        userProvidedInfo: {
          ...opp.userProvidedInfo,
          customDeadlineIso: '2026-08-01T00:00:00.000Z',
        },
      },
      NOW
    )
    expect(withCustom.freshness.status).toBe('ACTIVE')
    expect(withCustom.uncertainty.trustWarnings.some((w) => w.code === 'EXPIRED_LISTING')).toBe(false)

    const match = matchOpportunity(
      withCustom,
      {
        preferredLocations: [],
        interests: [],
        selfReportedSkills: [],
        weeklyAvailableHours: 5,
        evidenceSummaries: [],
        solvedDsaTopics: [],
        solvedDsaCount: 0,
        projects: [],
      },
      NOW
    )
    expect(match.eligibilityStatus).toBe('ELIGIBLE')
  })
})
