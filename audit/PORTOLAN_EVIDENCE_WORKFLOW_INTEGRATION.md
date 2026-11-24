# Portolan Evidence Workflow Integration Report

**Document ID:** `PORTOLAN-INTEG-001`  
**Mission Reference:** `PORTOLAN-ROADMAP-005` (Loop 006)  
**Status:** Verification Passed  
**Date:** 2026-11-24  

---

## 1. Executive Summary

This integration audit reviews the end-to-end evidence-first academic workflow across the Portolan knowledge map, SQLite persistence layer, embedded PDF reader, and intra-document navigation systems. 

Prior to Work Loop 006, the basic components functioned in isolation, but keyboard shortcuts collided between the reader and the underlying chart, focused elements were lost upon reader dismissal, and direct path ingestion bypassed the vault document boundary. These defects have been resolved and empirically verified through automated test suites.

---

## 2. Verified Complete User Journeys

### Journey A: Map to Evidence & Preserved Chart State
1. **Discovery**: A student browses a course or subject continent on the Portolan chart.
2. **Provenance Traversal**: The student clicks a document card or an anchored citation waypoint.
3. **Reader Surface Launch**: `openPdfReader(documentId, pageNumber, title, sourcePath, citation)` is invoked.
4. **Binary Resolution**: The main process retrieves the verified disk path from SQLite `course_documents`, checks security boundaries, and returns the byte stream.
5. **Accurate Page Indexing**: The reader immediately navigates to the cited page (strictly 1-based indexing, `1 <= page <= numPages`).
6. **Citation Grounding**: If the excerpt matches the text layer on the page, the tokens are highlighted with precision; if scanned or drifted, the excerpt is displayed in the Evidence Panel without fabricated bounding boxes.
7. **Chart Return (`Esc`)**: Dismissing the reader restores the student's exact cartographic coordinates (`scale`, `panX`, `panY`), place selection, navigation history trail, and keyboard focus to the invoking control.

### Journey B: In-Document Search & Intra-Document Navigation
1. **Direct Document Inspection**: Opening a PDF allows direct reading.
2. **In-Document Search**: Tapping `Ctrl+F` reveals the search input. Multi-page scanning streams results asynchronously.
3. **Match Stepping**: `Enter` / `Shift+Enter` jumps between matches across pages.
4. **Waypoints Index**: The Evidence Panel displays all other known citation waypoints in the vault for that document.
5. **Intra-Document Hop**: Clicking an alternate waypoint jumps to that cited page immediately without re-reading disk bytes or reloading the PDF.js document.
6. **Search Position Recovery**: Stepping search matches immediately returns to the search match sequence.

### Journey C: Cross-Document Learning & Provenance Distinction
1. **Cross-Document Waypoint Traversal**: While exploring a citation in Document A (e.g. Calculus), the student follows a conceptual connection to Document B (e.g. Deep Learning).
2. **Context Switching**: The reader transitions to the destination document and page with appropriate metadata.
3. **History Traversal**: Back/forward navigation retains the exploration path (`Doc A Citation -> Doc B Citation`).
4. **Provenance Integrity**: The interface maintains strict distinctions between:
   - Primary source citations (`CITATION`, `ACADEMIC_PAGE`).
   - System-derived conceptual links (`system`).
   - User-created annotations and connections (`user`).

---

## 3. Integration Defects Identified & Fixed

| Component | Defect Discovered | Root Cause | Resolution Implemented | Test Coverage |
| :--- | :--- | :--- | :--- | :--- |
| `PortolanCartographicWorkspace` | Keyboard shortcut collision | `handleKeyDown` in workspace intercepted arrow keys (`ArrowRight`, `ArrowLeft`) even when PDF reader overlay was open, turning map nodes underneath while turning PDF pages. | Added active reader guard `if (isPdfReaderOpen) return` at the top of workspace keydown listener and added `isPdfReaderOpen` to hook dependencies. | `evidence-workflow-integration.test.ts` |
| `PortolanCartographicWorkspace` | Focus loss on reader dismissal | When reader closed, keyboard focus was discarded to `<body>`, requiring mouse re-click. | Added `lastFocusedElementRef` tracking `document.activeElement` upon opening and restoring `.focus()` upon `closePdfReader()`. | `evidence-workflow-integration.test.ts` |
| `PortolanEmbeddedPdfReader` | Unsafe path fallback | In Loop 005, reader attempted `bridge.readDocumentBinary(sourcePath)` if `documentId` failed, violating IPC trust boundary. | Removed renderer-side path fallback; reader strictly queries by authoritative `documentId`. | `pdf-ipc-security.test.ts` |
| `PortolanEmbeddedPdfReader` | Silent search failure | Search input showed empty feedback when query yielded zero matches. | Added clear `No matches found` indicator with `tokens.textMuted` when query is non-empty and scan completes. | `PortolanEmbeddedPdfReader.tsx` |

---

## 4. Remaining Workflow Gaps & Next Milestones

1. **Inline Note Anchoring**:
   - Students currently view read-only citation excerpts. Future milestone: allow students to anchor custom notes to specific pages without modifying the underlying PDF binary.
2. **Coursework Assignment Rubric Alignment**:
   - Provide direct linking between Assignment Breaker milestones and specific syllabus/handout pages in the embedded reader.
