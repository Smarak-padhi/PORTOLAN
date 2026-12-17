/**
 * Portolan Career Domain — Engineering Role Catalogue & Deterministic Recommender
 *
 * Covers 14 core engineering & computing roles with transparent requirements,
 * beginner paths, and regional/market uncertainties. Zero personality gatekeeping.
 */

import type { LearningEvidenceLevel } from '../companion/types.js'
import type { RoleProfile, SkillRequirement } from './types.js'

function req(
  skillId: string,
  skillName: string,
  category: SkillRequirement['category'],
  importance: SkillRequirement['importance'],
  targetEvidenceLevel: LearningEvidenceLevel,
  description: string,
): SkillRequirement {
  return {
    skillId,
    skillName,
    category,
    importance,
    targetEvidenceLevel,
    description,
  }
}

export const ROLE_CATALOGUE: readonly RoleProfile[] = [
  {
    id: 'software-engineer',
    title: 'Software Engineer',
    domain: 'SOFTWARE',
    summary:
      'Designs, implements, tests, and maintains reliable software systems across desktop, server, or platform boundaries.',
    responsibilities: [
      'Translate ambiguous user or product needs into modular, maintainable code.',
      'Write automated tests, review peer code, and debug production issues.',
      'Reason about data structures, algorithmic complexity, and failure modes.',
    ],
    prerequisites: ['Programming fundamentals in at least one typed or dynamic language', 'Basic Git workflow'],
    technologies: ['TypeScript', 'Python', 'Java / Go / Rust', 'Git', 'SQL', 'Linux CLI'],
    coreConcepts: ['Data Structures & Algorithms', 'Modular Design', 'Testing & Debugging', 'Concurrency Basics'],
    skillRequirements: [
      req('dsa-core', 'Data Structures & Algorithms', 'FUNDAMENTAL', 'CORE', 'INDEPENDENTLY_DEMONSTRATED', 'Solve medium problems without memorized templates.'),
      req('software-testing', 'Automated Testing & Debugging', 'TOOLING', 'CORE', 'INDEPENDENTLY_DEMONSTRATED', 'Write unit and integration tests that catch regressions.'),
      req('git-workflow', 'Version Control & Code Review', 'TOOLING', 'CORE', 'RETAINED', 'Manage branches, diffs, and constructive reviews.'),
    ],
    exampleProjects: [
      'Local-first CLI task & knowledge indexer with SQLite FTS',
      'Deterministic scheduling simulator with property-based tests',
    ],
    adjacentRoleIds: ['backend-engineer', 'full-stack-engineer', 'cloud-devops-engineer'],
    beginnerPath: [
      'Build 2 small CLI or library projects with automated tests.',
      'Practice foundational arrays, hash maps, trees, and graphs.',
      'Document design tradeoffs in short Architecture Decision Records.',
    ],
    assessmentFormats: ['Coding & DSA problem solving', 'Code review / debugging', 'Project deep dive', 'Behavioral STAR'],
    regionalMarketUncertainties: [
      'Junior hiring volume varies sharply by region and hiring cycle; internships and co-ops often carry higher weight than cold applications.',
      'Language preferences vary locally (Java/C# in enterprise hubs vs TypeScript/Python/Go in product startups).',
    ],
    tags: ['software', 'cs', 'algorithms', 'testing', 'systems', 'generalist'],
  },
  {
    id: 'backend-engineer',
    title: 'Backend Engineer',
    domain: 'BACKEND',
    summary:
      'Builds APIs, data storage layers, background workers, and distributed services with an emphasis on correctness, latency, and reliability.',
    responsibilities: [
      'Design relational/document schemas, indexes, and transactional workflows.',
      'Build authenticated, rate-limited, observable HTTP/RPC APIs.',
      'Diagnose bottlenecks, deadlocks, and data consistency bugs.',
    ],
    prerequisites: ['Programming fundamentals', 'Basic HTTP and relational database concepts'],
    technologies: ['PostgreSQL / SQLite', 'Node.js / Go / Python / Java', 'REST / gRPC', 'Redis', 'Docker'],
    coreConcepts: ['ACID Transactions', 'Indexing & Query Plans', 'Caching & Queues', 'Auth & Security Boundaries'],
    skillRequirements: [
      req('sql-modeling', 'SQL & Data Modeling', 'SYSTEMS', 'CORE', 'INDEPENDENTLY_DEMONSTRATED', 'Design normalized schemas and debug slow queries.'),
      req('api-design', 'API & Service Design', 'SYSTEMS', 'CORE', 'INDEPENDENTLY_DEMONSTRATED', 'Handle validation, idempotency, and error contracts.'),
      req('systems-reliability', 'Concurrency & Failure Handling', 'SYSTEMS', 'HELPFUL', 'EXPLAINED', 'Reason about retries, timeouts, and backpressure.'),
    ],
    exampleProjects: [
      'Multi-tenant job queue with idempotent retries and SQLite/Postgres persistence',
      'Rate-limited webhook ingestion gateway with audit logging',
    ],
    adjacentRoleIds: ['software-engineer', 'full-stack-engineer', 'data-engineer', 'cloud-devops-engineer'],
    beginnerPath: [
      'Build a REST API backed by SQLite or PostgreSQL with migrations.',
      'Practice SQL joins, aggregations, and index analysis.',
      'Add structured logging, input validation, and integration tests.',
    ],
    assessmentFormats: ['SQL & data modeling', 'Systems design', 'API debugging', 'DSA problem solving'],
    regionalMarketUncertainties: [
      'Entry-level backend roles often test SQL + practical API debugging more heavily than pure distributed-systems trivia.',
    ],
    tags: ['backend', 'api', 'sql', 'databases', 'distributed', 'server'],
  },
  {
    id: 'frontend-engineer',
    title: 'Frontend Engineer',
    domain: 'FRONTEND',
    summary:
      'Crafts accessible, responsive, state-predictable user interfaces and client-side application architectures.',
    responsibilities: [
      'Build accessible UI components with semantic HTML, keyboard navigation, and contrast compliance.',
      'Manage asynchronous client state, caching, and optimistic updates cleanly.',
      'Profile rendering performance, bundle size, and layout stability.',
    ],
    prerequisites: ['HTML, CSS, and JavaScript/TypeScript fundamentals'],
    technologies: ['TypeScript', 'React / Vue / Svelte', 'CSS / Tailwind', 'ARIA / WCAG', 'Vitest / Playwright'],
    coreConcepts: ['DOM & Browser Rendering', 'State Management', 'Web Accessibility (a11y)', 'Client Security (XSS/CSP)'],
    skillRequirements: [
      req('ts-ui', 'TypeScript & Component Architecture', 'DOMAIN', 'CORE', 'INDEPENDENTLY_DEMONSTRATED', 'Compose typed, testable UI primitives.'),
      req('a11y', 'Web Accessibility & Semantics', 'DOMAIN', 'CORE', 'EXPLAINED', 'Support keyboard-only and screen-reader workflows.'),
      req('client-perf', 'Client State & Rendering Performance', 'SYSTEMS', 'HELPFUL', 'GUIDED_SOLVED', 'Avoid unnecessary re-renders and race conditions.'),
    ],
    exampleProjects: [
      'Keyboard-accessible local-first Markdown & diagram workbench',
      'Offline-capable data table with virtualized rows and filter state',
    ],
    adjacentRoleIds: ['full-stack-engineer', 'software-engineer'],
    beginnerPath: [
      'Master semantic HTML, CSS Grid/Flexbox, and TypeScript fundamentals.',
      'Build an interactive app with zero UI-framework magic first, then adopt React.',
      'Audit your own UI with keyboard-only navigation and unit tests.',
    ],
    assessmentFormats: ['UI component live coding', 'Debugging async state', 'Accessibility & CSS reasoning', 'Project deep dive'],
    regionalMarketUncertainties: [
      'Many teams expect full-stack familiarity even for frontend-titled roles in smaller markets.',
    ],
    tags: ['frontend', 'ui', 'react', 'typescript', 'css', 'accessibility', 'web'],
  },
  {
    id: 'full-stack-engineer',
    title: 'Full-Stack Engineer',
    domain: 'FULL_STACK',
    summary:
      'Connects user-facing interfaces with backend APIs, persistence, and deployment pipelines end-to-end.',
    responsibilities: [
      'Own features from database schema and API contract through UI state.',
      'Maintain type-safe boundaries and end-to-end error handling.',
      'Balance iteration speed with security and maintainability.',
    ],
    prerequisites: ['JavaScript/TypeScript', 'Basic SQL and HTTP'],
    technologies: ['TypeScript', 'React', 'Node.js / Python', 'PostgreSQL / SQLite', 'Docker'],
    coreConcepts: ['End-to-End Type Safety', 'Auth & Session Security', 'Schema Migrations', 'Testing Pyramid'],
    skillRequirements: [
      req('e2e-web', 'End-to-End Feature Delivery', 'SYSTEMS', 'CORE', 'INDEPENDENTLY_DEMONSTRATED', 'Connect UI, API, and database cleanly.'),
      req('sql-modeling', 'SQL & Data Modeling', 'SYSTEMS', 'CORE', 'GUIDED_SOLVED', 'Model entities and relations safely.'),
      req('web-security', 'Web Application Security', 'SYSTEMS', 'HELPFUL', 'EXPLAINED', 'Prevent XSS, CSRF, SQLi, and broken auth.'),
    ],
    exampleProjects: [
      'Local-first personal issue tracker with SQLite persistence and keyboard UI',
      'Collaborative study planner with role-scoped API and audit trail',
    ],
    adjacentRoleIds: ['frontend-engineer', 'backend-engineer', 'software-engineer'],
    beginnerPath: [
      'Build one complete CRUD + auth app with tests across DB, API, and UI.',
      'Practice tracing bugs across network requests, SQL queries, and React state.',
    ],
    assessmentFormats: ['Full-stack feature build', 'System architecture', 'Debugging', 'Behavioral STAR'],
    regionalMarketUncertainties: [
      'Startups and mid-size product teams frequently hire full-stack generalists for early-career roles.',
    ],
    tags: ['full-stack', 'web', 'typescript', 'react', 'backend', 'sql'],
  },
  {
    id: 'ai-ml-engineer',
    title: 'AI / Machine Learning Engineer',
    domain: 'AI_ML',
    summary:
      'Trains, evaluates, serves, and monitors machine learning and LLM-backed systems with rigorous offline and online evaluation.',
    responsibilities: [
      'Build reproducible data pipelines, training loops, and evaluation harnesses.',
      'Detect data leakage, distribution shift, and hallucination failure modes.',
      'Optimize inference latency, memory footprint, and cost.',
    ],
    prerequisites: ['Python', 'Linear algebra, probability, and calculus basics'],
    technologies: ['Python', 'PyTorch / scikit-learn', 'NumPy / Pandas', 'SQL', 'ONNX / FastAPI'],
    coreConcepts: ['Bias-Variance Tradeoff', 'Evaluation Metrics & Leakage', 'Feature Engineering', 'Retrieval & Grounding'],
    skillRequirements: [
      req('ml-foundations', 'ML Modeling & Evaluation', 'DOMAIN', 'CORE', 'INDEPENDENTLY_DEMONSTRATED', 'Train baselines and measure generalization without leakage.'),
      req('python-data', 'Python Scientific Stack', 'TOOLING', 'CORE', 'INDEPENDENTLY_DEMONSTRATED', 'Vectorized computation and clean data transforms.'),
      req('ml-systems', 'Model Serving & Guardrails', 'SYSTEMS', 'HELPFUL', 'EXPLAINED', 'Validate outputs, latency, and fallback behavior.'),
    ],
    exampleProjects: [
      'Hybrid BM25 + embedding retrieval evaluator with explicit ground-truth benchmarks',
      'Tabular fraud/churn baseline comparing calibrated linear models vs gradient boosting',
    ],
    adjacentRoleIds: ['data-scientist', 'data-engineer', 'research-engineer', 'backend-engineer'],
    beginnerPath: [
      'Master Python, NumPy, and classical ML baselines before deep learning.',
      'Always build a deterministic baseline and an evaluation split first.',
      'Learn how to diagnose overfitting and data leakage.',
    ],
    assessmentFormats: ['ML theory & tradeoffs', 'Python coding & data manipulation', 'Case study / system design', 'Project deep dive'],
    regionalMarketUncertainties: [
      'Pure ML research roles often expect graduate degrees, whereas applied ML engineering roles value software engineering + evaluation rigor.',
    ],
    tags: ['ai', 'ml', 'machine-learning', 'python', 'nlp', 'llm', 'evaluation'],
  },
  {
    id: 'data-scientist',
    title: 'Data Scientist',
    domain: 'DATA_SCIENCE',
    summary:
      'Turns messy operational data into statistical insights, experiments, and predictive models that inform engineering and product decisions.',
    responsibilities: [
      'Formulate testable hypotheses and design A/B or observational analyses.',
      'Clean, join, and audit datasets for bias, missingness, and confounding.',
      'Communicate uncertainty intervals and limitations clearly to stakeholders.',
    ],
    prerequisites: ['Probability & statistics basics', 'SQL and Python/R fundamentals'],
    technologies: ['SQL', 'Python (Pandas/SciPy/scikit-learn)', 'Jupyter', 'Visualization (Matplotlib/Vega)'],
    coreConcepts: ['Hypothesis Testing', 'Experimental Design', 'Regression & Classification', 'Causal Pitfalls'],
    skillRequirements: [
      req('stats-exp', 'Statistics & Experimentation', 'DOMAIN', 'CORE', 'INDEPENDENTLY_DEMONSTRATED', 'Choose valid tests and interpret confidence intervals.'),
      req('sql-analytics', 'Analytical SQL', 'TOOLING', 'CORE', 'INDEPENDENTLY_DEMONSTRATED', 'Write window functions, CTEs, and cohort queries.'),
      req('data-story', 'Quantitative Communication', 'COMMUNICATION', 'HELPFUL', 'EXPLAINED', 'State assumptions and uncertainty honestly.'),
    ],
    exampleProjects: [
      'Cohort retention & experiment power calculator on public telemetry data',
      'Interpretable forecasting notebook with explicit error-bound reporting',
    ],
    adjacentRoleIds: ['ai-ml-engineer', 'data-engineer', 'research-engineer'],
    beginnerPath: [
      'Practice analytical SQL (CTEs, window functions, edge cases with NULLs).',
      'Work through probability, sampling bias, and A/B testing pitfalls.',
    ],
    assessmentFormats: ['SQL live coding', 'Statistics & probability', 'Product/experiment case study', 'Python data manipulation'],
    regionalMarketUncertainties: [
      'Job titles blur between Data Analyst, Data Scientist, and ML Engineer; inspect actual day-to-day responsibilities in listings.',
    ],
    tags: ['data-science', 'statistics', 'sql', 'analytics', 'experiments', 'python'],
  },
  {
    id: 'data-engineer',
    title: 'Data Engineer',
    domain: 'DATA_ENGINEERING',
    summary:
      'Builds reliable batch and streaming pipelines, warehouse models, and data quality checks that power analytics and ML.',
    responsibilities: [
      'Design idempotent ETL/ELT pipelines with schema evolution and backfill support.',
      'Optimize columnar storage, partitioning, and SQL transformations.',
      'Enforce data contracts, lineage, and freshness SLAs.',
    ],
    prerequisites: ['SQL fundamentals', 'Python or Scala/Java basics'],
    technologies: ['SQL', 'Python', 'DuckDB / PostgreSQL / Spark', 'dbt', 'Docker / Airflow'],
    coreConcepts: ['Dimensional Modeling', 'Idempotency & Backfills', 'Batch vs Streaming', 'Data Quality Contracts'],
    skillRequirements: [
      req('sql-modeling', 'SQL & Warehouse Modeling', 'SYSTEMS', 'CORE', 'INDEPENDENTLY_DEMONSTRATED', 'Model star schemas and write performant transformations.'),
      req('etl-reliability', 'Pipeline Idempotency & Testing', 'SYSTEMS', 'CORE', 'EXPLAINED', 'Handle late data, retries, and schema drift.'),
    ],
    exampleProjects: [
      'Local DuckDB + Python incremental ingestion pipeline with schema validation',
      'Event deduplication & daily rollup engine with deterministic backfill tests',
    ],
    adjacentRoleIds: ['backend-engineer', 'data-scientist', 'cloud-devops-engineer'],
    beginnerPath: [
      'Master SQL window functions, partitioning, and query plans.',
      'Build a repeatable Python + DuckDB/Postgres pipeline with automated data quality assertions.',
    ],
    assessmentFormats: ['SQL & data modeling', 'Pipeline design', 'Python coding', 'Debugging data anomalies'],
    regionalMarketUncertainties: [
      'Cloud warehouse tooling (Snowflake/BigQuery/Databricks) varies by company, but SQL + modeling fundamentals transfer directly.',
    ],
    tags: ['data-engineering', 'etl', 'sql', 'pipelines', 'duckdb', 'warehousing'],
  },
  {
    id: 'cybersecurity-engineer',
    title: 'Cybersecurity Engineer',
    domain: 'CYBERSECURITY',
    summary:
      'Protects software, networks, and identities through threat modeling, defensive architecture, vulnerability analysis, and incident response.',
    responsibilities: [
      'Conduct threat models and security reviews across auth, storage, and network boundaries.',
      'Identify and remediate injection, SSRF, privilege escalation, and crypto misuse.',
      'Build automated security checks and detection telemetry.',
    ],
    prerequisites: ['Networking basics (TCP/IP, DNS, HTTP/TLS)', 'Linux CLI and scripting'],
    technologies: ['Linux', 'Python / Bash', 'Wireshark / tcpdump', 'TLS / OAuth / OIDC', 'Static Analysis'],
    coreConcepts: ['Threat Modeling (STRIDE)', 'OWASP Top 10', 'Applied Cryptography', 'Least Privilege & Isolation'],
    skillRequirements: [
      req('threat-modeling', 'Threat Modeling & Defensive Design', 'SYSTEMS', 'CORE', 'INDEPENDENTLY_DEMONSTRATED', 'Map trust boundaries and attacker capabilities.'),
      req('appsec', 'Application & Network Security', 'DOMAIN', 'CORE', 'EXPLAINED', 'Prevent SSRF, XSS, SQLi, and broken access control.'),
      req('linux-net', 'OS & Network Internals', 'FUNDAMENTAL', 'HELPFUL', 'RETAINED', 'Inspect processes, sockets, and permissions.'),
    ],
    exampleProjects: [
      'SSRF-safe URL validator and outbound request containment library',
      'Local log anomaly detector with documented threat model and false-positive analysis',
    ],
    adjacentRoleIds: ['cloud-devops-engineer', 'backend-engineer', 'software-engineer'],
    beginnerPath: [
      'Learn how HTTP, TLS, DNS, and Linux permissions actually work.',
      'Practice threat-modeling your own projects before touching offensive tools.',
    ],
    assessmentFormats: ['Security code review', 'Threat modeling scenario', 'Networking & OS fundamentals', 'Incident triage'],
    regionalMarketUncertainties: [
      'Many security roles require prior software/ops experience or specific regional compliance familiarity.',
    ],
    tags: ['security', 'cybersecurity', 'appsec', 'networking', 'threat-modeling', 'linux'],
  },
  {
    id: 'cloud-devops-engineer',
    title: 'Cloud / DevOps Engineer',
    domain: 'CLOUD_DEVOPS',
    summary:
      'Automates build, deployment, observability, and infrastructure reliability so engineering teams can ship safely.',
    responsibilities: [
      'Author reproducible infrastructure-as-code and CI/CD pipelines.',
      'Implement metrics, logs, alerts, and runbooks for incident recovery.',
      'Manage containers, networking, IAM least-privilege, and cost controls.',
    ],
    prerequisites: ['Linux CLI', 'Git and basic networking'],
    technologies: ['Linux', 'Docker', 'GitHub Actions / CI', 'Terraform / IaC', 'Kubernetes / Cloud IAM'],
    coreConcepts: ['CI/CD Automation', 'Observability (Logs/Metrics/Traces)', 'Containers & Isolation', 'IaC & Immutable Infra'],
    skillRequirements: [
      req('linux-containers', 'Linux & Containerization', 'SYSTEMS', 'CORE', 'INDEPENDENTLY_DEMONSTRATED', 'Debug container networking, builds, and permissions.'),
      req('cicd-iac', 'CI/CD & Infrastructure as Code', 'TOOLING', 'CORE', 'GUIDED_SOLVED', 'Automate reproducible tests, builds, and rollbacks.'),
    ],
    exampleProjects: [
      'Reproducible multi-service Docker Compose stack with healthchecks and CI smoke tests',
      'Automated static + test gate pipeline with artifact provenance checks',
    ],
    adjacentRoleIds: ['backend-engineer', 'cybersecurity-engineer', 'software-engineer'],
    beginnerPath: [
      'Get comfortable with Linux processes, systemd/ports, DNS, and shell scripting.',
      'Containerize a real app and wire a clean CI pipeline with rollback steps.',
    ],
    assessmentFormats: ['Linux & troubleshooting', 'CI/CD & container architecture', 'Incident response scenario'],
    regionalMarketUncertainties: [
      'Junior DevOps/SRE openings are rarer than general backend/SWE roles; starting in backend or platform-adjacent SWE is common.',
    ],
    tags: ['cloud', 'devops', 'sre', 'docker', 'linux', 'cicd', 'infrastructure'],
  },
  {
    id: 'iot-engineer',
    title: 'IoT Systems Engineer',
    domain: 'IOT',
    summary:
      'Connects physical sensors and edge devices to local or cloud telemetry pipelines under power, bandwidth, and security constraints.',
    responsibilities: [
      'Integrate sensors, microcontrollers, and wireless protocols (MQTT, BLE, Wi-Fi, LoRa).',
      'Design offline-tolerant telemetry buffering and OTA update safety.',
      'Secure device identities and prevent unauthorized physical/network access.',
    ],
    prerequisites: ['C/C++ or MicroPython basics', 'Basic electronics & networking'],
    technologies: ['C / C++ / Python', 'ESP32 / Raspberry Pi', 'MQTT / CoAP', 'BLE / UART / I2C / SPI'],
    coreConcepts: ['Edge-to-Cloud Protocols', 'Power & Duty-Cycle Budgeting', 'OTA Safety', 'Sensor Calibration'],
    skillRequirements: [
      req('iot-protocols', 'Device & Telemetry Protocols', 'SYSTEMS', 'CORE', 'INDEPENDENTLY_DEMONSTRATED', 'Bridge I2C/SPI sensors to MQTT/HTTP reliably.'),
      req('edge-reliability', 'Offline Buffering & Fault Recovery', 'SYSTEMS', 'CORE', 'EXPLAINED', 'Handle intermittent connectivity without data loss.'),
    ],
    exampleProjects: [
      'ESP32 environmental logger with ring-buffer offline storage and MQTT sync',
      'BLE sensor gateway with deterministic packet framing and CRC checks',
    ],
    adjacentRoleIds: ['embedded-systems-engineer', 'electronics-engineer', 'robotics-engineer'],
    beginnerPath: [
      'Start with a low-cost dev board (e.g., ESP32) reading one I2C sensor reliably.',
      'Add structured framing, CRC/checksums, and local buffering before cloud dashboards.',
    ],
    assessmentFormats: ['Embedded/protocol debugging', 'Hardware-software interface design', 'Project deep dive'],
    regionalMarketUncertainties: [
      'Hardware lab access and component supply vary regionally; simulators and low-cost dev kits help bridge gaps.',
    ],
    tags: ['iot', 'sensors', 'mqtt', 'esp32', 'edge', 'hardware'],
  },
  {
    id: 'embedded-systems-engineer',
    title: 'Embedded Systems Engineer',
    domain: 'EMBEDDED',
    summary:
      'Writes deterministic, resource-constrained firmware close to silicon, managing interrupts, memory, peripherals, and real-time deadlines.',
    responsibilities: [
      'Write bare-metal or RTOS firmware in C/C++/Rust with strict memory bounds.',
      'Debug timing, DMA, ISR race conditions, and hardware bus protocols.',
      'Read datasheets and bring up new boards alongside hardware engineers.',
    ],
    prerequisites: ['C programming and pointers/memory layout', 'Digital logic basics'],
    technologies: ['C / C++ / Rust', 'FreeRTOS / Zephyr', 'ARM Cortex-M / RISC-V', 'SPI / I2C / UART / CAN', 'GDB / OpenOCD'],
    coreConcepts: ['Memory-Mapped I/O', 'Interrupts & Concurrency', 'RTOS Scheduling', 'Static Allocation'],
    skillRequirements: [
      req('c-memory', 'Low-Level C/C++ & Memory Safety', 'FUNDAMENTAL', 'CORE', 'INDEPENDENTLY_DEMONSTRATED', 'Manage bitfields, volatile, and deterministic buffers.'),
      req('rtos-timing', 'Interrupts & Real-Time Scheduling', 'SYSTEMS', 'CORE', 'EXPLAINED', 'Avoid priority inversion and ISR blocking.'),
    ],
    exampleProjects: [
      'Interrupt-driven UART ring-buffer driver with host-side unit tests',
      'FreeRTOS multi-task sensor sampler with watchdog recovery',
    ],
    adjacentRoleIds: ['iot-engineer', 'electronics-engineer', 'robotics-engineer'],
    beginnerPath: [
      'Master C pointers, bitwise operations, and state machines on host tests first.',
      'Practice reading a microcontroller datasheet and writing a peripheral driver.',
    ],
    assessmentFormats: ['C bitwise/pointer coding', 'Interrupt & concurrency debugging', 'Datasheet/peripheral reasoning'],
    regionalMarketUncertainties: [
      'Strong demand in automotive, industrial, aerospace, and consumer hardware hubs; fewer remote-only junior roles.',
    ],
    tags: ['embedded', 'firmware', 'c', 'rtos', 'microcontrollers', 'hardware'],
  },
  {
    id: 'electronics-engineer',
    title: 'Electronics / Hardware Engineer',
    domain: 'ELECTRONICS',
    summary:
      'Designs, simulates, and validates analog/digital circuits, PCBs, and power subsystems from schematic to bring-up.',
    responsibilities: [
      'Select components, design schematics, and lay out multi-layer PCBs.',
      'Analyze power integrity, signal integrity, thermal limits, and EMC.',
      'Validate prototypes with oscilloscopes, multimeters, and logic analyzers.',
    ],
    prerequisites: ['Circuit analysis (KVL/KCL, Ohm’s law)', 'Basic semiconductor & digital logic'],
    technologies: ['KiCad', 'SPICE (LTspice/ngspice)', 'Oscilloscope / Logic Analyzer', 'Verilog / FPGA basics'],
    coreConcepts: ['Analog & Power Regulation', 'PCB Layout & Grounding', 'Signal Integrity', 'Hardware Bring-Up'],
    skillRequirements: [
      req('circuit-analysis', 'Circuit Design & Simulation', 'DOMAIN', 'CORE', 'INDEPENDENTLY_DEMONSTRATED', 'Simulate filters, regulators, and protection circuits.'),
      req('pcb-design', 'Schematic Capture & PCB Layout', 'TOOLING', 'CORE', 'GUIDED_SOLVED', 'Follow design rules, return paths, and decoupling.'),
    ],
    exampleProjects: [
      'USB-C PD / buck-converter sensor carrier PCB designed in KiCad with SPICE verification',
      'Op-amp signal conditioning front-end with documented test bench measurements',
    ],
    adjacentRoleIds: ['embedded-systems-engineer', 'iot-engineer', 'robotics-engineer'],
    beginnerPath: [
      'Simulate simple RC/op-amp/regulator circuits in SPICE before ordering boards.',
      'Design a small 2-layer KiCad board and document your schematic review checklist.',
    ],
    assessmentFormats: ['Circuit debugging & schematic review', 'Component/power tradeoff analysis', 'Lab bring-up walkthrough'],
    regionalMarketUncertainties: [
      'Hardware roles are typically on-site or hybrid due to lab equipment requirements.',
    ],
    tags: ['electronics', 'pcb', 'kicad', 'circuits', 'hardware', 'analog', 'digital'],
  },
  {
    id: 'robotics-engineer',
    title: 'Robotics Engineer',
    domain: 'ROBOTICS',
    summary:
      'Integrates perception, state estimation, motion planning, and control loops across software and physical actuators.',
    responsibilities: [
      'Implement kinematics, PID/MPC controllers, and sensor fusion (IMU/lidar/camera).',
      'Simulate robot behaviors before deploying to physical hardware.',
      'Enforce safety watchdogs and deterministic control-loop timing.',
    ],
    prerequisites: ['Linear algebra & calculus', 'C++ or Python fundamentals'],
    technologies: ['C++ / Python', 'ROS 2', 'Eigen / NumPy', 'Gazebo / MuJoCo', 'OpenCV'],
    coreConcepts: ['Kinematics & Transforms', 'Control Loops (PID)', 'State Estimation (Kalman)', 'Path Planning'],
    skillRequirements: [
      req('kinematics-control', 'Kinematics & Feedback Control', 'DOMAIN', 'CORE', 'INDEPENDENTLY_DEMONSTRATED', 'Tune stable control loops and coordinate frames.'),
      req('robotics-sw', 'Real-Time Robotics Software (C++/Python)', 'SYSTEMS', 'CORE', 'EXPLAINED', 'Structure deterministic nodes and safety stops.'),
    ],
    exampleProjects: [
      '2D differential-drive simulator with PID trajectory tracking and obstacle avoidance',
      'Kalman-filter IMU + odometry sensor fusion benchmark',
    ],
    adjacentRoleIds: ['embedded-systems-engineer', 'ai-ml-engineer', 'electronics-engineer'],
    beginnerPath: [
      'Build a 2D physics/kinematics simulation in Python or C++ before touching ROS.',
      'Implement and tune a PID controller with step-response plots.',
    ],
    assessmentFormats: ['C++/Python algorithmic coding', 'Control/kinematics math', 'Robotics system integration'],
    regionalMarketUncertainties: [
      'Robotics hiring concentrates around manufacturing, warehouse automation, defense, and autonomous mobility hubs.',
    ],
    tags: ['robotics', 'control', 'ros', 'kinematics', 'perception', 'c++'],
  },
  {
    id: 'research-engineer',
    title: 'Research Engineer',
    domain: 'RESEARCH',
    summary:
      'Bridges novel scientific or algorithmic ideas and reproducible engineering prototypes, benchmarks, and ablation studies.',
    responsibilities: [
      'Read primary literature critically and implement paper baselines faithfully.',
      'Design controlled experiments, ablations, and failure-mode analyses.',
      'Package prototypes into clean, reproducible codebases.',
    ],
    prerequisites: ['Strong programming fundamentals', 'Domain math & scientific reading habits'],
    technologies: ['Python / C++ / Rust', 'LaTeX / Markdown', 'PyTorch / JAX / Simulators', 'Git'],
    coreConcepts: ['Reproducible Baselines', 'Ablation & Hypothesis Testing', 'Algorithmic Complexity', 'Technical Writing'],
    skillRequirements: [
      req('reproducible-exp', 'Reproducible Experimentation', 'DOMAIN', 'CORE', 'INDEPENDENTLY_DEMONSTRATED', 'Control seeds, splits, and baselines rigorously.'),
      req('paper-impl', 'Paper-to-Code Implementation', 'FUNDAMENTAL', 'CORE', 'EXPLAINED', 'Translate mathematical specs into tested code.'),
    ],
    exampleProjects: [
      'Clean re-implementation of a classic paper with ablation table and failure cases',
      'Deterministic benchmark suite comparing two retrieval or scheduling algorithms',
    ],
    adjacentRoleIds: ['ai-ml-engineer', 'data-scientist', 'software-engineer'],
    beginnerPath: [
      'Pick one well-scoped paper and reproduce its core table or plot from scratch.',
      'Document every discrepancy or hyperparameter sensitivity you discover.',
    ],
    assessmentFormats: ['Paper critique & math', 'Implementation coding', 'Experimental design', 'Research defense'],
    regionalMarketUncertainties: [
      'Research engineering roles are competitive and often clustered in labs, universities, and R&D centers.',
    ],
    tags: ['research', 'papers', 'experiments', 'ml', 'algorithms', 'science'],
  },
]

