# AGENTS.md — Portolan Repository Intelligence

## Purpose
**Portolan** (*"A map for navigating what you know"*) is a local-first Personal Engineering Companion built with Electron 44, React 19, TypeScript, Node.js `node:sqlite` (WAL + FTS5 + optional `sqlite-vec`), and optional AI (Deterministic Mode 0 default, optional loopback Ollama, opt-in Mode 3 BYOK).

## Architecture & Module Map
- `packages/domain` (`@portolan/domain`): Pure, zero-dependency domain models, AI contracts (`AiProviderAdapter`), 8-stage `LearningEvidenceLevel` & `ASSISTANCE_LADDER`, `buildDailyCompass`, `RadarFeedEnvelope`, `reciprocalRankFusion`, `academic/` (`syllabus.ts`, `resourceNavigator.ts`), `companion/` (`knowledgeModel.ts`, `personalMemory.ts`, `contextIntelligence.ts`, `toolRegistry.ts`, `workflows.ts`, `dailyCompass.ts`), `dsa/` (19-topic curriculum + 48 verified problems + `DsaCurriculumPack`), `projects/` (18-dossier catalogue, discovery, 10-step Design Mentor + ADRs, execution/rescue, walkthroughs/tours/Mermaid, defense/portfolio), `radar/` (`dedup.ts`, `matcher.ts`, `readiness.ts`, `types.ts`), and `career/` (`roleCatalogue.ts`, `roadmapEngine.ts`, `resumeVault.ts`, `interviewCurriculum.ts`, `interviewEngine.ts`, `types.ts`). **Must never import Electron, `node:sqlite`, `node:fs`, `node:os`, or AI SDKs.**
- `packages/core` (`@gravitas/core`): Path security (`isPathContained`, `validateShellCommand`), `LocalProfileRegistry`, and legacy `WorkSessionKernel` (gated behind `PORTOLAN_ENABLE_KERNEL=1`, archived at `archive/gravitas-kernel-and-continuity`).
- `packages/gateways` (`@gravitas/gateways`): `LocalOllamaAdapter` (loopback-only), `ModelCredentialBroker` (`safeStorage`-backed in desktop), `byokAdapters.ts` (OpenAI/Groq/OpenRouter/Gemini/Anthropic with explicit consent + PII redaction), `networkContainment.ts`.
- `apps/desktop` (`@portolan/desktop`):
  - `src/main/`: `ipcAuth.ts`, `academicServices.ts`, `ipc/studyDataIpc.ts`, `ipc/academicIpc.ts`, `ipc/dsaIpc.ts`, `ipc/projectIpc.ts`, `ipc/radarIpc.ts`, `ipc/careerIpc.ts`, `ipc/companionIpc.ts`, `index.ts`.
  - `src/academic/`: `academicStorage.ts` (`SqliteAcademicIntelligenceStorage`), `resourceDiscovery.ts` (local/web/Drive preview-first discovery).
  - `src/dsa/`: `sandboxedPythonRunner.ts`, `pyodideWorkerAdapter.ts`, `optimizationMentor.ts`, `dsaStorage.ts`, `externalPlatforms.ts`.
  - `src/projects/`: `projectStorage.ts` (`SqliteProjectStorage`), `repoIntelligence.ts` (`scanRepositoryReadOnly`).
  - `src/radar/`: `radarStorage.ts` (`SqliteRadarStorage`), `sourceAdapters.ts` (`RadarIngestionManager`), `urlSecurity.ts` (`validatePublicUrl`, `safeFetchPublicUrl`).
  - `src/career/`: `careerStorage.ts` (`SqliteCareerStorage`), `sqlPracticeRunner.ts` (`runSqlPracticeExercise`), `resumePdfExporter.ts` (`exportResumeToPdf`).
  - `src/companion/`: `evidenceStorage.ts` (`SqliteEvidenceStorage`), `memoryStorage.ts` (`SqliteMemoryAndKnowledgeStorage`), `contextService.ts` (`CompanionContextService`).
  - `src/compass/`: `personalCompassStorage.ts` (Engineering Passport + dispositions).
  - `src/search/`: `UnifiedSearchService` (FTS5 default + opt-in `searchHybrid`), `VectorSearchService`.
  - `src/tutor/`, `src/ingestion/` (`ocrService.ts`), `src/flashcards/`, `src/library/`, `src/analyzer/`, `src/discovery/`, `src/activity/`.
  - `src/renderer/`: React 19 UI (`Telemetry Codex` Slate & Vellum tokens, `DailyCompassView`, `LearningEvidencePanel`, `PersonalCompassModal`, `UnifiedSearchModal`, `UniversalCompanionView`, `AcademicIntelligencePanel`, `DsaWorkspace`, `AlgorithmVisualizer`, `PrimmParsonsPanel`, `ProjectStudioWorkspace`, `RadarWorkspace`, `CareerWorkspace`).

## Hard Security & Privacy Invariants
- **Zero Silent Egress:** `LocalOllamaAdapter` allows loopback only; Mode 3 BYOK requires explicit per-provider user consent (`EGRESS_BLOCKED` otherwise), PII redaction, and `safeStorage` encryption. Never silently fall back from local to cloud.
- **Renderer Isolation:** `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity: true`. Validate all IPC callers via `ipcAuth.ts` + `assertSender`.
- **Path & Query Safety:** Always validate filesystem paths with `isPathContained` and FTS5 queries with `sanitizeFts5Query`.
- **Grounding & Evidence Honesty:** Never fabricate citations, fake empty-state sample data, or promote AI-assisted work to independent mastery.

## Commands & Definition of Done
- Typecheck: `npm run typecheck` (must exit 0 across all workspaces).
- Build: `npm run build` (must exit 0).
- Tests: `npm test` (`vitest run`, `maxWorkers: 4`), `npm run test:gravitas` (`vitest.gravitas.config.ts`), and `npm run test:kernel` (`npx tsx --test packages/core/src/kernel/__tests__/kernel.test.ts`).
