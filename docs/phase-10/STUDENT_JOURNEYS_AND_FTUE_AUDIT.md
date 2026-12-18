# Student Journeys (A–G) & First-Time User Experience (FTUE) Audit

## 1. End-to-End Student Journey Verification (Live Portable `Portolan.exe` CDP)
All 7 representative journeys were exercised against the packaged portable build (`Portolan-Portable-x64.zip`) with stripped `PATH` and isolated `PORTOLAN_DATA_ROOT`:

| Journey | Scenario Verified | Result |
|---|---|---|
| **A — First-Year Student** | Onboarding skip -> Engineering Passport (`#portolan-compass-trigger`, Preferred Name `Aarav`, `NIT`, `CSE`, `Semester 1`) -> `Courses` workspace -> persistence verified on restart | **PASS** |
| **B — Second-Year DSA** | Navigated to `#spine-nav-dsa` -> verified DSA workspace & problem bank rendered (`Two Sum`) -> `0` errors | **PASS** |
| **C — Project Studio** | Navigated to `#spine-nav-projects` -> verified Project Studio & ADR workspace rendered -> `0` errors | **PASS** |
| **D — Hackathon Radar** | Navigated to `#spine-nav-radar` -> verified Radar workspace rendered -> `0` errors | **PASS** |
| **E — Placement / Career** | Navigated to `#spine-nav-career` -> verified Career OS workspace rendered -> `0` errors | **PASS** |
| **F — Universal Companion** | Navigated to `#spine-nav-companion` -> saved `LEARNING_PREFERENCE` memory -> corrected via `companionCorrectMemory` -> verified persistence after restart | **PASS** |
| **G — Offline Search & Compass** | Executed offline `searchUnified({ query: 'dynamic programming' })` (`11 ms`) -> navigated to `#spine-nav-compass` -> `0` console/page errors | **PASS** |

## 2. First-Time User Experience (FTUE) Audit
1. **Navigation Density (`InstrumentSpine`):** 12 top-level surfaces in a 52px icon rail can overwhelm a first-year student. **Fix applied in Phase 10 (`bd8dd29`):** added `overflowY: 'auto'` so bottom controls no longer clip on 640px-tall laptop screens, and added missing `type="button"` / `aria-current="page"`.
2. **Global Resume Banner (`App.tsx:965`):** `((resumeContext && !isResumeBannerDismissed) || true)` forces the top banner to stay visible even after dismissal. **Recommendation (Phase 12):** remove `|| true` so dismissing the banner actually hides it.
3. **Flashcard Empty State (`AdaStudyFolio.tsx`):** Shows static sample flashcards when the DB has 0 cards, and `createFlashcard` / `listDueFlashcards` IPCs have no UI button yet. **Recommendation (Phase 12):** add explicit "Demo cards (no saved flashcards yet)" badge + "New Flashcard" CTA.
4. **Terminology:** Terms like "Study Folio", "Cartographic Map", and "Universal Companion" are evocative but need brief 1-line subtitles during Phase 12's guided onboarding tour.
