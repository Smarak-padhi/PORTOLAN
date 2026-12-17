# Portolan — Phase 0 & Phase 1 Completion Report

> **Date:** 2026-12-17 | **Branch:** `refactor/phase-1-decoupling` | **Pre-Phase 1 Tag:** `checkpoint/pre-phase1-b4e042b` | **Recovered Baseline Tag:** `checkpoint/recovered-baseline` | **Archive Tag:** `archive/gravitas-kernel-and-continuity`

---

## 1. Phase 0 — Recovery & Baseline
- **Snapshot & Tags:** Preserved `b4e042b` at `checkpoint/pre-phase1-b4e042b`; committed obsolete deletions separately (`8667b2a`); committed Milestone 3–4 functional additions + research docs (`9bba379`, tagged `checkpoint/recovered-baseline`); tagged Gravitas kernel/continuity (`archive/gravitas-kernel-and-continuity`).
- **Hackathon Radar Protection:** `c:\Users\smara\Desktop\PROJECTS\HACKATHON RADAR` (no `.git` repo) was backed up read-only to `scratch/hackathon-radar-backup` without modifying its production source.
- **Created Baseline Docs:** [RECOVERY_CHECKPOINT.md](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/docs/research/RECOVERY_CHECKPOINT.md), [DEPENDENCY_MAP.md](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/docs/research/DEPENDENCY_MAP.md), [VERIFIED_BASELINE.md](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/docs/research/VERIFIED_BASELINE.md).

---

## 2. Phase 1A — Stabilization (All 5 Defects Fixed & Verified)
1. **Windows IPC Authorization ([ipcAuth.ts](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/apps/desktop/src/main/ipcAuth.ts)):**
   - Replaced case-sensitive `event.senderFrame.url !== allowedUrl` in both `isAuthorizedWindowFrame` and `validateOllamaStreamSender` with `isMatchingLocalFileUrl()` using `URL`, `fileURLToPath`, `path.win32.resolve` / `path.posix.resolve`, and explicit rejection of non-`file:` protocols, UNC/remote hosts, queries/fragments, encoded traversal (`%2e`, `%2f`, `%5c`, `%00`), and subframes.
   - Verified with 8/8 unit tests in [ipcAuth.test.ts](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/apps/desktop/src/main/__tests__/ipcAuth.test.ts) AND live Electron launch using lowercase `c:/` (`coursesCount: 1`, `consoleErrors: []`).
2. **Test Contention ([vitest.config.ts](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/vitest.config.ts)):**
   - Replaced `__dirname` with `import.meta.dirname` and capped `maxWorkers: 4`.
   - Eliminated 122-worker thrashing: `npm test` dropped from `456.19s` (with 8 contention failures) to **`117.07s` with 124/124 test files passing (1,764/1,764 tests)**, including `continuity.test.ts` (142/142), `vault-ipc.test.ts` (68/68), `onboarding.test.ts` (23/23), and `knowledge-hub.test.ts` (9/9).
3. **Honest Empty States ([knowledgeGraphResolver.ts](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/apps/desktop/src/renderer/components/cartography/knowledgeGraphResolver.ts), [AdaStudyFolio.tsx](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/apps/desktop/src/renderer/components/studio/AdaStudyFolio.tsx)):**
   - Removed silent `DEFAULT_CARTOGRAPHIC_GRAPH` and `DEFAULT_FLASHCARDS` fallbacks on empty DBs; preserved demo data strictly behind explicit `demoMode` / `portolan_demo_mode=1`.
   - Updated [cartographic-navigation.test.ts](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/apps/desktop/src/__tests__/cartographic-navigation.test.ts) (14/14 passing).
4. **Navigation & Pill Overflow ([LearningSessionWorkspace.tsx](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/apps/desktop/src/renderer/components/tutor/LearningSessionWorkspace.tsx)):**
   - Changed action-chip container from `overflowX: 'auto'` to `flexWrap: 'wrap'`, verified visually in live screenshot (`surface_sessions.png`).
   - Confirmed `PROJECTS` (`WorkspaceExplorer`) remains a Knowledge Map `PROJECT`-node drilldown rather than an incomplete top-level spine item.
5. **Scanned-PDF OCR ([ocrService.ts](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/apps/desktop/src/ingestion/ocrService.ts)):**
   - Implemented zero-dependency `encodeRawPixelsToBmp` (1bpp/8bpp/24bpp/32bpp -> 24-bit BMP) wired into `extractPdfWithOcr`.
   - Verified in [ocrService.test.ts](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/apps/desktop/src/ingestion/__tests__/ocrService.test.ts) (5/5 passing, including synthetic scanned PDF + offline `tesseract.js` BMP recognition in `2,283 ms`).