export function getRoleById(roleId: string): RoleProfile | undefined {
  return ROLE_CATALOGUE.find((r) => r.id === roleId)
}

export interface RoleRecommendationInput {
  readonly interests: readonly string[]
  readonly engineeringDomain?: string
  readonly demonstratedSkills?: readonly {
    readonly skillId: string
    readonly skillName: string
    readonly domain?: string
    readonly evidenceLevel: LearningEvidenceLevel
  }[]
  readonly limit?: number
}

export interface RoleRecommendation {
  readonly role: RoleProfile
  readonly score: number
  readonly reasons: readonly string[]
  readonly matchedSignals: readonly string[]
  readonly beginnerEntryNote: string
}

const EVIDENCE_WEIGHT: Record<LearningEvidenceLevel, number> = {
  EXPOSED: 1,
  RECOGNIZED: 2,
  RECALLED: 3,
  GUIDED_SOLVED: 4,
  INDEPENDENTLY_DEMONSTRATED: 7,
  EXPLAINED: 8,
  RETAINED: 9,
  APPLIED_UNFAMILIAR: 10,
}

function normalizeToken(value: string): string {
  return value.trim().toLowerCase()
}

function normalizePhrase(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[_/,-]+/g, ' ')
    .replace(/\s+/g, ' ')
}

