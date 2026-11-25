# Portolan — Application Navigation & Information Architecture

**Mission ID:** `PORTOLAN-ROADMAP-010`  
**Phase:** 2 — Coherent Navigation & Information Architecture  
**Date:** 2026-11-25  
**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  

---

## 1. Information Architecture Principles

Portolan is governed by five architectural pillars:
1. **Places:** Courses, topics, documents, notes, and milestones have distinct physical cartographic identities.
2. **Connections:** Relationships between concepts are evidence-backed, explainable, and respect strict provenance.
3. **Navigation:** Moving between materials must feel fluid and natural; context is never discarded when switching surfaces.
4. **Provenance:** Every fact, citation, link, and note clearly distinguishes student authorship from source text and AI assistance.
5. **Learning:** All features serve the primary goal: helping students understand, reason about, and explain their coursework.

---

## 2. Navigation Hierarchy Refinement

### The Problem in Baseline HEAD
The `InstrumentSpine` currently exposes 11 distinct surface modes in a single vertical strip:
1. `MAP` (Knowledge Map)
2. `SANCTUARY` (Personal Field Journal)
3. `COURSES` (Course Hub)
4. `LIBRARY` (Personal Library)
5. `DISCOVERY` (Discovery Inbox)
6. `SESSIONS` (Learning Sessions)
7. `ADA_FOLIO` (Study Folio)
8. `SUBJECTS` (Academic Subjects Tree)
9. `PROJECTS` (Engineering Projects Tree)
10. `STUDIO` (2D Living Studio)
11. `GRAV_PROTOTYPE` (Mascot Inspector)

This creates **three competing mental models**:
- **Academic Model:** Courses $\to$ Documents $\to$ Topics $\to$ Sessions $\to$ Notes.
- **Topological Model:** Map $\to$ Places $\to$ Connections $\to$ Citations.
- **Legacy Donor Model:** Studio mascots, Sanctuary journal, and abstract Tree explorers.

### The Refined, Streamlined Information Architecture

We establish a clean, student-centric 3-tier hierarchy that preserves all underlying functionality while prioritizing daily academic tasks:

```
┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
│  INSTRUMENT SPINE (Streamlined Primary Navigation)                                               │
├──────────────────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                                  │
│  [🧭 PORTOLAN EMBLEM]   ────────► Jump to Cartographic Knowledge Map                             │
│                                                                                                  │
│  ── PRIMARY ACADEMIC CORE ──                                                                     │
│  [📖 COURSES]           ────────► Course Workspaces, Documents, Notes, Assignments (Default)     │
│  [📚 LIBRARY]           ────────► In-place Filesystem Index, Folder Scanner, File Integrity      │
│  [🎓 SESSIONS]          ────────► Source-Grounded Socratic Learning Sessions (3-Pane Workspace)  │
│  [✨ DISCOVERY]          ────────► Concept Discovery Inbox, Evidence Review, Cross-Course Bridges │
│  [🗺️ MAP]                ────────► Cartographic Wayfinding, Topological Concept Chart             │
│  [📝 NOTES (FOLIO)]     ────────► Sovereign Study Folio, Markdown Editor, KaTeX, Flashcards     │
│                                                                                                  │
│  ── CONSOLIDATED TOOLS ──                                                                        │
│  [⚙️ WORKSPACES / MORE] ────────► Secondary Surfaces (Explorer, Sanctuary, Studio)                │
│                                                                                                  │
│  ── FOOTER CONTROLS ──                                                                           │
│  [Theme Toggle]         ────────► Slate (Dark) / Vellum (Parchment Light)                        │
│  [Dialogue Flap]        ────────► Fold/Unfold 300px Assistant Flap                               │
│  [Telemetry Status]     ────────► SQLite WAL & IPC Authority Status                              │
│                                                                                                  │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Global Wayfinding & Keyboard Navigation

To prevent students from getting lost or trapped in modal states, Portolan establishes global keyboard wayfinding contracts:

| Key Binding | Target Surface / Action | Scoping & Trapping Rule |
| :--- | :--- | :--- |
| **`Ctrl+P`** | Universal Search Modal | Globally accessible across all surfaces; ignores keypress if active inside a `textarea` or text `input`. |
| **`Ctrl+K`** | Quick Map Filter / Search | When on `MAP` surface, focuses the topological place search. Across other surfaces, opens Universal Search. |
| **`Ctrl+F`** | In-Document PDF Search | When Embedded PDF Reader is visible, focuses the PDF search bar. |
| **`Escape`** | Close Modal / Drawer / Reader | Dismisses top-level overlay: Search Modal $\to$ Socratic Drawer $\to$ PDF Reader $\to$ Dialogue Flap. Restores previous focus. |

---

## 4. Context Preservation Across Surface Transitions

A critical usability rule: **Never discard a student's working context during surface transitions.**

### Navigation State Matrix

| Source Context | Transition Trigger | Destination Surface | Context Preservation Behavior |
| :--- | :--- | :--- | :--- |
| **Course Workspace** | Click "View on Map" | `MAP` | Focuses the course's geographic node on the chart; sets `returnSurface = 'COURSES'`. |
| **Learning Session** | Click citation badge: `[clrs_ch4.pdf, p. 73]` | `MAP` (Embedded PDF) | Opens PDF to Page 73; displays prominent top bar: `← Return to Learning Session`. |
| **Discovery Inbox** | Click "Inspect on Map" | `MAP` | Centers the relationship link; displays top bar: `← Return to Discovery Inbox`. |
| **Universal Search** | Select search result (document) | `COURSES` | Navigates directly to the parent course, selects the document, and opens its reader tab. |

---

## 5. View Evaluation Matrix: Keep vs. Consolidate

| Surface Mode | Decision | Implementation in Work Loop 011 |
| :--- | :---: | :--- |
| `COURSES` | **KEEP (CORE)** | Preserved as primary home surface. Enhanced Course Hub with quick session resumption. |
| `LIBRARY` | **KEEP (CORE)** | Preserved as in-place filesystem authority. Clear status for linked folders. |
| `SESSIONS` | **KEEP (CORE)** | Preserved as dedicated 3-pane Socratic learning workspace with collapsible sidebars. |
| `DISCOVERY` | **KEEP (CORE)** | Preserved as student review inbox with evidence verification and provenance guarantees. |
| `MAP` | **KEEP (CORE)** | Preserved as topological wayfinding surface with smooth zoom and place focus. |
| `ADA_FOLIO` | **KEEP (CORE)** | Preserved as sovereign personal notes workspace. |
| `SUBJECTS` / `PROJECTS` | **CONSOLIDATE** | Accessible via "More Workspaces" secondary trigger or directly from Course Hub. |
| `SANCTUARY` | **CONSOLIDATE** | Accessible via secondary tools without crowding the academic primary spine. |
| `STUDIO` / `GRAV_PROTOTYPE`| **CONSOLIDATE** | Kept intact in codebase, accessible via secondary developer/companion menu. |
