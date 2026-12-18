# Phase 11 (Advanced AI) & Phase 12 (Visual Design) Readiness Handoff

## 1. Phase 11 — Advanced AI Readiness
- **Clean Pure Contracts (`packages/domain/src/ai/types.ts`):** `AiProviderAdapter`, `AiMode`, `AiPrivacyPolicy`, `AiContextBoundary`, `AiRequest`, `AiResponse`, `AiStreamChunk`, `AiProviderErrorCode` are already dependency-free.
- **Exact Integration Boundaries to Resolve in Phase 11:**
  1. **Unify Adapter Interfaces:** `LocalOllamaAdapter` (`packages/gateways/src/providers/localOllama.ts`) implements legacy `ProviderAdapter`, whereas `byokAdapters.ts` implements `@portolan/domain`'s `AiProviderAdapter`. Unify behind `AiProviderAdapter` with real SSE `stream()` in `OpenAiCompatibleByokAdapter`, `GeminiByokAdapter`, and `AnthropicByokAdapter`.
  2. **Persist BYOK Consent:** Move `byokConsentByProvider` (`apps/desktop/src/main/ipc/studyDataIpc.ts:522`) from an in-memory `Map` to `safeStorage`/SQLite so consent survives restarts.
  3. **Wire Runtime Dispatch:** Connect `SocraticTutorEngine`, `CompanionContextService`, and `AssignmentBreakerEngine` through a single consent-gated AI router supporting Mode 0 -> Mode 2 (Ollama) -> Mode 3 (BYOK) without silent fallback.
  4. **Wire `VectorSearchService`:** Connect local Ollama `/api/embed` (or opt-in BYOK embeddings) to `UnifiedSearchService.searchHybrid()`.

## 2. Phase 12 — Visual Design & Packaging Readiness
- **Consolidate Dual Token Systems:** Merge `telemetryCodexTokens.ts` (`SLATE_TOKENS` / `VELLUM_TOKENS`, `Newsreader`/`Plus Jakarta Sans`/`JetBrains Mono`) with legacy CSS variables in `index.html` / `companion.html` (`--bg-app`, `Geist`).
- **Navigation & Layout Fixes:** `InstrumentSpine.tsx` (`12` surfaces) now scrolls cleanly (`bd8dd29`); next, simplify top-level IA grouping, fix the always-on `|| true` resume banner in `App.tsx:965`, and add explicit empty-state vs demo badges in `AdaStudyFolio.tsx`.
- **Installer & Signing:** Replace `Setup.cs` with a signed NSIS installer (or sign `Portolan-Setup-x64.exe` + `Portolan.exe` via Authenticode in `.github/workflows/release-windows.yml`).
