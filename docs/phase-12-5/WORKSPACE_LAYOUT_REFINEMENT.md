# Workspace Layout Refinement

## Resizable Productivity Split Panes (`ResizableSplitPane.tsx`)

- **Capabilities:** Horizontal & vertical splits, min/max pixel/ratio clamping, keyboard arrow resizing with visible `:focus-visible` ring, double-click separator reset, collapse/maximize toggles, and per-profile persistence (`portolan_split_<profileId>_<key>`).
- **Workspaces Wired:**
  - `DsaWorkspace.tsx` (Problem statement ↔ CodeMirror 6 editor ↔ Test/Complexity output; eliminated fixed `280px` editor height cap)
  - `AcademicIntelligencePanel.tsx` & `CourseHub.tsx` (Course/Resource sidebar ↔ PDF/Notes workspace)
  - `ProjectStudioWorkspace.tsx` (Milestones/Repo scan ↔ Design Mentor/ADR panel)
  - `CareerWorkspace.tsx` (Role/Resume/Interview panels)
- **Viewport Safety & Reset:** Clamps safely on `1280×720` displays without horizontal overflow, preserves unsaved editor drafts and scroll positions during resize, and exposes `Restore default layout` in Settings & `Ctrl+K`.

## Navigation & Unslop Consolidation

- Consolidated double tab bars in `App.tsx`, removed redundant cross-nav header buttons in `CareerWorkspace.tsx`, retired `"Ada Study Folio"` strings, and removed empty `0` KPI cards.
