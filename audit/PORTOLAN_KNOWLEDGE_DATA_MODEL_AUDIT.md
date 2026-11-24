# Portolan Knowledge Data Model Audit
**Document Version:** 1.0.0  
**Status:** Architecture Audit & Mapping Specification  
**Mission ID:** `PORTOLAN-ROADMAP-002`

---

## 1. Executive Summary

This audit assesses the existing persistent data models in Portolan to determine how existing SQLite tables, entities, and relationships map to the Portolan Cartographic Product Model (`Places`, `Connections`, `Navigation`, `Provenance`).

**Primary Finding:**  
Portolan already possesses rich, reliable persistent models across `ideas-vault.db` (ideas, notes, study subjects, workspace nodes, file references) and course/library stores. **Zero persistent schema migrations or destructive table changes are required for Work Loop 003.** Instead, Portolan implements a deterministic in-memory Cartographic Graph Resolver that unifies these disparate tables into a unified topological map.

---

## 2. Existing Persistent Schema Inventory

### A. `ideas_vault` Table (`ideas-vault.db`)
- **Schema:**
  ```sql
  CREATE TABLE IF NOT EXISTS ideas_vault (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    original_text TEXT NOT NULL,
    summary TEXT,
    tags TEXT,
    category TEXT,
    collection TEXT DEFAULT 'IDEA',
    subject TEXT,
    topic TEXT,
    due_date TEXT,
    is_completed INTEGER DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  ```
- **Live Inventory in User DB:** 208 active records.
- **Mapping to Cartographic Model:**
  - `collection = 'STUDY_NOTE'`: Mapped to Place of type `NOTE`.
  - `subject`: Mapped to Place of type `SUBJECT`, with a verified `BELONGS_TO` Connection.
  - `topic`: Mapped to Place of type `TOPIC`, with a verified `EXPLAINS` Connection.
  - `tags`: Indexed for real-time map filtering.

### B. `knowledge_links` Table (`ideas-vault.db`)
- **Schema:**
  ```sql
  CREATE TABLE IF NOT EXISTS knowledge_links (
    id TEXT PRIMARY KEY,
    source_id TEXT NOT NULL,
    target_id TEXT NOT NULL,
    link_type TEXT NOT NULL,
    description TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (source_id) REFERENCES ideas_vault(id) ON DELETE CASCADE,
    FOREIGN KEY (target_id) REFERENCES ideas_vault(id) ON DELETE CASCADE
  );
  ```
- **Mapping to Cartographic Model:**
  - Direct 1:1 mapping to `Connection` with `relation = 'RELATED_TO'`.
  - Description provides connection rationale in the Context Panel.

### C. `semester_subjects` Table (`ideas-vault.db`)
- **Schema:**
  ```sql
  CREATE TABLE IF NOT EXISTS semester_subjects (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT,
    department TEXT
  );
  ```
- **Live Inventory in User DB:** 10 active subjects (e.g. Distributed Systems, Algorithms, Compilers).
- **Mapping to Cartographic Model:**
  - Mapped to Place of type `SUBJECT`.
  - Acts as a high-level cartographic anchor grouping coursework, notes, and topics.

### D. `workspace_nodes` & `workspace_file_references` Table (`ideas-vault.db`)
- **Schema:**
  ```sql
  CREATE TABLE IF NOT EXISTS workspace_nodes (
    id TEXT PRIMARY KEY,
    collection TEXT NOT NULL, /* 'SUBJECT' | 'PROJECT' */
    parent_id TEXT,
    node_type TEXT NOT NULL,  /* 'FOLDER' | 'NOTE' | 'DOCUMENT' | 'FILE_REF' */
    title TEXT NOT NULL,
    description TEXT,
    order_index INTEGER DEFAULT 0,
    metadata_json TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS workspace_file_references (
    id TEXT PRIMARY KEY,
    node_id TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_size_bytes INTEGER,
    mime_type TEXT,
    sha256_hash TEXT,
    last_verified_at TEXT,
    created_at TEXT NOT NULL
  );
  ```
