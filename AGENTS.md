# AGENTS.md — Portolan Repository Intelligence

## Purpose
**Portolan** (*"A map for navigating what you know"*) is a local-first Personal Academic & Knowledge Environment built with Electron 44, React 19, TypeScript, Node.js `node:sqlite` (WAL + FTS5 + optional `sqlite-vec`), and loopback-only Ollama.

## Architecture & Module Map
- `packages/core` (`@gravitas/core`): Kernel (`WorkSessionKernel`, `SqliteWriter`, `DataRootLock`), path security (`isPathContained`, `validateShellCommand`), and local profile/config helpers.
- `packages/gateways` (`@gravitas/gateways`): `LocalOllamaAdapter` (strict `127.0.0.1` / `localhost` loopback), `ModelCredentialBroker`, `NvidiaNimAdapter` (live egress disabled by default), `networkContainment`.
- `apps/desktop` (`@portolan/desktop`):
  - `src/main/`: Electron main process, IPC registration (`portolan:*` + `gravitas:*` aliases), `DesktopSupervisor`.
  - `src/preload/`: Context-isolated `portolanDesktop` / `gravitasDesktop` bridge.
  - `src/renderer/`: React 19 UI (`Telemetry Codex` Slate & Vellum tokens, 6 primary `InstrumentSpine` destinations).
  - `src/ingestion/`: Course & PDF ingestion (`pdfjs-dist`), FTS5 indexing, opt-in local OCR (`ocrService.ts` via `tesseract.js`).
  - `src/library/`: In-place local folder indexing.
  - `src/analyzer/`: Assignment Breaker (`AssignmentBreakerEngine`).
  - `src/tutor/`: Socratic Tutor (`SocraticTutorEngine`, `ContextAssemblyService`).
  - `src/flashcards/`: FSRS spaced repetition (`FlashcardService` via `ts-fsrs`).
  - `src/search/`: Unified offline search (`UnifiedSearchService` + opt-in `VectorSearchService` via `sqlite-vec`).
  - `src/discovery/`, `src/activity/`, `src/compass/`, `src/assistant/`: Topic discovery, recent activity, Personal Compass, Study Guardian.

## Hard Security & Privacy Invariants
- **Zero Silent Egress:** `LocalOllamaAdapter` allows loopback only (`127.0.0.1`, `::1`, `localhost`). Never bypass `assertAllowedProviderEndpoint` or `networkContainment.ts`.
- **Renderer Isolation:** `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity: true`. Never expose raw `ipcRenderer`.
- **Path & Query Safety:** Always validate filesystem paths with `isPathContained` / `pathUtils.ts` and FTS5 queries with `sanitizeFts5Query`.
- **Grounding Honesty:** Never fabricate citations or mark uncited LLM responses as `SOURCE_GROUNDED`.

## Commands & Definition of Done
- Typecheck: `npm run typecheck` (must exit 0 across all workspaces).
- Build: `npm run build` (must exit 0).
- Tests: `npm test` (runs `vitest run` across `packages/*` and `apps/*`).
- Package: `npm run package:windows`
- A task is done only when typecheck, build, and relevant tests pass after the final edit.
