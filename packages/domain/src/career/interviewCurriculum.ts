/**
 * Portolan Career Interview Curriculum — Pure TypeScript Starter Bank
 *
 * Strictly zero Electron, Node.js, SQLite, or vendor AI SDK dependencies.
 * All starter questions carry explicit sourceProvenance and honest breadth metadata.
 */

import type {
  AptitudeQuestion,
  CurriculumBreadthMetadata,
  InterviewMode,
  InterviewQuestion,
  SqlExercise,
  SystemsDesignScenario,
} from './types.js'

export const ALL_INTERVIEW_MODES: readonly InterviewMode[] = [
  'BEHAVIORAL_STAR',
  'PROJECT_DEEP_DIVE',
  'DSA_PROBLEM_SOLVING',
  'CODE_REVIEW_DEBUGGING',
  'SYSTEMS_DESIGN',
  'SQL_DATA_MODELING',
  'CONCEPTUAL_FUNDAMENTALS',
  'APTITUDE_QUANTITATIVE',
  'ARCHITECTURE_TRADEOFFS',
  'RAPID_TECHNICAL_SCREEN',
] as const

export const INTERVIEW_QUESTION_BANK: readonly InterviewQuestion[] = [
  // ── DSA_PROBLEM_SOLVING ──────────────────────────────────────────────────
  {
    id: 'iq-dsa-two-sum-tradeoff',
    mode: 'DSA_PROBLEM_SOLVING',
    difficulty: 'FOUNDATIONAL',
    topicTag: 'ARRAYS_HASHING',
    prompt:
      'Given an unsorted integer array and a target sum, compare brute-force, sorting + two-pointer, and hash-map approaches. Which approach would you pick under tight memory vs tight latency?',
    followUps: [
      'How does your choice change if the input array is already sorted?',
      'What happens to space complexity if duplicates must all be returned?',
    ],
    rubricId: 'rubric-dsa-problem-solving',
    expectedConcepts: ['hash map', 'time complexity', 'space complexity', 'two pointers', 'tradeoff'],
    hints: [
      'Contrast O(n^2) time / O(1) space against O(n) time / O(n) space.',
      'Consider whether mutating or sorting the input is permitted.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },
  {
    id: 'iq-dsa-bfs-shortest-path',
    mode: 'DSA_PROBLEM_SOLVING',
    difficulty: 'INTERMEDIATE',
    topicTag: 'GRAPHS',
    prompt:
      'When finding the shortest path between two nodes in a graph, when is BFS sufficient, when is Dijkstra required, and when do you need Bellman-Ford?',
    followUps: [
      'Why does BFS fail on weighted graphs?',
      'What breaks Dijkstra when negative edge weights exist?',
    ],
    rubricId: 'rubric-dsa-problem-solving',
    expectedConcepts: ['bfs', 'unweighted', 'dijkstra', 'non-negative', 'bellman-ford', 'negative weights'],
    hints: [
      'Think about the invariant that greedy relaxation relies on.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },

  // ── CONCEPTUAL_FUNDAMENTALS (CS Fundamentals: OS, Networking, Memory) ────
  {
    id: 'iq-cs-process-thread',
    mode: 'CONCEPTUAL_FUNDAMENTALS',
    difficulty: 'FOUNDATIONAL',
    topicTag: 'OS_CONCURRENCY',
    specialization: 'GENERAL_CS',
    prompt:
      'Explain the difference between a process and a thread in terms of memory isolation, context-switch overhead, and failure blast radius.',
    followUps: [
      'When would you prefer multi-processing over multi-threading in a backend service?',
      'What are the four Coffman conditions for a deadlock?',
    ],
    rubricId: 'rubric-conceptual-fundamentals',
    expectedConcepts: ['address space', 'isolation', 'context switch', 'shared memory', 'deadlock'],
    hints: [
      'Mention virtual memory page tables vs shared heap.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },
  {
    id: 'iq-cs-tcp-udp-http',
    mode: 'CONCEPTUAL_FUNDAMENTALS',
    difficulty: 'INTERMEDIATE',
    topicTag: 'NETWORKING',
    specialization: 'GENERAL_CS',
    prompt:
      'Why does TCP guarantee ordered, reliable delivery while UDP does not, and why do modern real-time or telemetry protocols still choose UDP?',
    followUps: [
      'What is head-of-line blocking in TCP?',
      'How does TLS handshake latency affect short-lived connections?',
    ],
    rubricId: 'rubric-conceptual-fundamentals',
    expectedConcepts: ['handshake', 'retransmission', 'head-of-line blocking', 'latency', 'congestion control'],
    hints: [
      'Compare reliability guarantees against tail-latency predictability.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },
  {
    id: 'iq-cs-virtual-memory-paging',
    mode: 'CONCEPTUAL_FUNDAMENTALS',
    difficulty: 'INTERMEDIATE',
    topicTag: 'OS_MEMORY',
    specialization: 'GENERAL_CS',
    prompt:
      'Explain how virtual memory, page tables, and the TLB work together during a memory access, and what happens on a page fault.',
    followUps: [
      'Why do multi-level page tables save memory compared to a flat page table?',
      'What causes thrashing and how does the OS detect or mitigate it?',
    ],
    rubricId: 'rubric-conceptual-fundamentals',
    expectedConcepts: ['virtual address', 'tlb', 'page fault', 'page table', 'thrashing'],
    hints: ['Distinguish a TLB miss (hardware/OS table walk) from a major page fault (disk I/O).'],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },
  {
    id: 'iq-cs-dns-tls-flow',
    mode: 'CONCEPTUAL_FUNDAMENTALS',
    difficulty: 'INTERMEDIATE',
    topicTag: 'NETWORKING',
    specialization: 'GENERAL_CS',
    prompt:
      'Trace what happens from typing an HTTPS URL into a browser until the first HTTP response byte arrives, focusing on DNS, TCP, and TLS 1.3.',
    followUps: [
      'How does TLS 1.3 reduce handshake round trips compared to TLS 1.2?',
      'What is the role of X.509 certificate chains and SNI?',
    ],
    rubricId: 'rubric-conceptual-fundamentals',
    expectedConcepts: ['dns', 'tcp handshake', 'tls', 'certificate', 'round trip'],
    hints: ['Count the RTTs for DNS, TCP SYN/ACK, and TLS 1.3 key exchange.'],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },
  {
    id: 'iq-dbms-isolation-mvcc',
    mode: 'CONCEPTUAL_FUNDAMENTALS',
    difficulty: 'ADVANCED',
    topicTag: 'DBMS_TRANSACTIONS',
    specialization: 'GENERAL_CS',
    prompt:
      'Compare Read Committed, Repeatable Read, and Serializable isolation levels, and explain how MVCC avoids reader-writer blocking.',
    followUps: [
      'What is write skew and why can Snapshot Isolation still permit it?',
      'How does Write-Ahead Logging (WAL) guarantee durability after a crash?',
    ],
    rubricId: 'rubric-conceptual-fundamentals',
    expectedConcepts: ['mvcc', 'dirty read', 'phantom read', 'write skew', 'wal'],
    hints: ['Explain snapshot timestamps/versions for readers vs lock/SSI checks for writers.'],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },
  {
    id: 'iq-embedded-dma-volatile',
    mode: 'CONCEPTUAL_FUNDAMENTALS',
    difficulty: 'INTERMEDIATE',
    topicTag: 'EMBEDDED_SYSTEMS',
    specialization: 'EMBEDDED_IOT',
    prompt:
      'In embedded C firmware, when is the `volatile` keyword required, why is it NOT sufficient for thread safety, and when would you offload transfers to DMA?',
    followUps: [
      'What happens if a compiler optimizes away a status-register poll loop without `volatile`?',
      'How do cache coherency issues arise when using DMA on MCUs with data caches?',
    ],
    rubricId: 'rubric-conceptual-fundamentals',
    expectedConcepts: ['volatile', 'compiler optimization', 'atomicity', 'dma', 'memory-mapped io'],
    hints: ['Separate compiler reordering/register caching from hardware bus atomicity.'],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },
  {
    id: 'iq-sec-auth-csrf-xss',
    mode: 'CONCEPTUAL_FUNDAMENTALS',
    difficulty: 'INTERMEDIATE',
    topicTag: 'SECURITY',
    specialization: 'CYBERSECURITY',
    prompt:
      'Contrast Cross-Site Scripting (XSS) and Cross-Site Request Forgery (CSRF), and explain how HttpOnly/SameSite cookies, CSP, and anti-CSRF tokens defend against them.',
    followUps: [
      'Why does `HttpOnly` protect session cookies from XSS exfiltration but not from CSRF?',
      'Why is output encoding context-sensitive (HTML body vs attribute vs JS)?',
    ],
    rubricId: 'rubric-conceptual-fundamentals',
    expectedConcepts: ['xss', 'csrf', 'httponly', 'samesite', 'csp', 'output encoding'],
    hints: ['XSS executes attacker script in the victim origin; CSRF abuses ambient credentials.'],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },
  {
    id: 'iq-sec-key-management-rbac',
    mode: 'ARCHITECTURE_TRADEOFFS',
    difficulty: 'INTERMEDIATE',
    topicTag: 'SECURITY_ARCHITECTURE',
    specialization: 'CYBERSECURITY',
    prompt:
      'Design a local-first credential and permission boundary for a desktop engineering tool: how should secrets be stored at rest, how should IPC callers be authorized, and why must password hashing differ from symmetric encryption?',
    followUps: [
      'Why use Argon2id/scrypt for password hashing instead of SHA-256?',
      'How does least-privilege IPC validation prevent renderer compromise escalation?',
    ],
    rubricId: 'rubric-architecture-tradeoffs',
    expectedConcepts: ['kdf', 'aead', 'least privilege', 'ipc validation', 'os keychain'],
    hints: ['Cover OS-backed key protection, authenticated encryption, and explicit sender checks.'],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },

  // ── CODE_REVIEW_DEBUGGING (incl. AI/ML & Embedded/IoT Specialization) ────
  {
    id: 'iq-debug-ai-leakage',
    mode: 'CODE_REVIEW_DEBUGGING',
    difficulty: 'INTERMEDIATE',
    topicTag: 'DATA_LEAKAGE',
    specialization: 'AI_ML',
    prompt:
      'A teammate fits a StandardScaler and SMOTE oversampling on the full dataset before calling train_test_split, reporting 99% validation accuracy. What bug exists and how do you fix it?',
    followUps: [
      'How would you structure a scikit-learn Pipeline or cross-validation loop to prevent this?',
      'Why does accuracy alone mislead on imbalanced datasets?',
    ],
    rubricId: 'rubric-code-review-debugging',
    expectedConcepts: ['data leakage', 'train-test split', 'fit on train', 'pipeline', 'precision recall'],
    hints: [
      'Check which statistics from the test fold leaked into training.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },
  {
    id: 'iq-debug-embedded-isr',
    mode: 'CODE_REVIEW_DEBUGGING',
    difficulty: 'INTERMEDIATE',
    topicTag: 'EMBEDDED_ISR',
    specialization: 'EMBEDDED_IOT',
    prompt:
      'In an embedded C firmware loop, a global flag updated inside a hardware GPIO interrupt service routine (ISR) is never observed by the main loop when compiler optimizations (-O2) are enabled. What caused this, and what else must be checked?',
    followUps: [
      'Why is volatile necessary but not sufficient for multi-byte shared state?',
      'Why should blocking I/O or malloc be avoided inside an ISR?',
    ],
    rubricId: 'rubric-code-review-debugging',
    expectedConcepts: ['volatile', 'compiler optimization', 'atomicity', 'isr', 'critical section'],
    hints: [
      'Think about register caching by the compiler and non-atomic reads.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },

  // ── ARCHITECTURE_TRADEOFFS (Technical Specialization: AI/ML & Embedded/IoT)
  {
    id: 'iq-arch-ml-serving',
    mode: 'ARCHITECTURE_TRADEOFFS',
    difficulty: 'INTERMEDIATE',
    topicTag: 'ML_SERVING',
    specialization: 'AI_ML',
    prompt:
      'You need to serve a classification model with a strict 50ms p99 latency budget. Compare batching, quantization/distillation, and caching strategies.',
    followUps: [
      'When does dynamic batching hurt tail latency instead of helping?',
      'How do you monitor model drift without ground-truth labels arriving immediately?',
    ],
    rubricId: 'rubric-architecture-tradeoffs',
    expectedConcepts: ['latency', 'throughput', 'quantization', 'batching', 'drift', 'tradeoff'],
    hints: [
      'Separate per-request latency from GPU/CPU utilization.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },
  {
    id: 'iq-arch-iot-edge-cloud',
    mode: 'ARCHITECTURE_TRADEOFFS',
    difficulty: 'INTERMEDIATE',
    topicTag: 'EDGE_TELEMETRY',
    specialization: 'EMBEDDED_IOT',
    prompt:
      'An IoT sensor node runs on a coin-cell battery over intermittent cellular connectivity. What processing should stay on-device versus move to the cloud?',
    followUps: [
      'How does ring-buffering in flash affect wear leveling and power draw?',
      'What happens to telemetry ordering during offline reconnects?',
    ],
    rubricId: 'rubric-architecture-tradeoffs',
    expectedConcepts: ['power budget', 'bandwidth', 'edge filtering', 'offline buffer', 'idempotency'],
    hints: [
      'Radio transmission is usually far more expensive in energy than local CPU cycles.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },

  // ── PROJECT_DEEP_DIVE (Project Defense Starter) ──────────────────────────
  {
    id: 'iq-proj-architecture-decision',
    mode: 'PROJECT_DEEP_DIVE',
    difficulty: 'INTERMEDIATE',
    topicTag: 'PROJECT_DEFENSE',
    prompt:
      'Walk through one significant architectural decision in your project: what constraints drove it, what alternatives did you reject, and what would force you to revisit it?',
    followUps: [
      'Which failure mode did you test first, and how?',
      'If your data volume grew 100x, which component would break first?',
    ],
    rubricId: 'rubric-project-deep-dive',
    expectedConcepts: ['constraints', 'alternatives', 'tradeoffs', 'failure mode', 'bottleneck'],
    hints: [
      'Ground your answer in measurable constraints rather than framework preferences.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },
  {
    id: 'iq-proj-testing-verification',
    mode: 'PROJECT_DEEP_DIVE',
    difficulty: 'FOUNDATIONAL',
    topicTag: 'PROJECT_TESTING',
    prompt:
      'How did you verify correctness in your project beyond manual happy-path runs? Describe a bug your tests caught or missed.',
    followUps: [
      'Where did you draw the boundary between unit tests and integration tests?',
    ],
    rubricId: 'rubric-project-deep-dive',
    expectedConcepts: ['edge cases', 'unit test', 'integration test', 'regression', 'verification'],
    hints: [
      'Focus on boundary conditions, error paths, and state transitions.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },

  // ── SQL_DATA_MODELING ────────────────────────────────────────────────────
  {
    id: 'iq-sql-btree-indexing',
    mode: 'SQL_DATA_MODELING',
    difficulty: 'INTERMEDIATE',
    topicTag: 'INDEXING',
    prompt:
      'Why does a composite B-tree index on (user_id, created_at) accelerate queries filtering by user_id alone, but usually not queries filtering by created_at alone?',
    followUps: [
      'What write-amplification tradeoff do additional indexes introduce?',
      'When can a covering index avoid touching the main table heap?',
    ],
    rubricId: 'rubric-sql-data-modeling',
    expectedConcepts: ['leftmost prefix', 'b-tree', 'write overhead', 'covering index', 'selectivity'],
    hints: [
      'Consider how keys are lexicographically ordered inside a B-tree.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },
  {
    id: 'iq-sql-normalization-transactions',
    mode: 'SQL_DATA_MODELING',
    difficulty: 'INTERMEDIATE',
    topicTag: 'TRANSACTIONS_MODELING',
    prompt:
      'When is denormalization justified over 3NF, and what consistency anomalies must you guard against when denormalizing?',
    followUps: [
      'How do isolation levels (Read Committed vs Serializable) affect concurrent updates?',
    ],
    rubricId: 'rubric-sql-data-modeling',
    expectedConcepts: ['normalization', 'denormalization', 'write anomaly', 'read latency', 'isolation'],
    hints: [
      'Contrast read-heavy fanout queries against update complexity.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },

  // ── SYSTEMS_DESIGN ───────────────────────────────────────────────────────
  {
    id: 'iq-sd-rate-limiter-idempotency',
    mode: 'SYSTEMS_DESIGN',
    difficulty: 'INTERMEDIATE',
    topicTag: 'DISTRIBUTED_SYSTEMS',
    prompt:
      'Design an idempotent payment or webhook ingestion endpoint that handles client retries safely under network partitions.',
    followUps: [
      'Where do you store idempotency keys and how long should they live?',
      'What happens if two identical requests arrive concurrently before the first finishes?',
    ],
    rubricId: 'rubric-systems-design',
    expectedConcepts: ['idempotency key', 'atomic lock', 'ttl', 'retry', 'consistency'],
    hints: [
      'Think about unique constraints or compare-and-set state transitions.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },
  {
    id: 'iq-sd-backpressure-caching',
    mode: 'SYSTEMS_DESIGN',
    difficulty: 'ADVANCED',
    topicTag: 'SCALING_RESILIENCE',
    prompt:
      'A downstream database is saturating during traffic spikes. Compare read-through caching, request coalescing, and load shedding with backpressure.',
    followUps: [
      'How do you prevent a cache stampede when a hot key expires?',
    ],
    rubricId: 'rubric-systems-design',
    expectedConcepts: ['cache stampede', 'backpressure', 'load shedding', 'ttl', 'circuit breaker'],
    hints: [
      'Consider jittered TTLs or single-flight request coalescing.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },

  // ── BEHAVIORAL_STAR ──────────────────────────────────────────────────────
  {
    id: 'iq-beh-disagreement',
    mode: 'BEHAVIORAL_STAR',
    difficulty: 'FOUNDATIONAL',
    topicTag: 'COLLABORATION',
    prompt:
      'Tell me about a time you disagreed with a teammate or mentor on a technical approach. Use Situation, Task, Action, and Result.',
    followUps: [
      'What evidence changed either person’s mind?',
      'What would you do differently next time?',
    ],
    rubricId: 'rubric-behavioral-star',
    expectedConcepts: ['situation', 'task', 'action', 'result', 'tradeoff', 'evidence'],
    hints: [
      'Keep the focus on verifiable engineering tradeoffs and concrete actions you took.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },
  {
    id: 'iq-beh-mistake-ownership',
    mode: 'BEHAVIORAL_STAR',
    difficulty: 'INTERMEDIATE',
    topicTag: 'OWNERSHIP',
    prompt:
      'Describe a technical mistake or missed deadline you owned. How did you detect it, communicate it, and prevent recurrence?',
    followUps: [
      'What systemic safeguard (test, checklist, alert) came out of that incident?',
    ],
    rubricId: 'rubric-behavioral-star',
    expectedConcepts: ['situation', 'task', 'action', 'result', 'root cause', 'prevention'],
    hints: [
      'Avoid blaming others; highlight concrete remediation and measurable outcome.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },

  // ── RAPID_TECHNICAL_SCREEN (HR & Communication) ──────────────────────────
  {
    id: 'iq-hr-role-motivation',
    mode: 'RAPID_TECHNICAL_SCREEN',
    difficulty: 'FOUNDATIONAL',
    topicTag: 'HR_ALIGNMENT',
    specialization: 'HR',
    prompt:
      'Why are you targeting this engineering role right now, and which concrete project or skill from your background demonstrates readiness?',
    followUps: [
      'What area are you actively working to strengthen over the next 3 months?',
    ],
    rubricId: 'rubric-rapid-technical-screen',
    expectedConcepts: ['evidence', 'project', 'learning', 'role alignment', 'honesty'],
    hints: [
      'Anchor your answer in real artifacts rather than generic enthusiasm.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },
  {
    id: 'iq-comm-explain-non-specialist',
    mode: 'RAPID_TECHNICAL_SCREEN',
    difficulty: 'FOUNDATIONAL',
    topicTag: 'TECHNICAL_COMMUNICATION',
    specialization: 'COMMUNICATION',
    prompt:
      'Explain database indexing or API rate limiting to a product manager in 60 seconds without relying on jargon, then state one concrete business tradeoff.',
    followUps: [
      'How would you adjust your explanation for a senior systems engineer?',
    ],
    rubricId: 'rubric-rapid-technical-screen',
    expectedConcepts: ['analogy', 'clarity', 'tradeoff', 'audience', 'concise'],
    hints: [
      'Lead with the user-visible effect before mentioning internal mechanics.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },

  // ── APTITUDE_QUANTITATIVE (Quant, Logical, Verbal) ───────────────────────
  {
    id: 'iq-apt-quant-capacity',
    mode: 'APTITUDE_QUANTITATIVE',
    difficulty: 'FOUNDATIONAL',
    topicTag: 'QUANTITATIVE_ESTIMATION',
    prompt:
      'A service receives 120 requests/second on average, with 3x peak bursts. Each request logs 512 bytes. Estimate daily log storage in GB (1 GB = 10^9 bytes) and peak bandwidth.',
    followUps: [
      'How does 5:1 gzip compression change 30-day retention storage?',
    ],
    rubricId: 'rubric-aptitude-quantitative',
    expectedConcepts: ['requests per day', '86400', 'bytes', 'peak multiplier', 'compression'],
    hints: [
      '86,400 seconds/day * 120 req/s * 512 bytes.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },
  {
    id: 'iq-apt-logic-verbal',
    mode: 'APTITUDE_QUANTITATIVE',
    difficulty: 'FOUNDATIONAL',
    topicTag: 'LOGICAL_VERBAL_REASONING',
    prompt:
      'Statement: "All deterministic unit tests pass on CI, and no failing integration test was merged." Which conclusion strictly follows: (A) Production has zero bugs, (B) Every merged change passed deterministic unit tests, or (C) Integration tests cover all requirements? Justify.',
    followUps: [
      'Identify the logical fallacy in concluding (A) or (C).',
    ],
    rubricId: 'rubric-aptitude-quantitative',
    expectedConcepts: ['necessary condition', 'sufficient condition', 'scope', 'deduction'],
    hints: [
      'Check what the premise actually quantifies over.',
    ],
    sourceProvenance: 'CURATED_STARTER_BANK',
  },
]

export const APTITUDE_QUESTION_BANK: readonly AptitudeQuestion[] = [
  {
    id: 'apt-prob-1',
    category: 'PROBABILITY',
    prompt:
      'A flaky test passes with probability 0.8 on each independent run. What is the probability it fails at least once in 2 independent runs?',
    options: ['0.04', '0.32', '0.36', '0.64'],
    answer: '0.36',
    explanation: 'P(at least one fail) = 1 - P(both pass) = 1 - (0.8 * 0.8) = 1 - 0.64 = 0.36.',
  },
  {
    id: 'apt-num-1',
    category: 'NUMERICAL_REASONING',
    prompt:
      'An API endpoint latency drops from 250ms to 150ms after caching. What is the percentage reduction in latency?',
    options: ['30%', '40%', '60%', '66.7%'],
    answer: '40%',
    explanation: 'Reduction = (250 - 150) / 250 = 100 / 250 = 0.40 = 40%.',
  },
  {
    id: 'apt-comp-1',
    category: 'COMPLEXITY_ESTIMATION',
    prompt:
      'An O(n log n) sort takes 10ms for n = 10,000 items. Approximately how long will it take for n = 100,000 items (ignoring cache effects)?',
    options: ['~20ms', '~100ms', '~125ms', '~1000ms'],
    answer: '~125ms',
    explanation: '10x more items gives ~10 * (log2(10^5) / log2(10^4)) = 10 * (16.6 / 13.3) ≈ 12.5x -> ~125ms.',
  },
  {
    id: 'apt-logic-1',
    category: 'LOGIC',
    prompt:
      'If a cache miss always triggers a database read, and no database read occurred for Request X, what must be true?',
    options: [
      'Request X was a cache hit (or did not reach the cache lookup)',
      'The database was offline',
      'The cache is 100% full',
      'Request X timed out',
    ],
    answer: 'Request X was a cache hit (or did not reach the cache lookup)',
    explanation: 'By contrapositive of (cache miss -> DB read): no DB read implies no cache miss.',
  },
  {
    id: 'apt-verbal-1',
    category: 'VERBAL_REASONING',
    prompt:
      'In a postmortem: "The outage was triggered by a config typo, though the underlying cause was the absence of schema validation in CI." Which statement best summarizes the postmortem?',
    options: [
      'The engineer who wrote the typo is solely responsible.',
      'The typo triggered the incident, but missing automated validation allowed it to reach production.',
      'CI validation cannot prevent configuration errors.',
      'Configuration changes should be banned.',
    ],
    answer: 'The typo triggered the incident, but missing automated validation allowed it to reach production.',
    explanation: 'The passage distinguishes the proximate trigger (typo) from the systemic cause (missing CI schema validation).',
  },
  {
    id: 'apt-prob-2',
    category: 'PROBABILITY',
    prompt:
      'A server cluster has 2 independent replicas. Each replica has 0.9 availability. What is the probability that at least one replica is available?',
    options: ['0.81', '0.90', '0.99', '0.999'],
    answer: '0.99',
    explanation: 'P(at least one up) = 1 - P(both down) = 1 - (0.1 * 0.1) = 1 - 0.01 = 0.99.',
  },
  {
    id: 'apt-num-2',
    category: 'NUMERICAL_REASONING',
    prompt:
      'A database query processes 12,000 rows in 300ms. After adding a covering index, throughput increases by 4x. How long does the same query take?',
    options: ['50ms', '75ms', '100ms', '120ms'],
    answer: '75ms',
    explanation: '4x throughput means 1/4 the latency: 300ms / 4 = 75ms.',
  },
  {
    id: 'apt-comp-2',
    category: 'COMPLEXITY_ESTIMATION',
    prompt:
      'A binary search over 1,024 sorted elements takes at most ~10 comparisons. Approximately how many comparisons are needed for 1,048,576 (1024^2) elements?',
    options: ['~20', '~100', '~1,024', '~10,240'],
    answer: '~20',
    explanation: 'log2(2^20) = 20 comparisons, since doubling input size adds only 1 comparison.',
  },
  {
    id: 'apt-logic-2',
    category: 'LOGIC',
    prompt:
      'Every authenticated request has a valid signature, and every request that reaches the billing handler is authenticated. Which statement MUST be true?',
    options: [
      'Every request with a valid signature reaches the billing handler.',
      'No unauthenticated request reaches the billing handler.',
      'All requests to the system are authenticated.',
      'Invalid signatures always crash the billing handler.',
    ],
    answer: 'No unauthenticated request reaches the billing handler.',
    explanation: 'Reaches billing -> authenticated; contrapositive: unauthenticated -> does not reach billing.',
  },
  {
    id: 'apt-verbal-2',
    category: 'VERBAL_REASONING',
    prompt:
      'Architecture note: "Although denormalizing the read table speeds up dashboard queries, it shifts consistency enforcement onto application writers." What is the primary trade-off?',
    options: [
      'Faster reads in exchange for higher write-path complexity to keep copies consistent.',
      'Slower reads in exchange for simpler writes.',
      'Eliminating the need for database indexes.',
      'Preventing concurrent reads.',
    ],
    answer: 'Faster reads in exchange for higher write-path complexity to keep copies consistent.',
    explanation: 'The note explicitly contrasts faster dashboard reads with write-side consistency responsibility.',
  },
]

function computePerModeCounts(): Record<InterviewMode, number> {
  const counts = {} as Record<InterviewMode, number>
  for (const mode of ALL_INTERVIEW_MODES) {
    counts[mode] = 0
  }
  for (const q of INTERVIEW_QUESTION_BANK) {
    counts[q.mode] = (counts[q.mode] ?? 0) + 1
  }
  return counts
}

export const INTERVIEW_CURRICULUM_METADATA: CurriculumBreadthMetadata = {
  totalModesCovered: ALL_INTERVIEW_MODES.length,
  starterBankNote:
    'Curated starter bank of foundational prompts across all 10 InterviewModes (including CS fundamentals, AI/ML & Embedded/IoT specializations, HR, Communication, and Quant/Logical/Verbal aptitude). Not an exhaustive or proprietary company question database.',
  perModeCounts: computePerModeCounts(),
  limitations: [
    'Starter questions are deterministic foundational prompts, not live company-specific leaks.',
    'Project-specific and ADR-specific questions must be generated via buildProjectGroundedQuestions from real portfolio/ADR data.',
    'SQL exercises run against small synthetic in-memory SQLite datasets.',
  ],
}

// ── Local SQL Practice Exercises (15 Exercises) ──────────────────────────────

export const SQL_EXERCISES: readonly SqlExercise[] = [
  {
    id: 'sql-select-filter',
    title: 'Filter and Sort Active Engineering Courses',
    difficulty: 'FOUNDATIONAL',
    topicTag: 'SELECT_WHERE_ORDER',
    schemaSql: `
      CREATE TABLE courses (
        id INTEGER PRIMARY KEY,
        code TEXT NOT NULL,
        credits INTEGER NOT NULL,
        is_active INTEGER NOT NULL
      );
    `,
    seedSql: `
      INSERT INTO courses (id, code, credits, is_active) VALUES
        (1, 'CS101', 4, 1),
        (2, 'CS204', 3, 1),
        (3, 'CS199', 2, 0),
        (4, 'CS310', 4, 1);
    `,
    prompt:
      'Return `code` and `credits` for all active courses (`is_active = 1`) with at least 3 credits, ordered by `credits` DESC, then `code` ASC.',
    referenceSql: `
      SELECT code, credits
      FROM courses
      WHERE is_active = 1 AND credits >= 3
      ORDER BY credits DESC, code ASC;
    `,
    expectedRows: [
      { code: 'CS101', credits: 4 },
      { code: 'CS310', credits: 4 },
      { code: 'CS204', credits: 3 },
    ],
    orderSensitive: true,
    expectedConcepts: ['SELECT', 'WHERE', 'ORDER BY'],
    sampleSolutionOutline: 'Filter with WHERE is_active = 1 AND credits >= 3, then ORDER BY credits DESC, code ASC.',
    commonPitfalls: ['Forgetting tie-breaker ordering on code ASC.'],
  },
  {
    id: 'sql-aggregation-summary',
    title: 'Aggregate Submission Metrics',
    difficulty: 'FOUNDATIONAL',
    topicTag: 'AGGREGATION',
    schemaSql: `
      CREATE TABLE submissions (
        id INTEGER PRIMARY KEY,
        student_id INTEGER NOT NULL,
        score INTEGER NOT NULL
      );
    `,
    seedSql: `
      INSERT INTO submissions (id, student_id, score) VALUES
        (1, 10, 80),
        (2, 10, 90),
        (3, 11, 70),
        (4, 12, 100);
    `,
    prompt:
      'Return `total_submissions`, `avg_score` (rounded to 2 decimal places), and `max_score` across all rows in `submissions`.',
    referenceSql: `
      SELECT COUNT(*) AS total_submissions,
             ROUND(AVG(score), 2) AS avg_score,
             MAX(score) AS max_score
      FROM submissions;
    `,
    expectedRows: [{ total_submissions: 4, avg_score: 85, max_score: 100 }],
    orderSensitive: false,
    expectedConcepts: ['COUNT', 'AVG', 'MAX', 'ROUND'],
    sampleSolutionOutline: 'Use COUNT(*), ROUND(AVG(score), 2), and MAX(score) with explicit column aliases.',
    commonPitfalls: ['Omitting column aliases or integer division issues.'],
  },
  {
    id: 'sql-group-by-having',
    title: 'High-Volume Error Endpoints with GROUP BY & HAVING',
    difficulty: 'FOUNDATIONAL',
    topicTag: 'GROUP_BY_HAVING',
    schemaSql: `
      CREATE TABLE api_logs (
        id INTEGER PRIMARY KEY,
        endpoint TEXT NOT NULL,
        status_code INTEGER NOT NULL
      );
    `,
    seedSql: `
      INSERT INTO api_logs (id, endpoint, status_code) VALUES
        (1, '/login', 500),
        (2, '/login', 502),
        (3, '/login', 200),
        (4, '/search', 500),
        (5, '/health', 200),
        (6, '/orders', 503),
        (7, '/orders', 500);
    `,
    prompt:
      'Find `endpoint` and `error_count` for endpoints with at least 2 server errors (`status_code >= 500`), ordered by `endpoint` ASC.',
    referenceSql: `
      SELECT endpoint, COUNT(*) AS error_count
      FROM api_logs
      WHERE status_code >= 500
      GROUP BY endpoint
      HAVING COUNT(*) >= 2
      ORDER BY endpoint ASC;
    `,
    expectedRows: [
      { endpoint: '/login', error_count: 2 },
      { endpoint: '/orders', error_count: 2 },
    ],
    orderSensitive: true,
    expectedConcepts: ['WHERE', 'GROUP BY', 'HAVING', 'COUNT'],
    sampleSolutionOutline: 'Filter status_code >= 500 in WHERE before grouping, then HAVING COUNT(*) >= 2.',
    commonPitfalls: ['Putting status_code >= 500 in HAVING instead of WHERE.'],
  },
  {
    id: 'sql-inner-join',
    title: 'Join Students with Completed Projects',
    difficulty: 'FOUNDATIONAL',
    topicTag: 'INNER_JOIN',
    schemaSql: `
      CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
      CREATE TABLE projects (id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL, title TEXT NOT NULL, status TEXT NOT NULL);
    `,
    seedSql: `
      INSERT INTO students (id, name) VALUES (1, 'Asha'), (2, 'Bala'), (3, 'Chitra');
      INSERT INTO projects (id, student_id, title, status) VALUES
        (10, 1, 'Portolan CLI', 'COMPLETED'),
        (11, 1, 'Draft Sensor', 'ACTIVE'),
        (12, 2, 'SQL Sandbox', 'COMPLETED');
    `,
    prompt:
      'Return `name` and `title` for all `COMPLETED` projects, ordered by `name` ASC, `title` ASC.',
    referenceSql: `
      SELECT s.name, p.title
      FROM students s
      INNER JOIN projects p ON p.student_id = s.id
      WHERE p.status = 'COMPLETED'
      ORDER BY s.name ASC, p.title ASC;
    `,
    expectedRows: [
      { name: 'Asha', title: 'Portolan CLI' },
      { name: 'Bala', title: 'SQL Sandbox' },
    ],
    orderSensitive: true,
    expectedConcepts: ['INNER JOIN', 'ON', 'WHERE'],
    sampleSolutionOutline: 'INNER JOIN students and projects on student_id and filter status = COMPLETED.',
    commonPitfalls: ['Forgetting the join condition (Cartesian product).'],
  },
  {
    id: 'sql-left-join-unmatched',
    title: 'Find Users Without Any Application Submissions (Anti-Join)',
    difficulty: 'INTERMEDIATE',
    topicTag: 'LEFT_JOIN',
    schemaSql: `
      CREATE TABLE candidates (id INTEGER PRIMARY KEY, email TEXT NOT NULL);
      CREATE TABLE applications (id INTEGER PRIMARY KEY, candidate_id INTEGER NOT NULL, role TEXT NOT NULL);
    `,
    seedSql: `
      INSERT INTO candidates (id, email) VALUES
        (1, 'a@example.com'),
        (2, 'b@example.com'),
        (3, 'c@example.com');
      INSERT INTO applications (id, candidate_id, role) VALUES
        (100, 1, 'Backend Intern'),
        (101, 3, 'ML Engineer');
    `,
    prompt:
      'Return `id` and `email` of candidates who have zero rows in `applications`, ordered by `id` ASC.',
    referenceSql: `
      SELECT c.id, c.email
      FROM candidates c
      LEFT JOIN applications a ON a.candidate_id = c.id
      WHERE a.id IS NULL
      ORDER BY c.id ASC;
    `,
    expectedRows: [{ id: 2, email: 'b@example.com' }],
    orderSensitive: true,
    expectedConcepts: ['LEFT JOIN', 'IS NULL', 'anti-join'],
    sampleSolutionOutline: 'LEFT JOIN applications and filter WHERE a.id IS NULL.',
    commonPitfalls: ['Using INNER JOIN, which drops unmatched rows.'],
  },
  {
    id: 'sql-multi-join-revenue',
    title: 'Three-Table Join for Department Spend',
    difficulty: 'INTERMEDIATE',
    topicTag: 'MULTI_JOIN',
    schemaSql: `
      CREATE TABLE departments (id INTEGER PRIMARY KEY, dept_name TEXT NOT NULL);
      CREATE TABLE teams (id INTEGER PRIMARY KEY, dept_id INTEGER NOT NULL, team_name TEXT NOT NULL);
      CREATE TABLE expenses (id INTEGER PRIMARY KEY, team_id INTEGER NOT NULL, amount INTEGER NOT NULL);
    `,
    seedSql: `
      INSERT INTO departments VALUES (1, 'Platform'), (2, 'Data');
      INSERT INTO teams VALUES (10, 1, 'Core'), (11, 1, 'Edge'), (12, 2, 'ETL');
      INSERT INTO expenses VALUES (1, 10, 300), (2, 11, 200), (3, 12, 450);
    `,
    prompt:
      'Return `dept_name` and `total_spend` across all teams in each department, ordered by `total_spend` DESC.',
    referenceSql: `
      SELECT d.dept_name, SUM(e.amount) AS total_spend
      FROM departments d
      INNER JOIN teams t ON t.dept_id = d.id
      INNER JOIN expenses e ON e.team_id = t.id
      GROUP BY d.id, d.dept_name
      ORDER BY total_spend DESC;
    `,
    expectedRows: [
      { dept_name: 'Platform', total_spend: 500 },
      { dept_name: 'Data', total_spend: 450 },
    ],
    orderSensitive: true,
    expectedConcepts: ['MULTI-TABLE JOIN', 'GROUP BY', 'SUM'],
    sampleSolutionOutline: 'Join departments -> teams -> expenses, group by department, sum amount.',
    commonPitfalls: ['Grouping only by team instead of department.'],
  },
  {
    id: 'sql-subquery-above-avg',
    title: 'Employees Earning Above Company Average (Subquery)',
    difficulty: 'INTERMEDIATE',
    topicTag: 'SUBQUERY',
    schemaSql: `
      CREATE TABLE employees (id INTEGER PRIMARY KEY, name TEXT NOT NULL, salary INTEGER NOT NULL);
    `,
    seedSql: `
      INSERT INTO employees VALUES
        (1, 'Dev', 80),
        (2, 'Ira', 100),
        (3, 'Kabir', 120),
        (4, 'Meera', 100);
    `,
    prompt:
      'Return `name` and `salary` for employees whose salary is strictly greater than the overall average salary, ordered by `salary` DESC, `name` ASC.',
    referenceSql: `
      SELECT name, salary
      FROM employees
      WHERE salary > (SELECT AVG(salary) FROM employees)
      ORDER BY salary DESC, name ASC;
    `,
    expectedRows: [{ name: 'Kabir', salary: 120 }],
    orderSensitive: true,
    expectedConcepts: ['scalar subquery', 'AVG', 'WHERE'],
    sampleSolutionOutline: 'Compare salary against (SELECT AVG(salary) FROM employees).',
    commonPitfalls: ['Trying to use AVG(salary) directly in a WHERE clause without a subquery.'],
  },
  {
    id: 'sql-cte-department-top',
    title: 'Highest-Scoring Problem Attempt per Topic (CTE)',
    difficulty: 'INTERMEDIATE',
    topicTag: 'CTE',
    schemaSql: `
      CREATE TABLE attempts (id INTEGER PRIMARY KEY, topic TEXT NOT NULL, score INTEGER NOT NULL);
    `,
    seedSql: `
      INSERT INTO attempts VALUES
        (1, 'GRAPHS', 65),
        (2, 'GRAPHS', 90),
        (3, 'DP', 75),
        (4, 'DP', 85);
    `,
    prompt:
      'Using a CTE, compute the maximum `score` per `topic` and return only topics whose best score is at least 85, ordered by `topic` ASC.',
    referenceSql: `
      WITH topic_best AS (
        SELECT topic, MAX(score) AS best_score
        FROM attempts
        GROUP BY topic
      )
      SELECT topic, best_score
      FROM topic_best
      WHERE best_score >= 85
      ORDER BY topic ASC;
    `,
    expectedRows: [
      { topic: 'DP', best_score: 85 },
      { topic: 'GRAPHS', best_score: 90 },
    ],
    orderSensitive: true,
    expectedConcepts: ['WITH CTE', 'GROUP BY', 'MAX'],
    sampleSolutionOutline: 'Define a WITH topic_best CTE computing MAX(score) per topic, then filter best_score >= 85.',
    commonPitfalls: ['Misspelling CTE column aliases in the outer SELECT.'],
  },
  {
    id: 'sql-window-rank',
    title: 'Top Scorer per Cohort Using Window Functions',
    difficulty: 'ADVANCED',
    topicTag: 'WINDOW_RANK',
    schemaSql: `
      CREATE TABLE cohort_scores (id INTEGER PRIMARY KEY, cohort TEXT NOT NULL, learner TEXT NOT NULL, points INTEGER NOT NULL);
    `,
    seedSql: `
      INSERT INTO cohort_scores VALUES
        (1, 'A', 'Nia', 95),
        (2, 'A', 'Omar', 88),
        (3, 'B', 'Priya', 92),
        (4, 'B', 'Quinn', 97);
    `,
    prompt:
      'Return `cohort`, `learner`, and `points` for the #1 ranked learner in each cohort (highest `points`), ordered by `cohort` ASC.',
    referenceSql: `
      WITH ranked AS (
        SELECT cohort, learner, points,
               ROW_NUMBER() OVER (PARTITION BY cohort ORDER BY points DESC, learner ASC) AS rn
        FROM cohort_scores
      )
      SELECT cohort, learner, points
      FROM ranked
      WHERE rn = 1
      ORDER BY cohort ASC;
    `,
    expectedRows: [
      { cohort: 'A', learner: 'Nia', points: 95 },
      { cohort: 'B', learner: 'Quinn', points: 97 },
    ],
    orderSensitive: true,
    expectedConcepts: ['ROW_NUMBER', 'OVER', 'PARTITION BY', 'CTE'],
    sampleSolutionOutline: 'Rank within each cohort using ROW_NUMBER() OVER (PARTITION BY cohort ORDER BY points DESC) in a CTE and filter rn = 1.',
    commonPitfalls: ['Filtering on a window function in WHERE instead of wrapping in a CTE/subquery.'],
  },
  {
    id: 'sql-window-running-total',
    title: 'Cumulative Study Minutes Running Total',
    difficulty: 'ADVANCED',
    topicTag: 'WINDOW_RUNNING_TOTAL',
    schemaSql: `
      CREATE TABLE study_days (day_num INTEGER PRIMARY KEY, minutes INTEGER NOT NULL);
    `,
    seedSql: `
      INSERT INTO study_days VALUES (1, 30), (2, 45), (3, 25);
    `,
    prompt:
      'Return `day_num`, `minutes`, and `running_total` (cumulative sum of `minutes` ordered by `day_num` ASC).',
    referenceSql: `
      SELECT day_num,
             minutes,
             SUM(minutes) OVER (ORDER BY day_num ASC) AS running_total
      FROM study_days
      ORDER BY day_num ASC;
    `,
    expectedRows: [
      { day_num: 1, minutes: 30, running_total: 30 },
      { day_num: 2, minutes: 45, running_total: 75 },
      { day_num: 3, minutes: 25, running_total: 100 },
    ],
    orderSensitive: true,
    expectedConcepts: ['SUM() OVER', 'ORDER BY', 'running total'],
    sampleSolutionOutline: 'Use SUM(minutes) OVER (ORDER BY day_num ASC) AS running_total.',
    commonPitfalls: ['Using GROUP BY which collapses rows instead of preserving per-day rows.'],
  },
  {
    id: 'sql-indexing-composite-lookup',
    title: 'Composite Index Selective Lookup',
    difficulty: 'INTERMEDIATE',
    topicTag: 'INDEXING',
    schemaSql: `
      CREATE TABLE events (
        id INTEGER PRIMARY KEY,
        tenant_id INTEGER NOT NULL,
        event_type TEXT NOT NULL,
        created_day INTEGER NOT NULL
      );
      CREATE INDEX idx_events_tenant_type ON events (tenant_id, event_type, created_day);
    `,
    seedSql: `
      INSERT INTO events VALUES
        (1, 7, 'LOGIN', 20260101),
        (2, 7, 'LOGIN', 20260105),
        (3, 7, 'LOGOUT', 20260105),
        (4, 8, 'LOGIN', 20260105);
    `,
    prompt:
      'Write a query aligned with the leftmost prefix of `idx_events_tenant_type` to return `id` and `created_day` for `tenant_id = 7` and `event_type = \'LOGIN\'`, ordered by `created_day` ASC.',
    referenceSql: `
      SELECT id, created_day
      FROM events
      WHERE tenant_id = 7 AND event_type = 'LOGIN'
      ORDER BY created_day ASC;
    `,
    expectedRows: [
      { id: 1, created_day: 20260101 },
      { id: 2, created_day: 20260105 },
    ],
    orderSensitive: true,
    expectedConcepts: ['composite index', 'leftmost prefix', 'predicate alignment'],
    sampleSolutionOutline: 'Filter on tenant_id and event_type (leftmost index columns) and order by created_day.',
    commonPitfalls: ['Wrapping indexed columns in functions like ABS(tenant_id) which prevents index use.'],
  },
  {
    id: 'sql-self-join-hierarchy',
    title: 'Self-Join Manager Hierarchy',
    difficulty: 'INTERMEDIATE',
    topicTag: 'SELF_JOIN',
    schemaSql: `
      CREATE TABLE engineers (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        manager_id INTEGER
      );
    `,
    seedSql: `
      INSERT INTO engineers VALUES
        (1, 'Ada', NULL),
        (2, 'Grace', 1),
        (3, 'Linus', 1),
        (4, 'Barbara', 2);
    `,
    prompt:
      'Return each engineer `name` alongside their `manager_name` (NULL if no manager), ordered by engineer `id` ASC.',
    referenceSql: `
      SELECT e.name, m.name AS manager_name
      FROM engineers e
      LEFT JOIN engineers m ON e.manager_id = m.id
      ORDER BY e.id ASC;
    `,
    expectedRows: [
      { name: 'Ada', manager_name: null },
      { name: 'Grace', manager_name: 'Ada' },
      { name: 'Linus', manager_name: 'Ada' },
      { name: 'Barbara', manager_name: 'Grace' },
    ],
    orderSensitive: true,
    expectedConcepts: ['self join', 'LEFT JOIN', 'table aliases'],
    sampleSolutionOutline: 'LEFT JOIN engineers m ON e.manager_id = m.id.',
    commonPitfalls: ['Using INNER JOIN which drops top-level engineers with NULL manager_id.'],
  },
  {
    id: 'sql-case-conditional-agg',
    title: 'Conditional Aggregation with CASE',
    difficulty: 'INTERMEDIATE',
    topicTag: 'CASE_AGGREGATION',
    schemaSql: `
      CREATE TABLE builds (
        id INTEGER PRIMARY KEY,
        repo TEXT NOT NULL,
        status TEXT NOT NULL
      );
    `,
    seedSql: `
      INSERT INTO builds VALUES
        (1, 'core', 'PASS'),
        (2, 'core', 'FAIL'),
        (3, 'core', 'PASS'),
        (4, 'ui', 'FAIL'),
        (5, 'ui', 'FAIL');
    `,
    prompt:
      'For each `repo`, compute `pass_count` and `fail_count`, ordered by `repo` ASC.',
    referenceSql: `
      SELECT
        repo,
        SUM(CASE WHEN status = 'PASS' THEN 1 ELSE 0 END) AS pass_count,
        SUM(CASE WHEN status = 'FAIL' THEN 1 ELSE 0 END) AS fail_count
      FROM builds
      GROUP BY repo
      ORDER BY repo ASC;
    `,
    expectedRows: [
      { repo: 'core', pass_count: 2, fail_count: 1 },
      { repo: 'ui', pass_count: 0, fail_count: 2 },
    ],
    orderSensitive: true,
    expectedConcepts: ['CASE WHEN', 'conditional aggregation', 'GROUP BY'],
    sampleSolutionOutline: 'Use SUM(CASE WHEN status = ... THEN 1 ELSE 0 END) per repo.',
    commonPitfalls: ['Filtering with WHERE status = "PASS" which removes repos with 0 passes.'],
  },
  {
    id: 'sql-window-lag-delta',
    title: 'Window Function LAG Latency Delta',
    difficulty: 'ADVANCED',
    topicTag: 'WINDOW_FUNCTIONS',
    schemaSql: `
      CREATE TABLE benchmarks (
        run_id INTEGER PRIMARY KEY,
        latency_ms INTEGER NOT NULL
      );
    `,
    seedSql: `
      INSERT INTO benchmarks VALUES
        (1, 120),
        (2, 95),
        (3, 110);
    `,
    prompt:
      'Return `run_id`, `latency_ms`, and `delta_ms` (`latency_ms - previous run latency_ms`, NULL for the first run) ordered by `run_id` ASC.',
    referenceSql: `
      SELECT
        run_id,
        latency_ms,
        latency_ms - LAG(latency_ms) OVER (ORDER BY run_id ASC) AS delta_ms
      FROM benchmarks
      ORDER BY run_id ASC;
    `,
    expectedRows: [
      { run_id: 1, latency_ms: 120, delta_ms: null },
      { run_id: 2, latency_ms: 95, delta_ms: -25 },
      { run_id: 3, latency_ms: 110, delta_ms: 15 },
    ],
    orderSensitive: true,
    expectedConcepts: ['LAG', 'window function', 'OVER (ORDER BY ...)'],
    sampleSolutionOutline: 'Compute latency_ms - LAG(latency_ms) OVER (ORDER BY run_id ASC).',
    commonPitfalls: ['Omitting ORDER BY inside OVER() causing non-deterministic previous row selection.'],
  },
  {
    id: 'sql-exists-anti-join',
    title: 'Find Unenrolled Students via NOT EXISTS',
    difficulty: 'INTERMEDIATE',
    topicTag: 'SUBQUERIES_EXISTS',
    schemaSql: `
      CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
      CREATE TABLE enrollments (student_id INTEGER NOT NULL, course_code TEXT NOT NULL);
    `,
    seedSql: `
      INSERT INTO students VALUES (1, 'Asha'), (2, 'Bikram'), (3, 'Chitra');
      INSERT INTO enrollments VALUES (1, 'CS101'), (3, 'CS201');
    `,
    prompt:
      'Return `id` and `name` of students who have zero rows in `enrollments`, ordered by `id` ASC.',
    referenceSql: `
      SELECT s.id, s.name
      FROM students s
      WHERE NOT EXISTS (
        SELECT 1 FROM enrollments e WHERE e.student_id = s.id
      )
      ORDER BY s.id ASC;
    `,
    expectedRows: [{ id: 2, name: 'Bikram' }],
    orderSensitive: true,
    expectedConcepts: ['NOT EXISTS', 'correlated subquery', 'anti-join'],
    sampleSolutionOutline: 'Use WHERE NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = s.id).',
    commonPitfalls: ['Using NOT IN with nullable subquery columns which can return 0 rows.'],
  },
]

// ── Systems Design Scenarios (10 Scenarios) ──────────────────────────────────

export const SYSTEMS_DESIGN_SCENARIOS: readonly SystemsDesignScenario[] = [
  {
    id: 'sd-url-shortener',
    title: 'URL Shortening Service',
    difficulty: 'FOUNDATIONAL',
    prompt: 'Design a URL shortening service supporting custom aliases, high read throughput, and link expiration.',
    functionalRequirements: [
      'Create a short URL for a valid long URL with optional custom alias and TTL.',
      'Redirect short URLs to the original URL with HTTP 301/302.',
      'Basic click count telemetry.',
    ],
    nonFunctionalRequirements: [
      'Read-heavy workload (100:1 read-to-write ratio).',
      'Low redirect latency (< 50ms p95).',
      'High availability for redirects.',
    ],
    constraints: [
      'Short codes must be collision-free and non-guessable if private.',
      'Must reject malicious/invalid URLs.',
    ],
    keyTradeoffs: [
      'Pre-generated key range / counter encoding vs random hash + collision check.',
      '301 (browser cached, misses analytics) vs 302 (server hit, accurate analytics).',
    ],
    rubricCriteria: ['Key generation', 'Read caching', 'Redirect semantics', 'Abuse/validation'],
    defensibleApproaches: [
      {
        name: 'Distributed Counter + Base62 Encoding',
        summary: 'Allocate non-overlapping numeric ranges per writer and encode IDs in Base62.',
        bestWhen: 'Predictable collision-free generation without extra DB round-trips is prioritized.',
        tradeoffs: ['Sequential IDs can be enumerable unless scrambled/salted.'],
      },
      {
        name: 'Random Short Code + Unique Index + Cache-Aside',
        summary: 'Generate 7-8 char cryptographic random codes, enforce DB uniqueness, and cache hot redirects.',
        bestWhen: 'Non-guessability and simple horizontal writer scaling are prioritized.',
        tradeoffs: ['Requires rare collision retry on insert.'],
      },
    ],
    counterfactuals: [
      {
        constraintChange: 'Strict requirement for real-time per-click analytics at 50k RPS.',
        architecturalImpact: 'Cannot use HTTP 301; must decouple click logging via an async queue/stream instead of synchronous DB writes.',
        revisedFocus: 'Async telemetry buffering and 302 redirects.',
      },
      {
        constraintChange: '100x growth in active links exceeding single-node RAM.',
        architecturalImpact: 'Partition key-value store by short-code prefix and evict cold links from cache.',
        revisedFocus: 'Sharding and LRU/LFU cache eviction.',
      },
    ],
  },
  {
    id: 'sd-file-storage',
    title: 'Distributed File Storage & Sync',
    difficulty: 'INTERMEDIATE',
    prompt: 'Design a personal file storage and multi-device sync service supporting large files and offline edits.',
    functionalRequirements: [
      'Upload, download, and version files across devices.',
      'Detect and surface sync conflicts cleanly.',
    ],
    nonFunctionalRequirements: [
      'Bandwidth efficiency for small edits to large files.',
      'Durable blob storage (zero silent data loss).',
    ],
    constraints: [
      'Mobile/desktop clients may go offline for hours.',
      'Metadata consistency must not corrupt file trees.',
    ],
    keyTradeoffs: [
      'Whole-file upload vs content-defined chunking + deduplication.',
      'Last-write-wins vs conflict-copy preservation.',
    ],
    rubricCriteria: ['Chunking', 'Metadata vs blob separation', 'Conflict resolution', 'Sync protocol'],
    defensibleApproaches: [
      {
        name: 'Block/Chunked Blob Store + Relational Metadata DB',
        summary: 'Split files into content-hashed chunks stored in object storage; track file versions and chunk manifests in a transactional DB.',
        bestWhen: 'Deduplication, resumable uploads, and delta sync matter.',
        tradeoffs: ['Garbage-collecting unreferenced chunks requires reference counting or mark-and-sweep.'],
      },
      {
        name: 'Presigned Object Upload + Eventual Sync Log',
        summary: 'Clients upload whole objects directly to object storage via presigned URLs and commit metadata versions.',
        bestWhen: 'Simplicity and low server bandwidth are prioritized over delta sync.',
        tradeoffs: ['Inefficient for small edits to large binary files.'],
      },
    ],
    counterfactuals: [
      {
        constraintChange: 'Client bandwidth drops by 10x on metered cellular networks.',
        architecturalImpact: 'Delta/chunked sync and compression become mandatory; whole-file re-uploads fail.',
        revisedFocus: 'Content-defined chunking and resumable transfers.',
      },
      {
        constraintChange: 'Zero-knowledge client-side encryption required.',
        architecturalImpact: 'Server cannot deduplicate identical plaintext chunks across users.',
        revisedFocus: 'Per-user convergent or client-managed keys.',
      },
    ],
  },
  {
    id: 'sd-event-discovery',
    title: 'Local & Regional Event Discovery Platform',
    difficulty: 'INTERMEDIATE',
    prompt: 'Design an event discovery platform supporting geo-spatial search, category filtering, and deadline alerts.',
    functionalRequirements: [
      'Search events by city/radius, date range, and tags.',
      'Ingest updates from organizers and external feeds.',
    ],
    nonFunctionalRequirements: [
      'Search p95 < 150ms.',
      'Freshness within minutes for sold-out or cancelled events.',
    ],
    constraints: [
      'Duplicate events from multiple feeds must be deduplicated.',
      'Timezone handling must be exact.',
    ],
    keyTradeoffs: [
      'Geohash/R-tree spatial index vs inverted full-text index.',
      'Eager fanout indexing vs query-time filtering.',
    ],
    rubricCriteria: ['Geo-indexing', 'Deduplication', 'Timezones', 'Feed freshness'],
    defensibleApproaches: [
      {
        name: 'PostgreSQL + PostGIS + FTS',
        summary: 'Unified relational store with spatial GiST index and full-text GIN index.',
        bestWhen: 'Moderate scale with strong transactional deduplication.',
        tradeoffs: ['Complex multi-facet ranking can strain a single DB at very high QPS.'],
      },
      {
        name: 'Canonical DB + Dedicated Search Index',
        summary: 'Store canonical normalized events in SQL and stream updates to a geo-capable search engine.',
        bestWhen: 'High read QPS and complex relevance scoring are required.',
        tradeoffs: ['Eventual consistency lag between ingestion and search visibility.'],
      },
    ],
    counterfactuals: [
      {
        constraintChange: 'Strict zero-stale-seat requirement for ticketed events.',
        architecturalImpact: 'Search index can serve discovery, but availability/checkout must query the transactional source of truth.',
        revisedFocus: 'Split discovery vs transactional read path.',
      },
      {
        constraintChange: '10x spike in untrusted external RSS/HTML feeds.',
        architecturalImpact: 'Need SSRF-safe ingestion workers, canonical URL normalization, and provenance tracking.',
        revisedFocus: 'Ingestion isolation and dedup pipeline.',
      },
    ],
  },
  {
    id: 'sd-notification-delivery',
    title: 'Multi-Channel Notification Delivery System',
    difficulty: 'INTERMEDIATE',
    prompt: 'Design a notification service delivering email, push, and in-app alerts with user preferences and rate limits.',
    functionalRequirements: [
      'Accept notification requests and route per user channel preferences.',
      'Support scheduled digests and urgent transactional alerts.',
    ],
    nonFunctionalRequirements: [
      'At-least-once delivery with deduplication.',
      'Isolation between bulk digests and urgent OTP/security alerts.',
    ],
    constraints: [
      'Third-party email/push providers have strict rate limits and transient outages.',
    ],
    keyTradeoffs: [
      'Shared queue vs priority-isolated queues.',
      'Strict deduplication window vs delivery latency.',
    ],
    rubricCriteria: ['Priority isolation', 'Retries & DLQ', 'Idempotency', 'User preferences'],
    defensibleApproaches: [
      {
        name: 'Priority-Partitioned Queues + Channel Workers',
        summary: 'Separate urgent vs bulk queues, with per-provider rate-limited workers and dead-letter queues.',
        bestWhen: 'Bulk campaigns must never starve transactional alerts.',
        tradeoffs: ['More operational queues and worker pools to monitor.'],
      },
      {
        name: 'Unified Event Log + Consumer Groups',
        summary: 'Append notification intents to a partitioned log; channel consumers filter and dispatch.',
        bestWhen: 'Replayability and audit trails are primary.',
        tradeoffs: ['Per-message priority preemption is harder in pure FIFO partitions.'],
      },
    ],
    counterfactuals: [
      {
        constraintChange: 'Primary email provider suffers a 30-minute outage.',
        architecturalImpact: 'Circuit breaker trips, retries back off exponentially, and urgent alerts fail over or surface in-app.',
        revisedFocus: 'Provider failover and backpressure.',
      },
      {
        constraintChange: 'Users complain about duplicate push notifications during retries.',
        architecturalImpact: 'Enforce idempotency keys per (user, event, channel) before provider dispatch.',
        revisedFocus: 'Idempotent dispatch ledger.',
      },
    ],
  },
  {
    id: 'sd-search-service',
    title: 'Full-Text & Hybrid Search Service',
    difficulty: 'ADVANCED',
    prompt: 'Design a local-first or cloud document search service combining lexical FTS5/BM25 with optional vector similarity.',
    functionalRequirements: [
      'Index documents incrementally on create/update/delete.',
      'Support keyword, phrase, and semantic queries with citations.',
    ],
    nonFunctionalRequirements: [
      'Query latency < 100ms for typical queries.',
      'Deterministic fallback when vector embeddings are unavailable.',
    ],
    constraints: [
      'Must prevent query-syntax injection crashes.',
      'Must not fabricate snippets or citations.',
    ],
    keyTradeoffs: [
      'BM25 lexical precision vs dense vector semantic recall.',
      'Reciprocal Rank Fusion (RRF) vs learned score normalization.',
    ],
    rubricCriteria: ['Tokenization & FTS', 'Hybrid fusion', 'Query sanitization', 'Index freshness'],
    defensibleApproaches: [
      {
        name: 'SQLite FTS5 + Optional Vector Index with RRF',
        summary: 'Default to sanitized FTS5 BM25; optionally fuse vector top-K via Reciprocal Rank Fusion.',
        bestWhen: 'Local-first privacy and zero external dependencies are valued.',
        tradeoffs: ['Single-machine memory/disk limits at multi-terabyte scale.'],
      },
      {
        name: 'Distributed Inverted + HNSW Search Cluster',
        summary: 'Sharded search cluster combining BM25 and HNSW vector segments.',
        bestWhen: 'Multi-tenant cloud scale with millions of documents.',
        tradeoffs: ['High operational complexity and memory footprint for HNSW graphs.'],
      },
    ],
    counterfactuals: [
      {
        constraintChange: 'Embedding model is disabled or offline.',
        architecturalImpact: 'Hybrid path degrades cleanly to deterministic lexical FTS5 without failing search.',
        revisedFocus: 'Graceful lexical fallback.',
      },
      {
        constraintChange: 'Document corpus grows 50x with frequent updates.',
        architecturalImpact: 'Batch index writes and tune segment merges to avoid write stalls.',
        revisedFocus: 'Write batching and segment compaction.',
      },
    ],
  },
  {
    id: 'sd-task-queue',
    title: 'Distributed Task & Message Queue',
    difficulty: 'ADVANCED',
    prompt: 'Design a reliable background job queue supporting delayed jobs, retries, visibility timeouts, and dead-letter handling.',
    functionalRequirements: [
      'Enqueue jobs with optional delay and max retry count.',
      'Lease jobs to workers with heartbeat/visibility timeout.',
    ],
    nonFunctionalRequirements: [
      'No silent job loss on worker crash.',
      'Bounded queue growth under slow consumers.',
    ],
    constraints: [
      'Workers may crash mid-execution or experience clock skew.',
    ],
    keyTradeoffs: [
      'At-least-once (with idempotent handlers) vs costly distributed exactly-once.',
      'Pull-based polling vs push/long-poll notifications.',
    ],
    rubricCriteria: ['Leasing & visibility timeout', 'Retries & backoff', 'DLQ', 'Backpressure'],
    defensibleApproaches: [
      {
        name: 'Relational Queue (SKIP LOCKED) + Lease Timestamps',
        summary: 'Store jobs in SQL; workers claim rows via SELECT ... FOR UPDATE SKIP LOCKED with lease expiry.',
        bestWhen: 'Transactional enqueueing alongside business state at moderate throughput.',
        tradeoffs: ['DB vacuum/lock contention above tens of thousands of jobs/sec.'],
      },
      {
        name: 'Partitioned Log + Consumer Offsets / Broker',
        summary: 'Dedicated message broker with partitioned topics, visibility leases, and DLQ topics.',
        bestWhen: 'High throughput and independent scaling of producers/consumers.',
        tradeoffs: ['Requires separate outbox pattern for atomic DB + queue writes.'],
      },
    ],
    counterfactuals: [
      {
        constraintChange: 'Job execution time varies from 100ms to 20 minutes.',
        architecturalImpact: 'Fixed short visibility timeouts cause duplicate execution; workers must send lease heartbeats.',
        revisedFocus: 'Dynamic lease extension / heartbeats.',
      },
      {
        constraintChange: 'Poison-pill payload crashes every worker that picks it up.',
        architecturalImpact: 'Track delivery attempt count and route to DLQ after N failures.',
        revisedFocus: 'Bounded retries and DLQ isolation.',
      },
    ],
  },
  {
    id: 'sd-analytics-pipeline',
    title: 'Real-Time & Batch Analytics Pipeline',
    difficulty: 'ADVANCED',
    prompt: 'Design an event analytics pipeline supporting both near-real-time dashboards and accurate daily rollups.',
    functionalRequirements: [
      'Ingest telemetry events at high volume.',
      'Serve 1-minute live metrics and exact daily aggregations.',
    ],
    nonFunctionalRequirements: [
      'Late-arriving events must be reconciled accurately.',
      'Backfills must not corrupt live dashboards.',
    ],
    constraints: [
      'Mobile clients may batch and send events hours late.',
    ],
    keyTradeoffs: [
      'Lambda (dual stream + batch) vs Kappa (single replayable log) architecture.',
      'Approximate sketches (HyperLogLog) vs exact distinct counts.',
    ],
    rubricCriteria: ['Event time vs processing time', 'Watermarks', 'Idempotent sinks', 'Storage partitioning'],
    defensibleApproaches: [
      {
        name: 'Kappa Pipeline with Event-Time Windows',
        summary: 'Durable event log feeding a stream processor with watermarks and idempotent upserts into columnar storage.',
        bestWhen: 'Single codebase for live and backfill processing is desired.',
        tradeoffs: ['Replaying months of raw logs can be slower than querying pre-compacted batch tables.'],
      },
      {
        name: 'Hybrid Stream + Daily Batch Reconciliation',
        summary: 'Fast streaming path for recent minutes + nightly batch job writing authoritative daily partitions.',
        bestWhen: 'Financial or SLA reporting demands exactness.',
        tradeoffs: ['Two pipelines to maintain and keep semantically aligned.'],
      },
    ],
    counterfactuals: [
      {
        constraintChange: 'Events regularly arrive 12 hours late due to offline devices.',
        architecturalImpact: 'Short streaming windows drop late data unless watermarks/allowed-lateness or batch reconciliation are used.',
        revisedFocus: 'Late-arrival reconciliation.',
      },
      {
        constraintChange: 'Exact unique-user counts required across 1B events/day.',
        architecturalImpact: 'Memory explodes for exact sets; must partition by user_id or accept HLL approximation where allowed.',
        revisedFocus: 'Sketching vs partitioned exact aggregation.',
      },
    ],
  },
  {
    id: 'sd-collaborative-app',
    title: 'Collaborative Document / Whiteboard Application',
    difficulty: 'ADVANCED',
    prompt: 'Design a real-time collaborative editor where multiple users edit the same document concurrently, including brief offline periods.',
    functionalRequirements: [
      'Broadcast concurrent edits to connected peers in < 200ms.',
      'Converge all replicas to the same state after network partitions.',
    ],
    nonFunctionalRequirements: [
      'Zero lost keystrokes on concurrent edits.',
      'Clear presence/cursor indicators.',
    ],
    constraints: [
      'Clients may disconnect and reconnect with buffered local edits.',
    ],
    keyTradeoffs: [
      'Operational Transformation (OT) vs Conflict-Free Replicated Data Types (CRDTs).',
      'Snapshot frequency vs operation log replay cost.',
    ],
    rubricCriteria: ['Convergence model', 'WebSocket fanout', 'Checkpointing', 'Auth & permissions'],
    defensibleApproaches: [
      {
        name: 'CRDT State/Delta Sync over WebSockets',
        summary: 'Clients apply local edits immediately using CRDTs and exchange compact state vectors/deltas.',
        bestWhen: 'Offline-first editing and peer/decentralized merge semantics are important.',
        tradeoffs: ['Higher metadata overhead per character/object unless compacted.'],
      },
      {
        name: 'Server-Sequenced Operational Transformation (OT)',
        summary: 'Central room server orders operations and transforms concurrent client edits.',
        bestWhen: 'Thin clients and centralized room authority are preferred.',
        tradeoffs: ['Complex transform matrix and single-server room coordination.'],
      },
    ],
    counterfactuals: [
      {
        constraintChange: 'Offline editing must work for 24 hours before reconnecting.',
        architecturalImpact: 'CRDTs handle long offline divergence cleanly; OT suffers from deep transform queues.',
        revisedFocus: 'CRDTs and state-vector sync.',
      },
      {
        constraintChange: '10,000 viewers join a single read-only document.',
        architecturalImpact: 'Separate ephemeral presence/cursor broadcast from authoritative edit stream.',
        revisedFocus: 'Read-only fanout tiers and cursor throttling.',
      },
    ],
  },
  {
    id: 'sd-telemetry-ingestion',
    title: 'High-Volume IoT / Edge Telemetry Ingestion Service',
    difficulty: 'INTERMEDIATE',
    prompt: 'Design a telemetry ingestion service collecting periodic sensor readings from 500,000 edge devices over intermittent networks.',
    functionalRequirements: [
      'Ingest batched sensor payloads with idempotent deduplication.',
      'Support recent per-device time-series queries and threshold alerts.',
    ],
    nonFunctionalRequirements: [
      'Handle bursty reconnect storms without dropping accepted batches.',
      'Retain raw metrics for 30 days and downsampled rollups for 1 year.',
    ],
    constraints: [
      'Devices may buffer readings offline for up to 6 hours before reconnecting.',
    ],
    keyTradeoffs: [
      'MQTT/persistent connections vs HTTP/2 batch POST with jittered backoff.',
      'Time-series partitioning by time vs device_id.',
    ],
    rubricCriteria: ['Idempotency keys', 'Backpressure & buffering', 'Time-series partitioning', 'Reconnect jitter'],
    defensibleApproaches: [
      {
        name: 'Stateless Ingest API + Partitioned Log + Time-Series Store',
        summary: 'Edge devices POST signed, idempotent batches with jittered backoff into a partitioned log feeding a time-series DB.',
        bestWhen: 'Intermittent connectivity and bursty reconnects dominate.',
        tradeoffs: ['Higher per-batch header overhead than long-lived MQTT sessions.'],
      },
      {
        name: 'MQTT Broker Cluster + Stream Consumer',
        summary: 'Lightweight binary pub/sub for constrained MCUs with QoS 1 at-least-once delivery and stream consumers.',
        bestWhen: 'Bidirectional device commands and low-power framing are required.',
        tradeoffs: ['Stateful broker connection management during mass reconnects.'],
      },
    ],
    counterfactuals: [
      {
        constraintChange: 'A regional power outage causes 200,000 devices to reconnect simultaneously.',
        architecturalImpact: 'Synchronized retries cause a thundering herd; enforce exponential backoff + jitter and shed non-critical telemetry.',
        revisedFocus: 'Thundering-herd mitigation and backpressure.',
      },
      {
        constraintChange: 'A firmware bug causes 5% of devices to resend the same batch ID 100 times.',
        architecturalImpact: 'Use bounded-TTL idempotency keys per device_id + batch_seq before writing to storage.',
        revisedFocus: 'Idempotent deduplication at ingest.',
      },
    ],
  },
  {
    id: 'sd-rbac-auth-gateway',
    title: 'Multi-Tenant API Auth & RBAC Policy Gateway',
    difficulty: 'ADVANCED',
    prompt: 'Design an authentication and role-based access control (RBAC) gateway for a multi-tenant developer platform.',
    functionalRequirements: [
      'Authenticate API clients via short-lived tokens and API keys.',
      'Enforce tenant-scoped RBAC permissions with immediate revocation on compromise.',
    ],
    nonFunctionalRequirements: [
      'Authorization check adds < 5ms p99 latency.',
      'Zero cross-tenant data leakage.',
    ],
    constraints: [
      'Revoking a compromised API key or role must take effect within 5 seconds.',
    ],
    keyTradeoffs: [
      'Stateless JWT verification vs stateful token/revocation lookup.',
      'Local in-memory policy cache with invalidation vs centralized policy service.',
    ],
    rubricCriteria: ['Token revocation', 'Tenant isolation', 'Key hashing', 'Audit logging'],
    defensibleApproaches: [
      {
        name: 'Short-Lived JWTs + Distributed Revocation/Policy Cache',
        summary: 'Verify signatures locally, check a compact Redis/in-memory revocation set for critical revocations, and enforce tenant_id in every downstream query.',
        bestWhen: 'Low p99 latency with bounded revocation windows is needed.',
        tradeoffs: ['Requires pub/sub cache invalidation to meet strict revocation SLAs.'],
      },
      {
        name: 'Opaque Tokens + Introspection Cache',
        summary: 'Store hashed tokens centrally and cache positive introspection results for a 2-second TTL.',
        bestWhen: 'Instant revocation and zero-trust central control outweigh statelessness.',
        tradeoffs: ['Introspection store becomes a tier-0 availability dependency.'],
      },
    ],
    counterfactuals: [
      {
        constraintChange: 'The central revocation cache becomes unreachable.',
        architecturalImpact: 'Must decide fail-closed (deny sensitive mutations) vs fail-open (allow low-risk reads) explicitly.',
        revisedFocus: 'Fail-closed security posture.',
      },
      {
        constraintChange: 'A tenant admin accidentally deletes a role used by 500 service accounts.',
        architecturalImpact: 'Require soft-delete grace window or two-person confirmation and emit immutable audit events.',
        revisedFocus: 'RBAC policy change safety & auditability.',
      },
    ],
  },
]

export function getQuestionsByMode(mode: InterviewMode): readonly InterviewQuestion[] {
  return INTERVIEW_QUESTION_BANK.filter((q) => q.mode === mode)
}

export function getSqlExerciseById(id: string): SqlExercise | undefined {
  return SQL_EXERCISES.find((ex) => ex.id === id)
}

export function getSystemsDesignScenarioById(id: string): SystemsDesignScenario | undefined {
  return SYSTEMS_DESIGN_SCENARIOS.find((s) => s.id === id)
}
