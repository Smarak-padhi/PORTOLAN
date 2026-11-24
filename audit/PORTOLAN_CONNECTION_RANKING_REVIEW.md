# PORTOLAN — CONNECTION RANKING & EXPLANATION REVIEW
**Mission ID:** `PORTOLAN-ROADMAP-008`  
**Phase:** 5 — Evidence-Prioritized Ranking & Calibration  
**Status:** IMPLEMENTED & EMPIRICALLY VERIFIED  
**Date:** 2026-11-24  

---

## 1. Grounding Hierarchy & Evidence Prioritization

Portolan rejects raw word-frequency or speculative vector similarity. Connections are ranked strictly by **evidence hierarchy**:

```
[1. Explicit Citation / Reference] (Confidence: 0.95)
         │
         ▼
[2. Note Explains Coursework Document] (Confidence: 0.80 - 0.95)
         │
         ▼
[3. Assignment Milestone Applies Lecture Concept] (Confidence: 0.85)
         │
         ▼
[4. Interdisciplinary Cross-Course Concept Link] (Confidence: 0.75 - 0.85)
         │
         ▼
[5. Weak / Pure Lexical Similarity] (REJECTED: Below 0.65 threshold)
```

---

## 2. Suggestion Archetypes & Calibrated Confidence

| Archetype | Source Type | Target Type | Inferred Relation | Base Confidence | Calibrated Formulation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Note Explanation** | Note | Document | `explains` | 0.80 | $\min(0.95, 0.80 + 0.10 \times (|\text{shared}| - 1))$ |
| **Milestone Application** | Milestone | Document | `applies_concept` | 0.85 | $\min(0.95, 0.85 + 0.05 \times (|\text{shared}| - 1))$ |
| **Cross-Course Bridge** | Doc/Note A | Doc/Note B | `cross_course_reference` | 0.75 | $\min(0.90, 0.75 + 0.10 \times (|\text{shared}| - 1))$ |
| **Document Reference** | Document | Document | `references` / `shares_concept` | 0.70 | $\min(0.85, 0.70 + 0.08 \times (|\text{shared}| - 1))$ |

---

## 3. Explanatory Honesty & De-duplication Invariants

Every suggestion presents a transparent explanation answering:
1. **Which entities are connected:** Explicit source and target titles.
2. **Why the connection was proposed:** Exact names of verified shared academic topics.
3. **Where evidence can be inspected:** Primary source document, exact page number, and snippet excerpt.
4. **Canonical Pair De-duplication:** All candidate pairs are sorted alphabetically (`min(idA, idB)::max(idA, idB)`). The engine emits exactly one canonical suggestion per pair with zero reciprocal duplicates.
5. **Permanent Dismissal Suppression:** When a student dismisses a recommendation, `review_state` is set to `'DISMISSED'`. Future generation passes query `isSuggestionDismissed` and discard matching pairs.

---

## 4. Verification Evidence

- Evaluation Test: `src/__tests__/discovery-quality-eval.test.ts`
  - Duplicate Suggestions: **0**
  - Spurious Distractor Links: **0 / 2**
  - Unsupported Explanations: **0**
  - Valid Ground-Truth Connections Recalled: **75.0%**
