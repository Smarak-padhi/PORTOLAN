import { describe, expect, it } from 'vitest'
import {
  KNOWLEDGE_ENTITY_KINDS,
  KNOWLEDGE_RELATION_TYPES,
  buildKnowledgeGraphProjection,
  traverseKnowledgeNeighbors,
  buildEngineeringKnowledgeState,
  PERSONAL_MEMORY_CATEGORIES,
  filterActiveMemories,
  selectMemoriesForPrompt,
  classifyCompanionIntent,
  assembleBoundedContext,
  discoverKnowledgeCollisions,
  applyCollisionDecision,
  COMPANION_TOOL_REGISTRY,
  getCompanionToolsByTier,
  authorizeToolExecution,
  buildExamPreparationWorkflow,
  buildTheoryToProjectWorkflow,
  buildOpportunityPreparationWorkflow,
  buildResumeToInterviewWorkflow,
  buildWeeklyReflection,
  buildDailyCompass,
  type KnowledgeNode,
  type KnowledgeEdge,
  type PersonalMemoryRecord,
  type DemonstratedAbility,
  type SkillEvidenceSummary,
} from '../../index.js'

describe('Phase 7 Companion Domain — Slice 2', () => {
  describe('1. Knowledge Graph Model (21 entity kinds, 10 relations, bounded traversal)', () => {
    it('defines all 21 entity kinds and all 10 relation types', () => {
      expect(KNOWLEDGE_ENTITY_KINDS).toHaveLength(21)
      expect(new Set(KNOWLEDGE_ENTITY_KINDS).size).toBe(21)
      expect(KNOWLEDGE_RELATION_TYPES).toHaveLength(10)
      expect(new Set(KNOWLEDGE_RELATION_TYPES).size).toBe(10)
    })

    it('caps traversal depth at 3, bounds node count, and drops dangling/inferred edges when requested', () => {
      const nodes: KnowledgeNode[] = [
        { id: 'n0', kind: 'CONCEPT', label: 'Dynamic Programming' },
        { id: 'n1', kind: 'DSA_TOPIC', label: 'DP Patterns' },
        { id: 'n2', kind: 'DSA_PROBLEM', label: 'Coin Change' },
        { id: 'n3', kind: 'SKILL', label: 'State Transition Modeling' },
        { id: 'n4', kind: 'PROJECT', label: 'Route Optimizer' },
      ]
      const edges: KnowledgeEdge[] = [
        {
          id: 'e1',
          sourceId: 'n0',
          targetId: 'n1',
          relation: 'PREREQUISITE_OF',
          provenance: 'VERIFIED_REFERENCE',
        },
        {
          id: 'e2',
          sourceId: 'n1',
          targetId: 'n2',
          relation: 'SUPPORTS_SKILL',
          provenance: 'USER_CREATED',
        },
        {
          id: 'e3',
          sourceId: 'n2',
          targetId: 'n3',
          relation: 'EVIDENCED_BY',
          provenance: 'VERIFIED_REFERENCE',
        },
        {
          id: 'e4',
          sourceId: 'n3',
          targetId: 'n4',
          relation: 'APPLIED_IN_PROJECT',
          provenance: 'INFERRED_SUGGESTION',
        },
        {
          id: 'e_dangling',
          sourceId: 'n4',
          targetId: 'missing_node',
          relation: 'ALIGNS_WITH_GOAL',
          provenance: 'VERIFIED_REFERENCE',
        },
      ]

      // Request depth 10 -> clamped to 3
      const traversal = traverseKnowledgeNeighbors({
        nodes,
        edges,
        startNodeId: 'n0',
        maxDepth: 10,
      })
      expect(traversal.maxDepthApplied).toBe(3)
      expect(traversal.neighbors.map((n) => n.node.id)).toEqual(['n1', 'n2', 'n3'])
      expect(traversal.neighbors.every((n) => n.depth <= 3)).toBe(true)

      // Bounded maxNodes = 2
      const bounded = traverseKnowledgeNeighbors({
        nodes,
        edges,
        startNodeId: 'n0',
        maxDepth: 3,
        maxNodes: 2,
      })
      expect(bounded.neighbors).toHaveLength(1)
      expect(bounded.truncated).toBe(true)

      // Projection excluding inferred edges & dropping dangling edge
      const projection = buildKnowledgeGraphProjection({
        nodes,
        edges,
        includeInferred: false,
      })
      expect(projection.edges.some((e) => e.id === 'e4')).toBe(false)
      expect(projection.edges.some((e) => e.id === 'e_dangling')).toBe(false)
    })
  })

  describe('2. Engineering Knowledge State & Contradictory Evidence', () => {
    it('never promotes weak/assisted/failed observations into mastery and flags contradictions', () => {
      const demos: DemonstratedAbility[] = [
        {
          id: 'd1',
          skillId: 'skill_graphs',
          evidenceLevel: 'INDEPENDENTLY_DEMONSTRATED',
          assistanceLevel: 0,
          outcome: 'PASS',
          sourceKind: 'DSA',
          artifactRef: 'dsa:bfs-1',
          verifiedAt: '2026-12-01T10:00:00Z',
        },
        {
          id: 'd2',
          skillId: 'skill_graphs',
          evidenceLevel: 'INDEPENDENTLY_DEMONSTRATED',
          assistanceLevel: 0,
          outcome: 'FAIL',
          sourceKind: 'ASSESSMENT',
          artifactRef: 'exam:q3',
          verifiedAt: '2026-12-10T10:00:00Z',
        },
        {
          id: 'd3',
          skillId: 'skill_dp',
          evidenceLevel: 'APPLIED_UNFAMILIAR',
          assistanceLevel: 2, // assisted! must NOT promote to APPLIED_UNFAMILIAR
          outcome: 'PASS',
          sourceKind: 'DSA',
          artifactRef: 'dsa:dp-1',
          verifiedAt: '2026-12-11T10:00:00Z',
        },
      ]

      const state = buildEngineeringKnowledgeState({
        skills: [
          { id: 'skill_graphs', name: 'Graph Traversal', domain: 'Algorithms', evidenceLevel: 'EXPOSED' },
          { id: 'skill_dp', name: 'Dynamic Programming', domain: 'Algorithms', evidenceLevel: 'EXPOSED' },
        ],
        demonstrations: demos,
        concepts: [
          { id: 'skill_dp', title: 'Dynamic Programming', domain: 'Algorithms', prerequisites: ['skill_recursion'] },
        ],
      })

      const graphs = state.find((s) => s.skillId === 'skill_graphs')!
      expect(graphs.verifiedLevel).toBe('INDEPENDENTLY_DEMONSTRATED')
      expect(graphs.contradictoryEvidence).toBe(true)
      expect(graphs.uncertainty).toBe('HIGH')
      expect(graphs.failCount).toBe(1)

      const dp = state.find((s) => s.skillId === 'skill_dp')!
      expect(dp.verifiedLevel).toBe('GUIDED_SOLVED') // never promoted to APPLIED_UNFAMILIAR
      expect(dp.prerequisiteReadiness).toBe('BLOCKED')
      expect(dp.missingPrerequisites).toEqual(['skill_recursion'])
      expect(dp.uncertainty).toBe('HIGH')
    })
  })

  describe('3. Personal Memory Model & Sensitivity Filtering', () => {
    const baseMemories: PersonalMemoryRecord[] = [
      {
        id: 'm1',
        category: 'LEARNING_PREFERENCE',
        content: 'Prefer concise Socratic hints before full explanations.',
        origin: 'USER_EXPLICIT',
        scope: 'STUDY',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-10T00:00:00Z',
        verificationStatus: 'VERIFIED',
        sensitivity: 'PUBLIC_SAFE',
        retentionPolicy: 'PERSISTENT',
        disabled: false,
        deleted: false,
      },
      {
        id: 'm2',
        category: 'SCHEDULE_CONSTRAINT',
        content: 'Family medical appointment every Thursday 4pm.',
        origin: 'USER_EXPLICIT',
        scope: 'GLOBAL',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-11T00:00:00Z',
        verificationStatus: 'VERIFIED',
        sensitivity: 'SENSITIVE',
        retentionPolicy: 'PERSISTENT',
        disabled: false,
        deleted: false,
      },
      {
        id: 'm3',
        category: 'PROJECT_CONTEXT',
        content: 'Local repo path C:/Users/dev/secret-repo.',
        origin: 'SYSTEM_OBSERVED',
        scope: 'PROJECTS',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-12T00:00:00Z',
        verificationStatus: 'VERIFIED',
        sensitivity: 'LOCAL_ONLY',
        retentionPolicy: 'PERSISTENT',
        disabled: false,
        deleted: false,
      },
      {
        id: 'm4',
        category: 'PERSONAL_NOTE',
        content: 'Deleted note.',
        origin: 'USER_EXPLICIT',
        scope: 'GLOBAL',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-12T00:00:00Z',
        verificationStatus: 'VERIFIED',
        sensitivity: 'PUBLIC_SAFE',
        retentionPolicy: 'PERSISTENT',
        disabled: false,
        deleted: true,
      },
      {
        id: 'm5',
        category: 'STUDY_HABIT',
        content: 'Disabled habit.',
        origin: 'USER_EXPLICIT',
        scope: 'STUDY',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-12T00:00:00Z',
        verificationStatus: 'VERIFIED',
        sensitivity: 'PUBLIC_SAFE',
        retentionPolicy: 'PERSISTENT',
        disabled: true,
        deleted: false,
      },
      {
        id: 'm6',
        category: 'GAP_OR_STRUGGLE',
        content: 'Expired session note.',
        origin: 'SYSTEM_OBSERVED',
        scope: 'DSA',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
        verificationStatus: 'UNVERIFIED',
        sensitivity: 'PUBLIC_SAFE',
        retentionPolicy: 'EXPIRING',
        expiresAt: '2026-12-05T00:00:00Z',
        disabled: false,
        deleted: false,
      },
    ]

    it('defines all 10 memory categories', () => {
      expect(PERSONAL_MEMORY_CATEGORIES).toHaveLength(10)
      expect(new Set(PERSONAL_MEMORY_CATEGORIES).size).toBe(10)
    })

    it('excludes deleted, disabled, expired, and disabled-category memories', () => {
      const active = filterActiveMemories(baseMemories, {
        nowIso: '2026-12-15T00:00:00Z',
        disabledCategories: ['PROJECT_CONTEXT'],
      })
      expect(active.map((m) => m.id)).toEqual(['m1', 'm2'])
    })

    it('excludes SENSITIVE and LOCAL_ONLY memories from CLOUD_BYOK prompts', () => {
      const cloud = selectMemoriesForPrompt(baseMemories, {
        destination: 'CLOUD_BYOK',
        nowIso: '2026-12-15T00:00:00Z',
      })
      expect(cloud.selected.map((m) => m.id)).toEqual(['m1'])
      expect(cloud.excludedCount).toBe(5)

      const local = selectMemoriesForPrompt(baseMemories, {
        destination: 'LOCAL',
        nowIso: '2026-12-15T00:00:00Z',
      })
      expect(local.selected.map((m) => m.id)).toEqual(['m3', 'm1'])
    })
  })

  describe('4. Intent Routing, Context Budget & Knowledge Collisions', () => {
    it('routes companion queries deterministically across all 8 intents and GENERAL fallback', () => {
      expect(classifyCompanionIntent('Prepare my exam prep and spaced repetition flashcards').intent).toBe('STUDY_EXAM')
      expect(classifyCompanionIntent('Analyze my recurring DSA mistake in dynamic programming').intent).toBe('DSA_MISTAKES')
      expect(classifyCompanionIntent('Draft an ADR for this project architecture decision').intent).toBe('PROJECT_ADR')
      expect(classifyCompanionIntent('Check hackathon deadline on opportunity radar').intent).toBe('OPPORTUNITY_RADAR')
      expect(classifyCompanionIntent('Review resume claims before my mock interview').intent).toBe('CAREER_RESUME_INTERVIEW')
      expect(classifyCompanionIntent('How should I prepare for my system design interview?').intent).toBe('CAREER_RESUME_INTERVIEW')
      expect(classifyCompanionIntent('What do you remember in my personal memory preferences?').intent).toBe('MEMORY')
      expect(classifyCompanionIntent('Open daily compass: what should i do today?').intent).toBe('DAILY_COMPASS')
      expect(classifyCompanionIntent('Show my weekly reflection for this week').intent).toBe('WEEKLY_REFLECTION')
      expect(classifyCompanionIntent('   ').intent).toBe('GENERAL')
    })

    it('enforces context budget, preserves citations, and reports missingContext', () => {
      const empty = assembleBoundedContext('exam', [], 5, 500, {
        expectedKinds: ['CONCEPT'],
      })
      expect(empty.items).toHaveLength(0)
      expect(empty.missingContext.length).toBeGreaterThanOrEqual(2)

      const assembled = assembleBoundedContext(
        'raft consensus',
        [
          {
            id: 's1',
            kind: 'CONCEPT',
            title: 'Raft Consensus',
            content: 'Leader election and log replication ensure safety.',
            sourceRef: 'course:dist-sys:raft',
            sensitivity: 'PUBLIC_SAFE',
          },
          {
            id: 's2',
            kind: 'ADR',
            title: 'Local Secret Key',
            content: 'Private path info.',
            sourceRef: 'adr:local',
            sensitivity: 'LOCAL_ONLY',
          },
          {
            id: 's3',
            kind: 'CONCEPT',
            title: 'Paxos',
            content: 'Another consensus protocol with very long explanation that will exceed remaining chars.',
            sourceRef: 'course:dist-sys:paxos',
            sensitivity: 'PUBLIC_SAFE',
          },
        ],
        2,
        80,
        { destination: 'CLOUD_BYOK', expectedKinds: ['ADR'] }
      )

      expect(assembled.citations).toContain('course:dist-sys:raft')
      expect(assembled.totalChars).toBeLessThanOrEqual(80)
      expect(assembled.missingContext.some((m) => m.includes('CLOUD_BYOK'))).toBe(true)
      expect(assembled.missingContext.some((m) => m.includes('ADR'))).toBe(true)
      expect(assembled.missingContext.some((m) => m.includes('omitted by budget'))).toBe(false)
    })

    it('discovers cross-workspace knowledge collisions with provenance and accept/dismiss support', () => {
      const collisions = discoverKnowledgeCollisions({
        academicConcepts: [{ id: 'c1', title: 'Graph Shortest Paths' }],
        dsaTopics: [{ id: 't1', title: 'Graph Algorithms & Dijkstra', linkedSkillIds: ['sk_graph'] }],
        projects: [{ id: 'p1', title: 'Campus Graph Router', skillIds: ['sk_graph'] }],
        skills: [{ id: 'sk_graph', name: 'Graph Routing' }],
        jobs: [{ id: 'j1', title: 'Backend Graph Engineer', requiredSkillIds: ['sk_graph'] }],
        adrs: [{ id: 'a1', projectId: 'p1', title: 'Caching Trade-off', tradeOffs: 'Latency vs memory' }],
        interviews: [{ id: 'i1', title: 'System Design Caching Interview' }],
        mistakes: [{ id: 'mk1', category: 'Graph Cycle', description: 'Forgot visited set in caching traversal', conceptId: 'sk_graph' }],
        opportunities: [{ id: 'o1', title: 'Distributed Graph Hackathon', matchedSkillIds: ['sk_graph'] }],
      })

      const pairKinds = new Set(collisions.map((c) => c.pairKind))
      expect(pairKinds.has('ACADEMIC_DSA')).toBe(true)
      expect(pairKinds.has('DSA_SKILL')).toBe(true)
      expect(pairKinds.has('PROJECT_SKILL')).toBe(true)
      expect(pairKinds.has('SKILL_JOB')).toBe(true)
      expect(pairKinds.has('ADR_INTERVIEW')).toBe(true)
      expect(pairKinds.has('DSA_MISTAKE_SKILL')).toBe(true)
      expect(pairKinds.has('OPPORTUNITY_PROJECT')).toBe(true)

      const firstId = collisions[0]!.id
      const updated = applyCollisionDecision(collisions, firstId, 'ACCEPTED')
      expect(updated.find((c) => c.id === firstId)?.status).toBe('ACCEPTED')
      const dismissed = applyCollisionDecision(updated, firstId, 'DISMISSED')
      expect(dismissed.find((c) => c.id === firstId)?.status).toBe('DISMISSED')
    })
  })

  describe('5. Tool Registry & Deterministic Authorization', () => {
    it('separates tools into all 4 tiers and enforces deterministic authorization', () => {
      expect(getCompanionToolsByTier('READ_ONLY').length).toBeGreaterThan(0)
      expect(getCompanionToolsByTier('PROPOSE').length).toBeGreaterThan(0)
      expect(getCompanionToolsByTier('USER_APPROVED_WRITE').length).toBeGreaterThan(0)
      expect(getCompanionToolsByTier('EXTERNAL_ACTION').length).toBeGreaterThan(0)
      expect(COMPANION_TOOL_REGISTRY.length).toBeGreaterThanOrEqual(10)

      expect(authorizeToolExecution({ toolId: 'read_knowledge_graph' }).allowed).toBe(true)
      expect(authorizeToolExecution({ toolId: 'propose_study_plan' }).allowed).toBe(true)

      // Model request cannot bypass user approval for writes
      const writeDenied = authorizeToolExecution({
        toolId: 'write_personal_memory',
        requestedByModel: true,
        userApproved: false,
      })
      expect(writeDenied.allowed).toBe(false)
      expect(writeDenied.reason).toBe('USER_APPROVAL_REQUIRED')

      expect(
        authorizeToolExecution({ toolId: 'write_personal_memory', userApproved: true }).allowed
      ).toBe(true)

      // External action requires BOTH userApproved and externalConsentGranted
      const extNoConsent = authorizeToolExecution({
        toolId: 'send_cloud_byok_prompt',
        userApproved: true,
        externalConsentGranted: false,
        requestedByModel: true,
      })
      expect(extNoConsent.allowed).toBe(false)
      expect(extNoConsent.reason).toBe('EXTERNAL_CONSENT_REQUIRED')

      const extAllowed = authorizeToolExecution({
        toolId: 'send_cloud_byok_prompt',
        userApproved: true,
        externalConsentGranted: true,
      })
      expect(extAllowed.allowed).toBe(true)

      expect(authorizeToolExecution({ toolId: 'nonexistent_tool' }).reason).toBe('UNKNOWN_TOOL')
    })
  })

  describe('6. Workflows A-E', () => {
    const sampleSummaries: SkillEvidenceSummary[] = [
      {
        skillId: 'sk1',
        skillName: 'Consensus',
        domain: 'Distributed Systems',
        verifiedLevel: 'GUIDED_SOLVED',
        effectiveLevel: 'GUIDED_SOLVED',
        activeOverride: null,
        attemptCount: 2,
        unassistedPassCount: 0,
        crutchVelocityDetected: true,
        lastAssessedAt: '2026-12-10T00:00:00Z',
      },
    ]

    it('Workflow A: builds bounded exam preparation plan grounded in gaps', () => {
      const wf = buildExamPreparationWorkflow({
        examTitle: 'Distributed Systems Final',
        examDateIso: '2026-12-22',
        daysRemaining: 2,
        availableMinutesPerDay: 40,
        syllabusConcepts: [
          { conceptId: 'sk1', title: 'Consensus' },
          { conceptId: 'c2', title: 'Vector Clocks' },
        ],
        evidenceSummaries: sampleSummaries,
        dueFlashcardsCount: 10,
      })
      expect(wf.workflowKind).toBe('EXAM_PREPARATION')
      expect(wf.urgentGaps).toHaveLength(2)
      expect(wf.studyBlocks.length).toBeGreaterThanOrEqual(1)
    })

    it('Workflow B: connects theory to projects with prerequisite honesty', () => {
      const wf = buildTheoryToProjectWorkflow({
        conceptId: 'sk1',
        conceptTitle: 'Consensus',
        domain: 'Distributed Systems',
        verifiedLevel: 'GUIDED_SOLVED',
        candidateProjects: [
          {
            id: 'p1',
            title: 'Mini Raft',
            domain: 'Distributed Systems',
            stage: 'DESIGNING',
            decisionIds: [],
          },
        ],
      })
      expect(wf.workflowKind).toBe('THEORY_TO_PROJECT')
      expect(wf.readyForApplication).toBe(false)
      expect(wf.prerequisiteWarning).toBeTruthy()
      expect(wf.matchedProjects).toHaveLength(1)
    })

    it('Workflow C: builds opportunity preparation plan', () => {
      const wf = buildOpportunityPreparationWorkflow({
        opportunityId: 'opp1',
        title: 'Systems Hackathon',
        kind: 'HACKATHON',
        requiredSkillIds: ['sk1', 'sk2'],
        evidenceSummaries: sampleSummaries,
        availableMinutesTotal: 60,
      })
      expect(wf.workflowKind).toBe('OPPORTUNITY_PREPARATION')
      expect(wf.readinessLevel).toBe('EARLY_STAGE')
      expect(wf.skillGaps).toHaveLength(2)
      expect(wf.prepSteps.length).toBeGreaterThan(0)
    })

    it('Workflow D: flags unverified resume claims and links ADRs', () => {
      const wf = buildResumeToInterviewWorkflow({
        targetRole: 'Backend Engineer',
        resumeClaims: [
          { id: 'rc1', statement: 'Built Raft consensus engine', verified: false },
        ],
        adrs: [
          {
            id: 'adr1',
            projectId: 'p1',
            title: 'Use SQLite WAL',
            context: 'Local-first storage',
            chosenOption: 'SQLite WAL',
            rejectedAlternatives: ['JSON files'],
            tradeOffs: 'Single-writer lock vs zero-config reliability',
          },
        ],
        dsaWeaknesses: [{ category: 'OFF_BY_ONE', count: 3 }],
        interviewTopics: ['Storage Engines'],
      })
      expect(wf.workflowKind).toBe('RESUME_TO_INTERVIEW')
      expect(wf.unverifiedClaims).toHaveLength(1)
      expect(wf.honestyWarnings.length).toBeGreaterThan(0)
      expect(wf.adrTalkingPoints).toHaveLength(1)
    })

    it('Workflow E: builds weekly reflection without artificial productivity scores', () => {
      const wf = buildWeeklyReflection({
        weekStartIso: '2026-12-08',
        weekEndIso: '2026-12-15',
        activities: [
          {
            id: 'a1',
            kind: 'DSA',
            targetId: 'prob-1',
            assistanceLevel: 0,
            durationMinutes: 45,
            occurredAt: '2026-12-10T10:00:00Z',
          },
        ],
        demonstrations: [
          {
            id: 'd1',
            skillId: 'sk1',
            evidenceLevel: 'INDEPENDENTLY_DEMONSTRATED',
            assistanceLevel: 0,
            outcome: 'PASS',
            sourceKind: 'DSA',
            artifactRef: 'dsa:1',
            verifiedAt: '2026-12-10T10:45:00Z',
          },
        ],
        mistakes: [
          {
            id: 'mk1',
            domain: 'DSA',
            category: 'BOUNDARY',
            description: 'Loop bound',
            resolvedUnassisted: true,
            occurredAt: '2026-12-09T10:00:00Z',
          },
        ],
        completedCompassTitles: ['Review 5 due flashcards'],
        activeGoals: [
          {
            id: 'g1',
            title: 'Master Graph Algorithms',
            domain: 'DSA',
            status: 'ACTIVE',
            linkedSkillIds: ['sk1'],
          },
        ],
      })

      expect(wf.workflowKind).toBe('WEEKLY_REFLECTION')
      expect(wf.totalMinutesInvested).toBe(45)
      expect(wf.unassistedPassCount).toBe(1)
      expect(wf.resolvedMistakeCount).toBe(1)
      expect('productivityScore' in wf).toBe(false)
    })
  })

  describe('7. Daily Compass Time-Budget & Conflict Planning', () => {
    it('supports ACCEPTED/COMPLETED dispositions, time budgets, and conflict detection without auto-rescheduling', () => {
      const summary = buildDailyCompass({
        dueFlashcardsCount: 10,
        dueSubjects: ['OS'],
        evidenceSummaries: [],
        recentSessions: [{ id: 's1', title: 'Virtual Memory', updatedAt: '2026-12-14T10:00:00Z' }],
        upcomingAssignments: [{ id: 'a1', title: 'Lab 3' }],
        userPriorities: ['Finish Lab 3'],
        dispositions: {
          compass_due_flashcards: 'COMPLETED',
          compass_assignment_a1: 'ACCEPTED',
        },
        availableMinutesToday: 30,
        commitments: [
          {
            id: 'c1',
            title: 'Algorithms Lecture',
            startIso: '2026-12-18T10:00:00Z',
            endIso: '2026-12-18T11:30:00Z',
          },
          {
            id: 'c2',
            title: 'Study Group',
            startIso: '2026-12-18T11:00:00Z',
            endIso: '2026-12-18T12:00:00Z',
          },
        ],
      })

      expect(summary.timeBudget.availableMinutesToday).toBe(30)
      expect(summary.timeBudget.withinBudget).toBe(false)
      expect(summary.timeBudget.deferredItemIds.length).toBeGreaterThan(0)
      expect(summary.timeConflicts.some((c) => c.kind === 'OVERLAPPING_COMMITMENTS')).toBe(true)
      expect(summary.timeConflicts.some((c) => c.kind === 'BUDGET_EXCEEDED')).toBe(true)
      expect(summary.timeConflicts.every((c) => c.autoRescheduled === false)).toBe(true)
      expect(
        summary.recommendations.find((r) => r.id === 'compass_assignment_a1')?.disposition
      ).toBe('ACCEPTED')
      expect(
        summary.recommendations.find((r) => r.id === 'compass_due_flashcards')?.disposition
      ).toBe('COMPLETED')
    })

    it('detects nested overlapping commitments and caps exam flashcard minutes to available budget', () => {
      const nested = buildDailyCompass({
        dueFlashcardsCount: 0,
        dueSubjects: [],
        evidenceSummaries: [],
        recentSessions: [],
        upcomingAssignments: [],
        userPriorities: [],
        dispositions: {},
        commitments: [
          { id: 'c1', title: 'Deep Work Block', startIso: '2026-12-18T09:00:00Z', endIso: '2026-12-18T12:00:00Z' },
          { id: 'c2', title: 'Standup', startIso: '2026-12-18T09:30:00Z', endIso: '2026-12-18T10:00:00Z' },
          { id: 'c3', title: 'Lab', startIso: '2026-12-18T10:30:00Z', endIso: '2026-12-18T11:00:00Z' },
        ],
      })
      const overlaps = nested.timeConflicts.filter((c) => c.kind === 'OVERLAPPING_COMMITMENTS')
      expect(overlaps).toHaveLength(2)
      expect(overlaps.some((c) => c.involvedIds.includes('c3'))).toBe(true)

      const tightExam = buildExamPreparationWorkflow({
        examTitle: 'OS Quiz',
        examDateIso: '2026-12-19',
        daysRemaining: 1,
        availableMinutesPerDay: 10,
        syllabusConcepts: [{ conceptId: 'c1', title: 'Paging' }],
        evidenceSummaries: [],
        dueFlashcardsCount: 20,
      })
      expect(tightExam.flashcardReviewMinutes).toBe(10)

      const nanBudget = selectMemoriesForPrompt(
        [
          {
            id: 'm1',
            category: 'STUDY_HABIT',
            content: 'Morning study',
            origin: 'USER_EXPLICIT',
            scope: 'GLOBAL',
            createdAt: '2026-12-01T00:00:00Z',
            updatedAt: '2026-12-01T00:00:00Z',
            verificationStatus: 'VERIFIED',
            sensitivity: 'PUBLIC_SAFE',
            retentionPolicy: 'PERSISTENT',
            disabled: false,
            deleted: false,
          },
        ],
        { destination: 'LOCAL', maxItems: Number.NaN, maxChars: Number.NaN }
      )
      expect(nanBudget.selected).toHaveLength(1)
    })
  })
})
