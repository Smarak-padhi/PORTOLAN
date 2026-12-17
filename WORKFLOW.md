# WORKFLOW.md — Development & Verification Workflow

1. **Before Editing:** Read `AGENTS.md`, `MEMORY.md`, and the target module's existing tests.
2. **Implementation:** Make minimal, cohesive edits; preserve existing comments/docstrings and security invariants.
3. **Verification:**
   - Run `npm run typecheck`
   - Run `npm run build`
   - Run targeted `npx vitest run <path>` during iteration, then full `npm test` before completion.
4. **Real-World Smoke Check:** Launch `@portolan/desktop` (`apps/desktop`) against an isolated `--user-data-dir` to verify Electron startup, IPC bridge, and UI rendering.
5. **Documentation:** Keep `MEMORY.md` and `ROADMAP.md` synchronized with actual code state.
