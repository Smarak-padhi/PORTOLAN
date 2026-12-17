import { describe, expect, it } from 'vitest'
import {
  ROLE_CATALOGUE,
  analyzeJobAlignment,
  buildCareerRoadmap,
  buildTruthfulTailoringDiff,
  changeRoadmapGoal,
  confirmResumeClaim,
  createResumeClaim,
  exportToJsonResume,
  getRoleById,
  parseUntrustedResumePreview,
  pauseCareerRoadmap,
  promoteVerifiedRecordsToClaims,
  recommendRoles,
  renderResumeHtml,
  resumeCareerRoadmap,
  reviseResumeClaim,
  type CareerEvidence,
  type CareerGoal,
  type CareerProfile,
  type ProjectPortfolioRecord,
  type ResumeDocument,
} from '../../index.js'

const NOW = '2026-12-17T12:00:00.000Z'

function makePortfolioProject(
  overrides: Partial<ProjectPortfolioRecord> = {},
): ProjectPortfolioRecord {
  return {
    projectId: 'proj-1',
    title: 'Local SQLite Indexer',
    discipline: 'CS',
    difficulty: 'INTERMEDIATE',
    provenance: 'INDEPENDENT',
    problemSummary: 'Deterministic full-text indexer for local engineering notes.',
    verifiedMilestonesCompleted: 3,
    totalMilestones: 4,
    adrCount: 2,
    defenseSessionsCompleted: 1,
    averageDefenseScore: 4.5,
    keyDecisions: ['Use SQLite FTS5 with WAL mode'],
    verifiedEvidenceRefs: ['milestone:1', 'defense:1'],
    editableNotes: '',
    exportedAt: NOW,
    ...overrides,
  }
}

function makeProfile(overrides: Partial<CareerProfile> = {}): CareerProfile {
  return {
    id: 'learner-1',
    displayName: 'Aarav Mehta',
    academicYear: 'YEAR_3',
    discipline: 'Computer Science',
    interests: ['backend', 'databases'],
    weeklyAvailableHours: 10,
    activeGoal: null,
    skills: [],
    weakAreas: ['Graph traversal', 'SQL query optimization'],
    portfolioProjects: [],
    evidences: [],
    updatedAt: NOW,
    ...overrides,
  }
}

