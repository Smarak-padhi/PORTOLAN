# PORTOLAN — RELATIONSHIP PROVENANCE & REVIEW SEMANTICS
**Mission ID:** `PORTOLAN-ROADMAP-008`  
**Phase:** 1 — Provenance vs. Review State Decoupling  
**Status:** IMPLEMENTED & EMPIRICALLY VERIFIED  
**Date:** 2026-11-24  

---

## 1. Executive Summary

In Loop 008, relationship provenance and user approval were conflated into a single `ConnectionTier` enum (`SOURCE_BACKED`, `SYSTEM_DERIVED`, `SUGGESTED`, `USER_CREATED`). When a student clicked "Accept Connection", the system stamped `tier = 'USER_CREATED'` into `knowledge_links`.

This created a critical defect: it falsely indicated that the user manually authored the connection, obscuring its true origin as an algorithmically derived inference from lecture slides.

Loop 009 resolves this defect by establishing a strict orthogonal separation between:
1. **Relationship Origin:** Where the relationship factually originated.
2. **Review State:** The student's current approval or triage state.

---

## 2. Orthogonal Provenance Dimensions

```mermaid
graph TD
    subgraph Origin["Relationship Origin (Immutable)"]
        SB["SOURCE_BACKED<br/>(Explicit PDF citation or anchor)"]
        SD["SYSTEM_DERIVED<br/>(Deterministic algorithm/topic extraction)"]
        UA["USER_AUTHORED<br/>(Manually created by student)"]
    end

    subgraph ReviewState["Review State (Mutable by Student)"]
        P["PENDING<br/>(Awaiting student review)"]
        A["ACCEPTED<br/>(Approved by student, visible on Map)"]
        D["DISMISSED<br/>(Rejected by student, permanently suppressed)"]
    end

    SD -->|Review Lifecycle| P
    P -->|Student clicks Accept| A
    P -->|Student clicks Dismiss| D
```

### Origin (`RelationshipOrigin`)
- `SOURCE_BACKED`: Directly anchored in verifiable source documents (explicit page citation, bibliographic reference).
- `SYSTEM_DERIVED`: Inferred algorithmically by deterministic topic discovery, shared coursework concepts, or milestone criteria.
- `USER_AUTHORED`: Manually forged by the student via the workspace link editor.

### Review State (`ReviewState`)
- `PENDING`: Newly discovered candidate awaiting student review in the Discovery Inbox.
- `ACCEPTED`: Approved by the student.
- `DISMISSED`: Rejected by the student. Suppresses identical recommendations in subsequent discovery runs.

---

## 3. Strict Semantic Rules & Invariants

1. **Origin Invariance:** An explicit PDF citation remains `SOURCE_BACKED`. A deterministic relationship discovered from coursework remains `SYSTEM_DERIVED`. Acceptance changes `review_state = 'ACCEPTED'`; it **never** alters origin to `USER_AUTHORED`.
2. **Dismissal Invariance:** Dismissal changes `review_state = 'DISMISSED'`; origin remains `SYSTEM_DERIVED`.
3. **Knowledge Map Invariant:** The knowledge map renders only connections where `review_state = 'ACCEPTED'` or origin is `SOURCE_BACKED` / `USER_AUTHORED`. Pending suggestions in `connection_suggestions` are strictly excluded until accepted.
4. **Visual Differentiation on Map:**
   - `SOURCE_BACKED`: Solid continuous stroke (`#3A4854` / `#D4A373`).
   - `SYSTEM_DERIVED (ACCEPTED)`: Cyan dashed stroke (`#56B6C2`, `strokeDasharray="4 4"`).
   - `USER_AUTHORED`: Green dashed stroke (`#98C379`, `strokeDasharray="3 3"`).

---

## 4. SQLite Schema Migration & Backward Compatibility

### Migrated Tables:
1. `connection_suggestions`:
   - Added `origin TEXT NOT NULL DEFAULT 'SYSTEM_DERIVED' CHECK (origin IN ('SOURCE_BACKED', 'SYSTEM_DERIVED', 'USER_AUTHORED'))`.
   - Added `review_state TEXT NOT NULL DEFAULT 'PENDING' CHECK (review_state IN ('PENDING', 'ACCEPTED', 'DISMISSED'))`.
   - Retained `tier` and `status` columns for legacy query compatibility.
2. `knowledge_links`:
   - Added `origin TEXT NOT NULL DEFAULT 'USER_AUTHORED'`.
   - Added `review_state TEXT NOT NULL DEFAULT 'ACCEPTED'`.
   - Defensive migration: existing rows linked to accepted system suggestions backfilled to `origin = 'SYSTEM_DERIVED'`.

### Verification Evidence:
- Verified in `src/__tests__/discovery-inbox-storage.test.ts`:
  - Test 2: Accepting suggestion sets `review_state = 'ACCEPTED'` while strictly preserving `origin = 'SYSTEM_DERIVED'`.
  - Test 3: Dismissing suggestion sets `review_state = 'DISMISSED'` while preserving `origin = 'SYSTEM_DERIVED'`.
  - Test 5: Legacy database schema migration backfills `origin` and `review_state` without data loss.
