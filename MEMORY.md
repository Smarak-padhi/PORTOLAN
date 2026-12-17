# MEMORY.md — Persistent Project Knowledge

## Vision & Identity
- **Product:** Portolan — Personal Academic & Knowledge Environment.
- **Evolved from:** Gravitas multi-agent platform (`@gravitas/core`, `@gravitas/gateways`). Backward-compatible IPC/data-root aliases (`portolan:*` / `gravitas:*`) are preserved while user-facing surfaces are 100% Portolan.
- **Approved Product Direction:** Direction 3 — Balanced Local-First Academic Cockpit (Electron 44 + React 19 + `node:sqlite` + Local Ollama + FSRS + opt-in OCR + opt-in `sqlite-vec` hybrid search).

## Key Decisions
1. Keep Electron 44 + React 19 + `node:sqlite` (defer Tauri 2, Android, and PostgreSQL/PowerSync sync until desktop core is complete).
2. Keep live cloud egress (`NvidiaNimAdapter`) disabled by default.
3. Pruned dead legacy Gravitas code (`renderer/world/*`, `d3.test.ts`, `d4.test.ts`, `packages/prompts`, unreachable `SANCTUARY`/`GRAV_PROTOTYPE`/`SUBJECTS`/`STUDIO` UI routes, and 4 orphaned components).
4. Fixed `@gravitas/gateways` broken imports by replacing `@gravitas/verifier`/`@gravitas/git` with `@gravitas/core`'s `K5_AUTHORITY_BRAND` + `WeakSet` provenance in `history.ts`.
5. Replaced mocked `DEFAULT_FLASHCARDS` with SQLite-backed `ts-fsrs` (`FlashcardService`).

## Current State
- `npm run typecheck` and `npm run build` pass across all workspaces (`@gravitas/core`, `@gravitas/gateways`, `@portolan/desktop`).
- `npm install` + `package-lock.json` restored (previous broken `node_modules` junction removed).
