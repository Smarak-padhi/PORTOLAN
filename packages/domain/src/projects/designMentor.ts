/**
 * Portolan Project Studio — Engineering Design Mentor & ADR Decision Memory
 *
 * Interactive 10-step architecture mentorship workflow:
 * 1. CLARIFY_PROBLEM -> 2. USERS_AND_CONSTRAINTS -> 3. FUNCTIONAL_AND_NFRS ->
 * 4. VIABLE_APPROACHES -> 5. STUDENT_CHOICE_AND_RATIONALE -> 6. TRADEOFFS ->
 * 7. COUNTERFACTUAL_CONSTRAINT -> 8. DECISION_REVISION -> 9. RECORD_ADR -> 10. COMPLETE
 *
 * Supports MENTORSHIP (Socratic, all steps) and CONSULTING (direct, skippable) modes.
 * Problem-aware recommendations: never forces React/FastAPI/microservices/cloud by default.
 */

import type {
  ArchitectureApproach,
  ArchitectureDecisionRecord,
  DesignMentorMode,
  DesignMentorSession,
  DesignMentorStepKind,
  ProjectDiscipline,
} from './types.js'

export const DESIGN_MENTOR_STEPS: readonly DesignMentorStepKind[] = [
  'CLARIFY_PROBLEM',
  'USERS_AND_CONSTRAINTS',
  'FUNCTIONAL_AND_NFRS',
  'VIABLE_APPROACHES',
  'STUDENT_CHOICE_AND_RATIONALE',
  'TRADEOFFS',
  'COUNTERFACTUAL_CONSTRAINT',
  'DECISION_REVISION',
  'RECORD_ADR',
  'COMPLETE',
]

