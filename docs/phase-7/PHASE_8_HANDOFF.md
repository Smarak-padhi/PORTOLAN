# Phase 8 Handoff

## 1. Verified Phase 7 Foundation (`feat/phase-7-companion`)
- **Universal Companion:** Pure domain intelligence (`packages/domain/src/companion/`), profile-scoped SQLite storage (`SqliteMemoryAndKnowledgeStorage`), cross-workspace orchestration (`CompanionContextService`), `assertSender`-guarded IPC (`companionIpc.ts`), and 4-tab `UniversalCompanionView.tsx`.
- **Cross-Workspace Search & Daily Compass:** `UnifiedSearchService` (10 entity types, `Ctrl+K` `UnifiedSearchModal`) and `DailyCompassView` (budgeted planning + `ACCEPTED`/`COMPLETED`/`Reopen` dispositions).
- **Windows Packaging:** `npm run package:windows` produces `Portolan-Setup.exe` (`160.23 MB`), `Portolan-0.0.1-win32-x64.zip` (`160.22 MB`), and unpacked `Portolan.exe` (`385.43 MB`), verified offline with `node:sqlite`.

## 2. Deferred Items for Phase 8
1. **Code Signing & Native `sqlite-vec` Bundling:** Obtain production Authenticode certificate (currently `isSigned: false`) and optionally bundle `sqlite-vec` prebuilds in `package-windows.mjs` if hybrid vector search is desired out-of-the-box in packaged builds.
2. **Tauri 2 Controlled Comparison:** Provision `cargo-tauri` + MSVC Build Tools and benchmark a Tauri 2 shell against Electron 44 using `@portolan/domain`.
3. **Optional Mode 2/3 Conversational Companion Polish:** Wire streaming UI and explicit per-query consent prompts for opt-in Ollama/BYOK synthesis on top of Mode 0 deterministic baselines.