function makeGoal(overrides: Partial<CareerGoal> = {}): CareerGoal {
  return {
    id: 'goal-1',
    targetRoleId: 'backend-engineer',
    targetRoleTitle: 'Backend Engineer',
    goalKind: 'INTERNSHIP',
    targetTimeline: '6_MONTHS',
    weeklyHours: 10,
    status: 'ACTIVE',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

describe('Career Domain — Role Catalogue & Recommendations', () => {
  it('provides at least 14 distinct engineering roles with complete metadata', () => {
    expect(ROLE_CATALOGUE.length).toBeGreaterThanOrEqual(14)
    const ids = new Set(ROLE_CATALOGUE.map((r) => r.id))
    expect(ids.size).toBe(ROLE_CATALOGUE.length)

    for (const role of ROLE_CATALOGUE) {
      expect(role.responsibilities.length).toBeGreaterThan(0)
      expect(role.technologies.length).toBeGreaterThan(0)
      expect(role.beginnerPath.length).toBeGreaterThan(0)
      expect(role.regionalMarketUncertainties.length).toBeGreaterThan(0)
    }

    expect(getRoleById('embedded-systems-engineer')?.domain).toBe('EMBEDDED')
    expect(getRoleById('robotics-engineer')?.domain).toBe('ROBOTICS')
  })

  it('recommends relevant roles based on interests, Passport domain, and demonstrated skills', () => {
    const recs = recommendRoles({
      interests: ['circuits', 'pcb', 'sensors'],
      engineeringDomain: 'Electronics',
      demonstratedSkills: [
        {
          skillId: 'circuit-analysis',
          skillName: 'Circuit Design & Simulation',
          evidenceLevel: 'INDEPENDENTLY_DEMONSTRATED',
        },
      ],
      limit: 5,
    })

    expect(recs).toHaveLength(5)
    const topIds = recs.slice(0, 3).map((r) => r.role.id)
    expect(topIds).toContain('electronics-engineer')
    expect(recs[0]!.reasons.length).toBeGreaterThan(0)
  })

  it('stays beginner-friendly with zero demonstrated skills and no personality gatekeeping', () => {
    const recs = recommendRoles({
      interests: [],
      demonstratedSkills: [],
    })

    expect(recs.length).toBe(ROLE_CATALOGUE.length)
    for (const rec of recs) {
      expect(rec.score).toBeGreaterThan(0)
      expect(rec.beginnerEntryNote.length).toBeGreaterThan(0)
      expect(rec.reasons.length).toBeGreaterThan(0)
    }
  })

  it('avoids false-positive matches on empty or single-letter skills and normalizes spaced domains/interests', () => {
    const emptySkillRecs = recommendRoles({
      interests: [],
      demonstratedSkills: [
        { skillId: '', skillName: '   ', evidenceLevel: 'APPLIED_UNFAMILIAR' },
      ],
    })
    expect(emptySkillRecs.every((r) => r.score === 10)).toBe(true)

    const cSkillRecs = recommendRoles({
      interests: [],
      demonstratedSkills: [
        { skillId: 'c-lang', skillName: 'C', evidenceLevel: 'RETAINED' },
      ],
    })
    const frontendRec = cSkillRecs.find((r) => r.role.id === 'frontend-engineer')!
    const embeddedRec = cSkillRecs.find((r) => r.role.id === 'embedded-systems-engineer')!
    expect(frontendRec.matchedSignals).not.toContain('skill:c-lang')
    expect(embeddedRec.matchedSignals).toContain('skill:c-lang')

    const spacedRecs = recommendRoles({
      interests: ['data science'],
      engineeringDomain: 'Computer Science',
    })
    const dsRec = spacedRecs.find((r) => r.role.id === 'data-scientist')!
    const sweRec = spacedRecs.find((r) => r.role.id === 'software-engineer')!
    expect(dsRec.matchedSignals).toContain('interest:data science')
    expect(sweRec.matchedSignals).toContain('domain:Computer Science')
  })
})

describe('Career Domain — Adaptive Roadmap Engine', () => {
  it('adapts to academic year, weak areas, projects, and skips mastered skills', () => {
    const profile = makeProfile({
      academicYear: 'YEAR_3',
      skills: [
        {
          skillId: 'sql-modeling',
          skillName: 'SQL & Data Modeling',
          domain: 'BACKEND',
          evidenceLevel: 'INDEPENDENTLY_DEMONSTRATED',
        },
      ],
      portfolioProjects: [makePortfolioProject()],
      weakAreas: ['Dynamic programming'],
    })
    const goal = makeGoal({ targetRoleId: 'backend-engineer', weeklyHours: 8 })

    const roadmap = buildCareerRoadmap({ profile, goal, nowIso: NOW })

    expect(roadmap.status).toBe('ACTIVE')
    expect(roadmap.weeklyHours).toBe(8)
    expect(roadmap.estimatedTotalWeeks).toBeGreaterThanOrEqual(1)

    // Skipped sql-modeling because already INDEPENDENTLY_DEMONSTRATED
    expect(roadmap.milestones.some((m) => m.targetRef === 'sql-modeling')).toBe(false)
    expect(roadmap.adaptationNotes.some((n) => n.includes('SQL & Data Modeling'))).toBe(true)

    // Includes weak area remediation, project defense, radar, and career
    const modules = new Set(roadmap.milestones.map((m) => m.linkedModule))
    expect(modules.has('DSA')).toBe(true)
    expect(modules.has('PROJECTS')).toBe(true)
    expect(modules.has('RADAR')).toBe(true)
    expect(modules.has('CAREER')).toBe(true)
  })

  it('supports pausing, resuming, and changing roadmap goals', () => {
    const profile = makeProfile({ academicYear: 'YEAR_1', weakAreas: [] })
    const goal = makeGoal({ targetRoleId: 'software-engineer', goalKind: 'EXPLORATION' })

    const active = buildCareerRoadmap({ profile, goal, nowIso: NOW })
    expect(active.status).toBe('ACTIVE')

    const paused = pauseCareerRoadmap(active, NOW)
    expect(paused.status).toBe('PAUSED')
    expect(paused.milestones.every((m) => m.status === 'PAUSED')).toBe(true)

    const resumed = resumeCareerRoadmap(paused, NOW)
    expect(resumed.status).toBe('ACTIVE')
    expect(resumed.milestones.every((m) => m.status === 'PENDING')).toBe(true)

    const newGoal = makeGoal({
      id: 'goal-2',
      targetRoleId: 'ai-ml-engineer',
      targetRoleTitle: 'AI / Machine Learning Engineer',
    })
    const switched = changeRoadmapGoal(profile, newGoal, NOW)
    expect(switched.roleId).toBe('ai-ml-engineer')
    expect(switched.goalId).toBe('goal-2')
  })

  it('does not treat CODE_GEN_ASSISTED projects as verified proof and sanitizes invalid weeklyHours', () => {
    const profile = makeProfile({
      weeklyAvailableHours: 9,
      weakAreas: ['SQL', 'sql'],
      portfolioProjects: [
        makePortfolioProject({
          projectId: 'proj-codegen',
          provenance: 'CODE_GEN_ASSISTED',
          verifiedMilestonesCompleted: 4,
        }),
      ],
    })
    const goal = makeGoal({
      targetRoleId: 'nonexistent-role',
      weeklyHours: -5,
    })

    const roadmap = buildCareerRoadmap({ profile, goal, nowIso: NOW })
    expect(roadmap.weeklyHours).toBe(9)
    expect(roadmap.milestones.some((m) => m.id === 'ms-project-build')).toBe(true)
    expect(roadmap.milestones.some((m) => m.id === 'ms-project-defense')).toBe(false)
    expect(roadmap.milestones.filter((m) => m.id.startsWith('ms-weak-'))).toHaveLength(1)
    expect(roadmap.adaptationNotes.some((n) => n.includes('not found in the catalogue'))).toBe(true)
  })
})

describe('Career Domain — Resume Vault, Provenance & Truthful Tailoring', () => {
  it('never auto-promotes AI-assisted projects or assisted evidence to verified mastery', () => {
    const independentProject = makePortfolioProject({
      projectId: 'proj-indep',
      provenance: 'INDEPENDENT',
      verifiedMilestonesCompleted: 3,
    })
    const codeGenProject = makePortfolioProject({
      projectId: 'proj-ai',
      title: 'AI Scaffolded Dashboard',
      provenance: 'CODE_GEN_ASSISTED',
      verifiedMilestonesCompleted: 4,
    })

    const unassistedEvidence: CareerEvidence = {
      id: 'ev-1',
      title: 'SQL Indexing',
      kind: 'COURSEWORK',
      skillIds: ['sql-modeling'],
      evidenceLevel: 'INDEPENDENTLY_DEMONSTRATED',
      assistanceLevel: 0,
      sourceRef: 'assessment:sql-1',
      verifiedAt: NOW,
      summary: 'Designed composite indexes and analyzed query plans unassisted.',
      isAiAssisted: false,
    }
    const aiAssistedEvidence: CareerEvidence = {
      id: 'ev-2',
      title: 'Kubernetes Deployment',
      kind: 'TUTOR' as CareerEvidence['kind'],
      skillIds: ['k8s'],
      evidenceLevel: 'GUIDED_SOLVED',
      assistanceLevel: 2,
      sourceRef: 'tutor:k8s',
      verifiedAt: NOW,
      summary: 'Completed walkthrough with AI hints.',
      isAiAssisted: true,
    }

    const result = promoteVerifiedRecordsToClaims({
      portfolioProjects: [independentProject, codeGenProject],
      evidences: [unassistedEvidence, aiAssistedEvidence],
      nowIso: NOW,
    })

    expect(result.promotedClaims).toHaveLength(2)
    expect(result.promotedClaims.map((c) => c.provenance)).toEqual([
      'VERIFIED_PROJECT',
      'DEMONSTRATED_SKILL',
    ])

    expect(result.heldBackAiClaims).toHaveLength(2)
    for (const held of result.heldBackAiClaims) {
      expect(held.provenance).toBe('AI_ASSISTED')
      expect(held.verifiedByStudent).toBe(false)
      // Even if student confirms awareness, AI_ASSISTED must never become VERIFIED_PROJECT or DEMONSTRATED_SKILL
      const confirmed = confirmResumeClaim(held, NOW)
      expect(confirmed.provenance).toBe('AI_ASSISTED')
    }
  })

  it('tracks claim revision history when statements are edited', () => {
    const claim = createResumeClaim({
      id: 'c-1',
      section: 'PROJECT',
      statement: 'Built a local SQLite indexer.',
      provenance: 'UNVERIFIED_CLAIM',
      nowIso: NOW,
    })
    expect(claim.verifiedByStudent).toBe(false)

    const confirmed = confirmResumeClaim(claim, NOW)
    expect(confirmed.verifiedByStudent).toBe(true)
    expect(confirmed.provenance).toBe('STUDENT_PROVIDED')
    expect(confirmed.revisionHistory).toHaveLength(1)

    const revised = reviseResumeClaim(
      confirmed,
      'Built a deterministic local SQLite FTS5 indexer.',
      'Added FTS5 detail',
      NOW,
    )
    expect(revised.statement).toBe('Built a deterministic local SQLite FTS5 indexer.')
    expect(revised.revisionHistory).toHaveLength(2)
  })

  it('parses untrusted JSON Resume, Markdown, and plain text into an explicit preview', () => {
    const jsonPreview = parseUntrustedResumePreview(
      JSON.stringify({
        basics: { name: 'Riya Sen', label: 'CS Student', summary: 'Systems enthusiast.' },
        skills: [{ name: 'TypeScript', keywords: ['Node.js', 'SQLite'] }],
        projects: [{ name: 'Portolan CLI', description: 'Local-first study tool' }],
      }),
    )
    expect(jsonPreview.sourceFormat).toBe('JSON_RESUME')
    expect(jsonPreview.requiresExplicitConfirmation).toBe(true)
    expect(jsonPreview.extractedName).toBe('Riya Sen')
    expect(jsonPreview.extractedSkills).toContain('TypeScript')
    expect(jsonPreview.extractedClaims.every((c) => c.provenance === 'UNVERIFIED_CLAIM')).toBe(true)
    expect(jsonPreview.extractedClaims.every((c) => c.verifiedByStudent === false)).toBe(true)

    const mdPreview = parseUntrustedResumePreview(
      `# Riya Sen
## Skills
- Python, SQL, Docker
## Projects
- Built an offline MQTT sensor logger`,
    )
    expect(mdPreview.sourceFormat).toBe('MARKDOWN')
    expect(mdPreview.extractedName).toBe('Riya Sen')
    expect(mdPreview.extractedSkills).toEqual(['Python', 'SQL', 'Docker'])
    expect(mdPreview.extractedClaims.every((c) => c.provenance === 'UNVERIFIED_CLAIM')).toBe(true)

    const malformedJson = parseUntrustedResumePreview('{bad json\nBuilt a CLI tool')
    expect(malformedJson.sourceFormat).toBe('PLAIN_TEXT')
    expect(malformedJson.warnings.some((w) => w.includes('failed to parse'))).toBe(true)

    const bulletKeywordMd = parseUntrustedResumePreview(
      `## Experience
- Mentored interns on SQL skills and project architecture
- Built a distributed cache`,
    )
    expect(bulletKeywordMd.extractedSkills).toEqual([])
    expect(bulletKeywordMd.extractedClaims).toHaveLength(2)
    expect(bulletKeywordMd.extractedClaims.every((c) => c.section === 'EXPERIENCE')).toBe(true)

    const emptyPreview = parseUntrustedResumePreview('   \n  ')
    expect(emptyPreview.extractedClaims).toHaveLength(0)
    expect(emptyPreview.warnings.some((w) => w.includes('empty'))).toBe(true)
  })

  it('exports JSON Resume and renders accessible HTML templates safely', () => {
    const doc: ResumeDocument = {
      id: 'doc-1',
      ownerName: 'Aarav <script>alert(1)</script>',
      headline: 'Backend Engineering Student',
      contact: {
        email: 'aarav@example.com',
        location: 'Bengaluru',
        links: [{ label: 'GitHub', url: 'https://github.com/aarav' }],
      },
      education: [
        {
          institution: 'NIT',
          degree: 'B.Tech CS',
          period: '2023–2027',
          highlights: ['Operating Systems', 'Databases'],
        },
      ],
      claims: [
        createResumeClaim({
          id: 'c-proj',
          section: 'PROJECT',
          statement: 'Local SQLite Indexer: Deterministic FTS5 search engine.',
          provenance: 'VERIFIED_PROJECT',
          nowIso: NOW,
        }),
        createResumeClaim({
          id: 'c-unverified',
          section: 'SKILL',
          statement: 'Unverified Rust claim',
          provenance: 'UNVERIFIED_CLAIM',
          nowIso: NOW,
        }),
      ],
      versions: [],
      updatedAt: NOW,
    }

    const exported = exportToJsonResume(doc, { nowIso: NOW })
    expect(exported.projects).toHaveLength(1)
    expect(exported.skills).toHaveLength(0) // unverified excluded by default
    expect(exported.meta.provenanceCounts.VERIFIED_PROJECT).toBe(1)

    const classicHtml = renderResumeHtml(doc, 'classic-technical')
    const compactHtml = renderResumeHtml(doc, 'compact-engineering')

    expect(classicHtml).toContain('data-template="classic-technical"')
    expect(compactHtml).toContain('data-template="compact-engineering"')
    expect(classicHtml).not.toContain('<script>alert(1)</script>')
    expect(classicHtml).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(classicHtml).not.toContain('Unverified Rust claim')
  })

  it('produces honest job alignment and truthful tailoring diff without inventing claims or ATS scores', () => {
    const doc: ResumeDocument = {
      id: 'doc-2',
      ownerName: 'Aarav Mehta',
      contact: { links: [] },
      education: [],
      claims: [
        createResumeClaim({
          id: 'c-sql',
          section: 'SKILL',
          statement: 'PostgreSQL and SQLite schema design with FTS5 indexing.',
          provenance: 'DEMONSTRATED_SKILL',
          nowIso: NOW,
        }),
        createResumeClaim({
          id: 'c-ai-k8s',
          section: 'SKILL',
          statement: 'Kubernetes cluster deployment',
          provenance: 'AI_ASSISTED',
          nowIso: NOW,
        }),
      ],
      versions: [],
      updatedAt: NOW,
    }

    const jd = `
      - Design PostgreSQL schemas and optimize SQLite queries
      - Manage production Kubernetes clusters
      - Build Rust embedded firmware (preferred)
    `

    const alignment = analyzeJobAlignment(jd, doc, {
      roleTitle: 'Backend Engineer',
      companyName: 'Acme Systems',
    })

    expect(alignment.matchedStrengths).toHaveLength(1)
    expect(alignment.matchedStrengths[0]!.matchedClaimIds).toEqual(['c-sql'])
    expect(alignment.unverifiedMatches).toHaveLength(1)
    expect(alignment.unverifiedMatches[0]!.claimId).toBe('c-ai-k8s')
    expect(alignment.genuineGaps).toHaveLength(2)
    expect(alignment.honestSummary).not.toMatch(/ATS|%|probability/i)

    const diff = buildTruthfulTailoringDiff(alignment, doc)
    expect(diff.untruthfulFabricationBlocked).toBe(true)
    const highlight = diff.entries.find((e) => e.action === 'HIGHLIGHT')
    expect(highlight?.suggestedFraming).toBe(highlight?.currentStatement)
    const gapNotes = diff.entries.filter((e) => e.action === 'GAP_NOTE')
    expect(gapNotes).toHaveLength(2)
  })

  it('does not falsely match short tokens like Go or UI against unrelated words and handles empty JD', () => {
    const doc: ResumeDocument = {
      id: 'doc-3',
      ownerName: 'Aarav Mehta',
      contact: { links: [] },
      education: [],
      claims: [
        createResumeClaim({
          id: 'c-1',
          section: 'PROJECT',
          statement: 'Built a MongoDB category indexer.',
          provenance: 'VERIFIED_PROJECT',
          nowIso: NOW,
        }),
      ],
      versions: [],
      updatedAt: NOW,
    }

    const alignment = analyzeJobAlignment('- Experience with Go and UI', doc, {
      roleTitle: 'Backend Engineer',
    })
    expect(alignment.matchedStrengths).toHaveLength(0)
    expect(alignment.genuineGaps).toHaveLength(1)

    const emptyAlignment = analyzeJobAlignment('   \n ', doc, {
      roleTitle: 'Backend Engineer',
    })
    expect(emptyAlignment.normalizedRequirements).toHaveLength(0)
    expect(emptyAlignment.honestSummary).toContain('No structured requirements')
  })
})
