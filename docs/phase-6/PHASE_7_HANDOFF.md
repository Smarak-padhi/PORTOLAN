# Phase 7 Handoff

## 1. Verified Phase 6 Foundation (`feat/phase-6-career`)
- **Domain (`packages/domain/src/career/`):** `ROLE_CATALOGUE` (`14` roles), `recommendRoles`, `buildCareerRoadmap`, `pauseCareerRoadmap`/`resumeCareerRoadmap`, `promoteVerifiedRecordsToClaims`, `parseUntrustedResumePreview`, `analyzeJobAlignment`, `buildTruthfulTailoringDiff`, `exportToJsonResume`, `renderResumeHtml`, `INTERVIEW_QUESTION_BANK` (`20` prompts / `10` modes), `SYSTEMS_DESIGN_SCENARIOS` (`8`), `SQL_EXERCISES` (`11`), `APTITUDE_QUESTION_BANK` (`5`), `buildProjectGroundedQuestions`, `assessInterviewResponse`, and `buildPlacementCommandSummary`.
- **Desktop (`apps/desktop/src/career/`, `main/ipc/careerIpc.ts`, `CareerWorkspace.tsx`):** `SqliteCareerStorage` (`7` profile-scoped tables), `runSqlPracticeExercise` (ephemeral `:memory:` read-only sandbox), `exportResumeToPdf` (`BrowserWindow.printToPDF()` + `pdfjs-dist`), `21` `assertSender`-guarded `portolan:career:*` IPC channels, and `DailyCompassView` (`CAREER_MILESTONE`) integration.

## 2. Deferred Items for Phase 7
1. **Windows Packaging (`npm run package:windows`):** Build and verify NSIS/portable installer startup, `node:sqlite` + OCR `tessdata` bundling, and clean uninstall.
2. **Tauri 2 Controlled Comparison:** Provision `cargo-tauri` + MSVC Build Tools and benchmark a Tauri 2 shell against Electron 44 using the framework-agnostic `@portolan/domain` package.
3. **Optional Mode 2/3 Career Coaching:** Optionally wire user-triggered Ollama/BYOK conversational feedback on top of deterministic rubric baselines while preserving Mode 0 defaults and strict `AI_ASSISTED` mastery caps.