- **Live Inventory in User DB:** 8 workspace nodes.
- **Mapping to Cartographic Model:**
  - `collection = 'PROJECT'`: Mapped to Place of type `PROJECT`.
  - `node_type = 'DOCUMENT' | 'FILE_REF'`: Mapped to Place of type `DOCUMENT`.
  - `workspace_file_references.file_path`: Provides concrete provenance and direct host OS file launch / reveal actions.

### E. Course Storage (`courses.db` / `CourseStore`)
- **Entities:**
  - `CourseRecord`: `{ id, code, title, term, department, folderPath, color }`
  - `CourseDocumentRecord`: `{ id, courseId, filename, filePath, fileSizeBytes, sha256, extractionStatus }`
  - `StudentAssignmentPlan`: `{ id, courseId, documentId, title, milestones }`
- **Mapping to Cartographic Model:**
  - `CourseRecord`: Mapped to Place of type `COURSE`.
  - `CourseDocumentRecord`: Mapped to Place of type `DOCUMENT`, linked to Course with `BELONGS_TO`.
  - `StudentAssignmentPlan`: Linked to Course Document with `DERIVED_FROM`.

### F. Personal Library Storage (`LibraryStore` & FTS5)
- **Entities:**
  - `LibraryFolderRoot`: Configured academic/engineering host folders.
  - `LibraryFileRecord`: Indexed PDFs, Markdown files, papers, and code files.
- **Mapping to Cartographic Model:**
  - Folder roots act as territorial anchorages; indexed files act as Places of type `DOCUMENT`.

---

## 3. Data Model Component Classification Matrix

| Existing Data Entity | Current Implementation | Decision | Portolan Role | Rationale |
|---|---|---|---|---|
| `ideas_vault` (STUDY_NOTE) | SQLite table in `ideas-vault.db` | **KEEP** | Place: `NOTE` | Clean, user-authored notes with Markdown content; already in active use. |
| `ideas_vault` (PLAN_TASK) | SQLite table in `ideas-vault.db` | **ADAPT** | Context Action / Place | Tasks are attached to Places as active obligations rather than floating items. |
| `knowledge_links` | SQLite table in `ideas-vault.db` | **KEEP** | Connection: `RELATED_TO` | Explicit bidirectional user links. |
| `semester_subjects` | SQLite table in `ideas-vault.db` | **KEEP** | Place: `SUBJECT` | Stable categorical anchors for academic work. |
| `workspace_nodes` | SQLite table in `ideas-vault.db` | **KEEP** | Place: `PROJECT` / `NOTE` | Hierarchical project nodes with rich metadata. |
| `workspace_file_references`| SQLite table in `ideas-vault.db` | **KEEP** | Provenance Record | Exact host path, hash, and verification timestamps for local files. |
| `CourseRecord` | IPC API `listCourses` | **KEEP** | Place: `COURSE` | Academic course envelope. |
| `CourseDocumentRecord` | IPC API `listCourseDocuments` | **KEEP** | Place: `DOCUMENT` | Syllabi, handouts, and assignment PDFs. |
| `LibraryFileRecord` | IPC API `library.listFiles` | **KEEP** | Place: `DOCUMENT` | General personal library files with FTS5 search index. |
| Autonomous DAG Tasks | Legacy `@gravitas/orchestrator` | **LEAVE BEHIND** | N/A | Excluded in Genesis; Portolan uses direct deterministic queries. |
| Parallel Graph Store | Proposed separate Neo4j/graph DB | **DEFER** | N/A | Unnecessary complexity. Deriving graph topology from SQLite is faster, lighter, and zero-migration. |

---

## 4. Migration & Compatibility Conclusion

1. **Zero Database Migrations Required:** Because all places, connections, and provenance coordinates are projected dynamically from existing tables, there is zero risk of table corruption or data loss.
2. **Deterministic Resolution:** If `listCourses()`, `listStudySubjects()`, and `listIdeas()` return data, the graph populates immediately. If they are empty, an intuitive Empty State Guide is displayed without errors.
3. **Fail-Safe Integrity:** Reading the graph never writes to disk. Writing a user-created link uses the existing, tested `linkKnowledgeItems()` bridge method.
