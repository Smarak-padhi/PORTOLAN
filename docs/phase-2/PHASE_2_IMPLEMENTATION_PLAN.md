# Phase 2 Implementation Plan (Dependency-Aware Vertical Slices)

> **Rule:** Deliver small, end-to-end verifiable vertical slices. Defer DSA Pyodide lab, Project Studio, Radar live feeds, and Career export to Phases 3–4.

---

## Slice 1 — Phase 1 Hygiene, Auth Hardening & `kernel-host` Decoupling
- **Student Value:** Faster startup, lower idle RAM on 4/8 GB laptops, clean workspace.
- **Reused:** `ipcAuth.ts`, `studyDataIpc.ts`, `main/index.ts`, `knowledgeGraphResolver.ts`.
- **Affected Files:** `apps/desktop/src/main/ipc/studyDataIpc.ts` (add `assertSender` to profiles/compass), `apps/desktop/src/main/index.ts` (gate `DesktopSupervisor` behind `PORTOLAN_ENABLE_KERNEL=1`), `knowledgeGraphResolver.ts` (anonymize demo path), `.gitignore` (add `eng.traineddata`), `ocrService.ts` (local `langPath` in `userData`).
- **Tests:** `ipcAuth.test.ts`, `ocrService.test.ts`, live `benchmark-portolan` memory check.
- **Acceptance Criteria:** `0` unguarded IPC handlers; `eng.traineddata` never written to repo root; idle RAM drops measurably without `kernel-host`.
- **Rollback:** Revert commit; `PORTOLAN_ENABLE_KERNEL=1` restores `kernel-host`.
- **Non-Goals:** Splitting all remaining 3,400 lines of `main/index.ts` in one shot.

## Slice 2 — Wire `@portolan/domain` & Learning Evidence Engine
- **Student Value:** Transparent, honest tracking of what the student truly knows vs. AI-assisted work.
- **Reused:** `packages/domain`, `PersonalCompassStorage`, `FlashcardService`.
- **Affected Files:** `apps/desktop/package.json` (add `@portolan/domain`), `packages/domain/src/companion/types.ts` (fix `outcome` + `assistanceLevel === 0` invariants + 8 levels), new `apps/desktop/src/companion/evidenceStorage.ts`, SQLite migration for `learning_evidence` & `evidence_overrides`.
- **Tests:** Golden evidence fixture tests + SQLite migration/override tests.
- **Acceptance Criteria:** AI-assisted tasks never promote to `INDEPENDENTLY_DEMONSTRATED`/`RETAINED`; student overrides persist with audit trail.
- **Non-Goals:** Cross-workspace DSA/Build UI.

## Slice 3 — Engineering Passport & Daily Compass Home
- **Student Value:** Calm daily starting point tailored to any engineering discipline.
- **Reused:** `PersonalCompassStorage`, `FlashcardService`, `RecentActivityService`, `Telemetry Codex` UI tokens.
- **Affected Files:** `apps/desktop/src/compass/personalCompassStorage.ts`, `packages/domain/src/companion/compass.ts`, new `DailyCompassView.tsx` + Passport onboarding step.
- **Tests:** Multi-discipline Passport validation + Daily Compass deterministic priority tests + profile isolation tests.
- **Acceptance Criteria:** Works 100% in Mode 0; zero punitive streaks; non-CS domains supported cleanly.
- **Non-Goals:** Cloud sync or OS push notifications.

## Slice 4 — Hybrid Search (`VectorSearchService` + `transformers.js` Mode 1) & IR Eval
- **Student Value:** Finds paraphrased concepts in local PDFs without requiring Ollama.
- **Reused:** `VectorSearchService`, `UnifiedSearchService`, `reciprocalRankFusion` (`@portolan/domain`).
- **Affected Files:** `apps/desktop/src/search/unifiedSearchService.ts`, new `apps/desktop/src/search/localEmbedder.ts` (opt-in `transformers.js` worker), `irEval.test.ts`.
- **Tests:** 30-query IR benchmark (MRR@5, Recall@5, p95 latency) + worker termination memory test.
- **Acceptance Criteria:** Opt-in only; gracefully degrades to FTS5 if disabled; worker terminates after idle.
- **Non-Goals:** Mandatory model download on install.

## Slice 5 — Adaptive Assistance Ladder & Mode 3 BYOK (`safeStorage`)
- **Student Value:** Helpful Socratic tutoring with an escape hatch, plus optional cloud AI without local GPU requirements.
- **Reused:** `SocraticTutorEngine`, `ModelCredentialBroker`, `networkContainment.ts`.
- **Affected Files:** `apps/desktop/src/tutor/tutorEngine.ts`, `packages/gateways/src/credentials/modelCredentialBroker.ts`, `packages/gateways/src/security/networkContainment.ts`, AI Settings modal.
- **Tests:** Stage 1–8 transition tests, Stage 7 escape-hatch tests, `safeStorage` credential tests, prompt-injection delimiter tests, PII redaction tests.
- **Acceptance Criteria:** Explicit consent required for Mode 3; zero silent egress; `Exam Mode` disables AI hints cleanly.
- **Non-Goals:** Implementing all 5+ cloud SDKs (start with standard OpenAI-compatible + Gemini/Anthropic REST adapters).
