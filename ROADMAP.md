# ROADMAP.md — Portolan Execution Roadmap

- [x] **Phase 0 — Recovery & Baseline:** Tagged `checkpoint/pre-phase1-b4e042b` and `checkpoint/recovered-baseline`; backed up `HACKATHON RADAR`.
- [x] **Phase 1 — Stabilization & Decoupling:** Windows IPC auth (`ipcAuth.ts`), Vitest `maxWorkers: 4`, honest empty states, scanned-PDF BMP OCR, `@portolan/domain` package, `academicServices.ts`, `studyDataIpc.ts`.
- [x] **Phase 2 — Companion Intelligence:**
  - [x] Slice 1: `studyDataIpc.ts` secondary `assertSender`, `kernel-host` gated (`PORTOLAN_ENABLE_KERNEL=1`), OCR `cachePath`/`offlineOnly`, `npm run test:kernel`.
  - [x] Slice 2: Production Learning Evidence Engine (`SqliteEvidenceStorage`, FSRS/Tutor linkage, reversible overrides, `LearningEvidencePanel`).
  - [x] Slice 3: Multi-discipline Engineering Passport + deterministic `DailyCompassView`.
  - [x] Slice 4: Optional Hybrid Retrieval (`VectorSearchService` + `reciprocalRankFusion`) + 32-query IR evaluation harness.
  - [x] Slice 5: 8-stage Adaptive Assistance Ladder, Independent Practice Mode, and Mode 3 BYOK Gateway (`safeStorage` + explicit consent + PII redaction).
- [x] **Phase 3 — Portolan DSA & Coding Lab:** `feat/phase-3-dsa-lab` (`checkpoint/pre-phase3` at `e1267a1`): 19-topic / 37-problem verified Python curriculum (incl. 5 Applied Transfer challenges), `SandboxedPythonRunner` (`python -I -S` + PEP 578 audit hook) + opt-in `PyodideWorkerAdapter`, AST + empirical scaling `optimizationMentor`, `DsaWorkspace` + `AlgorithmVisualizer` + `PrimmParsonsPanel`, `SqliteDsaStorage` (`ts-fsrs` + mistake tracking + Evidence Engine + Daily Compass), HTTPS-validated external links + throttled Codeforces API. (Tauri 2 comparison still pending `cargo-tauri` + MSVC Build Tools.)
- [ ] **Phase 4 — Portolan Build, Radar & Career:** Repo scanner, 10-step ADR mentor, `.tours/`, `HACKATHON RADAR` `RadarFeedEnvelope` integration, `ats-job-board-apis`, Provenance Resume Vault.
