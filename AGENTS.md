# AGENTS.md — Portolan Repository Intelligence

## Purpose
**Portolan** (*"A map for navigating what you know"*) is a local-first Personal Engineering & Academic Companion built with Electron 44, React 19, TypeScript, Node.js `node:sqlite` (WAL + FTS5 + optional `sqlite-vec`), and optional AI (Deterministic Mode 0 default, optional loopback Ollama, future BYOK).

## Architecture & Module Map
- `packages/domain` (`@portolan/domain`): Portable, zero-dependency domain models, provider-independent AI interfaces (`AiProviderAdapter`), Shared Companion & Learning Evidence model (`LearningEvidenceLevel`, `detectCrutchVelocity`), Radar opportunity contract (`RadarFeedEnvelope`), and hybrid RRF search ranking. **Must never import Electron, `node:sqlite`, `node:fs`, `node:os`, or AI SDKs.**
- `packages/core` (`@gravitas/core`): Legacy Gravitas kernel (`WorkSessionKernel` — archived via `archive/gravitas-kernel-and-continuity`), path security (`isPathContained`, `validateShellCommand`), and local profile/config helpers.
- `packages/gateways` (`@gravitas/gateways`): `LocalOllamaAdapter` (loopback-only), `ModelCredentialBroker`, `NvidiaNimAdapter` (live egress disabled by default), `networkContainment`.
- `apps/desktop` (`@portolan/desktop`):
  - `src/main/`: Electron main process, `ipcAuth.ts` (Windows-normalized frame auth), `academicServices.ts` (profile-bound service container), `ipc/studyDataIpc.ts` (Flashcards/OCR/Discovery/Backup/Profiles/Compass), `index.ts`, `supervisor.ts`.
  - `src/preload/`: Context-isolated `portolanDesktop` / `gravitasDesktop` bridge.
  - `src/renderer/`: React 19 UI (`Telemetry Codex` Slate & Vellum tokens, 6 primary `InstrumentSpine` destinations).
  - `src/ingestion/`, `src/library/`, `src/analyzer/`, `src/tutor/`, `src/flashcards/`, `src/search/`, `src/discovery/`, `src/activity/`, `src/compass/`, `src/assistant/`.

## Hard Security & Privacy Invariants
- **Zero Silent Egress:** `LocalOllamaAdapter` allows loopback only (`127.0.0.1`, `::1`, `localhost`). Never bypass `assertAllowedProviderEndpoint` or `networkContainment.ts`.
- **Renderer Isolation:** `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity: true`. Validate all IPC callers via `ipcAuth.ts`.
- **Path & Query Safety:** Always validate filesystem paths with `isPathContained` / `pathUtils.ts` and FTS5 queries with `sanitizeFts5Query`.
- **Grounding Honesty:** Never fabricate citations, fake empty-state sample data, or mark uncited LLM responses as `SOURCE_GROUNDED`.

## Commands & Definition of Done
- Typecheck: `npm run typecheck` (must exit 0 across all workspaces).
- Build: `npm run build` (must exit 0).
- Tests: `npm test` (`vitest run`, `maxWorkers: 4` in `vitest.config.ts`).
- A task is done only when typecheck, build, and relevant tests pass after the final edit.
