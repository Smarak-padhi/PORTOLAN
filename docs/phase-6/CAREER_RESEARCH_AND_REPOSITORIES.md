# Career Research & Repositories

## 1. Domain & Standards Alignment
- **JSON Resume Schema (`exportToJsonResume`):** Resume export in `packages/domain/src/career/resumeVault.ts` outputs structured JSON Resume sections (`basics`, `work`, `projects`, `skills`, `education`) derived solely from verified `ResumeClaim` records.
- **Deterministic Offline Scoring:** Role recommendation (`recommendRoles`), job alignment (`analyzeJobAlignment`), and interview rubric assessment (`assessInterviewResponse`) operate 100% deterministically in `@portolan/domain` with zero network or AI SDK dependencies.
- **Bounded Curriculum Disclosures:** `INTERVIEW_CURRICULUM_METADATA` in `packages/domain/src/career/interviewCurriculum.ts` explicitly documents that `INTERVIEW_QUESTION_BANK` (`20` prompts across `10` modes) is a foundational starter bank rather than a proprietary company-question leak database.

## 2. Internal Repository Reuse (Zero External Bloat)
- **Evidence Engine (`SqliteEvidenceStorage`):** Reused for `DEMONSTRATED_SKILL` promotion and honest recording of interview/SQL outcomes.
- **Project Studio (`SqliteProjectStorage`):** Reused for `VERIFIED_PROJECT` / `AI_ASSISTED` provenance checks and `buildProjectGroundedQuestions(projects, adrs)`.
- **Opportunity Radar (`SqliteRadarStorage`):** Reused as the source of saved `INTERNSHIP` / `JOB` / `HACKATHON` opportunities for `analyzeJobAlignment` and `buildPlacementCommandSummary`.
- **SQLite (`node:sqlite`) & Electron (`BrowserWindow.printToPDF()` + `pdfjs-dist`):** Reused for in-memory read-only SQL practice (`sqlPracticeRunner.ts`) and local PDF generation + text verification (`resumePdfExporter.ts`).
