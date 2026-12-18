# Phase 9 Production Feature Inventory

**Verified:** 2026-12-18 on `main`

| Capability | Primary Source | Classification | Notes / Production Reality |
|---|---|---|---|
| Engineering Passport & Daily Compass | `apps/desktop/src/compass/`, `packages/domain/src/companion/dailyCompass.ts`, `DailyCompassView.tsx` | **Production-functional** | SQLite-backed, IPC-wired, verified in live CDP E2E. |
| Academic Intelligence & Syllabus Parser | `packages/domain/src/academic/syllabus.ts`, `apps/desktop/src/academic/academicStorage.ts`, `AcademicIntelligencePanel.tsx` | **Production-functional** | Preview-first syllabus import + manual edits persisted in SQLite. |
| Resource Navigator (Local / Web / Drive) | `apps/desktop/src/academic/resourceDiscovery.ts`, `packages/domain/src/academic/resourceNavigator.ts` | **Production-functional** | Local containment + SSRF-guarded web + `drive.readonly` adapter. |
| PDF Ingestion, OCR & Socratic Tutor | `apps/desktop/src/ingestion/`, `apps/desktop/src/tutor/`, `LearningSessionWorkspace.tsx` | **Production-functional** | Local `pdfjs-dist` + optional offline `tesseract.js`; Mode 0 default. |
| Unified Search (FTS5 + LIKE) | `apps/desktop/src/search/unifiedSearchService.ts`, `UnifiedSearchModal.tsx` | **Production-functional** | Active in `getUnifiedSearchService()` across 10 entity types. |
| Hybrid Vector Search (`sqlite-vec`) | `apps/desktop/src/search/vectorSearchService.ts` (`searchHybrid`, `indexChunkEmbedding`) | **Unit-tested only / Unwired** | Tested in `irEvaluation.test.ts` & `vectorSearchService.test.ts`; zero production callers (`sqlite-vec` not bundled). |
| DSA Lab & Sandboxed Local Python | `packages/domain/src/dsa/`, `apps/desktop/src/dsa/sandboxedPythonRunner.ts`, `DsaWorkspace.tsx` | **Production-functional** | 19 topics, 48 verified problems; Trusted Local Code Python runner. |
| Pyodide WASM Execution | `apps/desktop/src/dsa/pyodideWorkerAdapter.ts` | **Disabled / Unwired** | Unwired from `DsaWorkspace.tsx`; no local WASM bundle shipped (`connect-src 'none'` CSP preserved). See [EXECUTION_RUNTIME_DECISION.md](./EXECUTION_RUNTIME_DECISION.md). |
| Project Studio & Repo Intelligence | `packages/domain/src/projects/`, `apps/desktop/src/projects/`, `ProjectStudioWorkspace.tsx` | **Production-functional** | 18 dossiers, 10-step Design Mentor, read-only `scanRepositoryReadOnly`. |
| Opportunity Radar | `packages/domain/src/radar/`, `apps/desktop/src/radar/`, `RadarWorkspace.tsx` | **Production-functional** | SSRF-hardened ATS/feed ingestion, `RadarFeedEnvelope` v1.0, `.ics` export. |
| Career OS & Interview Lab | `packages/domain/src/career/`, `apps/desktop/src/career/`, `CareerWorkspace.tsx` | **Production-functional** | 14 roles, provenance-gated Resume Vault, PDF export, `:memory:` SQL sandbox. |
| Universal Companion & Personal Memory | `packages/domain/src/companion/`, `apps/desktop/src/companion/`, `UniversalCompanionView.tsx` | **Production-functional** | Knowledge graph, collision engine, memory edit/correction UI. |
| Legacy `WorkSessionKernel` & Continuity | `packages/core/src/kernel/`, `apps/desktop/src/main/supervisor.ts` | **Legacy (Gated)** | Disabled by default (`PORTOLAN_ENABLE_KERNEL=1` opt-in); covered by `test:kernel` & `test:gravitas`. |
