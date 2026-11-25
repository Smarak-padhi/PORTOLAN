# Portolan — Search, Library & Course Usability Review
**Mission ID:** `PORTOLAN-ROADMAP-010`  
**Phase:** 4 — Usability of Core Daily Workflows  
**Date:** 2026-11-25  
**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  

---

## 1. Universal Offline Search Usability

### Feature Assessment
Portolan's Universal Search (`UnifiedSearchModal.tsx`) operates 100% offline via SQLite FTS5, querying courses, document files, indexed chunks, student study notes, assignment milestones, and citations simultaneously.

### Usability Evaluation Findings
1. **Discoverability & Access:**
   - Bound to `Ctrl+P` (standard editor command palette shortcut) and accessible via the global header button.
   - Enhanced in Loop 011 to also trigger on `Ctrl+K` outside the map view.
2. **Result Distinguishability:**
   - Every result item displays an explicit kind tag: `[COURSE]`, `[DOC]`, `[NOTE]`, `[MILESTONE]`, `[CITATION]`.
   - Results display parent course badges and file provenance (e.g. `clrs_ch4.pdf • Page 73`).
3. **Keyboard Ergonomics:**
   - Arrow keys (`ArrowDown`, `ArrowUp`) navigate results; `Enter` opens the selected item; `Escape` immediately dismisses.
   - Zero focus trapping bugs when dismissing.
4. **Navigation Precision:**
   - Selecting a course opens `CourseWorkspace`.
   - Selecting a document opens the course document reader.
   - Selecting a study note opens `AdaStudyFolio` with the target note loaded.

---

## 2. Personal Library Usability

### Feature Assessment
The Personal Library (`LibraryView.tsx`) allows students to bring in existing folders of academic PDFs and Markdown notes.

### Integrity & Trust Invariants
- **Non-Destructive Invariant:** Original files are never modified, renamed, moved, or deleted. Portolan references files in place.
- **Integrity Tracking:** Displays SHA-256 integrity verification, folder root status (`ACTIVE`, `MISSING`, `SCANNING`), and indexed chunk counts.
- **Duplicate Prevention:** Documents with identical SHA-256 hashes are detected transparently, preventing double-indexing of textbook duplicates across folders.
- **Progress Feedback:** Large multi-hundred-page folder scans show per-file progress meters and chunk counts.

---

## 3. Course Workspace Usability

### Feature Assessment
The Course Workspace (`CourseWorkspace.tsx`) is the primary home for a student's enrolled courses (e.g., `CS 170: Efficient Algorithms`).

### Usability Observations & Improvements
1. **Unified Navigation Tabs:**
   - **Documents Tab:** Lists all course PDFs with page count, file size, extraction status, and quick read button.
   - **Study Notes Tab:** Displays notes specifically tagged or associated with this course, with instant creation trigger.
   - **Assignments & Milestones:** Breaks down assignments into student deliverables with progress checkboxes.
2. **Socratic Session Launch Point:**
   - Course header contains a prominent button: `[Start Learning Session]`.
   - Clicking this automatically pre-configures a session with `courseId`, `courseName`, and mode `CONCEPT`, eliminating manual setup.
3. **Empty States with Helpful Guidance:**
   - Empty courses clearly state: *"No course documents imported yet"* with a 1-click button to *"Import Course Folder"* or *"Attach PDF Document"*.
