# Feature Consolidation & Unused-Code Audit

## 1. Consolidated / Removed in Phase 8 (`4763120`)
- **Consolidated:** Extracted `renderMarkdownWithMath` from `FloatingPanels.tsx` into `apps/desktop/src/renderer/utils/markdown.ts`, decoupling `AdaStudyFolio.tsx` and `WorkspaceExpandedFolio.tsx` from `FloatingPanels.tsx`.
- **Removed (verified 0 production references):** `GravPrototypeInspector.tsx`, `SanctuaryIndex.tsx`, `StudioControls.tsx`, and **`51` unused mascot PNGs** under `apps/desktop/src/renderer/assets/{ada,cipher,grav,pixel,scout}/` (`0.95 MB`, preserving `signature-blue-bg.png`).
- **Build Cleanup:** Updated `apps/desktop/build.mjs` to wipe `apps/desktop/dist/` before bundling and stop emitting `d3FixtureHost.mjs`, `d4FixtureHost.mjs`, and unused mascot asset folders (reducing `apps/desktop/dist` from `15.72 MB` to **`13.77 MB`**).

## 2. Retained / Deferred to Phase 9
- **KEEP:** `TaskComposer.tsx`, `WorkspaceRepositoryCard.tsx`, `ProjectMemoryVault.tsx` (still referenced by `vault-ui.test.ts` and `continuity.ts`), `zod`, `@gravitas/core`, `@gravitas/gateways`.
- **DEFER TO PHASE 9:** Full retirement of legacy `FloatingPanels.tsx` (2,875 lines), `136` legacy `gravitas:*` handlers in `main/index.ts`, and `MascotFamily.tsx` image path cleanup.