function tokenizeWords(value: string): Set<string> {
  return new Set(
    normalizePhrase(value)
      .split(/\s+/)
      .filter(Boolean),
  )
}

function matchesTerm(haystackText: string, haystackWords: ReadonlySet<string>, needle: string): boolean {
  const norm = normalizePhrase(needle)
  if (!norm) return false
  if (norm.length <= 3 && !norm.includes(' ')) {
    return haystackWords.has(norm)
  }
  return haystackWords.has(norm) || haystackText.includes(norm)
}

/**
 * Deterministic, beginner-friendly role recommendation.
 * Zero personality gatekeeping: never excludes roles due to missing experience.
 */
export function recommendRoles(input: RoleRecommendationInput): readonly RoleRecommendation[] {
  const interestTokens = input.interests.map(normalizePhrase).filter(Boolean)
  const domainToken = input.engineeringDomain ? normalizePhrase(input.engineeringDomain).replace(/\s+/g, '_') : ''
  const domainPhrase = input.engineeringDomain ? normalizePhrase(input.engineeringDomain) : ''
  const skills = input.demonstratedSkills ?? []

  const scored = ROLE_CATALOGUE.map((role) => {
    let score = 10 // Base accessibility floor so every role remains explorable
    const reasons: string[] = []
    const matchedSignals: string[] = []

    const roleText = normalizePhrase(
      [
        role.title,
        role.domain,
        role.summary,
        ...role.tags,
        ...role.technologies,
        ...role.coreConcepts,
      ].join(' '),
    )
    const roleWords = tokenizeWords(roleText)
    const roleTagsNorm = role.tags.map(normalizePhrase)

    // 1. Passport / engineering domain alignment
    if (domainToken) {
      const domainAliases: Record<string, readonly string[]> = {
        cs: ['software', 'backend', 'full_stack', 'frontend', 'ai_ml', 'cybersecurity', 'cloud_devops', 'research'],
        computer_science: ['software', 'backend', 'full_stack', 'frontend', 'ai_ml', 'cybersecurity', 'research'],
        software: ['software', 'backend', 'full_stack', 'frontend', 'cloud_devops'],
        software_engineering: ['software', 'backend', 'full_stack', 'frontend', 'cloud_devops'],
        ai: ['ai_ml', 'data_science', 'research', 'robotics'],
        ai_ml: ['ai_ml', 'data_science', 'research'],
        data: ['data_science', 'data_engineering', 'ai_ml'],
        data_science: ['data_science', 'data_engineering', 'ai_ml'],
        electronics: ['electronics', 'embedded', 'iot', 'robotics'],
        ece: ['electronics', 'embedded', 'iot', 'robotics'],
        iot: ['iot', 'embedded', 'electronics'],
        robotics: ['robotics', 'embedded', 'electronics', 'ai_ml'],
        cybersecurity: ['cybersecurity', 'backend', 'cloud_devops'],
      }
      const mapped = domainAliases[domainToken] ?? []
      if (
        role.domain.toLowerCase() === domainToken ||
        mapped.includes(role.domain.toLowerCase()) ||
        roleTagsNorm.some((t) => t === domainPhrase || (t.length >= 3 && domainPhrase.includes(t)))
      ) {
        score += 20
        reasons.push(`Aligns with your ${input.engineeringDomain} Passport domain.`)
        matchedSignals.push(`domain:${input.engineeringDomain}`)
      }
    }

    // 2. Interest matching
    const matchedInterests: string[] = []
    for (const interest of interestTokens) {
      const tagMatch = roleTagsNorm.some((t) =>
        interest.length <= 3 ? t === interest : t.includes(interest) || interest.includes(t),
      )
      if (matchesTerm(roleText, roleWords, interest) || tagMatch) {
        score += 18
        matchedInterests.push(interest)
        matchedSignals.push(`interest:${interest}`)
      }
    }
    if (matchedInterests.length > 0) {
      reasons.push(`Matches your stated interests: ${matchedInterests.join(', ')}.`)
    }

    // 3. Verified / demonstrated skill evidence
    let skillBonus = 0
    const matchedSkillNames: string[] = []
    for (const skill of skills) {
      const sName = normalizePhrase(skill.skillName)
      const sId = normalizeToken(skill.skillId)
      if (!sName && !sId) continue

      const matchesReq = role.skillRequirements.some((r) => {
        if (sId && normalizeToken(r.skillId) === sId) return true
        if (!sName) return false
        const reqName = normalizePhrase(r.skillName)
        const reqWords = tokenizeWords(reqName)
        return matchesTerm(reqName, reqWords, sName) || (reqName.length >= 4 && sName.includes(reqName))
      })
      const matchesTech =
        Boolean(sName) &&
        role.technologies.some((t) => {
          const techNorm = normalizePhrase(t)
          const techWords = tokenizeWords(techNorm)
          return matchesTerm(techNorm, techWords, sName)
        })

      if (matchesReq || matchesTech) {
        skillBonus += EVIDENCE_WEIGHT[skill.evidenceLevel] * 2
        matchedSkillNames.push(`${skill.skillName || skill.skillId} (${skill.evidenceLevel})`)
        matchedSignals.push(`skill:${skill.skillId}`)
      }
    }
    if (matchedSkillNames.length > 0) {
      score += skillBonus
      reasons.push(`Supported by demonstrated evidence: ${matchedSkillNames.slice(0, 3).join(', ')}.`)
    }

    if (reasons.length === 0) {
      reasons.push(
        'Strong foundational entry path; explore the beginner milestones to test fit without prior prerequisites.',
      )
    }

    const beginnerEntryNote = role.beginnerPath[0] ?? 'Start with a small scoped project and core fundamentals.'

    return {
      role,
      score,
      reasons,
      matchedSignals,
      beginnerEntryNote,
    } satisfies RoleRecommendation
  })

  scored.sort((a, b) => b.score - a.score || a.role.title.localeCompare(b.role.title))
  return typeof input.limit === 'number' && input.limit > 0 ? scored.slice(0, input.limit) : scored
}
