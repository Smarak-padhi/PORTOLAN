# Repository Research Registry

## Inspected Portolan Modules & Contracts
| Area | File Path | Key Exports / Responsibilities |
| :--- | :--- | :--- |
| Domain Types | `packages/domain/src/projects/types.ts` | `ProjectDossier`, `DesignMentorSession`, `ArchitectureDecisionRecord`, `StudioProjectRecord`, `RepoIndexSummary`, `DefenseAssessment` |
| Catalogue | `packages/domain/src/projects/catalogue.ts` | `STARTER_PROJECT_CATALOGUE` (14 dossiers across 7 disciplines) |
| Discovery | `packages/domain/src/projects/discovery.ts` | `personalizeProjectDiscovery`, `calibrateProjectDifficulty` |
| Design Mentor | `packages/domain/src/projects/designMentor.ts` | `DESIGN_MENTOR_STEPS`, `generateProblemAwareApproaches`, `createDesignMentorSession`, `advanceDesignMentorSession`, `buildAdrFromMentorSession`, `reviseAdr` |
| Execution & Rescue | `packages/domain/src/projects/execution.ts` | `createProjectPlanFromDossier`, `completeMilestone`, `diagnoseStalledProjects`, `recordProjectRetrospective` |
| Walkthroughs & Tours | `packages/domain/src/projects/walkthrough.ts` | `buildCodebaseWalkthrough`, `buildCodeTour`, `buildMermaidArchitectureDiagram`, `buildImplementationBrief` |
| Defense & Portfolio | `packages/domain/src/projects/defense.ts` | `generateDefenseQuestions`, `assessDefenseResponse`, `buildPortfolioRecord` |
| Desktop Storage | `apps/desktop/src/projects/projectStorage.ts` | `SqliteProjectStorage`, `PROJECT_STUDIO_SCHEMA_DDL` |
| Repo Scanner | `apps/desktop/src/projects/repoIntelligence.ts` | `scanRepositoryReadOnly`, `checkRepoIndexStaleness`, `isSensitiveFileName` |
| IPC & Preload | `apps/desktop/src/main/ipc/projectIpc.ts`, `apps/desktop/src/preload/index.ts` | `registerProjectIpcHandlers` (`portolan:projects:*` channels) |
| Renderer UI | `apps/desktop/src/renderer/components/projects/ProjectStudioWorkspace.tsx` | 5-tab Project Studio UI |
