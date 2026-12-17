# Portolan Phase 3 — DSA Performance & Test Timing Investigation

## 1. `npm test` Duration Investigation (`117.07s` -> `380.77s`)
Root cause measured via Vitest file timings:
- **8 legacy Gravitas git-spawning suites** account for >95% of wall-clock time (`task-staging.test.ts`, `task-execution.test.ts`, `task-export.test.ts`, `continuity.test.ts`, `vault-ipc.test.ts`, `task-context.test.ts`, `repository-binding.test.ts`, `task-verification.test.ts`), each spawning real `git` subprocesses in temp repos (~82s–265s per suite).
- All Portolan domain, companion, tutor, search, and Phase 3 DSA suites run fast:
  - `dsaStorageAndExternal.test.ts`: **44 ms** (22 ms test time)
  - `dsaCurriculumAndSandbox.test.ts`: **8.06 s** (executes all 37 reference solutions + adversarial escapes + infinite loop timeout in real Python subprocesses).
- **Decision:** Preserved all legacy tests intact without weakening or removing coverage.

## 2. Live Electron DSA Resource Measurements (`verify-phase3-e2e.mjs`)
Measured on Windows 11 with isolated temp `PORTOLAN_USER_DATA_DIR` and `PORTOLAN_DATA_ROOT`:
- **Cold Interactive Startup:** **1573 ms** (first run: 1320 ms)
- **Compiled Distribution Size (`apps/desktop/dist`):** **15.13 MB**
- **Process-Tree Working Set:**
  - Before opening DSA: **512.48 MB**
  - DSA Lab Idle (37 problems + roadmap + editor): **522.76 MB** (**+10.28 MB** overhead)
  - During/After Python Sandbox Execution: **536.38 MB**
  - After Leaving DSA back to Compass: **537.98 MB** (zero lingering Python child processes; subprocesses exit per run)
- **Pyodide Overhead:** **0 MB** by default (lazy opt-in only; explicit `~18 MB` disclosure shown in header).

## 3. Tauri 2 Prerequisite Reassessment
- `cargo-tauri` and MSVC build tools remain unbundled in this environment; Electron 44 remains the production shell while `packages/domain` stays 100% framework-agnostic for a future controlled comparison.
