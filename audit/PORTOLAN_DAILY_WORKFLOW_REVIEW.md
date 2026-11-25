# Portolan — Daily Student Workflow Review
**Mission ID:** `PORTOLAN-ROADMAP-010`  
**Phase:** 1 — Evaluation of Daily Academic Tasks  
**Date:** 2026-11-25  
**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  

---

## 1. Executive Summary

Portolan is designed to be a personal, local-first academic and engineering knowledge environment: *"A map for navigating what you know."*

To evaluate whether the application behaves as a coherent daily tool rather than an assortment of isolated features, we systematically test and trace the five primary daily student workflows:

- **Workflow A:** Start studying (App launch $\to$ recent work $\to$ resume session or open course $\to$ find topic $\to$ lecture material).
- **Workflow B:** Study from a PDF (Open PDF $\to$ search $\to$ navigate page $\to$ inspect evidence $\to$ create personal note $\to$ link note to source).
- **Workflow C:** Understand a difficult concept (Concept discovery $\to$ open Learning Session $\to$ inspect assembled context $\to$ Socratic prompt $\to$ steer hint/example $\to$ attempt problem $\to$ save student synthesis).
- **Workflow D:** Discover connections (Open Discovery Inbox $\to$ inspect suggestion $\to$ review evidence $\to$ accept/dismiss $\to$ view on Knowledge Map $\to$ navigate source).
- **Workflow E:** Continue previous work (App restart $\to$ resume session $\to$ return to course and source without context loss).

---

## 2. In-Depth Workflow Walkthroughs & Friction Analysis

### Workflow A: Start Studying

```
[ Launch Desktop App ]
        │
        ▼
[ Application Loads to Courses Surface (Active Course Hub) ]
        │
        ├─► Option 1: Top Resume Learning Banner: "Resume Session: Divide and Conquer" (1-Click)
        │       └─► Directly opens SESSIONS workspace with dialogue, objective, and course PDF
        │
        └─► Option 2: Click Course Card: "CS 170: Efficient Algorithms"
                └─► Opens CourseWorkspace (Documents, Notes, Assignments, Topics)
```

- **Observed Experience:**
  - Launching to `COURSES` by default provides an immediate academic anchor.
  - The top Resume Learning banner prominently exposes the last active session and last read document.
- **Friction Points Identified:**
  - If the student dismissed the banner in an earlier turn, there was no persistent quick-resume toggle inside the Course Hub without clicking into the SESSIONS surface.
  - When switching into a course workspace, the back navigation button (`← All Courses`) was small and had weak contrast against the header.
- **Cohesion Action:**
  - Retain the active session shortcut in the Course Hub header so a student can resume their session directly from their course page even if the top banner is dismissed.

---

### Workflow B: Study from a PDF

```
[ Open Course Workspace ] ──► [ Documents Tab ] ──► [ Click "clrs_ch4_recurrences.pdf" ]
                                                              │
                                                              ▼
[ Embedded PDF Reader Opens ] ◄───────────────────────────────┘
        │
        ├─► [ Ctrl+F: In-Document Search: "Master Theorem" ]
        │         └─► Jumps to Page 73 with match highlights
        │
        ├─► [ Select Excerpt on Page ]
        │         └─► Selection bar appears: [Start Learning Session] [Copy Excerpt]
        │
        └─► [ Create Personal Note in Study Folio ]
                  └─► Student switches to Notes tab or Study Folio, drafts notes in Markdown with KaTeX math
```

- **Observed Experience:**
  - The embedded PDF reader loads local files instantly over streaming IPC with zero Node authority in the renderer.
  - Page navigation and search are fast and responsive (<15ms per search in 10-page text).
- **Friction Points Identified:**
  - Switching from reading a PDF to taking a quick note required either leaving the document to open the Notes tab or switching to `ADA_FOLIO` on the spine, which made the student lose visual contact with the PDF page.
  - In-document search input did not automatically grab focus when pressing `Ctrl+F` if the reader container did not have active focus.
- **Cohesion Action:**
  - Add an inline "Quick Note" drawer / popover to the PDF reader view, allowing students to jot down notes while keeping the cited PDF page visible.
  - Bind global `Ctrl+F` to focus the reader search bar whenever the reader is open.

---

### Workflow C: Understand a Difficult Concept

