# PORTOLAN — UX IMPLEMENTATION 022

**Mission:** `PORTOLAN-EXPERIENCE-022`  
**Date:** 2026-11-27  
**Branch:** `evolution/016-foundation`

---

## 1. Implemented Changes (Zero Schema / IPC / Backend Breaking Changes)

| File | Summary of UX & Design-System Changes |
| :--- | :--- |
| `apps/desktop/src/renderer/components/studio/telemetryCodexTokens.ts` | Added `textOnAccent` (`#0D0F11` Slate, `#FFFFFF` Vellum), `accentSuccess`, `accentDanger`, and `spineExpandedWidth: 184`. |
| `apps/desktop/src/renderer/components/studio/InstrumentSpine.tsx` | Added collapsible navigation rail toggle (`#spine-toggle-expand`: `44px` ↔ `184px` with text labels), `aria-current="page"` on all 6 destinations, accessible `<button>` emblem, and `Alt+1`–`Alt+6` shortcut hints. |
| `apps/desktop/src/renderer/App.tsx` | Made global header bar theme-aware (`currentTokens`), fixed empty `Continue:` label, unified `Search (Ctrl+K)` shortcut label, docked `#portolan-compass-trigger` (`ShowcaseAI`) into the header bar (eliminating bottom-right overlap in `SESSIONS`), and added `Alt+1`–`Alt+6` global keyboard navigation. |
| `apps/desktop/src/renderer/components/courses/CourseHub.tsx` | Fixed `1 PDF · 2 files` pluralization and converted the 8 discovered-coursework `+ Add Subject Workspace` buttons from loud primary brass to restrained secondary outline controls. |
| `apps/desktop/src/renderer/components/tutor/LearningSessionWorkspace.tsx` | Fixed `+ + Write Personal Note` typo and added safe inline React rendering for `**bold**` and `` `code` `` in Socratic messages. |
| `apps/desktop/src/renderer/components/library/LibraryView.tsx` | Standardized heading to Title Case (`Personal Library`) and replaced technical jargon (`Filesystem sovereignty`) with plain student language. |
| `apps/desktop/src/renderer/components/cartography/PortolanCartographicWorkspace.tsx` | Mapped raw provenance enums (`COURSE_DOC` → `Course Document`, `LOCAL_FILE` → `Local File`, `SQLITE_RECORD` → `Saved Record`, `GIT_REPO` → `Code Repository`, `EXTRACTED_CHUNK` → `Indexed Excerpt`) and replaced hardcoded `#0E1114` with `tokens.codeBg`. |
| `apps/desktop/src/renderer/components/studio/AdaStudyFolio.tsx` | Replaced `Saved to WAL` / `Save WAL` database terminology with `Saved locally` / `Save Note`. |
| `apps/desktop/src/renderer/components/compass/PersonalCompassModal.tsx` | Added `aria-label` to goal/certainty `<select>` elements and unified `Save Compass` button tokens (`tokens.accentBrass` + `tokens.textOnAccent`). |
