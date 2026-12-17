# Phase 2 Evaluation & Test Plan

---

## 1. Regression & Security Suites
- **IPC & Containment:** Expand `ipcAuth.test.ts` and `studyDataIpc` tests to verify `assertSender` enforcement across all `profiles-*` and `compass-*` handlers.
- **Domain Purity & Evidence Engine:** Enforce zero Node/Electron/SQLite imports in `packages/domain`; test all 8 `LearningEvidenceLevel` transitions, `outcome: 'FAIL'` rejection, `detectCrutchVelocity` edge cases, and `EvidenceOverride` audit trails.
- **Profile Isolation:** Automated test creating Profile A & Profile B, switching via IPC, and asserting zero cross-profile leakage across Passport, Evidence, Flashcards, and Courses.
- **Excluded Kernel Tests:** Decide in Phase 2 whether to re-enable `packages/core/src/kernel/__tests__/**` in a separate `test:kernel` script so it is not silently skipped.

---

## 2. Reproducible Search (IR) Evaluation Harness
Before enabling `VectorSearchService` by default, build a deterministic 30-query synthetic academic benchmark (`scripts/eval-search.mjs` or `apps/desktop/src/search/__tests__/irEval.test.ts`) measuring **MRR@5**, **Recall@5**, and **p95 query latency (ms)** across:
- Exact keyword queries (e.g., `Master Theorem`, `PRAGMA journal_mode`)
- Paraphrased conceptual queries (e.g., `caching overlapping subproblems`)
- Multi-term mixed queries
Comparing **FTS5-only** vs. **Vector-only (`transformers.js`)** vs. **Hybrid RRF**.

---

## 3. Responsible Measurement of Learning-Adjusted Retention
- Track locally (never exported without consent): `Unassisted Delayed Recall Rate (>=7d)`, `Transfer Pass Rate (Stage 8)`, `Calibration Gap (Confidence vs. Actual)`, and `Assistance Level Trend` per topic.
- Compare against voluntary weekly active study days to verify Portolan increases **independence** rather than dependency.
