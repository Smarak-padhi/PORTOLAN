# Security and Privacy Review

## Enforced Invariants
1. **IPC & Sender Validation:** Every `portolan:projects:*` handler in `apps/desktop/src/main/ipc/projectIpc.ts` calls `assertSender(event)` (`ipcAuth.ts`), rejecting unauthorized senders (`NO_MAIN_WINDOW` or validation error code).
2. **Read-Only Repository Containment:** `scanRepositoryReadOnly()` (`apps/desktop/src/projects/repoIntelligence.ts`):
   - Resolves `fs.realpathSync(repoPath)` and validates every entry via `isPathContained(rootReal, entryReal)` (`@gravitas/core`), blocking symlink and Windows junction escapes.
   - Excludes `.env*`, `*.pem`, `*.key`, `id_rsa*`, `*secret*`, `*credential*`, `node_modules`, `.git`, `.ssh`, `.aws`, `.gnupg`, and build outputs.
   - Enforces `maxFiles` (`1500`), `maxFileBytes` (`256 KB`), `maxTotalBytes` (`8 MB`), `maxDepth` (`8`), and `AbortSignal` cancellation (`REPO_SCAN_CANCELLED`).
   - Performs zero code execution, zero dependency installation, and zero Git CLI/hook invocation.
3. **Prompt-Injection Boundary:** `buildImplementationBrief()` wraps untrusted repository summaries in explicit delimiters so external coding agents cannot treat repo text as system instructions.
4. **Profile Isolation & Zero Silent Egress:** `SqliteProjectStorage` stores all 6 tables inside the active profile's SQLite database; all Mode 0 Project Studio flows execute locally with zero network egress.
