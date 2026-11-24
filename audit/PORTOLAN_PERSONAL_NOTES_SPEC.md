# Portolan Personal Study Notes Specification
## Human Learning Thoughts, Markdown Notes, and Citation Anchors

**Mission ID:** `PORTOLAN-ROADMAP-006`  
**Document Ref:** `audit/PORTOLAN_PERSONAL_NOTES_SPEC.md`  
**Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Date:** 2026-11-24  
**Status:** Approved & Implemented  

---

## 1. Intent & Separation Invariant

A fundamental failure mode in academic software is conflating machine-extracted PDF chunks, OCR dumps, and web scraps with human student reflection. When students cannot clearly distinguish their own understanding from raw source quotes, revision becomes cluttered and trust erodes.

Portolan enforces strict architectural separation:

| Dimension | Personal Study Note (`STUDY_NOTE`) | Extracted Source Chunk (`EXTRACTED_CHUNK`) |
| :--- | :--- | :--- |
| **Origin** | Authored by the student in `CourseWorkspace` or `AdaStudyFolio` | Extracted automatically from local documents by `DocumentIngestionService` |
| **Storage Table** | `ideas_vault` (`collection = 'STUDY_NOTE'`) | `document_chunks` & `document_chunks_fts` |
| **Mutability** | Full user CRUD (editable markdown, title, tags) | Immutable derived index, invalidated only by file mtime change |
| **Search Scope** | Filterable explicitly as user notes | Filterable as source evidence and citations |
| **Map Representation** | Academic concept place or personal note waypoint | Cited evidence anchor on document node |

---

## 2. Personal Notes Schema & Persistence

Personal study notes are stored in SQLite `ideas_vault` table with:
- `id` (TEXT PRIMARY KEY) — `note_` or `idea_` prefix
- `collection` — Strictly `'STUDY_NOTE'`
- `title` (TEXT) — Human-readable note heading
- `original_text` (TEXT) — Full markdown body
- `subject` (TEXT) — Academic discipline or course name (e.g. `Deep Learning`)
- `tags_json` (TEXT) — Array of tags (e.g. `["cs182", "study-note", "optimization"]`)
- `linked_item_ids_json` (TEXT) — Array of referenced document IDs or parent course IDs
- `created_at` / `updated_at` (TEXT ISO8601)

### 2.1 Course Association
When a student creates a note from inside `CourseWorkspace`, the system automatically attaches:
- Tag containing normalized course code (e.g. `cs182`)
- Tag `study-note`
- Subject equal to the course title
- Activity record in `recent_learning_activity`

---

## 3. Citation Anchors & Evidence Linking

Students frequently write notes while analyzing a textbook or research paper. Portolan provides Citation Anchors:
1. **Targeting:** A note can reference a source document (`documentId`) and specific page (`pageNumber`).
2. **Anchor Tags:** Encoded as structured metadata tags (e.g. `citation:doc_resnet_01`, `page:7`).
3. **Graph Relationship:** Persisted as a bidirectional link in `knowledge_links` with `relationship = 'cites'`.
4. **Interactive Navigation:** Clicking a citation anchor from a note immediately launches the embedded local PDF reader at that precise document page, highlighting the referenced passage without losing student editor state.
