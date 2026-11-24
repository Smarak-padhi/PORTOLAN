# Portolan Work Loop 007 Preflight & Component Classification Report
## Personal Academic Library & Daily Learning Workflow

**Mission ID:** `PORTOLAN-ROADMAP-006`  
**Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Branch:** `main`  
**Baseline HEAD:** `a09d54d09b656b6c50eb283d748acd1bc55fff3e`  
**Date:** 2026-11-24  
**Status:** Preflight Verified — Working Tree Clean  

---

## 1. Preflight Verification Baseline

1. **Repository & Branch**: `C:\Users\smara\Desktop\PORTOLAN` on branch `main`.
2. **Baseline Commit**: `a09d54d09b656b6c50eb283d748acd1bc55fff3e` (`feat(portolan): harden end-to-end evidence workflow`).
3. **Working Tree**: Confirmed clean via `git status`.
4. **Donor Repository Safety**: `C:\Users\smara\Desktop\Multi-agent` is untouched and read-only.
5. **No Destructive Operations**: No original academic files will be moved, renamed, copied, or deleted. All folder imports reference files strictly in place.

---

## 2. Existing Database & Architecture Reality

The Portolan SQLite persistence model consolidates academic and study records in `ideas-vault.db` across three cooperating services:

1. **`IngestionStorage`** (`apps/desktop/src/ingestion/ingestionStorage.ts`):
   - Tables: `courses`, `course_documents`, `document_chunks`, `document_chunks_fts`, `student_assignment_plans`.
   - Manages courses, linked course folders, ingested document chunks, FTS5 full-text indexing, and assignment milestones.
2. **`LibraryStorage`** (`apps/desktop/src/library/libraryStorage.ts`):
   - Tables: `library_folder_roots`, `library_files`, `library_document_chunks`, `library_files_fts`.
   - Manages in-place folder roots, file discovery, metadata (mtime, size, sha256), and extracted chunk indexing.
3. **`IdeasVaultStore`** (`apps/desktop/src/assistant/ideasVault.ts`):
   - Tables: `ideas_vault`, `knowledge_links`, `assistant_capabilities`.
   - Stores user notes (`collection = 'STUDY_NOTE'`), tags, topics, subjects, and many-to-many relationship links between knowledge nodes.
4. **`paths.ts`** (`packages/core/src/paths.ts`):
   - Features `hasPopulatedDatabase` and automatic discovery fallback to existing `%APPDATA%\gravitas\ideas-vault.db` or `%APPDATA%\portolan\ideas-vault.db` without data loss or competing blank database creation.

---

## 3. Component Classification Matrix

| Component / Subsystem | Classification | Rationale & Intended Action |
| :--- | :--- | :--- |
| **`PortolanEmbeddedPdfReader`** | **KEEP** | Provides offline, secure, single-page canvas PDF rendering with honest highlighting and task cancellation. Retain untouched. |
| **`PortolanCartographicWorkspace`** | **KEEP** | Interactive SVG cartographic chart, selection, and viewport transform preservation. Retain and wire to open course & note contexts. |
| **`DocumentIngestionService`** | **KEEP** | Handles PDF extraction and FTS5 indexing. Retain core logic. |
| **`LibraryScanner`** | **KEEP** | Discovers files recursively with banned directory filtering, symlink safety, and cancellation. Retain and reuse. |
| **`LibraryView`** | **ADAPT** | Enhance folder import modal with supported vs unsupported breakdown, course association, duplicate SHA-256 detection, missing file indicators, and relinking workflow. |
| **`CourseWorkspace`** | **ADAPT** | Connect personal notes for this course, link assignment milestones to embedded PDF reader, add recent activity context, and add "View on Knowledge Map" button. |
| **`AdaStudyFolio`** | **ADAPT** | Transform into a full-fledged Personal Notes workspace: note creation, editing, deletion, course/subject organization, and citation/document page anchoring. |
| **`Unified Search`** | **IMPLEMENT** | Build a dedicated unified offline search engine across courses, documents, personal notes, assignment milestones, and text chunks. |
| **`Resume Workflow`** | **IMPLEMENT** | Persistent recent-activity tracker recording recently opened documents (with last-read page), notes, courses, and incomplete milestones. |
| **3D Office / Mascot Chat** | **LEAVE BEHIND** | Extraneous 3D office animations and ambient chatter do not belong in a serious, quiet personal academic learning workflow. Focus entirely on cartographic map, library, courses, notes, and search. |

---

## 4. Planned Engineering Steps

1. **Phase 1: Personal Academic Library**:
   - Enhance folder import preview to report supported/unsupported types, counts, and size.
   - Add non-destructive in-place reference confirmation.
   - Add duplicate detection via `file_sha256` content hashing.
   - Add missing/changed file detection and relink functionality.
2. **Phase 2 & 3: Course Workspace & Personal Notes**:
   - Bridge `ideas_vault` (`STUDY_NOTE`) directly into Course Workspace.
   - Support creating, editing, deleting notes and anchoring them to documents and PDF pages.
3. **Phase 4 & 5: Unified Offline Search & Resume Workflow**:
   - Implement single-query multi-entity search with source badges.
   - Implement persistent learning resume tracking.
4. **Phase 6 & 7: Knowledge Map Integration & Data Integrity**:
   - Wire map navigation from courses and notes; ensure existing databases remain compatible.
5. **Phase 8 & 9: Verification & Testing**:
   - Author comprehensive automated tests for folder import, courses, notes, search, resume, and data integrity.
