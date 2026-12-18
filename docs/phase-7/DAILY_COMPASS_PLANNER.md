# Daily Compass Planner

## 1. Deterministic Planning Engine (`packages/domain/src/companion/dailyCompass.ts`)
`buildDailyCompass(input)` aggregates signals across all Portolan workspaces into prioritized `DailyCompassRecommendation` items:
- Flashcards due & study sessions
- DSA spaced-repetition (`ts-fsrs`) & recurring mistake remediation
- Project Studio prerequisites & stalled project rescue (`PROJECT_PREREQUISITE`, `PROJECT_RESCUE`)
- Opportunity Radar deadlines & prep (`RADAR_DEADLINE`, `RADAR_PREP`)
- Career Roadmap milestones (`CAREER_MILESTONE`)

## 2. Time Budget & Dispositions
- **Available Minutes Budget:** `availableMinutesToday` filters/ranks recommendations and surfaces `DailyCompassTimeConflict` warnings when commitments exceed budget.
- **Dispositions (`CompassDisposition`):** `ACCEPTED`, `COMPLETED`, `SNOOZED`, `DISMISSED`, and `Reopen` (clearing/resetting disposition), persisted in `compass_dispositions`.
- **Keystroke Spam Fix (`68e3346`):** `DailyCompassView.tsx` decouples typing into the `Budget (min)` input from IPC calls until the user clicks `Apply`.
- **Measured Latency:** `32.9 ms` cold / `8.4 ms` warm (`benchmark-phase7.mjs`).
