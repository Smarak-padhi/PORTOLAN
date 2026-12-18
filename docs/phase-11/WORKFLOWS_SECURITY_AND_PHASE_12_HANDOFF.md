# Phase 11 Workflows, Security Acceptance & Phase 12 Handoff

## 1. Educational & Engineering Workflows Added
- **PYQ Intelligence (`packages/domain/src/academic/pyq.ts`, `academicStorage.ts`, `academicIpc.ts`):** Question/subquestion & marks extraction, syllabus-unit mapping, Jaccard variation detection, user correction, formula/derivation prompts, FSRS flashcard generation, and explicit `PYQ_NON_PREDICTIVE_NOTICE`.
- **Daily Compass Rescue Mode (`packages/domain/src/companion/dailyCompass.ts`, `studyDataIpc.ts`):** Exam deadline & daily budget prioritization, prerequisite & backlog recovery, pause/resume controls, reversible FSRS notice, zero punitive streaks.
- **Mistake Intelligence (`packages/domain/src/dsa/mistakeIntelligence.ts`, `dsaIpc.ts`):** Classifies conceptual gaps, implementation errors, edge-case failures, complexity issues, repeated hint dependence, algorithm misunderstandings, and self-reported uncertainty; recommends PRIMM/Parsons/self-explanation/transfer activities while enforcing non-promotion of AI-assisted attempts.
- **Project & Career AI Mentor (`projectIpc.ts`, `careerIpc.ts`):** Multi-stack trade-off mentor challenges grounded in repo/ADR facts, defense follow-up critiques, career interview coaching, and text-only practical/viva prompt generation (`voiceRequired: false`).
- **Controlled Resource Navigator (`googleDriveOAuth.ts`, `resourceNavigator.ts`, `academicIpc.ts`):** Google Drive `drive.readonly` OAuth 2.0 + PKCE into `safeStorage` and schema-validated `UniversityResourcePack` preview/import.

## 2. Security Acceptance
- Electron `BrowserWindow` isolation (`nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity: true`, `connect-src 'none'`), `assertSender` across all IPCs, `isPathContained` + `realpathSync`, `worker_threads` `:memory:` SQL sandbox, Trusted Local Code Python opt-in, SSRF filtering, prompt-injection `<UNTRUSTED_LOCAL_CONTEXT_DATA>` delimiters, and `0` production `npm audit` vulnerabilities preserved.
- GitHub Actions dependencies in `.github/workflows/release-windows.yml` are now SHA-pinned with scoped permissions.

## 3. Remaining Limitations & Phase 12 Handoff
- **Pending Live External Provider Verification:** Live `auth.openai.com` SIWC login, live `oauth2.googleapis.com` Drive login, and paid cloud LLM evals require user credentials/authorization at runtime.
- **Pending Phase 12 Scope:** Full visual redesign (`telemetryCodexTokens.ts` + CSS consolidation), final mascot/logo/app-icon creation, signed NSIS installer, and 4 GB RAM low-spec hardware validation.
- **Browser Navigator:** On-demand `playwright-core` browser automation remains deferred behind deterministic HTTP/official APIs (`resourceDiscovery.ts`) unless explicitly enabled.