export function generateProblemAwareApproaches(
  problemStatement: string,
  discipline: ProjectDiscipline,
  constraints: readonly string[] = []
): ArchitectureApproach[] {
  const text = `${problemStatement} ${constraints.join(' ')}`.toLowerCase()

  if (discipline === 'IOT_EMBEDDED' || discipline === 'ELECTRONICS' || /sensor|firmware|mcu|esp32|stm32|i2c|power|pcb/.test(text)) {
    return [
      {
        id: 'approach-deterministic-state-machine',
        name: 'Bare-Metal Superloop + Static Ring Buffer',
        summary: 'Deterministic interrupt-driven sampling with fixed-size static ring buffers and CRC-framed flash writes.',
        bestWhen: 'Strict RAM/flash budgets (< 64KB RAM), battery operation, and zero heap fragmentation.',
        tradeoffs: ['Manual cooperative scheduling', 'No dynamic task spawning'],
        avoidsStackBiasNote: 'Avoids heavyweight RTOS or cloud MQTT brokers when deterministic local reliability is primary.',
      },
      {
        id: 'approach-rtos-supervisor',
        name: 'RTOS Task Separation + Hardware Watchdog',
        summary: 'FreeRTOS/Zephyr tasks isolating sensor I/O, storage, and comms via bounded queues.',
        bestWhen: 'Multiple concurrent peripherals (BLE + display + sensor bus) needing deadline isolation.',
        tradeoffs: ['Higher RAM overhead per task stack', 'Priority inversion risk requires mutex discipline'],
        avoidsStackBiasNote: 'Chosen for concurrency isolation, not because of web/cloud conventions.',
      },
      {
        id: 'approach-host-sim-first',
        name: 'Host-Simulated Hardware Abstraction Layer (HAL)',
        summary: 'Pure C/Rust/Python state machine behind a thin HAL trait tested on laptop before flashing.',
        bestWhen: 'Rapid iteration or zero/low hardware budget where fault injection is critical.',
        tradeoffs: ['Timing fidelity differs from real silicon', 'Requires maintaining mock HAL'],
        avoidsStackBiasNote: 'Enables full verification without requiring cloud twins or expensive lab rigs.',
      },
    ]
  }

  if (discipline === 'DATA_SCIENCE' || discipline === 'AI_ML' || /dataset|pipeline|rag|eval|model|parquet|time-series|experiment/.test(text)) {
    return [
      {
        id: 'approach-duckdb-batch',
        name: 'Embedded Columnar Batch Pipeline (DuckDB / Parquet)',
        summary: 'Single-process SQL/Python pipeline reading local Parquet/CSV with idempotent quarantine tables.',
        bestWhen: 'Datasets under ~50GB where reproducibility and zero cluster ops matter.',
        tradeoffs: ['Single-machine memory/CPU ceiling', 'Not suited for sub-second streaming'],
        avoidsStackBiasNote: 'Avoids Spark/Kafka/cloud warehouse overkill for single-node analytical workloads.',
      },
      {
        id: 'approach-sqlite-eval-harness',
        name: 'Deterministic Local Eval Harness + SQLite Experiment Log',
        summary: 'Versioned golden dataset + reproducible metrics runner storing runs in local SQLite.',
        bestWhen: 'Measuring retrieval recall, model calibration, or A/B simulation accuracy offline.',
        tradeoffs: ['Manual experiment tagging', 'No distributed hyperparameter sweep'],
        avoidsStackBiasNote: 'Avoids SaaS MLops lock-in and unnecessary FastAPI wrapper services.',
      },
      {
        id: 'approach-incremental-stream',
        name: 'Bounded-Window Streaming Processor',
        summary: 'Stateful sliding-window aggregator with checkpointed offsets for continuous feeds.',
        bestWhen: 'Continuous telemetry or real-time anomaly detection with strict memory bounds.',
        tradeoffs: ['Watermark/late-arrival complexity', 'Harder to backfill than batch'],
        avoidsStackBiasNote: 'Uses minimal local state rather than provisioning managed cloud streaming.',
      },
    ]
  }

  if (discipline === 'CYBERSECURITY' || /secret|auth|token|static|audit|traversal|crypto/.test(text)) {
    return [
      {
        id: 'approach-zero-exec-ast',
        name: 'Zero-Execution Static Analyzer (CLI + Library)',
        summary: 'Read-only file walker with canonical path containment, bounded reads, and SARIF/JSON output.',
        bestWhen: 'Auditing untrusted repositories where executing target code is forbidden.',
        tradeoffs: ['Cannot observe dynamic runtime behavior', 'Heuristic rules require tuning'],
        avoidsStackBiasNote: 'Single-process CLI/library — no web server or database required.',
      },
      {
        id: 'approach-capability-verifier',
        name: 'Fail-Closed Cryptographic Capability Verifier',
        summary: 'Stateless Ed25519/HMAC-signed capability tokens with canonicalized caveat evaluation.',
        bestWhen: 'Least-privilege local IPC or service authorization without central session DB.',
        tradeoffs: ['Revocation requires short TTL or explicit revocation list', 'Strict canonicalization needed'],
        avoidsStackBiasNote: 'Avoids heavyweight OAuth/microservices identity infra for local boundaries.',
      },
    ]
  }

  // CS / Systems / Web-Mobile: still problem-aware, not forcing React/FastAPI/cloud
  return [
    {
      id: 'approach-single-binary-sqlite',
      name: 'Single-Process Local-First Core + Embedded SQLite',
      summary: 'Pure domain core + embedded SQLite (WAL) exposed via CLI or thin local UI.',
      bestWhen: 'Offline reliability, zero deployment ops, and sub-10ms local queries.',
      tradeoffs: ['Single-writer concurrency model', 'No built-in multi-device cloud sync'],
      avoidsStackBiasNote: 'Deliberately avoids FastAPI + React + microservices when a local-first single process fits better.',
    },
    {
      id: 'approach-modular-monolith',
      name: 'Modular Monolith with Explicit Port Boundaries',
      summary: 'Strict domain/port separation inside one deployable unit with swappable adapters.',
      bestWhen: 'Evolving requirements where clean module boundaries matter without network RPC overhead.',
      tradeoffs: ['Shared process fault domain', 'Requires discipline to prevent cross-module imports'],
      avoidsStackBiasNote: 'Captures clean separation without premature microservices.',
    },
    {
      id: 'approach-static-pwa',
      name: 'Zero-Backend Static Web / PWA with IndexedDB',
      summary: 'Browser-native storage and WebCrypto with semantic HTML and zero server maintenance.',
      bestWhen: 'Client-only personal tools needing instant offline availability and zero hosting cost.',
      tradeoffs: ['Browser storage quotas', 'No server-side compute'],
      avoidsStackBiasNote: 'Chooses zero-backend static delivery instead of unnecessary SPA+API split.',
    },
  ]
}

