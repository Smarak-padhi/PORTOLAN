# Portolan Personal Academic Library Specification
## System Architecture & Library Navigation Design

**Mission ID:** `PORTOLAN-ROADMAP-006`  
**Document Ref:** `audit/PORTOLAN_PERSONAL_LIBRARY_SPEC.md`  
**Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Date:** 2026-11-24  
**Status:** Approved & Implemented  

---

## 1. Executive Summary & Design Philosophy

Portolan's Personal Academic Library is founded on a core axiom:

> **Portolan is a map for navigating what you know — not a vault that owns your information.**

Traditional study tools force students to upload, duplicate, or ingest files into proprietary databases or cloud silos, disconnecting the materials from the student's existing directory structures and daily OS workflows.

Portolan takes the opposite approach:
1. **Zero-Copy In-Place Referencing:** Student directories and files remain exactly where they live on the local filesystem.
2. **Deterministic Metadata Indexing:** Only file paths, structural metadata, timestamps, content hashes (SHA-256), and text extract chunks are indexed in local SQLite (`ideas-vault.db`).
3. **Resilient Provenance:** Files can be moved or renamed; Portolan detects path changes through atomic relinking and integrity audits rather than corrupting user records.
4. **Offline Autonomy:** 100% functional without external internet connectivity, cloud authentication, or remote vector stores.

---

## 2. System Architecture

```mermaid
flowchart TD
    subgraph Filesystem["Student Local Filesystem"]
        F1["Course Materials Folder (e.g. ~/School/CS182)"]
        F2["Lecture Slides (PDF)"]
        F3["Syllabus & Notes (MD/TXT)"]
        F1 --> F2
        F1 --> F3
    end

    subgraph DesktopApp["Portolan Desktop App (Electron)"]
        subgraph MainProcess["Main Process & Native Services"]
            LS["LibraryScanner\n(Safe recursive traverse, symlink guard)"]
            LStore["LibraryStorage (SQLite)\n(library_folder_roots, library_files)"]
            IVStore["IdeasVaultStorage (SQLite)\n(STUDY_NOTE, EXTRACTED_CHUNK)"]
            USS["UnifiedSearchService\n(Cross-table SQLite & FTS5 engine)"]
            RAS["RecentActivityService\n(Session activity logging)"]
        end

        subgraph RendererProcess["Renderer Process (React)"]
            LV["LibraryView\n(Folder preview, integrity audit, duplicate grouping)"]
            CW["CourseWorkspace\n(Coursework, notes, milestones, map link)"]
            SF["AdaStudyFolio\n(Markdown study notes & citation anchors)"]
            USM["UnifiedSearchModal (Ctrl+P)\n(Multi-entity keyboard search)"]
            RLB["ResumeLearningBanner\n(Last doc, page, note, pending milestones)"]
            KM["PortolanCartographicWorkspace\n(Interactive map of academic places)"]
        end

        IPC["Secure IPC Bridge (preload.js)"]
    end

    F1 -. In-place metadata scan .-> LS
    LS --> LStore
    LStore <--> IPC
    IVStore <--> IPC
    USS <--> IPC
    RAS <--> IPC

    IPC <--> LV
    IPC <--> CW
    IPC <--> SF
    IPC <--> USM
    IPC <--> RLB
    CW <--> KM
```

---

## 3. Data Model & Storage Schema

The personal library data model extends Portolan's local SQLite persistence layer in `ideas-vault.db`:

### 3.1 `library_folder_roots`
Stores configured roots imported by the student:
- `id` (TEXT PRIMARY KEY)
- `path` (TEXT UNIQUE) — Normalized absolute local filesystem path
- `name` (TEXT) — Human-readable folder label
- `added_at` (TEXT ISO8601)
- `last_scanned_at` (TEXT ISO8601)
- `course_id` (TEXT NULLABLE) — Foreign reference to associated academic course

### 3.2 `library_files`
Tracks discovered documents within root folders:
- `id` (TEXT PRIMARY KEY)
- `folder_id` (TEXT REFERENCES library_folder_roots)
- `path` (TEXT UNIQUE) — Normalized absolute local path
- `title` (TEXT) — File basename or document title
- `size` (INTEGER) — File size in bytes
- `mime_type` (TEXT)
- `extension` (TEXT) — E.g. 'pdf', 'md', 'txt'
- `file_modified_at` (TEXT ISO8601) — OS mtime for cache invalidation
- `sha256` (TEXT NULLABLE) — Content fingerprint for duplicate detection & integrity
- `course_id` (TEXT NULLABLE) — Inherited or explicit course mapping
- `availability_status` (TEXT) — `'AVAILABLE'`, `'MISSING'`, or `'MODIFIED'`

### 3.3 `recent_learning_activity`
Maintains historical evidence-first learning trail:
- `id` (TEXT PRIMARY KEY)
- `activity_type` (TEXT) — `'DOCUMENT'`, `'NOTE'`, `'COURSE'`, `'MAP_PLACE'`
- `entity_id` (TEXT) — Primary identifier of target entity
- `title` (TEXT) — Human-readable label
- `subtitle` (TEXT NULLABLE) — Additional contextual information (e.g. Page 42)
- `document_id` (TEXT NULLABLE)
- `page_number` (INTEGER NULLABLE)
- `course_id` (TEXT NULLABLE)
- `created_at` (TEXT ISO8601)

---

## 4. Operational Invariants

1. **Non-Destructive Invariant:** Portolan will NEVER execute write, move, rename, or delete operations against student files on disk. All disk file descriptors opened for hashing or extraction are strictly read-only.
2. **Zero Cloud Invariant:** All search queries, previews, indexing passes, and note saves are performed entirely in-process on the local workstation.
3. **Atomic Relinking:** If a student moves a folder containing hundreds of course files, updating the root path re-anchors every indexed file relative to the new root in a single atomic database transaction.
4. **Honest Highlighting & Truthful Resume:** Resume banners and citation anchors display strictly verified data from disk and SQLite; if a file has been deleted externally, it is explicitly flagged as `MISSING` rather than failing silently or fabricating content.
