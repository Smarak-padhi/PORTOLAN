# MEMORY.md — Persistent Project Knowledge

## Vision & Identity
- **Product:** Portolan — Personal Engineering Companion ("Engineering OS") from university to professional life.
- **Approved Architecture Direction:** Strategy B — Selective Refactoring into zero-dependency `@portolan/domain` + slim Electron 44 shell (with `kernel-host` gated behind `PORTOLAN_ENABLE_KERNEL=1`).

## Key Decisions & Verified State (Phase 2 Complete)
1. **Branches & Tags:** `feat/phase-2-companion` branched from `refactor/phase-1-decoupling` (`checkpoint/pre-phase2` at `d9606c8`); `archive/gravitas-kernel-and-continuity` preserves legacy kernel/continuity.
2. **Slice 1 (Runtime Cleanup):** Added `assertSender` + validation to `studyDataIpc.ts` profiles/compass handlers; gated `DesktopSupervisor` / `kernel-host` behind `PORTOLAN_ENABLE_KERNEL=1` (dropping idle working set from `567.76 MB` to `507.40 MB` across `5` processes and cold interactive startup from `1,999 ms` to `1,591 ms`); isolated OCR `tessdata` outside repo with `offlineOnly` guard; restored `npm run test:kernel` (`51/51` passing).
3. **Slice 2 (Learning Evidence Engine):** Wired `@portolan/domain` (`8`-level `LearningEvidenceLevel` + `outcome` + `assistanceLevel === 0` enforcement) to `SqliteEvidenceStorage`, `FlashcardService.reviewFlashcard`, `SocraticTutorEngine`, and `LearningEvidencePanel.tsx` (inspection + reversible user overrides).
4. **Slice 3 (Engineering Passport & Daily Compass):** Extended `PersonalCompassStorage` with additive columns (`engineeringDomain`, `programmingLanguages`, `activeProjects`, `weeklyAvailableHours`, `compassDispositions`); built deterministic `buildDailyCompass()` and `DailyCompassView.tsx` in `InstrumentSpine`.
5. **Slice 4 (Optional Hybrid Retrieval):** Integrated `VectorSearchService` + `reciprocalRankFusion` into `UnifiedSearchService.searchHybrid()`, added `maxDistance` / zero-norm filtering + stale embedding deletion, and verified on a 32-query IR evaluation (`MRR@5`: `0.778` FTS5 → `1.0` Hybrid, `p95 = 0.84 ms`).
6. **Slice 5 (Adaptive Assistance & BYOK):** Wired 8-stage `ASSISTANCE_LADDER` + Stage 7 Direct Solution escape hatch + `Independent Practice (No AI)` mode into `SocraticTutorEngine` & `LearningSessionWorkspace.tsx`; added Mode 3 BYOK adapters (`OpenAiCompatibleByokAdapter`, `GeminiByokAdapter`, `AnthropicByokAdapter`) with `safeStorage` persistence, explicit consent, PII redaction, and untrusted-document delimiters.
