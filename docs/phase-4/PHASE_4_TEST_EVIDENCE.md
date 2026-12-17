# Phase 4 Test Evidence

## Automated Test Suites (Verified on `1436d1b`)
- **`npm run typecheck`:** Passed across all 4 workspaces (`@gravitas/core`, `@portolan/domain`, `@gravitas/gateways`, `@portolan/desktop`).
- **`npm run build`:** Passed across all 4 workspaces (`apps/desktop/dist` = **15.01 MB**).
- **`npm test` (`vitest run`):** **126 / 126** test files passed, **1373 / 1373** tests passed (59.11s), including:
  - `packages/domain/src/projects/__tests__/projectsDomain.test.ts` (**5 / 5** passed).
  - `apps/desktop/src/projects/__tests__/projectsDesktop.test.ts` (**5 / 5** passed: read-only repo scanner, secret/symlink exclusion, `AbortSignal` & mid-flight IPC cancellation, staleness detection, profile DB isolation, `UnifiedSearchService` project/ADR search, IPC validation, and `CODE_GEN_ASSISTED` evidence capping).
- **`npm run test:gravitas` (`vitest.gravitas.config.ts`):** **8 / 8** test files passed, **430 / 430** tests passed (394.09s).
- **`npm run test:kernel`:** **51 / 51** kernel tests passed (12.46s).

## Live Electron CDP Verification (`verify-phase4-e2e.mjs`, Mode 0 / AI Unavailable)
- **Startup & AI State:** Cold startup **1644 ms**; `getLocalAiStatus().daemonAvailable === false` confirmed.
- **Full User Journey:** Passed `rotate-array-k` (`3/3`), created `"Power-Resilient Ring-Buffer Environmental Logger"`, viewed `3` mentor approaches, recorded & revised ADR (`[REVISED]`), completed milestone with manual evidence, indexed synthetic local repo (`Secrets skipped: 1`, `Guided Codebase Walkthrough`, Mermaid diagram), tested `REPO_NOT_FOUND` error handling & mid-flight `projectsRepoCancel` (`{ cancelled: true, scanResult: { ok: false, err: "...REPO_SCAN_CANCELLED" } }`), completed defense (`Defense History (1)`), verified evidence honesty (`EXPOSED` for developing defense, `APPLIED_UNFAMILIAR` for milestone, `INDEPENDENTLY_DEMONSTRATED` for unassisted DSA), and verified Daily Compass project action.
- **Restart Persistence & Profile Isolation:** Confirmed `projectCount: 1`, `adrCount: 1` (`REVISED`), `doneMilestones: 1`, `hasRepoIndex: true`, `defenseCount: 1` after full Electron restart; confirmed `Profile B` saw `0` projects and switching back to `Profile A` restored `1` project.
- **Console / Page Errors:** `0` console errors, `0` uncaught page errors; 7 screenshots captured.
