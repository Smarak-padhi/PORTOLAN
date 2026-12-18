# Portolan Feature Gap Analysis & Architecture Audit (R1)

**Audit Baseline:** Target commit `bd8dd291de20ee644d044260431082c2cd3e8272` (`fix(phase-10): fix InstrumentSpine scroll/a11y and CI build-before-typecheck`), inspected read-only at `2026-12-18` alongside concurrent `HEAD` (`7b0f555`, differing only in 3 test files) and untracked `audit/` and `docs/phase-10/` artifacts.
**Method:** Read-only inspection of `packages/domain`, `packages/core`, `packages/gateways`, `apps/desktop`, and `docs/phase-2/` through `docs/phase-9/`, evaluated using John Ousterhout's *A Philosophy of Software Design* (module depth, information hiding, cognitive load, temporal coupling) and `ponytail-audit` (over-engineering, YAGNI, dead code).

---

## 1. Documentation vs. Actual Code Reconciliation

| Claimed in Phase Docs | Observed Code Reality | Impact on First-Time Student |
|---|---|---|
| Mode 3 BYOK adapters wired with `safeStorage`, consent, & PII redaction (`docs/phase-2/PHASE_2_COMPLETION_REPORT.md`) | `studyDataIpc.ts:520-611` exposes IPC, but `byokConsentByProvider` is an in-memory `Map` lost on restart, **0** renderer components call BYOK IPC, and **0** inference paths (`tutorEngine.ts`, `assignmentBreaker.ts`, `contextService.ts`) invoke `createByokAdapter`. | Students without local Ollama (e.g., 8 GB RAM laptops) have **no working cloud AI path** in the UI. |
| Pyodide WASM Python runner (`docs/phase-2`, `docs/phase-3`) | `pyodideWorkerAdapter.ts` (260 lines) is dead/unwired; `index.html:5` enforces `connect-src 'none'` blocking CDN fetch (`v0.27.2`). | DSA Lab Python execution requires local Python + explicit `Trusted Local Code` opt-in. |
| Hybrid Vector Search (`VectorSearchService`) | `sqlite-vec` (`^0.1.9`) is in `apps/desktop/package.json`, but `vectorSearchService.ts` (180 lines) has **0 production callers**. | Search is purely lexical FTS5/LIKE (`UnifiedSearchService`). |
| Study Folio (`ADA_FOLIO`) & Companion Chat | `AdaStudyFolio.tsx` & `CompanionDialogueFlap.tsx` call `gravitas:vault-list-ideas` / `save-idea`, which short-circuit to `[]` or reject when `PORTOLAN_ENABLE_KERNEL !== '1'`. `tutorEngine.saveSessionNote` writes to `ideas_vault`, which `AdaStudyFolio` cannot read back. | Notes appear to save in-memory and silently vanish on restart. |
| Mascot cleanup (`docs/phase-8/FEATURE_CONSOLIDATION_AUDIT.md`) | Phase 8 deleted 51 PNGs under `renderer/assets/{ada,cipher,grav,pixel,scout}/`, leaving **17 broken `<img>` references** in `MascotFamily.tsx` & `CompanionDialogueFlap.tsx`. | Broken image icons and hardcoded `"Hello Smarak!"` / `"IdeaPad"` leaks (`SpecialistEngine.ts:114,293,394`). |

---

## 2. Existing Capability Inventory (Addressed vs. Partial vs. Missing vs. Questionable)

| Student Need | Current Status | Evidence in Codebase | Assessment |
|---|---|---|---|
| **Course & PDF Management** | **Addressed (Core)** | `CourseHub.tsx`, `CourseWorkspace.tsx`, `PortolanEmbeddedPdfReader.tsx`, `AcademicIntelligencePanel.tsx`, `syllabus.ts`, `resourceDiscovery.ts`. | Strong core, though scanned-PDF OCR (`ocrService.ts:62`) needs manual `eng.traineddata` and lacks full-page canvas rendering. |
| **Source-Grounded Study & Socratic Tutoring** | **Addressed (Mode 0 + Ollama)** | `LearningSessionWorkspace.tsx`, `SocraticTutorDrawer.tsx`, `ASSISTANCE_LADDER` (8 stages), `ts-fsrs` flashcards. | High pedagogical value; blocked for students who cannot run Ollama locally due to unwired BYOK UI. |
| **DSA Practice & Algorithm Visualization** | **Addressed (Python)** | `DsaWorkspace.tsx` (19 topics, 48 problems), `PrimmParsonsPanel.tsx`, `AlgorithmVisualizer.tsx`, `sandboxedPythonRunner.ts`. | Solid foundation; lacks C++/Java execution (common in Indian B.Tech/CP) and PYQ-style exam mode. |
| **Project Ideation, ADRs & Defense** | **Addressed** | `ProjectStudioWorkspace.tsx`, 18 dossiers (`catalogue.ts`), 10-step `designMentor.ts`, `repoIntelligence.ts`, `.tours/`. | Rich deterministic workflow; discovery/ideation is strong, team coordination is absent. |
| **Daily Prioritization & Study Planning** | **Addressed (`COMPASS`)** | `DailyCompassView.tsx`, `dailyCompass.ts` (time-budgeted aggregation across FSRS, DSA, projects, radar, career). | Strongest unifying surface, **but** onboarding drops new users onto empty `COURSES` instead of `COMPASS`. |
| **Career, Resume & Interview Prep** | **Addressed** | `CareerWorkspace.tsx`, 14 roles, provenance-gated `resumeVault.ts` + PDF export, 26 interview Qs, `:memory:` SQL sandbox. | Comprehensive deterministic toolkit; `careerIpc.ts` (982 lines, 21 handlers) is overly granular. |
| **Opportunity Tracking** | **Addressed (Manual)** | `RadarWorkspace.tsx`, `sourceAdapters.ts` (Greenhouse/Lever/Ashby/Codeforces/RSS), `urlSecurity.ts` (SSRF-safe). | Starts completely empty; students must manually add feed URLs. |
| **Previous-Year Question (PYQ) & Practical/Viva Prep** | **Missing** | No PYQ tagging/weightage parser, no Viva simulator, no university-specific exam rescue mode. | High-severity gap for Indian & international semester exams. |
| **Cross-Workspace Knowledge Graph** | **Partial / Duplicated** | `PortolanCartographicWorkspace.tsx` (`MAP`, 2,109 lines) vs. `UniversalCompanionView.tsx` Knowledge tab. | Confusing duplication; `MAP` reads dead `listIdeas`. |
| **Legacy 5-Mascot Flap & Floating `companion.html`** | **Questionable / Broken** | `MascotFamily.tsx` (1,041 lines), `CompanionDialogueFlap.tsx` (1,022), `SpecialistEngine.ts` (1,202), `companion.ts` (1,427). | **Recommend Remove:** Broken assets, fake lo-fi/briefing responses, identity leaks, conflicts with `UniversalCompanionView`. |
| **Retired Gravitas Kernel & Continuity Subsystem** | **Questionable / Dead** | `kernelHost.ts` (3,608), `ideasVault.ts` (3,595), `continuity.ts` (2,946), `supervisor.ts` (2,398), `index.html:2410-3456` (1,047 lines hidden DOM). | **Recommend Remove:** ~32,000+ lines of dead/gated code inflating build complexity and breaking `AdaStudyFolio`. |

