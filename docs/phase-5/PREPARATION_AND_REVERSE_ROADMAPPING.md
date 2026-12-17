# Preparation & Reverse Roadmapping

## 5-Band Readiness Assessment (`assessOpportunityReadiness`)
Evaluates `ReadinessAssessment` across 5 honest bands (`READY_TO_APPLY`, `CLOSE_GAP`, `NEEDS_PREPARATION`, `STRETCH_GOAL`, `ELIGIBILITY_BLOCKED`) based on `matchScore`, `eligibilityStatus`, `missingSkills`, `solvedDsaCount`, and `projects`.

## Preparation Sprints & Reverse Roadmaps (`packages/domain/src/radar/readiness.ts`)
- **`generatePreparationSprint(opportunity, readiness, weeklyAvailableHours)`:** Produces a bounded `PreparationSprintPlan` with concrete `PrepSprintTask[]` mapped to `targetSurface` (`'DSA'`, `'COURSES'`, `'PROJECTS'`, `'RADAR'`) and `estimatedHours`.
- **`buildReverseRoadmap({ opportunity, targetTitle, targetKind, targetDateIso, requiredSkills, profile })`:** Works backward from `targetDateIso` (or default 8-week horizon) to generate ordered `ReverseRoadmapMilestone[]` referencing existing `DSA`, `COURSES`, and `PROJECTS` workspaces.
- **User Customization & Persistence:** Learners can adjust `userAdjustedHours` per milestone; `radarSaveRoadmap` recalculates `totalEstimatedHours` and persists in `SqliteRadarStorage` (`radar_roadmaps`).
- **Daily Compass Wiring:** `studyDataIpc.ts` feeds active `SAVED`/`CONSIDERING`/`PREPARING` opportunities (`RADAR_DEADLINE`, `RADAR_PREP`) into `buildDailyCompass()`.
