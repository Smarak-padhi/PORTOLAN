# SQL Practice Security

## 1. Threat Model
Students execute arbitrary SQL queries in the Interview Lab (`portolan:career:run-sql-exercise`). Even against an in-memory database, unconstrained SQLite statements (`ATTACH`, `PRAGMA`, `VACUUM`, `load_extension`, multi-statement injection, or unbounded Cartesian joins) can leak host metadata, mutate state, or exhaust memory.

## 2. Multi-Layer Defense (`apps/desktop/src/career/sqlPracticeRunner.ts`)
1. **Isolated Ephemeral In-Memory DB:** Each call to `runSqlPracticeExercise` opens a fresh `new DatabaseSync(':memory:')`, executes `exercise.schemaSql` and `exercise.seedSql`, and closes the handle in `finally`—never touching profile SQLite files.
2. **Strict Read-Only Allowlist (`validateStudentSql`):**
   - Strips comments and rejects empty queries or multiple statements (trailing semicolon allowed; embedded `;` rejected).
   - Requires the statement to begin with `SELECT` or `WITH` (CTEs).
   - Blocks `FORBIDDEN_KEYWORDS` including `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `CREATE`, `REPLACE`, `TRUNCATE`, `ATTACH`, `DETACH`, `PRAGMA`, `VACUUM`, `REINDEX`, `LOAD_EXTENSION`, and `pragma_*` table-valued functions (hardened in `f58a226`).
3. **Bounded Output (`SQL_RUNNER_MAX_ROWS`, `SQL_RUNNER_MAX_OUTPUT_BYTES`):**
   - Caps returned rows at `200` (`SQL_RUNNER_MAX_ROWS`) and serialized JSON payload at `64 KB` (`SQL_RUNNER_MAX_OUTPUT_BYTES`), truncating cleanly with an explicit safety error if exceeded.
