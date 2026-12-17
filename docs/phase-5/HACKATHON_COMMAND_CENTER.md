# Hackathon Command Center

## Purpose
Provides a focused execution workspace inside `RadarWorkspace` (`HACKATHON` tab) for `HACKATHON` opportunities without adding gamification or external cloud dependencies.

## Capabilities (`packages/domain/src/radar/readiness.ts` & `radarStorage.ts`)
- **Workspace Initialization (`createDefaultHackathonWorkspace`):** Creates a structured `HackathonWorkspaceState` keyed by `opportunityId` with `teamNotes`, `ideaTitle`, `problemStatement`, `architectureNotes`, `linkedProjectId` (linking to Phase 4 `ProjectStudioWorkspace`), `submissionChecklist` (`ChecklistItem[]`), and `demoScript`.
- **Persistence:** Saved per profile in `radar_hackathon_workspaces` via `portolan:radar:save-hackathon-workspace`.
- **Brief Export (`buildHackathonBriefMarkdown`):** Generates a clean, offline Markdown brief summarizing event provenance, linked Project Studio title, problem statement, architecture notes, checklist progress, and demo script.
