# Learning Evidence Engine Specification

> **Builds on:** `packages/domain/src/companion/types.ts` (`LearningEvidenceLevel`, `computeVerifiedEvidenceLevel`, `detectCrutchVelocity`).

---

## 1. Required Refinements to Existing `@portolan/domain` Contracts
Inspection of `packages/domain/src/companion/types.ts` revealed two defects in the Phase 1B draft that must be fixed in Phase 2:
1. **Add `outcome: 'PASS' | 'PARTIAL' | 'FAIL'` to `DemonstratedAbility`:** Currently `computeVerifiedEvidenceLevel` does not check whether an attempt actually succeeded (`hasRetained` only checks `delayDaysSinceExposure >= 7 && assistanceLevel === 0`, which would falsely mark a failed unassisted attempt as `RETAINED`).
2. **Require `assistanceLevel === 0 && outcome === 'PASS'` for `EXPLAINED`, `RETAINED`, `INDEPENDENTLY_DEMONSTRATED`, and `APPLIED_UNFAMILIAR`:** Currently `hasExplained` does not check `assistanceLevel`.

---

## 2. Eight-Stage Transparent Evidence Taxonomy
| Stage | Level ID | What Qualifies | What Does NOT Qualify |
|---|---|---|---|
| 1 | `EXPOSED` (`SEEN`) | Concept linked to an ingested doc/syllabus | — *(never implies mastery)* |
| 2 | `RECOGNIZED` | Identifies correct concept in multiple-choice / Parsons block | Passive PDF reading or video watching |
| 3 | `RECALLED` | Retrieves definition/formula from memory (FSRS `good`/`easy`) | Re-reading notes |
| 4 | `GUIDED_SOLVED` (`AI_ASSISTED`) | Solves with Stage 3–7 hints/scaffolding | Copy-pasting AI output |
| 5 | `INDEPENDENTLY_DEMONSTRATED` | Solves (`outcome: 'PASS'`) at `assistanceLevel === 0` | Time spent in app |
| 6 | `EXPLAINED` | Explains reasoning/tradeoffs unassisted without notes | Paraphrasing prompt text |
| 7 | `RETAINED` | Unassisted `PASS` at `>= 7` days after initial exposure | Immediate post-cramming score |
| 8 | `APPLIED_UNFAMILIAR` | Unassisted `PASS` on a novel transfer variant or real project | Repeating memorized problem |

---

## 3. Student Inspection, Correction & Acceptance Criteria
- **Mistake & Revision Tracking:** Store `MistakeRecord` (`category`, `conceptId`, `resolvedUnassisted`) and `EvidenceOverrideRecord` (`skillId`, `previousLevel`, `newLevel`, `reason`, `overriddenAt`) so students can inspect *why* Portolan believes a skill is `GUIDED_SOLVED` vs `RETAINED` and override or reset any record.
- **Deterministic Test Fixtures:** Golden fixture set covering: (a) 100% AI-assisted completions capping at `GUIDED_SOLVED`, (b) failed delayed attempt never reaching `RETAINED`, (c) `detectCrutchVelocity({ assistedAccuracy: 0.90, unassistedDelayedRecall: 0.45 }) === true`, and (d) student override audit preservation.
