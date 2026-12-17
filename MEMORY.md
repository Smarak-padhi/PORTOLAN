# MEMORY.md — Persistent Project Knowledge

## Vision & Identity
- **Product:** Portolan — Personal Engineering Companion ("Engineering OS") from university to professional life.
- **Approved Architecture Direction:** Strategy B — Selective Refactoring into zero-dependency `@portolan/domain` + slim Electron 44 shell (with `kernel-host` gated behind `PORTOLAN_ENABLE_KERNEL=1`).

## Key Decisions & Verified State (Phase 2 Complete)
1. **Branches & Tags:** `feat/phase-2-companion` branched from `refactor/phase-1-decoupling` (`checkpoint/pre-phase2` at `d9606c8`); `archive/gravitas-kernel-and-continuity` preserves legacy kernel/continuity.
2. **Slice 1 (Runtime Cleanup):** Added `assertSender` + validation to `studyDataIpc.ts` profiles/compass handlers; gated `DesktopSupervisor` / `kernel-host` behind `PORTOLAN_ENABLE_KERNEL=1` (dropping idle working set from `567.76 MB` to `507.40 MB` across `5` processes and cold interactive startup from `1,999 ms` to `1,591 ms`); isolated OCR `tessdata` outside repo with `offlineOnly` guard; restored `npm run test:kernel` (`51/51` passing).
3. **Slice 2 (Learning Evidence Engine):** Wired `@portolan/domain` (`8`-level `LearningEvidenceLevel` + `outcome` + `assistanceLevel === 0` enforcement) to `SqliteEvidenceStorage`, `FlashcardService.reviewFlashcard`, `SocraticTutorEngine`, and `LearningEvidencePanel.tsx` (inspection + reversible user overrides).
4. **Slice 3 (Engineering Passport & Daily Compass):** Extended `PersonalCompassStorage` with additive columns (`engineeringDomain`, `programmingLanguages`, `activeProjects`, `weeklyAvailableHours`, `compassDispositions`); built deterministic `buildDailyCompass()` and `DailyCompassView.tsx` in `InstrumentSpine`.
5. **Slice 4 (Optional Hybrid Retrieval):** Integrated `VectorSearchService` + `reciprocalRankFusion` into `UnifiedSearchService.searchHybrid()`, added `maxDistance` / zero-norm filtering + stale embedding deletion, and verified on a 32-query IR evaluation (`MRR@5`: `0.778` FTS5 → `1.0` Hybrid, `p95 = 0.84 ms`).
6. **Slice 5 (Adaptive Assistance & BYOK):** Wired 8-stage `ASSISTANCE_LADDER` + Stage 7 Direct Solution escape hatch + `Independent Practice (No AI)` mode into `SocraticTutorEngine` & `LearningSessionWorkspace.tsx`; added Mode 3 BYOK adapters (`OpenAiCompatibleByokAdapter`, `GeminiByokAdapter`, `AnthropicByokAdapter`) with `safeStorage` persistence, explicit consent, PII redaction, and untrusted-document delimiters.

## Phase 3 Verified State (`feat/phase-3-dsa-lab`, `checkpoint/pre-phase3` at `e1267a1`)
1. **DSA Domain & Curriculum:** Added `packages/domain/src/dsa/` with 19 ordered `DSA_CURRICULUM_TOPICS` and 37 verified problems (incl. 5 Applied Engineering Transfer challenges). All 37 reference solutions pass in `SandboxedPythonRunner`.
2. **Sandbox Security & Optional Pyodide:** `SandboxedPythonRunner` runs `python -I -S` with stripped env, fresh temp cwd, PEP 578 `sys.addaudithook` + restricted `__import__`, hard timeout, and 64 KB output cap. `PyodideWorkerAdapter` is explicit opt-in (~18 MB disclosure) with `worker.terminate()`.
3. **Optimization Mentor, Storage & Companion Wiring:** `analyzeSolutionAndCoach` combines Python `ast` cues with small-N empirical scaling (`T(2N)/T(N)`). `SqliteDsaStorage` persists drafts, attempts, `ts-fsrs` reviews, recurring mistakes, and external links, feeding `SqliteEvidenceStorage` (`mapDsaOutcomeToEvidenceLevel`) and `buildDailyCompass()`.
4. **Metrics & Tests:** `npm test` `132/132` files (`1788/1788` tests, 380.77s — >95% in 8 legacy git-spawning Gravitas suites), `npm run test:kernel` `51/51`, live Electron cold startup `1573 ms`, `apps/desktop/dist` `15.13 MB`, DSA Lab working-set overhead `+10.28 MB` (`512.48 MB` -> `522.76 MB`).