---

## 3. Phase 1B — Architectural Decoupling
- **Created `@portolan/domain` ([packages/domain](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/packages/domain/)):**
  - Zero Electron, `node:sqlite`, `node:fs`, `node:os`, or AI SDK imports (enforced by static test in [domain.test.ts](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/packages/domain/src/__tests__/domain.test.ts)).
  - Houses:
    - Provider-independent AI contracts ([ai/types.ts](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/packages/domain/src/ai/types.ts)).
    - Shared Companion & Learning Evidence Model ([companion/types.ts](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/packages/domain/src/companion/types.ts)) covering all 15 domain concepts, 7 evidence levels (`SEEN` → `APPLIED_UNFAMILIAR`), `computeVerifiedEvidenceLevel`, and `detectCrutchVelocity`.
    - Shared Radar contract ([radar/types.ts](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/packages/domain/src/radar/types.ts)) (`RadarFeedEnvelope`).
    - Pure RRF hybrid search ranking ([search/ranking.ts](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/packages/domain/src/search/ranking.ts)) and typed storage ports ([ports/storage.ts](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/packages/domain/src/ports/storage.ts)).
- **Refactored `apps/desktop/src/main/index.ts` (3,928 → ~3,440 lines):**
  - Extracted [ipcAuth.ts](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/apps/desktop/src/main/ipcAuth.ts), [academicServices.ts](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/apps/desktop/src/main/academicServices.ts) (also fixing `activeFlashcardService` profile-switch reset), and [ipc/studyDataIpc.ts](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/apps/desktop/src/main/ipc/studyDataIpc.ts).

---

## 4. Phase 1C — Performance Benchmarks, Search Evaluation & Tauri Feasibility
- **Compiled Dist:** `15.90 MB` (`desktop` `14.87 MB`, `core` `0.64 MB`, `gateways` `0.36 MB`, `domain` `0.03 MB`).
- **Electron Startup & Memory (Measured):**
  - Cold: `638 ms` CDP ready, **`1,999 ms` interactive**, **`567.76 MB` idle working set** (`6` processes), **`603.48 MB` after 6-surface nav**.
  - Warm: `660 ms` CDP ready, **`2,107 ms` interactive**, **`568.04 MB` idle**, **`607.09 MB` after nav**.
  - IPC latencies: `createCourse` `2.3–4.6 ms`, `flashcardReview` `10.2–12.1 ms`, `searchUnified` `5.3–8.7 ms`.
- **FTS5 vs Vector vs Hybrid RRF:** FTS5 returned `null` on semantic paraphrase (`caching repeated subproblems`), whereas Hybrid RRF recovered `c2`. FTS5 remains the zero-dep offline default; hybrid RRF + `transformers.js` (23 MB ONNX) is the recommended opt-in Phase 2 upgrade.
- **Tauri 2 Feasibility:** Host has WebView2 `159.0.4402.55` and Rust `1.100.1`; `cargo-tauri` is not installed. Given Electron's `567.76 MB` idle working set exceeds the `500 MB` active target for 4 GB laptops, a controlled Tauri 2 side-by-side prototype is recommended after Phase 2.

---

## 5. Proposed Phase 2 Backlog
1. **Complete `main/index.ts` Split:** Extract `coursesIpc.ts`, `tutorIpc.ts`, `librarySearchIpc.ts`, and `windowManager.ts` (target `<500` lines in `main/index.ts`), and decouple `kernel-host` startup from academic mode to reclaim idle RAM.
2. **AI Provider Modes 0/1/3:** Implement `transformers.js` local embeddings (wiring `VectorSearchService` + `reciprocalRankFusion`) and `safeStorage`-backed BYOK adapters (Gemini/Groq/OpenAI/Anthropic/OpenRouter) with explicit egress & free-tier privacy notices.
3. **Pedagogical Tutor Upgrades:** Add CodeAid 3-mode scaffolding, Productive Failure "First Attempt", PRIMM, Exam/Unassisted Mode, Assistance Level (0–3) tracking, and *Teach Portolan* mode.
4. **Portolan DSA (Phase 2 Flagship):** Build Pyodide (WASM) runner + `web-tree-sitter` AST + empirical $T(2N)/T(N)$ complexity coach + Adaptive Parsons + FSRS mistake intelligence.
5. **Controlled Tauri 2 Benchmark:** Benchmark an equivalent Tauri 2 + WebView2 + Node/Rust SQLite prototype against Electron's `567.76 MB` baseline on 4 GB/8 GB constraints.
