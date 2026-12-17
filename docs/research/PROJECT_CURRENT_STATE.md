# Portolan — Project Current State (Phase A)

> **Audit Date:** 2026-12-17 | **Branch:** `evolution/016-foundation` (`b4e042b` + uncommitted working tree) | **Workspace:** `c:\Users\smara\Desktop\PROJECTS\PORTOLAN`

---

## 1. Host Machine & Development Environment
- **OS:** Microsoft Windows 11 Home Single Language (`10.0.26300`)
- **CPU:** 12th Gen Intel Core i5-12450H (8 Cores, 12 Logical Processors)
- **RAM:** 15.73 GB total (~6.05 GB free during audit)
- **GPU:** NVIDIA GeForce RTX 3050 Laptop GPU (4 GB VRAM) + Intel UHD Graphics (2 GB)
- **Storage:** 78.42 GB free / 474.72 GB total (`C:`)
- **Installed Tooling:** Node.js `v24.13.0` (Electron 44 bundles `v24.24.0`), npm `11.6.2`, Python `3.12.10`, Rust/Cargo `1.100.1`, Git, GitHub CLI (`gh` authenticated as `Smarak-padhi`), Docker Desktop, VS Code, Ollama (`llama3.2:1b`, 1.3 GB).

---

## 2. Repository & Sibling Project Landscape

### 2.1 `PORTOLAN` Workspace Structure
- `packages/core` (`@gravitas/core`): Kernel (`WorkSessionKernel`, `SqliteWriter`, `DataRootLock`, `startupReconciler`), path security (`isPathContained`, `path-security.ts`), `DeepDiscoveryEngine`, `InAppReliabilityLoop`, `doctor.ts`, `profiles.ts`, `config.ts`, `continuity/`.
- `packages/gateways` (`@gravitas/gateways`): `LocalOllamaAdapter` (loopback-only `127.0.0.1` / `localhost` / `::1`), `NvidiaNimAdapter` (live egress disabled by default), `ModelCredentialBroker`, `SpecialistModelRouter`, `OmniRouteAdapter`, `networkContainment.ts`, `k3DispatchEnforcement.ts`.
- `apps/desktop` (`@portolan/desktop`):
  - `src/main/index.ts` (3,928 lines — monolithic IPC registration, window lifecycle, tray, `isAuthorizedWindowFrame`), `src/main/supervisor.ts` (`DesktopSupervisor`), `src/kernel-host/`.
  - `src/preload/index.ts`: Exposes 150 methods on both `window.portolanDesktop` and `window.gravitasDesktop`.
  - `src/renderer/App.tsx` (1,371 lines): React 19 UI with `InstrumentSpine` (6 primary destinations: `COURSES`, `SESSIONS`, `LIBRARY`, `DISCOVERY`, `MAP`, `ADA_FOLIO`; plus `PROJECTS` reachable via Knowledge Map).
  - Domain modules: `src/ingestion/` (`pdfjs-dist`, FTS5, `ocrService.ts`), `src/library/`, `src/analyzer/` (`AssignmentBreakerEngine`), `src/tutor/` (`SocraticTutorEngine`, `ContextAssemblyService`), `src/flashcards/` (`FlashcardService` via `ts-fsrs`), `src/search/` (`UnifiedSearchService`, `VectorSearchService`), `src/discovery/`, `src/activity/`, `src/compass/`, `src/assistant/`.
- `audit/`: Historical feasibility & evolution reports (`PORTOLAN_FEASIBILITY_001_*`, `PRODUCT_EVOLUTION_020_*`, `architecture-004/`, `architecture-005/`).
- **Uncommitted Working Tree State:**
  - Deleted legacy Gravitas files: `packages/prompts/`, `apps/desktop/src/renderer/world/*`, `d3.test.ts`, `d4.test.ts`, `CompanionBuddy.tsx`, `SpatialWorkspace.tsx`, `StudioComposer.tsx`, `StudioSidebar.tsx`.
  - Untracked additions: `AGENTS.md`, `MEMORY.md`, `ROADMAP.md`, `WORKFLOW.md`, `apps/desktop/src/flashcards/`, `apps/desktop/src/ingestion/ocrService.ts`, `apps/desktop/src/search/vectorSearchService.ts`, `apps/desktop/src/renderer/components/onboarding/`, `package-lock.json`, `audit/`.

