# Educational Content Gap Analysis & Curriculum Expansion

## 1. Content Expansion Completed (`8b5be49`)
- **DSA Lab (`packages/domain/src/dsa/problemsExpansion.ts`):** Expanded from `37` to **48 verified problems** across `19` topics (adding beginner fundamentals, conditionals/loops, functions, linked-list prerequisites, queues, trees, union-find, bit manipulation, DP, and backtracking), plus portable `DsaCurriculumPack` + `validateDsaCurriculumPack`. All **48 / 48** reference solutions pass in `SandboxedPythonRunner` with zero false-positive optimization flags.
- **Project Studio (`packages/domain/src/projects/catalogue.ts`):** Expanded from `14` to **18 dossiers** (adding OS Process Scheduler Simulator, B-Tree/KV Storage Engine, Edge IoT Telemetry Gateway, and Local Static Secret & Dependency Auditor).
- **Career & Interview Lab (`packages/domain/src/career/interviewCurriculum.ts`):**
  - `SQL_EXERCISES`: `11` -> **15** (all 15 pass in isolated `:memory:` `sqlPracticeRunner.ts`).
  - `INTERVIEW_QUESTION_BANK`: `20` -> **26** (expanded OS, CN, DBMS, Security, Embedded).
  - `SYSTEMS_DESIGN_SCENARIOS`: `8` -> **10**.
  - `APTITUDE_QUESTION_BANK`: `5` -> **10**.

## 2. Remaining Content Gaps
- Starter corpus remains Python-only for executable DSA; Java/C++/JS runtime adapters remain future work.
- Live university-specific syllabus packs and OER feeds are left to user/community import rather than bundled bulk PDFs.
