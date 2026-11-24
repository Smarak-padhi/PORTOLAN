# Portolan Course Workspace Specification
## The Academic Hub: Coursework, Notes, Milestones, and Map Traversal

**Mission ID:** `PORTOLAN-ROADMAP-006`  
**Document Ref:** `audit/PORTOLAN_COURSE_WORKSPACE_SPEC.md`  
**Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Date:** 2026-11-24  
**Status:** Approved & Implemented  

---

## 1. Purpose & Design Goals

The Course Workspace (`apps/desktop/src/renderer/components/courses/CourseWorkspace.tsx`) is the central operational hub for a student's daily coursework. It bridges four previously fragmented contexts:

1. **Coursework Documents:** Syllabi, lecture notes, textbook chapters, problem sets.
2. **Personal Study Notes:** Personal thoughts, derivations, questions, and revision summaries written by the student.
3. **Assignment Milestones:** Actionable deadlines, deliverables, and evidence-backed requirements.
4. **Cartographic Knowledge Map:** Direct visual entry into the Portolan knowledge chart representing this course's concepts, connections, and places.

---

## 2. Feature Breakdown

### 2.1 Coursework Documents Integration
- Displays all documents associated with `courseId` via folder roots or individual assignments.
- Shows file metadata (format, size, last modified, integrity status).
- One-click click-through launches the embedded local PDF reader at page 1 (or last-viewed page).
- Integrity warning indicator appears if an underlying document is missing on disk.

### 2.2 Course Study Notes
- Dedicated "Study Notes" tab embedded directly in the course view.
- Provides inline note authoring with title and markdown content.
- Automatically tags new notes with:
  - Course Code (e.g. `CS182`)
  - Tag: `study-note`
  - Subject: Course title (e.g. `Deep Learning`)
- Automatically records note creation to `recent_learning_activity` so the student can resume it immediately.
- Lists all existing study notes for this course with title, timestamp, and preview snippet.

### 2.3 Assignment Milestones & Evidence Navigation
- Displays milestone breakdowns from `student_assignment_plans`.
- Tracks completion status (`TODO`, `IN_PROGRESS`, `DONE`).
- Each milestone with associated source documents features an "Inspect Evidence" button that opens the local PDF reader at the exact citation page.

### 2.4 Cartographic Map Linkage
- Prominent "View on Map" button in the course header.
- Instantly navigates to Portolan's cartographic knowledge workspace (`activeView = 'MAP'`).
- Sets viewport focus and selection directly to the course's corresponding cartographic place (e.g., `place-course-cs182`), revealing connected concepts, prerequisites, and milestone waypoints.