---

## 3. Architecture & Complexity Audit (Ousterhout + `ponytail-audit`)

1. **Shallow Pass-Through IPC Layers:** Adding a backend action requires 4–5 touchpoints (`main/ipc/*Ipc.ts` -> `types.ts` [2,528 lines] -> `preload/index.ts` [1,036 lines] -> `bridge.ts` [68 lines] -> UI). Four workspaces (`DsaWorkspace`, `AcademicIntelligencePanel`, `RadarWorkspace`, `CareerWorkspace`) bypass `bridge.ts` via `(window as any).portolanDesktop`.
2. **Broken Information Hiding (`academicServices.ts:108-361`):** `IngestionStorage` and `LibraryStorage` open two separate `node:sqlite` `DatabaseSync` handles to `ideas-vault.db`. `UnifiedSearchService` queries `courses` via `LibraryStorage`'s handle, which throws/returns empty if `IngestionStorage` has not yet initialized the schema.
3. **Cognitive Load in Navigation (`InstrumentSpine.tsx`):** 12 unlabeled icons in a 44px rail (`COMPASS`, `COURSES`, `SESSIONS`, `DSA`, `PROJECTS`, `RADAR`, `CAREER`, `LIBRARY`, `DISCOVERY`, `MAP`, `ADA_FOLIO`, `COMPANION`), 4 overlapping AI/chat surfaces, 2 knowledge graphs, 2 onboarding flows, and `Alt+1..6` shortcuts that only map to 6 legacy surfaces.
4. **Personal Data Leaks:** `academicDiscovery.ts:47-64` hardcodes author courses (`CSE 2631`, `dsw_python`), `CourseHub.tsx:130-131` defaults to `'Semester 5 (2026-2027)'`, and `SpecialistEngine.ts` leaks author name, email, and laptop model.

---

## 4. Challenging Core Assumptions (Evidence-Based Assessment)

| Assumption | Evidence & Tradeoffs | Verdict & Migration Cost |
|---|---|---|
| **Electron 44 Desktop Shell** | *Pro:* `node:sqlite` (zero native-addon build pain), `safeStorage`, local filesystem, offline-first, `12.00 MB` dist budget (`check-bundle-budget.mjs`). *Con:* Chromium RAM overhead (~150–300 MB idle) on 8 GB student laptops; Tauri v2 would cut installer/idle RAM but requires rewriting all Node `node:sqlite`, `pdfjs`, `tesseract.js`, and IPC layers in Rust/sidecar. | **Keep Electron for V1** (migration cost to Tauri is high and delays student validation), **but** strip the ~32k lines of legacy Gravitas/kernel bundles and add a lightweight web/mobile companion later (Post-V1). |
| **Local Ollama as Primary AI** | `ollama` docs (`github.com/ollama/ollama/blob/main/docs/quickstart.mdx`) note a 7.2 GB download and **8 GB VRAM** (or unified memory) recommendation for small models like `gemma4:e2b`; CPU spill on 8 GB Windows student laptops is slow and drains battery. | **Demote Ollama from "primary AI" to "optional local power-user mode"**. Default to Deterministic Mode 0 + **actually wired** BYOK cloud-flash/lite (with explicit consent & PII redaction) or affordable managed/free-tier routing. |
| **12-Surface Navigation Structure** | 12 peer icons overwhelm first-time users and expose dead/overlapping views (`ADA_FOLIO`, `MAP`, `DISCOVERY`). | **Consolidate to 6–7 primary surfaces** (`Compass`, `Courses`, `Practice/DSA`, `Projects`, `Career & Radar`, `Companion`) with Library/Map folded into Courses/Companion. |
| **Single Desktop App Forever** | Students study on tablets/phones during commutes and hostel power/Wi-Fi cuts, and submit assignments/code across devices. | **Keep Desktop-First for V1**, design SQLite export/sync boundaries cleanly for a **Post-V1 mobile/web flashcard & deadline companion**. |
