# Portolan User-Created Connections Specification
**Document Version:** 1.0.0  
**Status:** Approved Architectural Specification  
**Mission ID:** `PORTOLAN-ROADMAP-003`

---

## 1. Motivation: Cross-Disciplinary Knowledge Synthesis

Students do not learn in isolated silos. A concept taught in `MATH 104 (Linear Algebra)` such as **Eigenvalues and Singular Value Decomposition (SVD)** directly underpins dimensionality reduction in `CS 229 (Machine Learning)` and vibration modes in `PHYS 110 (Classical Mechanics)`.

Portolan empowers students to draw, annotate, and navigate their own **custom conceptual rhumb lines** across courses, projects, and study notes.

---

## 2. Provenance Tier Classification

To maintain epistemic honesty, Portolan categorizes every connection into one of three trust tiers:

```
┌────────────────────────────────────────────────────────┐
│               CONNECTION PROVENANCE TIERS              │
├───────────────────┬────────────────────────────────────┤
│ 1. SOURCE_BACKED  │ Derived directly from document     │
│                   │ citations or directory containment.│
│                   │ Style: Solid line (#D4A373).       │
├───────────────────┼────────────────────────────────────┤
│ 2. SYSTEM_DERIVED │ Inferred from course enrollment or │
│                   │ subject classifications.           │
│                   │ Style: Dashed line (#56B6C2).      │
├───────────────────┼────────────────────────────────────┤
│ 3. USER_CREATED   │ Explicitly drawn by the student    │
│                   │ with a personal rationale.         │
│                   │ Style: Dotted line (#98C379).      │
└───────────────────┴────────────────────────────────────┘
```

**Cardinal Invariant:** A user-created connection must NEVER masquerade as a verified citation. It always carries `provenanceType: 'USER_CREATED'` with creator attribution and timestamp.

---

## 3. User Connection Data Contract

```typescript
export interface UserCreatedConnection {
  readonly id: string
  readonly sourcePlaceId: string
  readonly targetPlaceId: string
  readonly relation: ConnectionRelation
  readonly explanation: string
  readonly provenanceType: 'USER_CREATED'
  readonly createdAt: string
  readonly updatedAt?: string
}
```

---

## 4. Persistence Architecture: Reusing `knowledge_links`

Rather than inventing a new redundant database table, user connections persist into the established `knowledge_links` table in `%APPDATA%\gravitas\ideas-vault.db`:

```sql
CREATE TABLE IF NOT EXISTS knowledge_links (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  link_type TEXT NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL
);
```

- `source_id`: Origin Place ID.
- `target_id`: Destination Place ID.
- `link_type`: Connection relation (`RELATED_TO`, `EXPLAINS`, `DEPENDS_ON`, `REFERENCES`, `IMPLEMENTS`).
- `description`: Student rationale and synthesis notes.
- Methods: `bridge.linkKnowledgeItems(sourceId, targetId, relationship)` and `bridge.unlinkKnowledgeItems(sourceId, targetId)`.
