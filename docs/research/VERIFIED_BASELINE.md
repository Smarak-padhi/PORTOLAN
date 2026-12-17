# Phase 0 — Verified Baseline

> **Baseline Commit:** `b4e042b` + recovered uncommitted functional additions (`checkpoint/recovered-baseline`)

---

## 1. Build & Typecheck
- `npm run typecheck`: **PASS** (exit 0 across `@gravitas/core`, `@gravitas/gateways`, `@portolan/desktop`).
- `npm run build`: **PASS** (exit 0; `apps/desktop/dist` = `14.86 MB`, `packages/core/dist` = `0.64 MB`, `packages/gateways/dist` = `0.36 MB`).

## 2. Test Suite
- Full `npm test` (`vitest run`, 122 files): **118 passed, 4 failed** (`1,741 passed, 8 failed` out of `1,749`, `456.19s`).
  - Failing files under 122-worker contention: `continuity.test.ts` (30s timeouts), `vault-ipc.test.ts` (30s timeout), `onboarding.test.ts` (supervisor startup race), `knowledge-hub.test.ts` (System.Speech STT).
- Isolated re-run of the 4 failing files: **4/4 passed (`242/242` tests, `96.05s`)**.

## 3. Live Electron Verification (Baseline Before Phase 1 Fixes)
- Launched `electron.exe apps/desktop/dist/main/index.js` with isolated `PORTOLAN_DATA_ROOT` and `--remote-debugging-port=9229`.
- **CDP Ready Time:** `501 ms` (note: CDP ready != full interactive readiness).
- **Verified Defects at Baseline:**
  1. `isAuthorizedWindowFrame` (`main/index.ts:818`) rejects valid IPC calls on Windows if launch path drive-letter case differs (`c:/` vs `C:/`).
  2. `ocrService.ts:82-85` skips raw PDF pixel arrays unless an external `recognizeImage` callback is passed.
  3. `VectorSearchService` has 0 callers in `main/index.ts`, `ingestion/`, or `search/`.
  4. `PortolanCartographicWorkspace` and `AdaStudyFolio` render hardcoded sample data on a fresh empty database.
  5. `LearningSessionWorkspace` bottom quick-action pill bar overflows horizontally.
  6. `PROJECTS` surface is unreachable from `InstrumentSpine`.
