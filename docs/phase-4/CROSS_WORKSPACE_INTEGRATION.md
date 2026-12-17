# Cross-Workspace Integration

## Connected Portolan Surfaces
- **DSA Lab (`DsaWorkspace` <-> `ProjectStudioWorkspace`):**
  - `projectIpc.ts` reads `getDsaStorage().listAttempts()` to populate `solvedDsaProblemIds` in `personalizeProjectDiscovery()`.
  - Discovery cards and `PLAN` prerequisites render `Practice in DSA Lab` buttons wired to `onNavigateToDsa` (`App.tsx`).
- **Daily Compass (`packages/domain/src/companion/dailyCompass.ts`):**
  - Extended `DailyCompassInput` with `projectPrerequisites` (`PROJECT_PREREQUISITE`, score `82`) and `stalledProjects` (`PROJECT_RESCUE`, score `83`), both targeting `targetSurface: 'PROJECTS'`.
  - Wired in `studyDataIpc.ts` from `getProjectStorage()`.
- **Unified Search (`apps/desktop/src/search/unifiedSearchService.ts`):**
  - Added `'project'` to `UnifiedResultType` and `'PROJECTS'` to `SearchCategoryFilter`.
  - Queries `projects` and `project_adrs` tables in the active profile SQLite database and renders `PROJECTS` filter results in `UnifiedSearchModal.tsx`.
- **Evidence Engine (`SqliteEvidenceStorage`):**
  - Verified milestone completions and defense assessments write skill evidence rows into the active profile's evidence ledger.
- **Navigation (`InstrumentSpine.tsx`):**
  - Added `#spine-nav-projects` (`PROJECTS` surface) with lazy-loaded `ProjectStudioWorkspace`.
