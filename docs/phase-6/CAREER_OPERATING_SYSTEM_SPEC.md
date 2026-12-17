# Portolan Career Operating System — Specification

## 1. Purpose
Portolan Career (`feat/phase-6-career`) connects a student's verified engineering history—**Engineering Passport** (`PersonalCompassStorage`), **DSA Lab** (`SqliteDsaStorage`), **Project Studio** (`SqliteProjectStorage`), **Learning Evidence Engine** (`SqliteEvidenceStorage`), and **Opportunity Radar** (`SqliteRadarStorage`)—into a deterministic, Mode 0-capable career preparation system.

## 2. Core Capabilities
1. **Career Navigator (`packages/domain/src/career/roleCatalogue.ts`):** 14 engineering role profiles (`ROLE_CATALOGUE`), transparent `recommendRoles` scoring, and beginner-accessible explanations.
2. **Engineering Roadmap Engine (`packages/domain/src/career/roadmapEngine.ts`):** Multi-horizon `buildCareerRoadmap` (`3_MONTHS`, `6_MONTHS`, `12_MONTHS`, `GRADUATION`) with pause/resume without penalty and Daily Compass (`CAREER_MILESTONE`) integration.
3. **Resume Vault & Provenance (`packages/domain/src/career/resumeVault.ts`):** Claim-level provenance (`VERIFIED_PROJECT`, `DEMONSTRATED_SKILL`, `STUDENT_PROVIDED`, `AI_ASSISTED`, `UNVERIFIED_CLAIM`), untrusted import preview (`parseUntrustedResumePreview`) requiring explicit confirmation, JSON Resume export (`exportToJsonResume`), and local PDF export (`BrowserWindow.printToPDF()` + `pdfjs-dist` verification via `resumePdfExporter.ts`).
4. **Job Alignment & Truthful Tailoring (`resumeVault.ts`):** `analyzeJobAlignment` + `buildTruthfulTailoringDiff` surfacing matched strengths and `GAP_NOTE` gaps without inventing claims.
5. **Interview Lab & Local SQL Practice (`interviewCurriculum.ts`, `interviewEngine.ts`, `sqlPracticeRunner.ts`):** 10 `InterviewMode` tracks, project-grounded questions (`buildProjectGroundedQuestions`), 8 systems design scenarios, 11 sandboxed read-only SQLite exercises, and deterministic rubric evaluation (`assessInterviewResponse`).

## 3. Non-Negotiable Invariants
- Zero invented resume claims or unverified auto-commits.
- `AI_ASSISTED` and `GUIDED` work never promotes independent mastery (`eligibleForMasteryPromotion: false`).
- All 21 `portolan:career:*` IPC channels are guarded by `assertSender` and scoped to the active `LocalProfileRegistry` profile.
