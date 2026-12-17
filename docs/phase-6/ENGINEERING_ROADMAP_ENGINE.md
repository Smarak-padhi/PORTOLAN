# Engineering Roadmap Engine

## 1. Deterministic Multi-Horizon Planning (`buildCareerRoadmap`)
Implemented in `packages/domain/src/career/roadmapEngine.ts`:
- **Inputs:** `CareerGoal` (`targetRoleId`, `goalKind`, `targetTimeline`, `weeklyHours`), target `RoleProfile`, and aggregated `CareerProfile`.
- **Horizons:** `3_MONTHS`, `6_MONTHS`, `12_MONTHS`, `GRADUATION`.
- **Milestone Generation:** Compares `role.requiredSkills` against the student's `CareerEvidence` and `weakAreas` to produce ordered `CareerMilestone[]` items (e.g., remediating weak DSA topics, building missing skills to `INDEPENDENTLY_DEMONSTRATED`, completing portfolio projects, and running mock interviews).

## 2. Persistence & Penalty-Free Pause/Resume
- `SqliteCareerStorage` persists goals (`career_goals`) and roadmaps (`career_roadmaps`) per profile.
- `portolan:career:pause-resume-roadmap` calls `pauseCareerRoadmap` / `resumeCareerRoadmap` so students can pause preparation during exams or internships without streak penalties or evidence loss.
- `portolan:career:update-milestone-status` updates individual milestone statuses (`PENDING`, `IN_PROGRESS`, `COMPLETED`, `SKIPPED`).

## 3. Daily Compass Integration
`apps/desktop/src/main/academicServices.ts` feeds active roadmap milestones into `buildDailyCompass()` (`packages/domain/src/companion/dailyCompass.ts`), emitting `CAREER_MILESTONE` items (`compass_career_milestone_<id>`) directly into `DailyCompassView`.
