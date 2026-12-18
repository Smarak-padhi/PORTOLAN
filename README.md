# Portolan

**"A map for navigating what you know"** — A local-first Personal Engineering Companion built with Electron 44, React 19, TypeScript, Node.js `node:sqlite` (WAL + FTS5 + optional `sqlite-vec`), and optional AI (Deterministic Mode 0 default, optional loopback Ollama, opt-in Mode 3 BYOK).

## Workspaces & Capabilities
- **Academic & Library:** Course management, preview-first syllabus parsing (`parseSyllabusDocument`), Resource Navigator (local/web/Google Drive `drive.readonly` preview & approval), PDF ingestion & embedded reader, OCR, Markdown/KaTeX notes, FSRS flashcards, and source-grounded Socratic tutoring.
- **DSA & Coding Lab:** 19-topic / 48-problem curriculum + portable `DsaCurriculumPack`, Trusted Local Code Python runner, PRIMM & Parsons activities, algorithm visualizations, and optimization mentor.
- **Project Studio:** 18-dossier discovery engine, 10-step Design Mentor & ADRs, milestone planning, read-only repository intelligence, `.tours/` walkthroughs, and grounded project defense.
- **Opportunity Radar:** `RadarFeedEnvelope` v1.0 integration, SSRF-hardened ATS/feed ingestion, cohort-aware deduplication, explainable matching, Hackathon Command Center, and `.ics` application tracker.
- **Career Operating System:** 14-role Career Navigator, adaptive roadmaps, provenance-gated Resume Vault with JSON Resume & PDF export, truthful job tailoring, and 10-mode Interview Lab (with isolated `:memory:` SQL practice).
- **Universal Companion:** Cross-workspace knowledge graph, user-controlled Personal Memory, Context Intelligence, Knowledge Collision Engine, controlled tool registry, and time-budgeted Daily Compass.

## Repository Layout
- `packages/domain` (`@portolan/domain`): Pure, zero-dependency TypeScript domain logic.
- `packages/core` (`@gravitas/core`): Path security (`isPathContained`), `LocalProfileRegistry`, and legacy `WorkSessionKernel` (gated behind `PORTOLAN_ENABLE_KERNEL=1`).
- `packages/gateways` (`@gravitas/gateways`): Loopback Ollama, `safeStorage` credential broker, explicit-consent BYOK adapters, and network containment.
- `apps/desktop` (`@portolan/desktop`): Electron 44 desktop application (main, preload, React 19 renderer).

## Commands
```bash
npm run typecheck
npm run build
npm test
npm run test:gravitas
npm run test:kernel
```

## GitHub Workflow
Portolan uses a single canonical **`main`** branch with preserved commit history and annotated milestone tags (`phase-0` through `phase-11`; `phase-12` pending owner review). See [docs/GITHUB_WORKFLOW_POLICY.md](docs/GITHUB_WORKFLOW_POLICY.md).
