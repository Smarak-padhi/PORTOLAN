# Portolan Phase 3 — DSA & Coding Lab Architecture

## 1. Architectural Overview
Portolan's DSA & Coding Lab is integrated directly into the modular Phase 2 architecture without creating a second learner profile or duplicating Companion contracts:

- **`packages/domain/src/dsa/` (`@portolan/domain`):** Pure TypeScript contracts (`DsaTopic`, `DsaProblem`, `DsaTestCase`, `DsaExecutionResult`, `ComplexityObservation`, `MistakeCategory`, `DsaAttemptRecord`, `ExternalProblemLink`, `DsaRuntimeAdapter`, `mapDsaOutcomeToEvidenceLevel`), the 19-topic curriculum (`DSA_CURRICULUM_TOPICS`), and 37 verified problems (`problemsFoundations.ts`, `problemsPatterns.ts`). Zero Electron, Node, SQLite, or AI SDK imports.
- **`apps/desktop/src/dsa/`:**
  - `sandboxedPythonRunner.ts` (`SandboxedPythonRunner` implementing `DsaRuntimeAdapter`): Isolated local Python 3 execution via `python -I -S` + PEP 578 `sys.addaudithook` + restricted `__import__` + fresh temp dir + wall-clock kill timeout + 64 KB output cap.
  - `pyodideWorkerAdapter.ts` (`PyodideWorkerAdapter`): Optional renderer Web Worker runtime (`~18 MB` on-demand, explicit opt-in required, `worker.terminate()` on timeout/cancel).
  - `optimizationMentor.ts` (`analyzeSolutionAndCoach`): Combines structural AST inspection, small-N empirical scaling benchmarks, mistake detection, and Socratic coaching.
  - `dsaStorage.ts` (`SqliteDsaStorage`): Profile-scoped SQLite persistence (`dsa_drafts`, `dsa_attempts`, `dsa_reviews` via `ts-fsrs`, `dsa_mistakes`, `dsa_external_links`).
  - `externalPlatforms.ts`: HTTPS URL validation, manual deep-link/solution import, and opt-in official Codeforces REST API client (`1 req / 2s`).
- **`apps/desktop/src/main/ipc/dsaIpc.ts` & `apps/desktop/src/preload/index.ts`:** Narrow typed IPC channels guarded by `validateOllamaStreamSender` (`assertSender`) and profile-scoped `getDsaStorage()` / `getEvidenceStorage()`.
- **`apps/desktop/src/renderer/components/dsa/`:** `DsaWorkspace.tsx`, `AlgorithmVisualizer.tsx`, and `PrimmParsonsPanel.tsx`, wired into `InstrumentSpine.tsx` (`DSA`) and `DailyCompassView`.

## 2. Companion & Daily Compass Integration
- `packages/domain/src/companion/dailyCompass.ts` (`buildDailyCompass`) accepts `dueDsaReviews` and `recurringDsaMistakes` and emits `DSA_REVISION` and `WEAK_CONCEPT` recommendations targeting `targetSurface: 'DSA'`.
- `apps/desktop/src/main/ipc/dsaIpc.ts` records every submitted attempt into `SqliteEvidenceStorage.recordAbility(...)` with `sourceKind: 'DSA'` and `mapDsaOutcomeToEvidenceLevel`, ensuring full-solution or heavily scaffolded solves are capped at `GUIDED_SOLVED` rather than `INDEPENDENTLY_DEMONSTRATED`.
