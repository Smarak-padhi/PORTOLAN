import { describe, it, expect } from 'vitest'
import {
  STARTER_PROJECT_CATALOGUE,
  advanceDesignMentorSession,
  assessDefenseResponse,
  buildAdrFromMentorSession,
  buildCodeTour,
  buildCodebaseWalkthrough,
  buildDailyCompass,
  buildImplementationBrief,
  buildMermaidArchitectureDiagram,
  buildPortfolioRecord,
  completeMilestone,
  createDesignMentorSession,
  createProjectPlanFromDossier,
  diagnoseStalledProjects,
  generateDefenseQuestions,
  generateProblemAwareApproaches,
  personalizeProjectDiscovery,
  recordProjectRetrospective,
  reviseAdr,
  type RepoIndexSummary,
} from '../../index.js'

describe('Phase 4 Domain — Project Studio (Slices A–F)', () => {
  it('Slice A: starter catalogue covers all 7 core disciplines and 4 difficulty tiers with 3 variations each', () => {
    expect(STARTER_PROJECT_CATALOGUE.length).toBeGreaterThanOrEqual(12)
    const disciplines = new Set(STARTER_PROJECT_CATALOGUE.map((d) => d.discipline))
    for (const req of [
      'CS',
      'AI_ML',
      'DATA_SCIENCE',
      'CYBERSECURITY',
      'IOT_EMBEDDED',
      'ELECTRONICS',
      'WEB_MOBILE',
    ]) {
      expect(disciplines.has(req)).toBe(true)
    }

    const difficulties = new Set(STARTER_PROJECT_CATALOGUE.map((d) => d.difficulty))
    for (const diff of ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'RESEARCH']) {
      expect(difficulties.has(diff as any)).toBe(true)
    }

    for (const d of STARTER_PROJECT_CATALOGUE) {
      expect(d.variations.LEARNING).toBeDefined()
      expect(d.variations.PORTFOLIO).toBeDefined()
      expect(d.variations.AMBITIOUS).toBeDefined()
      expect(d.dsaTransferLinks.length).toBeGreaterThan(0)
    }
  })

  it('Slice A: deterministic personalization respects zero-cost budget and DSA bridge', () => {
    const recs = personalizeProjectDiscovery({
      engineeringDomain: 'Embedded Systems',
      interests: ['ring-buffer', 'crc'],
      weeklyAvailableHours: 4,
      budgetConstraint: 'ZERO',
      demonstratedSkills: [],
      solvedDsaProblemIds: ['rotate-array-k'],
      existingProjectIds: [],
    })

    expect(recs.length).toBeGreaterThan(0)
    for (const r of recs) {
      const costText = r.dossier.hardwareCostConstraints.toLowerCase()
      expect(costText.includes('zero cost') || costText.includes('$0')).toBe(true)
    }
    const iotTop = recs.find((r) => r.dossier.id === 'iot-offline-sensor-logger')
    expect(iotTop).toBeDefined()
    expect(iotTop!.dsaBridgeReady).toBe(true)
    expect(iotTop!.recommendedVariation).toBe('LEARNING')
  })

  it('Slice B: problem-aware mentor avoids forcing React/FastAPI/cloud on embedded problems and supports consulting skip', () => {
    const approaches = generateProblemAwareApproaches(
      'Build a battery-powered ESP32 I2C sensor logger',
      'IOT_EMBEDDED',
      ['< 64KB RAM', 'offline-only']
    )
    expect(approaches.length).toBeGreaterThanOrEqual(2)
    const names = approaches.map((a) => a.name).join(' ')
    expect(names).not.toMatch(/React|FastAPI|Microservices/i)

    const consulting = createDesignMentorSession({
      id: 'm1',
      projectId: 'p1',
      mode: 'CONSULTING',
      problemStatement: 'Offline local search index',
      discipline: 'CS',
      usersAndConstraints: ['zero cloud', 'sub-20ms'],
    })
    expect(consulting.currentStep).toBe('VIABLE_APPROACHES')
    expect(consulting.skippedSteps.length).toBe(3)

    const afterChoice = advanceDesignMentorSession(consulting, {
      chosenApproachId: consulting.viableApproaches[0].id,
      studentRationale: 'Single-process SQLite/index fits offline constraint.',
    })
    expect(afterChoice.counterfactualPrompt).toMatch(/Counterfactual/i)

    const afterCounterfactual = advanceDesignMentorSession(afterChoice, {
      counterfactualResponse: 'Shard posting lists to bound RAM below 128MB.',
    })
    const adr = buildAdrFromMentorSession(afterCounterfactual, 'adr-1')
    expect(adr.status).toBe('REVISED')
    expect(adr.revisionHistory.length).toBe(1)

    const revised = reviseAdr(adr, {
      newApproach: 'Memory-mapped posting segments',
      trigger: 'Corpus grew 10x',
      reasoning: 'Avoids loading full postings into heap.',
    })
    expect(revised.revisionHistory.length).toBe(2)
  })

  it('Slice C: enforces manual + evidence-linked milestone completion and diagnoses stalled projects for Daily Compass', () => {
    const dossier = STARTER_PROJECT_CATALOGUE[0]
    const project = createProjectPlanFromDossier({
      id: 'proj-1',
      dossier,
      variation: 'PORTFOLIO',
      nowIso: '2026-12-01T10:00:00Z',
    })

    // Cannot complete solely from AI-generated code
    expect(() =>
      completeMilestone(project, project.milestones[0].id, {
        evidenceRef: 'ai-gen-draft',
        manualVerificationConfirmed: false,
        aiAssistedOnly: true,
      })
    ).toThrow(/EVIDENCE_HONESTY_VIOLATION/)

    // Cannot complete m2 before m1
    expect(() =>
      completeMilestone(project, project.milestones[1].id, {
        evidenceRef: 'commit-abc',
        manualVerificationConfirmed: true,
      })
    ).toThrow(/DEPENDENCY_INCOMPLETE/)

    const afterM1 = completeMilestone(project, project.milestones[0].id, {
      evidenceRef: 'adr-1',
      manualVerificationConfirmed: true,
      nowIso: '2026-12-02T10:00:00Z',
    })
    expect(afterM1.milestones[0].status).toBe('DONE')

    const withRetro = recordProjectRetrospective(afterM1, {
      whatWorked: 'DAG cycle check caught self-loops early.',
      whatBroke: 'Initial JSON schema lacked version field.',
      architecturalLessons: 'Always version persisted schemas.',
      nextTimeChange: 'Write property tests earlier.',
    })
    expect(withRetro.retrospective?.architecturalLessons).toContain('version')

    const rescue = diagnoseStalledProjects([afterM1], '2026-12-10T10:00:00Z', 5)
    expect(rescue.length).toBe(1)
    expect(rescue[0].daysInactive).toBe(8)

    const compass = buildDailyCompass({
      dueFlashcardsCount: 0,
      dueSubjects: [],
      evidenceSummaries: [],
      recentSessions: [],
      upcomingAssignments: [],
      userPriorities: [],
      dispositions: {},
      projectPrerequisites: [
        { projectId: afterM1.id, projectTitle: afterM1.title, conceptTitle: 'graphs' },
      ],
      stalledProjects: [
        {
          projectId: rescue[0].projectId,
          projectTitle: rescue[0].projectTitle,
          daysInactive: rescue[0].daysInactive,
          nextAction: rescue[0].nextManageableAction,
        },
      ],
    })
    expect(compass.recommendations.some((r) => r.kind === 'PROJECT_RESCUE' && r.targetSurface === 'PROJECTS')).toBe(true)
    expect(compass.recommendations.some((r) => r.kind === 'PROJECT_PREREQUISITE')).toBe(true)
  })

  it('Slice E & F: generates 8-question walkthrough, .tours JSON, Mermaid diagram, bounded brief, defense & portfolio', () => {
    const dossier = STARTER_PROJECT_CATALOGUE[0]
    const project = createProjectPlanFromDossier({
      id: 'proj-2',
      dossier,
      variation: 'LEARNING',
    })

    const fakeRepo: RepoIndexSummary = {
      id: 'repo-1',
      projectId: project.id,
      repoPath: '/tmp/sample',
      indexedAt: '2026-12-17T00:00:00Z',
      isStale: false,
      languages: [{ language: 'TypeScript', fileCount: 5 }],
      frameworks: [{ name: 'Vitest', evidence: 'package.json', confidence: 'VERIFIED_FACT' }],
      manifests: [{ filePath: 'package.json', kind: 'npm/package.json', dependencies: ['better-sqlite3'], devDependencies: ['vitest'] }],
      entryPoints: [{ filePath: 'src/index.ts', reason: 'Standard entry', confidence: 'HEURISTIC_INTERPRETATION' }],
      components: [{ name: 'src', rootPath: 'src', role: 'Primary source module', confidence: 'HEURISTIC_INTERPRETATION', citations: [{ filePath: 'src/index.ts' }] }],
      tests: ['src/index.test.ts'],
      docs: ['README.md'],
      symbols: [{ name: 'runScheduler', kind: 'FUNCTION', filePath: 'src/index.ts', line: 12 }],
      stats: { filesScanned: 6, filesSkippedSecret: 1, filesSkippedLimit: 0, totalBytesRead: 2048, truncated: false },
      warnings: [],
    }

    const walkthrough = buildCodebaseWalkthrough(fakeRepo)
    expect(walkthrough.length).toBe(8)
    expect(walkthrough.some((w) => w.questionId === 'SECURITY_ASSUMPTIONS' && w.answer.includes('1 sensitive'))).toBe(true)

    const tour = buildCodeTour(fakeRepo, project.title)
    expect(tour.$schema).toContain('codetour')
    expect(tour.steps.length).toBeGreaterThan(0)

    const mermaid = buildMermaidArchitectureDiagram(fakeRepo)
    expect(mermaid).toContain('flowchart TD')
    expect(mermaid).toContain('src/index.ts')

    const brief = buildImplementationBrief({ project, repo: fakeRepo, adrs: [] })
    expect(brief.markdown).toContain('SECURITY BOUNDARY')

    const questions = generateDefenseQuestions({ project, adrs: [], repo: fakeRepo })
    expect(questions.length).toBe(10)

    const strongAssessment = assessDefenseResponse({
      id: 'def-1',
      projectId: project.id,
      question: questions[0],
      responseText:
        'We chose a deterministic DAG scheduler because students need offline cycle detection. The trade-off is single-writer SQLite concurrency, which we mitigate via WAL mode and transaction boundaries. A key risk is large cyclic graphs, so we validate edges in O(V+E) before commit.',
      provenance: 'INDEPENDENT',
    })
    expect(strongAssessment.overallVerdict).toBe('STRONG')

    const portfolio = buildPortfolioRecord({
      project,
      adrs: [],
      assessments: [strongAssessment],
      editableNotes: 'Verified with unit tests.',
    })
    expect(portfolio.averageDefenseScore).toBeGreaterThan(3.5)
    expect(portfolio.provenance).toBe('INDEPENDENT')
  })
})
