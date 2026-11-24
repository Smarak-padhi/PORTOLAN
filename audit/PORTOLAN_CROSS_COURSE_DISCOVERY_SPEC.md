# PORTOLAN — CROSS-COURSE CONCEPT DISCOVERY SPECIFICATION
**Mission ID:** `PORTOLAN-ROADMAP-007`  
**Phase:** 5 — Interdisciplinary & Cross-Course Synthesis  
**Status:** IMPLEMENTED & EMPIRICALLY VERIFIED  
**Date:** 2026-11-24  

---

## 1. Overview

In university academic programs, foundational concepts appear repeatedly across different disciplines:
- *Singular Value Decomposition (SVD)* appears in Linear Algebra (MATH), Machine Learning (CS), and Signal Processing (EE).
- *Dynamic Programming* appears in Discrete Math, Algorithms, and Operations Research.
- *Gradient Descent & Convex Optimization* spans Calculus, Numerical Analysis, and Deep Learning.

Portolan's Cross-Course Discovery detects concepts spanning $\ge 2$ distinct courses, aggregating occurrences across lecture notes, textbooks, and personal study summaries.

---

## 2. Derivation Logic

1. Query all extracted topics in `discovered_topics`.
2. Inspect the `occurrences` array for each topic.
3. Extract unique `courseId` identifiers.
4. If $|\text{unique courses}| \ge 2$, aggregate:
   - Topic name and category (`CONCEPT`, `THEOREM`, etc.).
   - Set of participating course IDs and codes.
   - Total occurrences count.
   - Count of shared documents and shared notes.
   - Existence of explicit knowledge links between participating courses in `knowledge_links`.
5. Order concepts descending by course span and occurrence frequency.

---

## 3. Data Structure

```typescript
export interface CrossCourseConcept {
  readonly topicName: string
  readonly normalizedName: string
  readonly category: TopicCategory
  readonly courseIds: readonly string[]
  readonly courseCodes: readonly string[]
  readonly occurrences: readonly TopicOccurrence[]
  readonly isExplicitLink: boolean
  readonly sharedDocumentCount: number
  readonly sharedNoteCount: number
}
```

---

## 4. Verification Evidence

- Test suite: `src/__tests__/discovery-inbox-storage.test.ts` (Test 4: "aggregates cross-course concepts correctly across multiple courses").
- Verified properties:
  - Correct identification of concepts appearing in MATH200 and CS101.
  - Accurate occurrence counts (3 occurrences: 2 documents, 1 study note).
  - Proper association with course IDs without false positives.
