# Onboarding & Interactive Tours

## First-Run Onboarding (`PortolanOnboardingModal.tsx`)

- **Conversational & Optional:** Students can configure Preferred Name, University, Engineering Discipline, Semester, Target Career Goal, Theme, and optional local workspace/folder import (`importedFolderPath`) in a calm 4-step guided flow with Meridian (`hero` state).
- **Always Skippable:** A visible `Skip` / `Skip for now` control completes onboarding immediately and drops into `DailyCompassView` without trapping the user.
- **Zero Fake Data:** Empty states after skipping show honest empty-state prompts rather than synthetic placeholder grades or sample tasks.

## Interactive Spotlight Tour (`SpotlightTourOverlay.tsx`)

- **Launchable Anytime:** Triggered from the top header `Tour` button (`#portolan-tour-trigger`) or post-onboarding prompt.
- **Live DOM Anchoring:** Highlights real shell targets (`Daily Compass`, `Courses`, `Practice`, `Projects`, `Career & Radar`, `Meridian Dock`, `Search Ctrl+K`) with `getBoundingClientRect()` spotlight framing, keyboard (`Escape` / `Enter` / arrows) and click controls (`Back`, `Next`, `Finish`).
- **Visually Verified:** Captured and verified in `docs/phase-12/screenshots/01-onboarding-celestial-1366x768.png` and `02-spotlight-tour-1366x768.png`.
