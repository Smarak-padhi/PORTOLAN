# Project Catalogue

## `STARTER_PROJECT_CATALOGUE` (`packages/domain/src/projects/catalogue.ts`)
The starter catalogue contains **14** curated engineering dossiers spanning **7** disciplines (`CS`, `AI_ML`, `DATA_SCIENCE`, `CYBERSECURITY`, `IOT_EMBEDDED`, `ELECTRONICS`, `WEB_MOBILE`) and **4** difficulty tiers (`BEGINNER`, `INTERMEDIATE`, `ADVANCED`, `RESEARCH`).

## Dossier Contract (`ProjectDossier`)
Every dossier includes:
- `discipline`, `difficulty`, `difficultyRationale`, `problem`, `intendedUsers`, `motivation`.
- `learningOutcomes`, `prerequisites`, `effortHoursRange`, `hardwareCostConstraints`.
- `extensions`, `evaluationCriteria`, `risks`, `relatedConcepts`.
- `dsaTransferLinks` (explicit bridge to Phase 3 DSA problems, e.g., `iot-offline-sensor-logger` <-> `rotate-array-k`).
- Three scope variations (`variations.LEARNING`, `variations.PORTFOLIO`, `variations.AMBITIOUS`) with `summary`, `scopeAdjustments`, `estimatedHours`, and `deliverable`.
