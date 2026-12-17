# Project Discovery Architecture

## Deterministic Personalization (`packages/domain/src/projects/discovery.ts`)
`personalizeProjectDiscovery(context: DiscoveryContext)` ranks `STARTER_PROJECT_CATALOGUE` without external APIs or LLMs:
- **Inputs (wired in `projectIpc.ts`):**
  - `PersonalCompassStorage.getProfile()` -> `engineeringDomain`, `learningInterests`, `weeklyAvailableHours`.
  - `SqliteEvidenceStorage.listSkillEvidenceSummaries()` -> `demonstratedSkills` (`STRONG_LEVELS`: `INDEPENDENTLY_DEMONSTRATED`, `EXPLAINED`, `RETAINED`, `APPLIED_UNFAMILIAR`).
  - `SqliteDsaStorage.listAttempts()` -> `solvedDsaProblemIds` (passed attempts only).
  - `SqliteProjectStorage.listProjects()` -> `existingProjectIds` (deprioritizes already-started dossiers).
- **Scoring & Calibration:**
  - `estimateLearnerReadiness()` maps `strongSkills + floor(dsaCount / 2)` to `BEGINNER` / `INTERMEDIATE` / `ADVANCED` / `RESEARCH`.
  - `calibrateProjectDifficulty()` selects `recommendedVariation` (`LEARNING`, `PORTFOLIO`, or `AMBITIOUS`) based on readiness gap and `weeklyAvailableHours`.
  - **DSA Bridge:** Checks `dossier.dsaTransferLinks` against `solvedDsaProblemIds`; sets `dsaBridgeReady = true` and boosts score when a solved DSA problem transfers directly to the project.
  - **Budget Filtering:** When `budgetConstraint === 'ZERO'`, filters to dossiers whose `hardwareCostConstraints` indicate zero cost / `$0`.