### 2.2 Sibling Projects in `c:\Users\smara\Desktop\PROJECTS\`
- **`HACKATHON RADAR` (`c:\Users\smara\Desktop\PROJECTS\HACKATHON RADAR`):**
  - Not a git repo. Local single-node runtime: FastAPI (`:8000`) + SQLite (`backend/hackathon_radar.db`) + Next.js 15 (`:3000`, 17 static pages) + MapLibre GL.
  - **Implemented:** Deterministic 4-axis scoring & hard rejection gates (`app/services/scoring.py`, `eligibility_and_ranking.py`), SSRF-protected manual URL parser (`validate_public_url`, OpenGraph/JSON-LD), Hugging Face Datasets & GitHub Repo Search adapters, JWT auth.
  - **Demo/Partial/Blocked:** 7 Odisha watchlist institutions (SOA, KIIT, Silicon, IIIT Bhubaneswar, NIT Rourkela, STPI, GDG) as `[DEMO]` fixtures; Judge Simulator explicitly `is_simulated=True`; LLM synthesis not implemented; DuckDuckGo HTML scraping returns 0 results (anti-bot); Docker/Postgres 16+pgvector/Redis/Celery Beat blocked by Docker Hub auth & port 5432 conflict.
- **`Study-Wise` (`c:\Users\smara\Desktop\PROJECTS\Study-Wise`):** Earlier separate Flask + Supabase + Vanilla JS academic planner with Free/Local Ollama/Cloud OpenAI modes. No Gravitas/Portolan code sharing.
- **Other Folders (`ARQON`, `DocuReady`, `vibegraph`, `Morrow`, etc.):** No Portolan/Gravitas references found.

---

## 3. Reconstructed Project History (Gravitas → Portolan)

1. **What Gravitas was originally designed to become:** A local-first multi-agent orchestration & coding-workspace desktop platform (`@gravitas/core`, `@gravitas/gateways`, `WorkSessionKernel`, `TaskContextAssembler`, `TaskExportService`, repository binding, K3/K5 verification receipts, `DeepDiscoveryEngine`, `InAppReliabilityLoop`, 3D spatial `world/` studio, and specialist mascots: Grav, Ada, Pixel, Cipher, Scout).
2. **Why it evolved into Portolan:** Pivoted from a complex multi-agent developer orchestrator into a focused **Personal Academic & Knowledge Environment** ("Portolan — A map for navigating what you know") across 19 commits (`6d1134c` → `b4e042b`), adding Coursework, PDF ingestion, FTS5 search, Socratic Tutoring, Assignment Breakdown, Knowledge Map, Discovery Inbox, Personal Library, Personal Compass, and FSRS Flashcards.
3. **Removed capabilities:** `packages/prompts/`, 3D `renderer/world/*`, `d3.test.ts`, `d4.test.ts`, unreachable `SANCTUARY`/`GRAV_PROTOTYPE`/`SUBJECTS`/`STUDIO` routes, and 4 orphaned studio components (deleted in current uncommitted working tree).
4. **Remaining useful capabilities:** `node:sqlite` WAL + FTS5 persistence, `LocalOllamaAdapter` + `networkContainment.ts` + `ModelCredentialBroker`, `DocumentIngestionService`, `SocraticTutorEngine` + `ContextAssemblyService`, `AssignmentBreakerEngine`, `FlashcardService`, `PersonalCompassStorage`, `UnifiedSearchService`, `LibraryService`, `DiscoveryService`.
5. **Unnecessarily complex / legacy drag:**
   - Dual `gravitas:*` / `portolan:*` IPC namespaces and 150-method preload bridge (`apps/desktop/src/preload/index.ts`).
   - Full `WorkSessionKernel` utility-process supervisor (`DesktopSupervisor`) + `k5_verification_receipts` + git-repo continuity/handoff machinery (`continuity.test.ts`, 142 tests) running alongside Portolan's direct academic SQLite services in `main/index.ts`.
   - Monolithic `apps/desktop/src/main/index.ts` (3,928 lines) and `apps/desktop/src/renderer/App.tsx` (1,371 lines).
   - Multi-agent mascot chat (`SpecialistEngine` / `FloatingPanels` / `CompanionDialogueFlap`) overlapping with `SocraticTutorEngine` (`LearningSessionWorkspace`).
6. **Components preventing evolution:** Monolithic `main/index.ts` coupling Electron IPC, security checks, and business logic; heavy Gravitas kernel/continuity test suite causing 7.6-minute CI contention; Ollama-only AI assumption; and rigid academic-only domain model lacking DSA execution, project architecture mentorship, and career/opportunity pipelines.
