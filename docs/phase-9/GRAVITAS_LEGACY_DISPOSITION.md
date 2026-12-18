# Gravitas Legacy Disposition (Phase 9)

**Date:** 2026-12-18  
**Branch:** `main`  

## 1. Retired Dead UI & Vanilla-TS Renderer (`993ef63`)
Confirmed unreachable or unbundled in `apps/desktop/build.mjs` (`main.tsx` / `App.tsx` is the active React 19 entry point; `companion.ts` remains active for the Companion popup):
- **Deleted UI Components:** `FloatingPanels.tsx` (`OPEN_PANEL` never emitted), `WorkspaceExplorer.tsx` (imported in `App.tsx`, never rendered), `ProjectMemoryVault.tsx`, `TaskComposer.tsx`, `WorkspaceExpandedFolio.tsx`, `WorkspaceRepositoryCard.tsx`, `StudioScene.tsx`, `OllamaStreamChat.tsx`.
- **Deleted Unbundled Entry & Obsolete Test:** `apps/desktop/src/renderer/renderer.ts`, `apps/desktop/src/vault-ui.test.ts`.
- **Extracted Shared Helpers:** `apps/desktop/src/renderer/components/studio/panelTypes.ts` and `apps/desktop/src/renderer/utils/safeText.tsx`.
- **Updated Legacy Test Suites:** Repointed `phase-a-notes.test.ts` to production `renderMarkdownWithMath` (`utils/markdown.ts`), inlined the retired `isSemesterCourse` predicate in `phase-b-workspace-subjects.test.ts`, and removed retired `renderer.ts` DOM-controller blocks from `desktop-v1e-nvidia-router.test.ts`, `phase-c-visual-system.test.ts`, and `phase-d-companion-settings.test.ts` while preserving all backend, store, and `companion.ts` assertions.

## 2. Retained `gravitas:*` IPC & Legacy Test Lanes
- **Active Portolan Callers:** Many `gravitas:*` channels in `apps/desktop/src/main/index.ts` and `apps/desktop/src/preload/index.ts` remain active in `App.tsx`, `companion.ts`, and `SpecialistEngine.ts` (including course/document/note/flashcard/tutor/search/vault-idea/voice/deep-discovery workflows) and were preserved intact.
- **Test Compatibility:** `continuity-*`, `workspace-*`, `task-*`, and `vault-*-document`/`revision` channels remain covered by `npm run test:gravitas` (`8/8` files, `430/430` tests passing).
- **Kernel Gating:** `DesktopSupervisor` and `KernelHost` remain gated behind `PORTOLAN_ENABLE_KERNEL=1` so normal academic launches start zero legacy kernel processes, while `npm run test:kernel` (`51/51`) continues verifying `WorkSessionKernel`.
