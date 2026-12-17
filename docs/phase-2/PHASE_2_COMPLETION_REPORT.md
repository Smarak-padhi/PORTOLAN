# Portolan — Phase 2 Companion Intelligence Completion Report

> **Date:** 2026-12-17 | **Branch:** `feat/phase-2-companion` | **Pre-Phase 2 Checkpoint:** `checkpoint/pre-phase2` (`d9606c8`)

---

## 1. Git Checkpoint & Slice Completion Summary

| Slice | Commit | Scope & Status |
|---|---|---|
| **Checkpoint** | `d9606c8` | Committed `docs/phase-2/`, `docs/antigravity-capabilities/`, and `.gitignore` updates (`eng.traineddata`, `audit/*.zip`); tagged `checkpoint/pre-phase2`. |
| **Slice 1** | `d75f1a8` | Added `assertSender` + input validation to `studyDataIpc.ts` profile/compass handlers; gated `DesktopSupervisor` / `kernel-host` behind `PORTOLAN_ENABLE_KERNEL=1`; isolated OCR `tessdata` outside repo with `offlineOnly` guard; anonymized `knowledgeGraphResolver.ts`; restored `npm run test:kernel`. |
| **Slice 2** | `7fb5c13` | Wired `@portolan/domain` (`8`-level `LearningEvidenceLevel` + `outcome` + `assistanceLevel === 0` invariants) into `SqliteEvidenceStorage`, `FlashcardService.reviewFlashcard`, and `LearningEvidencePanel.tsx` (inspection + reversible overrides). |
| **Slice 3** | `964033a` | Extended `PersonalCompassStorage` with Engineering Passport fields (`engineeringDomain`, `programmingLanguages`, `activeProjects`, `weeklyAvailableHours`, `compassDispositions`) via additive SQLite migrations; built deterministic `buildDailyCompass()` and `DailyCompassView.tsx` in `InstrumentSpine`. |
| **Slice 4** | `fc29fd8` | Integrated `VectorSearchService` + `reciprocalRankFusion` into `UnifiedSearchService.searchHybrid()`, added `maxDistance` / zero-norm filtering + `deleteDocumentEmbeddings()`, and built 32-query IR evaluation harness (`irEvaluation.test.ts`). |
| **Slice 5** | `27e15f3` | Wired 8-stage `ASSISTANCE_LADDER` + Stage 7 Direct Solution escape hatch + `Independent Practice (No AI)` mode into `SocraticTutorEngine` & `LearningSessionWorkspace.tsx`; added Mode 3 BYOK adapters (`OpenAiCompatibleByokAdapter`, `GeminiByokAdapter`, `AnthropicByokAdapter`) with `safeStorage` persistence, explicit consent, PII redaction, and untrusted-document delimiters. |

---

## 2. Verification Results (All Executed After Final Code Edit)
- **`npm run typecheck`:** Exit `0` across all 4 workspaces (`@gravitas/core`, `@portolan/domain`, `@gravitas/gateways`, `@portolan/desktop`).
- **`npm run build`:** Exit `0` across all 4 workspaces (`14.93 MB` desktop dist, `0.64 MB` core dist, `0.36 MB` gateways dist, `0.05 MB` domain dist = **`15.98 MB` compiled dist**).
- **`npm test`:** **`130/130` test files passed (`1,781/1,781` tests)** in `385.59s` (`maxWorkers: 4`).
- **`npm run test:kernel`:** **`51/51` tests passed** in `5.78s` via `npx tsx --test packages/core/src/kernel/__tests__/kernel.test.ts`.
- **Live Electron 10-Scenario E2E (`verify-phase2-e2e.mjs`):** Passed with `consoleErrors: []`, verifying:
  - Offline launch with kernel disabled (`NOT_STARTED` until enabled, no `kernel-host` process spawned)
  - Engineering Passport save/edit (`engineeringDomain: "ECE"`)
  - Course creation & valid PDF ingestion (`INDEXED`) + unified search (`searchTotal: 1`)
  - Flashcard review persistence (`cardReps: 1`) + automatic evidence recording (`evidenceCount: 2`)
  - Independent Practice Mode (`indPracticeSuccess: true`, zero LLM calls) + reversible evidence override (`overriddenEffective: "EXPOSED"`)
  - Daily Compass aggregation (`compassRecCount: 2`) + disposition persistence
  - Profile switching isolation (`prof2CoursesCount: 0`, `prof2Domain: null`)
  - Mode 3 BYOK status & explicit consent gate (`byokCount: 5`, `byokConsent: false`)