export function generateCounterfactualChallenge(
  chosenApproachName: string,
  constraints: readonly string[] = []
): string {
  const joined = constraints.join(' ').toLowerCase()
  if (joined.includes('offline') || joined.includes('zero cost')) {
    return `Counterfactual: Suppose "${chosenApproachName}" must now handle 10x larger input volume within half the memory budget, still completely offline. What breaks first and how do you adapt your design?`
  }
  return `Counterfactual: Suppose "${chosenApproachName}" must operate under strict offline-only mode with zero cloud budget and a 5x stricter latency/memory bound. Which component fails first and what decision would you revise?`
}

export function createDesignMentorSession(params: {
  id: string
  projectId: string
  mode: DesignMentorMode
  problemStatement: string
  discipline: ProjectDiscipline
  usersAndConstraints?: readonly string[]
  nowIso?: string
}): DesignMentorSession {
  const constraints = params.usersAndConstraints ?? []
  const approaches = generateProblemAwareApproaches(params.problemStatement, params.discipline, constraints)
  // In CONSULTING mode, start directly at VIABLE_APPROACHES if problem & constraints are already given
  const startIndex = params.mode === 'CONSULTING' && constraints.length > 0 ? 3 : 0
  return {
    id: params.id,
    projectId: params.projectId,
    mode: params.mode,
    currentStepIndex: startIndex,
    currentStep: DESIGN_MENTOR_STEPS[startIndex]!,
    problemStatement: params.problemStatement,
    discipline: params.discipline,
    usersAndConstraints: constraints,
    functionalRequirements: [],
    nonFunctionalRequirements: [],
    viableApproaches: approaches,
    identifiedTradeoffs: [],
    skippedSteps: params.mode === 'CONSULTING' && constraints.length > 0
      ? ['CLARIFY_PROBLEM', 'USERS_AND_CONSTRAINTS', 'FUNCTIONAL_AND_NFRS']
      : [],
    updatedAt: params.nowIso ?? new Date().toISOString(),
  }
}

export function advanceDesignMentorSession(
  session: DesignMentorSession,
  patch: {
    problemStatement?: string
    usersAndConstraints?: readonly string[]
    functionalRequirements?: readonly string[]
    nonFunctionalRequirements?: readonly string[]
    chosenApproachId?: string
    studentRationale?: string
    identifiedTradeoffs?: readonly string[]
    counterfactualResponse?: string
    skipCurrentStep?: boolean
    nowIso?: string
  }
): DesignMentorSession {
  const now = patch.nowIso ?? new Date().toISOString()
  const updatedConstraints = patch.usersAndConstraints ?? session.usersAndConstraints
  const updatedProblem = patch.problemStatement ?? session.problemStatement
  const approaches =
    patch.problemStatement !== undefined || patch.usersAndConstraints !== undefined
      ? generateProblemAwareApproaches(updatedProblem, session.discipline, updatedConstraints)
      : session.viableApproaches

  const chosenId = patch.chosenApproachId ?? session.chosenApproachId
  const chosen = approaches.find((a) => a.id === chosenId)

  const counterfactualPrompt =
    session.counterfactualPrompt ??
    (chosen ? generateCounterfactualChallenge(chosen.name, updatedConstraints) : undefined)

  const skippedSteps = patch.skipCurrentStep
    ? Array.from(new Set([...session.skippedSteps, session.currentStep]))
    : session.skippedSteps

  const nextIndex = Math.min(DESIGN_MENTOR_STEPS.length - 1, session.currentStepIndex + 1)

  return {
    ...session,
    problemStatement: updatedProblem,
    usersAndConstraints: updatedConstraints,
    functionalRequirements: patch.functionalRequirements ?? session.functionalRequirements,
    nonFunctionalRequirements: patch.nonFunctionalRequirements ?? session.nonFunctionalRequirements,
    viableApproaches: approaches,
    ...(chosenId !== undefined ? { chosenApproachId: chosenId } : {}),
    ...(patch.studentRationale !== undefined
      ? { studentRationale: patch.studentRationale }
      : session.studentRationale !== undefined
      ? { studentRationale: session.studentRationale }
      : {}),
    identifiedTradeoffs: patch.identifiedTradeoffs ?? session.identifiedTradeoffs,
    ...(counterfactualPrompt !== undefined ? { counterfactualPrompt } : {}),
    ...(patch.counterfactualResponse !== undefined
      ? { counterfactualResponse: patch.counterfactualResponse }
      : session.counterfactualResponse !== undefined
      ? { counterfactualResponse: session.counterfactualResponse }
      : {}),
    skippedSteps,
    currentStepIndex: nextIndex,
    currentStep: DESIGN_MENTOR_STEPS[nextIndex]!,
    updatedAt: now,
  }
}

