# Phase 8 Test & Verification Evidence

- `npm run typecheck`: **Passed** (exit `0`, all 4 workspaces).
- `npm run build`: **Passed** (`apps/desktop/dist` = `13.77 MB`).
- `npm test`: **137 / 137** test files, **1,480 / 1,480** tests passed (`66.70s`), including:
  - `packages/domain/src/academic/__tests__/academicDomain.test.ts` (5/5)
  - `apps/desktop/src/academic/__tests__/academicStorageAndIpc.test.ts` (4/4)
  - `apps/desktop/src/dsa/__tests__/dsaCurriculumAndSandbox.test.ts` (8/8 — all 48 DSA solutions verified)
  - `apps/desktop/src/career/__tests__/sqlPracticeRunner.test.ts` (10/10 — all 15 SQL exercises verified)
  - `apps/desktop/src/companion/__tests__/companionAndKnowledge.test.ts` (8/8 — includes `correct-memory`)
  - `apps/desktop/src/compass/__tests__/dailyCompassAndPassport.test.ts` (3/3)
- `npm run test:kernel`: **51 / 51** tests passed (`6.73s`).
- `npm run test:gravitas`: **8 / 8** files, **430 / 430** tests passed (`336.14s`).
- **Live Electron CDP E2E (`verify-phase8-e2e.mjs`):** Verified Extended Passport UI, Syllabus parse/save & Unit 1 study plan, local Resource Navigator preview/approval, `UniversalCompanionView` inline Personal Memory `Edit` -> `Save Correction` -> `TLB hit ratio` propagation, restart persistence, and Profile B isolation with `0` console/page errors and `4` screenshots.