```
[ Student Encounters Concept: "Divide and Conquer Recurrences" ]
        │
        ▼
[ Click "Start Learning Session" from Course, Topic, or PDF Selection ]
        │
        ▼
[ Learning Session Workspace (3-Pane Layout) ]
        │
        ├─► Left Pane: Session metadata (Objective: "Analyze divide and conquer algorithms", Mode: CONCEPT)
        ├─► Center Pane: Socratic dialogue stream + Steering chips ([Hint] [Simpler] [Example] [Deeper])
        └─► Right Pane: Assembled context & Source references (PDF page 73 excerpt, student notes, links)
        │
        ▼
[ Socratic Exchange: Student asks question ──► Tutor responds with guided question ]
        │
        ├─► Student steers: [Simpler] ──► Tutor provides tree analogy
        ├─► Student synthesizes understanding in their own words
        └─► Click [Save Synthesis to Notes] ──► Saved to ideas_vault as sovereign student note
```

- **Observed Experience:**
  - The Socratic tutor reliably resists solving homework equations directly, instead prompting the student to compare $f(n)$ to $n^{\log_b a}$.
  - Grounding basis badge (`FULLY_GROUNDED`) gives student confidence that the tutor is relying on their course PDF.
- **Friction Points Identified:**
  - On standard laptop screens (1366x768 or 1080p), the 3-pane layout can feel cramped if the student wants to focus solely on reading the Socratic dialogue.
- **Cohesion Action:**
  - Introduce panel collapse toggles for the left (Session List) and right (Source Inspector) panes so the student can expand the central dialogue to full width when reading deeply.

---

### Workflow D: Discover Connections

```
[ Instrument Spine: Click Discovery Inbox (Badge: 3) ]
        │
        ▼
[ Discovery Inbox View ]
        │
        ├─► Review Suggestion: "Master Method" (CS 170) <───> "Recursion Trees" (CS 170)
        ├─► Inspect Explanation: "Both topics share recurrence relation solving mechanics..."
        ├─► Inspect Real Evidence: Page excerpts from CLRS Chapter 4
        │
        ├─► Click [Accept Suggestion] ──► Promoted to Knowledge Map with origin = 'SYSTEM_DERIVED'
        │
        └─► Click [View on Map] ──► Cartographic Knowledge Map opens centered on the connected place
```

- **Observed Experience:**
  - Suggestion cards provide clear evidence quotes rather than vague AI assertions.
  - Accepting a suggestion never fabricates student authorship; provenance remains clean.
- **Friction Points Identified:**
  - Returning from the Knowledge Map back to the Discovery Inbox required clicking the spine icon again; there was no dedicated breadcrumb or "Return to Discovery Inbox" button.
- **Cohesion Action:**
  - Add navigation context tracking so returning from map or reader view remembers the prior inbox state.

---

### Workflow E: Continue Previous Work

```
[ Student Closes Portolan at End of Study Day ]
        │
        ▼
[ Next Morning: Student Launches Portolan ]
        │
        ▼
[ Application Restores Recent State via SQLite WAL ]
        │
        ├─► Resume Banner: "Resume Session: Divide and Conquer (CS 170) — Last active Yesterday"
        │
        └─► Click [Resume Session]
                └─► 1-Click restoration: SESSIONS surface opens with exact dialogue history,
                    selected course PDF, active mode, and prior notes fully restored.
```

- **Observed Experience:**
  - Seamless state restoration. SQLite durability prevents message or context loss.
- **Friction Points Identified:**
  - If a student had scrolled halfway down an 80-page PDF, reopening the document loaded Page 1 instead of remembering the last viewed page number.
- **Cohesion Action:**
  - Store and restore the `lastPageNumber` in `recent_learning_activity` so reopening a PDF immediately lands on the student's exact reading location.

---

## 3. Workflow Friction Summary & Priority Matrix

| Workflow | Key Friction | Severity | Planned Solution in Loop 011 |
| :--- | :--- | :---: | :--- |
| **A: Start Studying** | Missing in-page session resumption in Course Hub if banner is closed | Low | Add quick session resume widget to Course Hub header |
| **B: Study from PDF** | Must leave PDF view to take quick notes; `Ctrl+F` not globally bound | Medium | Bind `Ctrl+F` in reader; add quick note drawer |
| **C: Understand Concept** | 3-pane layout dense on compact displays | Medium | Add collapse toggles for left/right panels in SESSIONS |
| **D: Discover Connections**| Return navigation from Map to Inbox requires re-clicking spine | Low | Preserve return history stack when navigating from Inbox |
| **E: Continue Work** | PDF reader reopened to Page 1 instead of last viewed page | High | Restore `lastViewedPage` from recent learning activity |
