# Product Research Decision Gate & Proposed V1 Scope

**Note on `docs/product-research/`:** Checked `docs/product-research/` at Phase 10; the directory is empty/not yet populated by an external research run. Each proposed capability below is therefore evaluated against Portolan's **verified Phase 10 codebase**.

## 1. Candidate Capability Evaluation

| Candidate | Relation to Existing Portolan | Effort / AI Need | Verdict |
|---|---|---|---|
| **Practical Examination Simulator** | Extends `DsaWorkspace` + `InterviewLab` | Medium / Optional AI | **DEFER TO PHASE 11/12** |
| **PYQ Intelligence** | Extends `AcademicIntelligencePanel` + `DocumentIngestionService` | Medium / Optional AI | **DEFER TO PHASE 11** |
| **Mistake Intelligence** | Extends `SqliteDsaStorage.recurringMistakes` + `LearningEvidenceEngine` | Low / Mode 0 | **IN V1 (Core already exists)** |
| **Adaptive Semester Planner** | Extends `DailyCompass` + `AcademicIntelligencePanel` | Medium / Mode 0 | **DEFER TO PHASE 12** |
| **Rescue Mode** | Extends `diagnoseStalledProjects` (`@portolan/domain/projects`) | Low / Mode 0 | **IN V1 (Core already exists)** |
| **Engineering Notebook** | Covered by `AdaStudyFolio` + `IdeasVaultStore` | Existing | **IN V1** |
| **Concept Playground** | Covered by `AlgorithmVisualizer` + `PrimmParsonsPanel` + `DsaWorkspace` | Existing | **IN V1** |
| **Engineering Portfolio Timeline** | Extends `ProjectPortfolioRecord` + `ResumeVault` | Low / Mode 0 | **DEFER TO PHASE 12** |
| **University Resource Packs** | Extends `AcademicIntelligencePanel` + `DsaCurriculumPack` | Low / Mode 0 | **IN V1 (JSON import/export)** |
| **AI-powered Viva** | Extends `InterviewLab` + `ProjectStudio` defense | Medium / Mode 3 AI | **DEFER TO PHASE 11** |
| **Browser Navigator** | Deferred per `docs/phase-8/BROWSER_NAVIGATOR_DECISION.md` | High / Playwright | **DEFER TO PHASE 11** |
| **Application Diagnosis** | Extends `CareerWorkspace` + `buildTruthfulTailoringDiff` | Low / Mode 0 | **IN V1 (Core already exists)** |
| **Team Coordination** | Multi-user sync/collab | High / Cloud | **NON-GOAL (POST-V1)** |

## 2. Proposed Final V1 Scope & Explicit Non-Goals
- **V1 Scope:** Offline-first single-student Engineering OS covering Academic Workspace + Syllabus/Resource Navigator + PDF/OCR + Study Folio, DSA Lab (48 problems + Trusted Local Python), Project Studio (18 dossiers + ADRs + Repo Intelligence), Opportunity Radar, Career OS (Resume Vault + PDF + SQL Practice + Interview Lab), Universal Companion + Personal Memory + Daily Compass, plus Phase 11 AI upgrades and Phase 12 visual polish/NSIS signing.
- **Explicit V1 Non-Goals:** Real-time multi-user collaboration/cloud sync, untrusted browser WASM Python without offline bundle, Tauri rewrite, and automated browser scraping bypassing auth/CAPTCHAs.
