# Phase 2 Product Specification — Portolan Companion Intelligence

> **Goal:** Transform Portolan from a collection of isolated academic tabs into a cohesive, evidence-backed **Engineering OS** powered by a shared, non-intrusive Companion—while keeping the footprint lightweight for 4 GB / 8 GB student laptops.

---

## 1. Phase 2 Scope Boundaries
### In Scope (Phase 2)
1. **Phase 1 Hygiene & `kernel-host` Decoupling:** Fix `studyDataIpc.ts` secondary auth, anonymize demo paths, ignore `eng.traineddata`, and gate `DesktopSupervisor` / `kernel-host` behind a dev/legacy flag so academic launch drops below `350 MB` idle.
2. **Engineering Passport:** Optional, editable, discipline-agnostic profile extending `PersonalCompassStorage`.
3. **Learning Evidence Engine:** Refined `LearningEvidenceLevel` (8 explicit stages) + SQLite persistence + student inspection/override UI.
4. **Adaptive Assistance Policy:** Shared 8-stage assistance ladder with explicit direct-explanation escape hatch in `SocraticTutorEngine`.
5. **Daily Compass Home:** Calm starting surface aggregating due FSRS cards, deadlines, weak concepts, and user priorities—zero punitive streaks.
6. **Hybrid Retrieval & AI Gateway:** Wire `@portolan/domain` + `VectorSearchService` (`transformers.js` Mode 1 opt-in) + `safeStorage`-backed Mode 3 BYOK adapters with explicit consent and PII redaction, plus a reproducible IR evaluation suite.

### Explicitly Deferred (Phase 3–4)
- Full **Portolan DSA** Pyodide WASM execution lab, **Portolan Build** repo/ADR simulator, **Portolan Radar** live feed ingestion, and **Portolan Career** resume export (covered in `CROSS_WORKSPACE_CONTRACTS.md` as validated contracts only).
- Cloud sync / user accounts.
- Production framework migration to Tauri 2 (controlled side-by-side benchmark spec only in Phase 2).
