# PORTOLAN — EXPLAINABLE CONNECTION SUGGESTION SPECIFICATION
**Mission ID:** `PORTOLAN-ROADMAP-007`  
**Phase:** 3 — Transparent, Grounded Connection Suggestions  
**Status:** IMPLEMENTED & EMPIRICALLY VERIFIED  
**Date:** 2026-11-24  

---

## 1. Core Principles

1. **Zero Hallucination:** Suggestions must be rooted in verifiable shared topics, citations, or explicit text occurrences across materials.
2. **Transparent Explanations:** Every suggestion provides human-readable reasons detailing why the link was proposed and which concepts connect them.
3. **Deterministic Pair Deduplication:** Unordered pairs $(A, B)$ and $(B, A)$ are canonically collapsed via normalized keying (`min(A, B)::max(A, B)`), ensuring no duplicate reciprocal suggestions.
4. **Permanent Dismissal Suppression:** If a student dismisses a suggestion, its record in SQLite remains with `status = 'DISMISSED'` and timestamp, permanently suppressing identical recommendations in subsequent runs.

---

## 2. Suggestion Scenarios & Confidence Scoring

The suggestion engine examines four cross-entity contexts:

| Relationship Type | Source Entity | Target Entity | Inferred Relation | Confidence Formulation | Example Explanation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Note ↔ Document** | Personal Note | Course Document | `EXPLAINS` or `REFERENCES` | $\min(0.95, 0.60 + 0.10 \times |\text{shared topics}|)$ | "Personal note explains concept 'Master Theorem' taught on page 14 of Divide & Conquer Notes." |
| **Milestone ↔ Document** | Assignment Milestone | Lecture Slides | `DEPENDS_ON` | $\min(0.95, 0.65 + 0.10 \times |\text{shared topics}|)$ | "Milestone 'Implement Dijkstra' requires algorithmic concepts from Lecture 8." |
| **Cross-Course** | Course A Doc/Note | Course B Doc/Note | `RELATED_TO` | $\min(0.90, 0.55 + 0.10 \times |\text{shared topics}|)$ | "Concept 'Singular Value Decomposition' connects Linear Algebra (MATH 200) with Machine Learning (CS 189)." |
| **Document ↔ Document** | Course Document | Reference Text | `REFERENCES` | $\min(0.95, 0.70 + 0.08 \times |\text{shared topics}|)$ | "Shared academic references across coursework materials." |

---

## 3. SQLite Storage Contract

Suggestions are persisted in the `connection_suggestions` table:

```sql
CREATE TABLE IF NOT EXISTS connection_suggestions (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('DOCUMENT', 'NOTE', 'FILE', 'MILESTONE')),
  target_type TEXT NOT NULL CHECK (target_type IN ('DOCUMENT', 'NOTE', 'FILE', 'MILESTONE')),
  source_title TEXT NOT NULL,
  target_title TEXT NOT NULL,
  source_course_id TEXT,
  target_course_id TEXT,
  suggested_relationship TEXT NOT NULL,
  explanation TEXT NOT NULL,
  shared_topics_json TEXT NOT NULL DEFAULT '[]',
  evidence_json TEXT NOT NULL DEFAULT '[]',
  confidence_score REAL NOT NULL DEFAULT 0.75,
  tier TEXT NOT NULL DEFAULT 'SUGGESTED' CHECK (tier IN ('SOURCE_BACKED', 'SYSTEM_DERIVED', 'SUGGESTED', 'USER_CREATED')),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'DISMISSED', 'SUPERSEDED')),
  created_at TEXT NOT NULL,
  reviewed_at TEXT
);
```

---

## 4. Verification Evidence

- Test suite: `src/__tests__/connection-suggestions.test.ts`
- Verifications:
  1. Note ↔ Document suggestion generation with exact shared topic citation.
  2. Pair deduplication guaranteeing only 1 canonical suggestion per pair.
  3. Dismissed suggestion suppression preventing resurrection across runs.
