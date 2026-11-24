# Portolan Data Migration & Persistence Review
**Document Version:** 1.0.0  
**Status:** Approved Architecture Contract  
**Mission ID:** `PORTOLAN-ROADMAP-003`

---

## 1. Executive Review

This review audits Portolan's persistence structures across `%APPDATA%\gravitas\ideas-vault.db` and the course ingestion database to determine whether persistent database migrations are required for Work Loop 004.

**Verdict: ZERO Persistent Schema Migrations Required.**

All requirements for:
1. Academic Citations
2. Assignment Milestones
3. Bidirectional PDF Navigation
4. User-Created Connections

can be fully satisfied by projecting existing tables (`course_documents`, `document_chunks`, `student_assignment_plans`, and `knowledge_links`) through the Portolan Cartographic Graph Resolver.

---

## 2. Table Compatibility Audit

### A. User Connections → `knowledge_links` Table
The existing table in `ideasVault.ts`:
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
- Fully supports: `source_id`, `target_id`, `link_type` (relation name), and `description` (user rationale).
- Existing bridge APIs `linkKnowledgeItems()` and `unlinkKnowledgeItems()` are already tested and operational.

### B. Assignment Milestones → `student_assignment_plans` Table
The existing table in `ingestionStorage.ts`:
```sql
CREATE TABLE IF NOT EXISTS student_assignment_plans (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES course_documents(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  status TEXT NOT NULL,
  milestones_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```
- `milestones_json` contains the serialized `StudentMilestoneItem[]` including milestones, completion criteria, prerequisites, and evidence citations.
- Resolver extracts each milestone directly as a Place of type `MILESTONE` connected to its parent course document.

### C. Academic Citations → `document_chunks` Table
The existing table in `ingestionStorage.ts`:
```sql
CREATE TABLE IF NOT EXISTS document_chunks (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES course_documents(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  page_number INTEGER NOT NULL,
  chunk_index INTEGER NOT NULL,
  heading TEXT,
  content TEXT NOT NULL,
  token_count_estimate INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
```
- Provides exact `page_number`, `heading`, and `content` for every indexed page.
- Resolves citations to host files with zero data transformation.

---

## 3. Data Safety & Invariant Guarantees

1. **Zero Data Loss:** The 208 ideas, 10 subjects, and 8 workspace nodes in `%APPDATA%\gravitas\ideas-vault.db` remain untouched.
2. **Deterministic Precedence:** `hasPopulatedDatabase()` in `packages/core/src/paths.ts` continues to guarantee safe database resolution.
3. **Rollback Strategy:** Because no schema alterations are executed, rollback requires zero database reversion operations.
