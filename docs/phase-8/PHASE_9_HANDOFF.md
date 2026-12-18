# Phase 9 Handoff — Architecture Optimization & Packaging Hardening

1. **Signed NSIS Installer:** Replace `scripts/installer/Setup.cs` (`rd /s /q` uninstall) with a signed NSIS installer using allowlist cleanup while preserving `%APPDATA%\portolan`.
2. **Legacy Gravitas Retirement:** Retire remaining `136` inline `gravitas:*` handlers in `apps/desktop/src/main/index.ts`, legacy `FloatingPanels.tsx` (2,875 lines), and `MascotFamily.tsx` stale asset paths.
3. **Optional Packaged `sqlite-vec`:** Wire `indexChunkEmbedding()` / `searchHybrid()` and `{ allowExtension: true }` in `LibraryStorage` if local Ollama `/api/embed` packaging is approved.
4. **Deferred Phase 11–12:** Official Sign in with ChatGPT / hosted AI (Phase 11), original navigator mascot character, conversational onboarding, spotlight tours, and final UI redesign (Phase 12).
