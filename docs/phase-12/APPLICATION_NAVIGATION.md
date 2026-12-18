# Application Navigation

## 6-Workspace Shell (`apps/desktop/src/renderer/App.tsx`)

Phase 12 consolidates Portolan's top-level navigation into **6 calm primary workspaces** plus **Settings** anchored at the bottom of the left spine:

| Nav ID | Label | Target Surface |
|---|---|---|
| `#spine-nav-compass` | `Compass` | `DailyCompassView` + Meridian right dock |
| `#spine-nav-courses` | `Courses` | `AcademicIntelligencePanel` (Courses, Syllabus, Resource Navigator, Study Folio, PDF, Flashcards) |
| `#spine-nav-dsa` | `Practice` | `DsaWorkspace` (CodeMirror 6 Practice Lab, Complexity Mentor, PRIMM/Parsons, Algorithm Visualizer) |
| `#spine-nav-projects` | `Projects` | `ProjectStudioWorkspace` (Catalogue, 10-step Design Mentor + ADRs, Repo Scan, Defense) |
| `#spine-nav-career` | `Career & Radar` | Unified Career OS (`CareerWorkspace` + `RadarWorkspace` sub-navigation tabs) |
| `#spine-nav-companion` | `Companion` | `UniversalCompanionView` (Meridian dialogue, Learning Evidence, Knowledge Map, Personal Memory) |
| `#portolan-compass-trigger` | `Settings` / Profile | `PersonalCompassModal` (Passport, AI Providers, Appearance, Shortcuts) |

## Global Header & Controls

- **Left:** Sail-and-Compass `P` + `PORTOLAN` wordmark + context-aware breadcrumb (`PORTOLAN / <Workspace>`).
- **Center:** Unified Search trigger (`Search PORTOLAN (Ctrl+K)`) opening `UnifiedSearchModal`.
- **Right:** Tour trigger (`#portolan-tour-trigger`), Focus Mode toggle (`Ctrl+Shift+F`), Notifications/Sync badge, and active Student Profile pill.

## Focus Mode (`Ctrl+Shift+F`)

Collapses the left navigation spine and companion dock cleanly so reading PDFs, taking Study Folio notes, or solving Practice Lab problems gets maximum viewport width on `1366×768` and `1280×720` screens.
