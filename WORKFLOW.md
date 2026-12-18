# WORKFLOW.md — Development & Verification Workflow

1. **Before Editing:** Read `AGENTS.md`, `MEMORY.md`, `ROADMAP.md`, and the target module's existing tests.
2. **Domain Purity:** Keep `packages/domain` free of Electron, `node:sqlite`, `node:fs`, `node:os`, and AI provider SDK imports.
3. **Verification:**
   - Run `npm run typecheck`
   - Run `npm run build`
   - Run targeted `npx vitest run <path>` during iteration, then full `npm test`, `npm run test:gravitas`, and `npm run test:kernel` before completion.
4. **Live Smoke Check:** Launch `@portolan/desktop` (`apps/desktop/dist/main/index.js`) against an isolated `PORTOLAN_DATA_ROOT` and `--user-data-dir` to verify Electron startup, IPC auth, and UI rendering.
5. **Documentation & GitHub Workflow:** Keep `MEMORY.md`, `ROADMAP.md`, `AGENTS.md`, and `docs/phase-4/` through `docs/phase-11/` synchronized with actual verified state. Land verified work on canonical `main` and create annotated `phase-<N>` tags per [docs/GITHUB_WORKFLOW_POLICY.md](docs/GITHUB_WORKFLOW_POLICY.md).