- **Live Screenshots Captured (`scratch/phase2-shots/`):** `p2_daily_compass.png`, `p2_learning_sessions.png`, `p2_course_hub.png`, verifying clean `Telemetry Codex` layout, honest empty states, and wrapped Stage 7 / Independent Practice controls.

---

## 3. Retrieval Benchmark Results (`irEvaluation.test.ts`, 32 Queries)
| Mode | MRR@5 | Recall@5 | Negative False-Positive Rate | p95 Latency |
|---|---|---|---|---|
| **FTS5 Only (Default)** | `0.778` | `0.778` | `0` | — |
| **Hybrid RRF (FTS5 + `sqlite-vec`)** | **`1.000`** | **`1.000`** | **`0`** | **`0.84 ms`** |

*(Note: Measured on a 16-chunk synthetic academic corpus with deterministic 16-dim concept embeddings and `maxDistance = 1.25` + zero-norm query guard.)*

---

## 4. Before-and-After Performance & Tauri 2 Findings

| Metric | Phase 1 Baseline (`kernel-host` active) | Post-Slice 3 (`kernel-host` gated) | Delta |
|---|---|---|---|
| **Process Count** | `6` processes | **`5` processes** | **`-1` process** |
| **Cold Interactive Startup** | `1,999 ms` | **`1,591 ms`** | **`-408 ms` (-20.4%)** |
| **Warm Interactive Startup** | `2,107 ms` | **`1,461 ms`** | **`-646 ms` (-30.7%)** |
| **Idle Working Set** | `567.76 MB` | **`507.40 MB`** | **`-60.36 MB`** |
| **Active Working Set (6-Surface Nav)** | `603.48 MB` | **`542.42 MB`** | **`-61.06 MB`** |
| **IPC Latencies (`createCourse` / `flashcard` / `search`)** | `2.3–4.6 ms` / `10.2–12.1 ms` / `5.3–8.7 ms` | **`1.6 ms` / `8.7 ms` / `3.6 ms`** | Faster across all 3 |

- **Tauri 2 Prerequisites Finding:** Host has WebView2 `159.0.4402.55` and `rustc 1.100.1`, but `cargo-tauri` and MSVC `cl.exe` (Visual Studio C++ Build Tools) are **not installed** on PATH. Per Phase 2 instructions, no unauthorized tools were installed and the production Electron shell was preserved.

---

## 5. AI Provider Verification & Security Status
- **Mock-Transport Verified (Zero API Credits Spent):** `byok-adapters.test.ts` (`4/4`) + `security.test.ts` (`13/13`) verify `EGRESS_BLOCKED` without consent, `assertAllowedProviderEndpoint` HTTPS/public allowlist, `redactOutboundPii` (home paths, emails, API keys), `wrapUntrustedDocument` delimiters, and mock-fetch responses for OpenAI-compatible (`openai`, `groq`, `openrouter`), `gemini`, and `anthropic`.
- **Live Provider Verification:** Not executed against live paid endpoints (no user API keys supplied; zero credits spent).

---

## 6. Known Limitations, Debt & Proposed Phase 3 Backlog
1. **Known Limitations:** `ocrService.ts` handles embedded raster images (`paintImageXObject`) and BMP conversion offline, but full-page PDF rasterization (`page.render()`) and `paintInlineImageXObject` remain unimplemented without a canvas backend. Electron's `507.40 MB` idle working set remains above the `< 200 MB` 4 GB-laptop target.
2. **Remaining Technical Debt:** `apps/desktop/src/main/index.ts` still retains course/tutor/library IPC handlers (~3,400 lines) that can be split into modular routers incrementally; `dist-package/` NSIS installer size was not built/measured in this phase.
3. **Proposed Phase 3 Backlog (DSA & Coding Lab):**
   - Integrate **Pyodide (WASM)** sandboxed runner + **`web-tree-sitter`** AST analysis + empirical $T(2N)/T(N)$ complexity coaching.
   - Add **PRIMM** (Predict → Run → Investigate → Modify → Make) + **Adaptive Parsons** scaffolds + FSRS mistake intelligence linked to `SqliteEvidenceStorage`.
   - Resolve `cargo-tauri` + MSVC Build Tools prerequisite if executing the side-by-side Tauri 2 benchmark.
