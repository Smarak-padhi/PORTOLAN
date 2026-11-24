# Portolan Unified Offline Search Specification
## Multi-Entity Instant Exploration Engine

**Mission ID:** `PORTOLAN-ROADMAP-006`  
**Document Ref:** `audit/PORTOLAN_UNIFIED_SEARCH_SPEC.md`  
**Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Date:** 2026-11-24  
**Status:** Approved & Implemented  

---

## 1. Architecture & Principles

Portolan's unified search is an offline multi-entity discovery engine that queries across:
1. **Courses** (`courses` table)
2. **Documents & Library Files** (`course_documents` and `library_files` tables)
3. **Personal Study Notes** (`ideas_vault` where `collection = 'STUDY_NOTE'`)
4. **Assignment Milestones** (`student_assignment_plans` table)
5. **Citations & Document Chunks** (`document_chunks_fts` FTS5 table)

### Invariants:
- **Zero Cloud Dependence:** All queries execute in-process via SQLite `LIKE` and `FTS5` full-text search.
- **Sub-10ms Latency:** Local execution ensures near-instantaneous keystroke response times (benchmarked at 1-4ms).
- **Universal Shortcut:** Accessible application-wide via `Ctrl+P` (or `Ctrl+K`) modal dialog.

---

## 2. Query Pipeline & Scoring Model

```mermaid
flowchart LR
    UserInput["User Keystroke in Ctrl+P Modal"] --> Sanitizer["FTS5 & LIKE Sanitizer"]
    Sanitizer --> CQ["Courses Query"]
    Sanitizer --> DQ["Documents Query"]
    Sanitizer --> NQ["Study Notes Query"]
    Sanitizer --> MQ["Milestones Query"]
    Sanitizer --> FTSQ["Citations FTS5 Match"]

    CQ --> Aggregator["Result Aggregator & Normalizer"]
    DQ --> Aggregator
    NQ --> Aggregator
    MQ --> Aggregator
    FTSQ --> Aggregator

    Aggregator --> Scorer["Relevance Scorer & Ranker"]
    Scorer --> CategoryFilter["Category Filter (ALL / COURSES / DOCUMENTS / NOTES / MILESTONES / CITATIONS)"]
    CategoryFilter --> Renderer["UnifiedSearchModal Display"]
```

### Scoring Weights:
- **Course Code Exact/Prefix Match:** Score `1.0`
- **Study Note Title Match:** Score `0.95`
- **Document Name Match:** Score `0.90`
- **Milestone Match:** Score `0.85`
- **Study Note Body Match:** Score `0.75`
- **Citation FTS5 Snippet Match:** Score `0.70`

---

## 3. Keyboard Navigation & Routing Contracts

1. **Global Trigger:** `Ctrl+P` or `Ctrl+K` toggles `UnifiedSearchModal` from anywhere in Portolan.
2. **Arrow Key Navigation:** `ArrowDown` / `ArrowUp` cycles through highlighted results without leaving the input field.
3. **Enter Key Selection:**
   - If selected item is a **Course**: Routes to `CourseWorkspace` (`activeView = 'COURSES'`).
   - If selected item is a **Document**: Opens local PDF reader at page 1.
   - If selected item is a **Citation**: Opens local PDF reader directly at `pageNumber` with excerpt highlight.
   - If selected item is a **Note**: Opens `AdaStudyFolio` focused on note editor.
   - If selected item is a **Milestone**: Opens `CourseWorkspace` with Assignment view.
4. **Escape Key:** Closes modal and restores focus to previous active element.
