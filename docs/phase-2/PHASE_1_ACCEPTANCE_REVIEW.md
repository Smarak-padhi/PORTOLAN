# Phase 1 Independent Acceptance Review

> **Reviewed Branch:** `refactor/phase-1-decoupling` (`5fbea35`) | **Baseline:** `evolution/016-foundation` (`b4e042b`) | **Verdict:** **CONDITIONAL ACCEPT**

---

## 1. Executive Verdict
Phase 0 and Phase 1 delivered real stabilization, honest empty states, scanned-PDF BMP OCR, and a pure `@portolan/domain` contract package without weakening tests. However, `@portolan/domain` and `VectorSearchService` are not yet wired into production, `kernel-host` still boots unconditionally (`567.76 MB` idle working set), and minor working-tree hygiene and IPC defense-in-depth gaps remain.

---

## 2. Verification Matrix (Verified vs. Gaps)

| Area | Status | Verified Evidence | Remaining Gap / Limitation |
|---|---|---|---|
| **Build & Typecheck** | **Verified** | `npm run typecheck` and `npm run build` exit `0` across `@gravitas/core`, `@portolan/domain`, `@gravitas/gateways`, `@portolan/desktop` (`15.90 MB` compiled dist). | Compiled dist != packaged installer size (`dist-package/` not built on disk). |
| **Test Suite & Integrity** | **Verified** | `124/124` files (`1,764/1,764` tests) passed with `maxWorkers: 4`. **Zero tests were weakened** between `9bba379` and `5fbea35`; `cartographic-navigation.test.ts` was strengthened (`EMPTY_CARTOGRAPHIC_GRAPH` default). | `vitest.config.ts:23` excludes `packages/core/src/kernel/__tests__/**`. |
| **Windows IPC Security** | **Verified (with minor gap)** | `main/index.ts:1604-1623` wraps **every** `handle(...)` channel in `isAuthorizedRestartCaller` (using `isMatchingLocalFileUrl` in `ipcAuth.ts`). `ipcAuth.test.ts` (`8/8`) and live lowercase `c:/` launch pass. | `studyDataIpc.ts:173-206` (`profiles-*`, `compass-*`) relies on `deps.handle` auth but omits secondary `assertSender(event)` (`validateOllamaStreamSender`) used on lines 47–170. |
| **Domain Package Purity** | **Contract Only** | `packages/domain` passes static import-purity checks (`domain.test.ts` `4/4`). | **Zero production consumers** in `apps/` or `packages/` yet. |
| **Vector Search & Eval** | **Unwired / Prototype** | `VectorSearchService` (`sqlite-vec`) passes unit tests (`2/2`). | **Zero callers** in production (`UnifiedSearchService` is FTS5 + LIKE only). No reproducible multi-query IR benchmark (MRR@K/NDCG@K) in repo. |
| **OCR (`ocrService.ts`)** | **Partially Working** | `encodeRawPixelsToBmp` + `extractPdfWithOcr` handles `pdfjs.OPS.paintImageXObject` offline (`5/5` tests). | Does not rasterize full PDF pages (`page.render()`), skips `paintInlineImageXObject`/vector XObjects, and `createWorker(lang)` downloads `eng.traineddata` into repo root without a local `langPath`. |
| **Profile-Switch Isolation** | **Verified** | `academicServices.ts:63-82` resets all 11 profile-scoped singletons (including `activeFlashcardService` and `activePersonalCompassStorage`) and closes SQLite handles. | Needs live multi-profile UI switch test in Phase 2. |
| **Empty States & UX** | **Verified (minor leak)** | `knowledgeGraphResolver.ts:278-281` and `AdaStudyFolio.tsx:325-339` show honest empty states unless `portolan_demo_mode === '1'`. `LearningSessionWorkspace.tsx` wraps pills cleanly. | `knowledgeGraphResolver.ts:130` embeds a local developer path (`C:\Users\smara\Desktop\PORTOLAN`) inside `DEFAULT_CARTOGRAPHIC_GRAPH` (demo mode only; anonymize). |
| **Gravitas Coupling & RAM** | **Incomplete** | `archive/gravitas-kernel-and-continuity` tag created; `academicServices.ts` & `studyDataIpc.ts` extracted. | `main/index.ts` is still `3,498` lines and unconditionally forks `DesktopSupervisor` + `kernel-host/index.mjs` (`567.76 MB` idle working set across 6 processes). |
| **Working Tree Hygiene** | **Gap** | `checkpoint/pre-phase1-b4e042b` and `checkpoint/recovered-baseline` tags exist. | Untracked `eng.traineddata` (`5.2 MB`), `audit/*.zip`, and `docs/antigravity-capabilities/` in working tree; `scripts/benchmark-portolan.mjs` was in `scratch/`, not `scripts/`. |