export function buildAdrFromMentorSession(
  session: DesignMentorSession,
  adrId: string,
  title?: string,
  nowIso?: string
): ArchitectureDecisionRecord {
  const now = nowIso ?? new Date().toISOString()
  const chosen =
    session.viableApproaches.find((a) => a.id === session.chosenApproachId) ??
    session.viableApproaches[0]

  const alternatives = session.viableApproaches
    .filter((a) => a.id !== chosen?.id)
    .map((a) => ({
      name: a.name,
      pros: [a.bestWhen],
      cons: [...a.tradeoffs],
    }))

  const hasRevision = Boolean(session.counterfactualResponse?.trim())

  return {
    id: adrId,
    projectId: session.projectId,
    title: title?.trim() || `Architecture Decision: ${chosen?.name ?? 'Primary Design'}`,
    status: hasRevision ? 'REVISED' : 'ACCEPTED',
    constraints: session.usersAndConstraints,
    alternativesConsidered: alternatives,
    chosenApproach: chosen?.name ?? 'Unselected',
    studentReasoning: session.studentRationale?.trim() || 'Selected based on problem constraints.',
    tradeoffs:
      session.identifiedTradeoffs.length > 0
        ? session.identifiedTradeoffs
        : [...(chosen?.tradeoffs ?? [])],
    consequences: [
      chosen?.avoidsStackBiasNote ?? 'Aligned with problem constraints.',
      ...session.nonFunctionalRequirements.slice(0, 3),
    ],
    ...(session.counterfactualPrompt ? { counterfactualPrompt: session.counterfactualPrompt } : {}),
    ...(session.counterfactualResponse ? { counterfactualRevision: session.counterfactualResponse } : {}),
    revisionHistory: hasRevision
      ? [
          {
            revisedAt: now,
            previousApproach: chosen?.name ?? 'Initial choice',
            newApproach: chosen?.name ?? 'Revised under counterfactual',
            trigger: session.counterfactualPrompt ?? 'Counterfactual constraint challenge',
            reasoning: session.counterfactualResponse!,
          },
        ]
      : [],
    createdAt: now,
    updatedAt: now,
  }
}

export function reviseAdr(
  adr: ArchitectureDecisionRecord,
  params: {
    newApproach: string
    trigger: string
    reasoning: string
    nowIso?: string
  }
): ArchitectureDecisionRecord {
  const now = params.nowIso ?? new Date().toISOString()
  return {
    ...adr,
    status: 'REVISED',
    chosenApproach: params.newApproach,
    revisionHistory: [
      ...adr.revisionHistory,
      {
        revisedAt: now,
        previousApproach: adr.chosenApproach,
        newApproach: params.newApproach,
        trigger: params.trigger,
        reasoning: params.reasoning,
      },
    ],
    updatedAt: now,
  }
}
