# Phase 7 Acceptance Review

## 1. Personal Memory Correction
- `SqliteMemoryAndKnowledgeStorage.correctMemory` existed in `apps/desktop/src/companion/memoryStorage.ts` but lacked IPC/preload/UI wiring.
- **Resolved:** Added `portolan:companion:correct-memory` in `companionIpc.ts` (recording non-sensitive audit entries in `companion_tool_audit`), exposed `companionCorrectMemory` in `preload/index.ts`, and added inline `Edit` / `Save Correction` controls in `UniversalCompanionView.tsx`. Verified via unit test and live Electron CDP (`TLB hit ratio` propagation).

## 2. Packaged Vector Search (`sqlite-vec`)
- **Finding:** `sqlite-vec` + `sqlite-vec-windows-x64` (`~286.75 KB`) was unbundled, `LibraryStorage` opened `ideas-vault.db` without `{ allowExtension: true }`, and neither `searchHybrid()` nor `indexChunkEmbedding()` had production callers.
- **Decision:** Keep FTS5 as the primary offline retrieval path in Phase 8; defer `sqlite-vec` + Ollama `/api/embed` wiring to Phase 9/11.

## 3. Windows Installation Limitations
- `scripts/package-windows.mjs` builds a ZIP (`160.22 MB`), unpacked `Portolan.exe` (`385.43 MB`), and an unsigned `Portolan-Setup.exe` (`160.23 MB`) via `Setup.cs` (which uses `rd /s /q` in `Uninstall.cmd` without SHA-256 verification).
- **Phase 9 Recommendation:** Migrate `Setup.cs` to a signed NSIS installer using `Uninstall-Portolan.ps1`'s allowlist cleanup while preserving `%APPDATA%\portolan`.

## 4. SQL & Python Execution
- Preserved `sqlPracticeRunner.ts` (`worker_threads`, `:memory:`, `allowExtension: false`, `1500/5000 ms` timeout, `200`-row cap), `SandboxedPythonRunner` (Trusted Local Code mode), and kept untrusted `PyodideWorkerAdapter` disabled.
