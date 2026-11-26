# PORTOLAN — SHOWCASE READINESS 014
## Coherent Showcase Demo Scenario

**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Showcase Date:** 5 December 2026  
**Audience:** College faculty and students  
**Format:** Live desktop application demonstration + presentation

---

## 1. Synthetic Student Persona

- **Name:** Aarav (synthetic showcase profile)
- **Program:** B.Tech Computer Science & Engineering, 2nd Year (Semester 4)
- **Career Direction:** Software Engineering (preparing for private-sector placements; exploring AI/ML)
- **Career Certainty:** `Leaning towards` (Software Engineering) / `Exploring` (AI/ML)
- **Current Courses:**
  - `CS201`: Data Structures & Algorithms (DSA)
  - `CS202`: Database Management Systems (DBMS)
  - `MA201`: Discrete Mathematics & Linear Algebra
- **Personal Software Project:** *CampusQuery* — a local CLI/web query engine indexing personal study notes (links DBMS indexing + DSA trees).

---

## 2. End-to-End Live Demo Flow & Readiness Mapping

Each step is tagged with its exact implementation status based on RC-001 inspection:
- `[WORKS IN RC-001]` — Ready today without code changes.
- `[WORKS AFTER P0/P1 FIX]` — Existing feature that needs a targeted reliability/wiring fix before Dec 5.
- `[REQUIRES P2 IMPLEMENTATION]` — Small, safe Personal Compass + Contextual Learning slice.
- `[FUTURE / P3 CONCEPT]` — Presented conceptually on slides / Map without fabricated live metrics.

| Step | Surface | Live Demo Action | Expected Audience Takeaway | Status |
|---|---|---|---|---|
| **1. Orient** | **Personal Compass** (Drawer from `COURSES`) | Open Aarav's Personal Compass: B.Tech CSE 2nd Year, Goal: Private-Sector Placement, Exploring AI/ML, Known: C++/Python/Arrays, Want to learn: B+ Trees, Graph DP, Embeddings. Show **"User-Provided • Local Only"** badge & toggle. | Portolan knows *who* the student is because the student explicitly told it—no hidden profiling or forced career track. | `[REQUIRES P2 IMPLEMENTATION]` |
| **2. Organize Courses** | **COURSES** (`CourseHub` -> `CourseWorkspace`) | Open `CS202: DBMS` and `CS201: DSA`. Show imported lecture PDFs (`BPlus_Trees_Lecture.pdf`, `Graph_Algorithms.pdf`), run instant FTS5 search for `"B+ Tree"`, and view an assignment's milestone breakdown. | Coursework, PDFs, and milestones live in one calm, searchable local workspace. | `[WORKS IN RC-001]` |
| **3. Index Files In-Place** | **LIBRARY** (`LibraryView`) | Show Aarav's local `D:\StudyMaterials` folder indexed in-place without moving or copying files. Search `"WAL"` or `"Dijkstra"` and see safe FTS5 snippets. | Zero lock-in: Portolan indexes where files already live on Windows. | `[WORKS IN RC-001]` (OS open) / `[WORKS AFTER P0/P1 FIX]` (in-app PDF open) |
| **4. Discover Connections** | **DISCOVERY** (`DiscoveryInboxView`) | Run/show Discovery results linking `CS202 (DBMS B+ Trees)` ↔ `CS201 (DSA Balanced Trees)` with exact evidence excerpts. Accept one connection; click **"Open PDF"** on the evidence. | Connections are explainable, evidence-backed, and student-approved—never opaque black-box magic. | `[WORKS IN RC-001]` (Accept) / `[WORKS AFTER P0/P1 FIX]` (PDF page jump) |
| **5. Navigate the Map** | **MAP** (`PortolanCartographicWorkspace`) | Switch to Knowledge Map. Inspect the `CS202` course node, `B+ Trees` document, and accepted connection rhumb line. Open **Embedded PDF Reader** directly to the cited page. | Spatial cartography turns isolated folders into a navigable map of what the student knows. | `[WORKS IN RC-001]` (from Map) / `[WORKS AFTER P0/P1 FIX]` ("View on Map" from Course) |
| **6. Socratic Session (Personalized)** | **SESSIONS** (`LearningSessionWorkspace`) | Start/resume a session in `CS202: DBMS`: *"Why do databases use B+ Trees instead of binary search trees?"* Show: (a) `[Document, p. X]` clickable citation jumping to the exact PDF page, (b) `SOURCE_GROUNDED` badge, (c) explanation connecting to Aarav's placement/DSA background. Toggle Compass OFF briefly to show contrast, then save an inline **Student Synthesis** note. | AI acts as a Socratic TA grounded in the student's actual PDFs, adapting analogies to their goals without ever overriding citations or giving away homework answers. | `[REQUIRES P2 IMPLEMENTATION]` (Compass framing) + `[WORKS AFTER P0/P1 FIX]` (citation PDF page jump) |
| **7. Study Notes** | **ADA_FOLIO** (`AdaStudyFolio`) | Open Aarav's saved synthesis note with KaTeX math rendering (`$\mathcal{O}(\log_M N)$`) and Obsidian Markdown export. | Student-owned notes stay clean, mathematical, and portable. | `[WORKS AFTER P0/P1 FIX]` (hide/toggle hardcoded sample notes) |
| **8. Project Momentum (Concept)** | **MAP** (`PROJECT` node) + **Presentation Slide** | Point to Aarav's *CampusQuery* `PROJECT` waypoint on the Map linking to `CS202` & `CS201`. Explain the P3 roadmap for transparent momentum states (`Moving forward`, `Progress slowing`, `Needs attention`, `Intentionally paused`) without burnout scores. | Honest engineering: Portolan shows what is built today and why longitudinal momentum requires real event history rather than synthetic scores. | `[FUTURE / P3 CONCEPT]` |

---

## 3. Demo Pre-Seeding & Safety Plan

- Run the showcase using a **dedicated isolated data root** (`PORTOLAN_DATA_ROOT=C:\...\portolan-showcase-data`) containing synthetic B.Tech CSE 2nd-year PDFs, notes, and courses—**never** touching real personal student data in `%APPDATA%`.
- Pre-verify local Ollama (or configured provider) model availability before stepping on stage, and keep a fallback recording/offline-ready state if campus Wi-Fi is unavailable (all features except live LLM generation are 100% offline).
