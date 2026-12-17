# Security & Privacy Review — Phase 6

## 1. IPC & Renderer Isolation
- All `21` `portolan:career:*` channels in `apps/desktop/src/main/ipc/careerIpc.ts` enforce `assertSender(event)` (`ipcAuth.ts`).
- `apps/desktop/src/career/resumePdfExporter.ts` renders resume HTML inside an offscreen `BrowserWindow` with `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, and `webSecurity: true`, and sanitizes filenames via `sanitizeResumePdfFileName` + `isPathContained`.

## 2. SQL Practice Sandbox (`apps/desktop/src/career/sqlPracticeRunner.ts`)
- Executes queries in an ephemeral `node:sqlite` `:memory:` database—never against profile databases.
- Enforces `validateStudentSql`: `SELECT`/`WITH`-only allowlist, blocks `ATTACH`, `DETACH`, `PRAGMA`, `pragma_*`, `LOAD_EXTENSION`, `VACUUM`, `REINDEX`, and DML/DDL keywords, and rejects multi-statement inputs.
- Caps output at `200` rows (`SQL_RUNNER_MAX_ROWS`) and `64 KB` (`SQL_RUNNER_MAX_OUTPUT_BYTES`).

## 3. Profile Isolation & Zero Silent Egress
- All 7 Career tables (`career_goals`, `career_roadmaps`, `resume_claims`, `resume_versions`, `job_alignments`, `interview_sessions`, `sql_attempts`) live inside the active profile's SQLite database (`LocalProfileRegistry`).
- Career Navigator, Roadmap Engine, Resume Vault, Job Alignment, PDF Export, Interview Assessment, and SQL Practice all operate 100% offline in Mode 0 with zero network calls.
