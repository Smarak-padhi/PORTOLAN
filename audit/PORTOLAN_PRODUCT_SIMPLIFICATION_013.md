# Portolan Work Loop 013: Product Simplification & Canonical Architecture Review

**Mission ID:** `PORTOLAN-ROADMAP-012`  
**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Execution Agent:** Antigravity  
**Date:** November 2026  
**Status:** Certified & Established  

---

## 1. Executive Summary

As Portolan evolved through autonomous loops 001 through 012, its capabilities expanded from basic cartographic node layouts to an advanced academic navigation system, including embedded PDF reading, deterministic concept discovery, source-grounded Socratic tutoring, and verifiable SQLite persistence.

However, rapid capability growth introduced architectural complexity: vestigial prototype navigation items, overlapping terminology (e.g., "Projects" vs. "Courses", "Sanctuary" vs. "Library", "Subjects" vs. "Coursework"), and cluttered vertical chrome.

In Work Loop 013, we enacted an explicit product simplification mandate:
> **Stop expanding the product. Start proving that the existing product deserves a place in the student's daily life.**

This review documents the consolidation of Portolan's user model into **Six Canonical Academic Destinations**, explaining what was eliminated, what was consolidated, and why the resulting interface feels calm, predictable, and purpose-built for serious study.

---

## 2. The Six Canonical Academic Destinations

Every capability in Portolan now maps cleanly into one of six primary destinations accessible from the slim 52px Instrument Spine (`InstrumentSpine.tsx`):

```
┌──────────────────────────────────────────────────────────────┐
│                    PORTOLAN COMPASS ROSE                     │
│                                                              │
│  [ 1. COURSES ]     Academic Hub, Workspaces, Milestones     │
│  [ 2. SESSIONS ]    Source-Grounded Socratic Tutoring        │
│  [ 3. LIBRARY ]     In-Place Academic Index, Search, PDFs    │
│  [ 4. DISCOVERY ]   Explainable Concept & Link Inbox         │
│  [ 5. MAP ]         Cartographic Chart & Wayfinding          │
│  [ 6. ADA_FOLIO ]   KaTeX Math Hub & Student Syntheses       │
│                                                              │
│                 TELEMETRY BEZEL (WAL / IPC)                  │
└──────────────────────────────────────────────────────────────┘
```

### Destination Breakdown:
1. **`COURSES` (Course Hub):**  
   The anchor of the student's academic semester. Organizes lectures, textbooks, problem sets, and assignment milestones by course (e.g., CS 170, CS 189, MATH 200). Serves as the natural entry point for daily study.
2. **`SESSIONS` (Learning Sessions):**  
   The interactive Socratic study hall. Provides multi-turn dialogue with tiered hints (Nudge, Strategy, Deep Help), citation validation against attached course PDFs, and inline personal reflection capture.
3. **`LIBRARY` (Personal Library):**  
   The zero-copy document repository. Indexes imported course directories directly from the local filesystem without duplicating files, providing offline FTS5 search and embedded PDF reading.
4. **`DISCOVERY` (Discovery Inbox):**  
   The student-controlled knowledge synthesizer. Identifies key academic topics across readings and suggests explainable, bidirectional connections between courses with exact textual evidence.
5. **`MAP` (Knowledge Map):**  
   The spatial cartographic chart. Visualizes concepts, citations, and courses as islands and rhumb-line connections, allowing intuitive topological exploration of academic knowledge.
6. **`ADA_FOLIO` (Ada Study Folio):**  
   The deep reading and mathematical manuscript surface. Renders formulas with native KaTeX, organizes personal notes, and formats study syntheses into clean, printable folios.

---

## 3. Pruned & Subsumed Legacy Concepts

To eliminate cognitive friction, early prototype concepts were systematically removed from the user chrome:

| Legacy Concept | Previous Prototype Role | Problem Identified | Consolidation in Release Candidate |
|---|---|---|---|
| **`SANCTUARY`** | Initial desktop sanctuary view from Gravitas v1 | Confused students with vague terminology and duplicated the Library's quiet reading mode. | Subsumed entirely by **`LIBRARY`** and **`COURSES`**. |
| **`SUBJECTS`** | Standalone folder tree for academic subjects | Created a duplicate hierarchy separate from "Courses" with conflicting UI selectors. | Merged unified data model into **`COURSES`**. |
| **`PROJECTS`** | Software-engineering project tracker from donor engine | Code/git project paradigm conflicted with coursework, problem sets, and academic deadlines. | Transformed into Course Assignment Milestones under **`COURSES`**. |
| **`STUDIO`** | Generic workspace surface | Vague branding that didn't describe what a student actually does there. | Partitioned into **`SESSIONS`** (active study) and **`ADA_FOLIO`** (deep synthesis). |
| **`GRAV_PROTOTYPE`** | Raw experimental workbench | Unfinished dev-facing controls exposed in user navigation. | Removed from primary navigation spine; available only in test harnesses. |

---

## 4. Architectural Simplification Metrics

| Metric | Before Simplification | After Simplification (RC-001) | Impact |
|---|---|---|---|
| **Spine Navigation Buttons** | 10 buttons (several duplicate icons) | **6 canonical destinations** | 40% reduction in chrome clutter; zero duplicate icons. |
| **Modal Interruptions during Study** | Blocking `window.prompt()` for notes | **Non-blocking inline synthesis card** | Zero UI freezes; preserves reading and tutoring context. |
| **Author Provenance Ambiguity** | Generic note tags | **Explicit `Student Synthesis` badging** | Clean distinction between human thoughts and AI explanations. |
| **Search Trapping** | Inconsistent escape/shortcut handling | **Unified `Ctrl+K` & focus restoration** | Frictionless lookup from any screen. |
| **Database Persistence Model** | Fragmented table access | **Unified SQLite schema in WAL mode** | Guaranteed ACID transactions and clean snapshot backups. |

---

## 5. Daily-Use Experience Assessment

By establishing the Six Canonical Destinations and eliminating extraneous concepts:
1. **Immediate Orientation:** When a student opens Portolan, they choose between *attending to a course*, *working through a problem in a session*, *searching their library*, *reviewing new discoveries*, *navigating the map*, or *reading their notes*. There is no ambiguity.
2. **Pedagogical Alignment:** The application's interface reinforces good study habits: read primary evidence, reflect in personal notes, engage with Socratic guidance, and connect ideas across courses.
3. **Calm Software:** Portolan avoids blinking notifications, intrusive popups, or demanding workflows. It remains an instrument that responds quietly and reliably to the student's curiosity.
