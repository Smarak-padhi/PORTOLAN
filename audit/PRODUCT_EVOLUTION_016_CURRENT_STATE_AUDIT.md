# PORTOLAN — PRODUCT EVOLUTION 016
## Phase A: Complete Product & Architecture Current State Audit

**Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Branch:** `evolution/016-foundation` (from Showcase 015 `c80a355`)  
**Date:** 26 November 2026

---

## 1. Architectural Entry Points & Boundaries **[INSPECTED]**

- **Desktop Entry (`apps/desktop/src/main/index.ts`):** Electron Main process (`nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity: true`, strict CSP). Hosts `DesktopSupervisor`, SQLite services, and `ipcMain.handle('gravitas:...', ...)` handlers.
- **Preload (`apps/desktop/src/preload/index.ts`):** Exposes allowlisted `window.portolanDesktop` / `window.gravitasDesktop` via `contextBridge` with zero direct `ipcRenderer`, `fs`, `child_process`, or `sqlite` access.
- **Renderer (`apps/desktop/src/renderer/App.tsx`):** Six canonical destinations in `InstrumentSpine.tsx` (`COURSES`, `SESSIONS`, `LIBRARY`, `DISCOVERY`, `MAP`, `ADA_FOLIO`) plus `bridge.ts` accessor and `PersonalCompassModal.tsx`.
- **Database Resolver (`packages/core/src/paths.ts` & `profiles.ts`):** `resolvePortolanDataRoot()` resolves `PORTOLAN_DATA_ROOT` / `GRAVITAS_DATA_ROOT` / standard `%APPDATA%` root (preserving Gravitas compatibility). `LocalProfileRegistry` maps `'default'` to `baseDataRoot` and isolates additional profiles under `<baseDataRoot>/profiles/<id>/`.
- **Schemas (`ideas-vault.db` + `kernel.db`):** `courses`, `course_documents`, `document_chunks` (+ FTS5), `assignment_analyses`, `assignment_plans`, `library_folder_roots`, `library_files`, `library_document_chunks` (+ FTS5), `discovered_topics`, `connection_suggestions`, `learning_sessions`, `learning_session_messages`, `recent_learning_activity`, `personal_compass`, `ideas_vault`, `knowledge_links`, `workspace_nodes`, plus Kernel tables.
- **Backup & Restore (`ideasVault.ts`):** `VACUUM INTO` snapshot + SHA-256 manifest + integrity check before restore.
- **Build & Packaging (`apps/desktop/build.mjs`, `scripts/package-windows.mjs`):** `tsc` + `esbuild` + Electron x64 bundle + `Portolan-Setup.exe` + `dist/windows/manifest.json`.

---

## 2. Capability Classification Matrix

| Capability | Classification | Evidence / Source |
|---|---|---|
| **Courses & Assignments (`COURSES`)** | **IMPLEMENTED AND VERIFIED** | `CourseHub.tsx`, `CourseWorkspace.tsx`, `AssignmentBreakdownView.tsx`, `ingestionStorage.ts`, `courseHubStorage.test.ts` |
| **Embedded PDF Reader & Evidence Jumps** | **IMPLEMENTED AND VERIFIED** | `PortolanEmbeddedPdfReader.tsx`, `pdfNavigation.ts`, `embedded-pdf-reader.test.ts`, `pdf-performance.test.ts`, `Portolan.exe` GUI check |
| **Socratic Learning Sessions (`SESSIONS`)** | **IMPLEMENTED AND VERIFIED** | `LearningSessionWorkspace.tsx`, `tutorEngine.ts`, `contextAssemblyService.ts`, `prompts.ts`, `tutorEngine.test.ts` (32/32) |
| **Personal Library & FTS5 (`LIBRARY`)** | **IMPLEMENTED AND VERIFIED** | `LibraryView.tsx`, `libraryService.ts`, `libraryScanner.ts`, `library.test.ts` (18/18) |
| **Knowledge Discovery (`DISCOVERY`)** | **IMPLEMENTED AND VERIFIED** | `DiscoveryInboxView.tsx`, `topicDiscoveryService.ts`, `connectionSuggestionService.ts`, `discovery-scale-benchmark.test.ts` |
| **Cartographic Knowledge Map (`MAP`)** | **IMPLEMENTED AND VERIFIED** | `PortolanCartographicWorkspace.tsx`, `knowledgeGraphResolver.ts`, `cartographic-navigation.test.ts`, `Portolan.exe` GUI check |
| **Personal Study Folio (`ADA_FOLIO`)** | **IMPLEMENTED AND VERIFIED** | `AdaStudyFolio.tsx`, `showcase-readiness-014.test.ts`, `Portolan.exe` GUI check |
| **Backup & Restore (`VACUUM INTO` + SHA-256)** | **IMPLEMENTED AND VERIFIED** | `ideasVault.ts`, `backup-restore-confidence.test.ts`, `database-backup-restore.test.ts` |
| **Instrumentation & Health State** | **IMPLEMENTED AND VERIFIED** | `InstrumentSpine.tsx`, `App.tsx` (`getHealth` + `isDesktopBridgeAvailable`), `Portolan.exe` GUI check |
| **Local Profile Registry & DB Isolation** | **IMPLEMENTED AND VERIFIED** | `packages/core/src/profiles.ts`, `main/index.ts`, `product-evolution-016.test.ts` |
| **Personal Compass (Local SQLite + Opt-In)** | **IMPLEMENTED AND VERIFIED (BOUNDED)** | `personalCompassStorage.ts`, `PersonalCompassModal.tsx`, `contextAssemblyService.ts`, `product-evolution-016.test.ts` |
| **First-Launch Welcome Screen (3-Path)** | **ARCHITECTURALLY RESEARCHED / PARTIAL** | `config.ts` onboarding exists; unified 3-path welcome UX designed in `PRODUCT_EVOLUTION_016_UX_AND_ONBOARDING.md` |
| **Cloud Accounts & Authentication** | **NOT IMPLEMENTED (ARCHITECTURALLY RESEARCHED)** | `PRODUCT_EVOLUTION_016_IDENTITY_AND_DATA_ARCHITECTURE.md` |
| **Encrypted Multi-Device Sync (E2EE)** | **NOT IMPLEMENTED (ARCHITECTURALLY RESEARCHED)** | `PRODUCT_EVOLUTION_016_IDENTITY_AND_DATA_ARCHITECTURE.md` |
| **Workspace Intelligence (`.ipynb`, Code AST)** | **ARCHITECTURALLY RESEARCHED** | `PRODUCT_EVOLUTION_016_WORKSPACE_INTELLIGENCE_ARCHITECTURE.md` |
| **Project Momentum** | **DEFERRED / ARCHITECTURALLY RESEARCHED** | `PRODUCT_EVOLUTION_016_PROJECT_MOMENTUM_RESEARCH.md` |
