# Career Navigator Architecture

## 1. Data Aggregation (`buildAggregatedContext`)
In `apps/desktop/src/main/ipc/careerIpc.ts`, `buildAggregatedContext()` aggregates live local state for the active profile across five storages:
- `PersonalCompassStorage` -> academic year (`mapYearToAcademicStage`), domain, interests, weekly hours.
- `SqliteEvidenceStorage` -> `listSkillEvidenceSummaries()` mapped to demonstrated skills.
- `SqliteProjectStorage` -> `listProjects()` and `listAdrs(project.id)` mapped to `ProjectPortfolioRecord[]`.
- `SqliteRadarStorage` -> saved opportunities and application statuses.
- `SqliteCareerStorage` -> goals, roadmaps, claims, resume versions, job alignments, interview sessions, and SQL attempts.

## 2. Recommendation Scoring (`recommendRoles`)
`recommendRoles(input: RoleRecommendationInput)` in `packages/domain/src/career/roleCatalogue.ts`:
- Starts with a `10`-point base accessibility floor so all 14 roles remain explorable for beginners (`beginnerEntryNote` included).
- Scores interest alignment, `engineeringDomain` match, demonstrated skill evidence levels, and project portfolio signals.
- Returns `RoleRecommendation[]` sorted by descending `score` (then `role.title`), each with `reasons: string[]` and `matchedSignals: string[]`.

## 3. UI & Placement Summary
- `CareerWorkspace.tsx` (`NAVIGATOR` tab) renders ranked roles, score breakdowns, and one-click roadmap creation.
- `buildPlacementCommandSummary()` in `packages/domain/src/career/interviewEngine.ts` synthesizes overall readiness, active roadmap progress, verified claim counts, and Radar application status.
