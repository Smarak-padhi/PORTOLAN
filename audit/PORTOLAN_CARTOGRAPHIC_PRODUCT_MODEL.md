# Portolan Cartographic Product Model
**Document Version:** 1.0.0  
**Status:** Approved Architecture Contract  
**Mission ID:** `PORTOLAN-ROADMAP-002`

---

## 1. Defining Philosophy

> **"Portolan is a map for navigating what you know — not a vault that owns your information."**

Most personal knowledge management (PKM) and AI workspace tools fall into one of five traps:
1. **The Siloed Vault:** Demands that you move all files into a proprietary database or folder, losing connection to system tools and git repos.
2. **The Chatbot Wrapper:** Treats knowledge as an ephemeral conversation transcript where you ask questions and blindly trust answers.
3. **The Graph Toy:** Renders thousands of bouncing physics spheres that look visually dramatic in screenshots but are impossible to navigate or read.
4. **The Rigid Student Planner:** Imposes calendar templates and task checklists that treat coursework as bureaucratic obligations rather than conceptual mastery.
5. **The Folder Bureaucracy:** Forces deep, brittle directory trees where moving a file breaks relationships and contexts.

Portolan rejects these paradigms. It acts as a **nautical portolan chart**: an navigational instrument that leaves files, notes, courses, and repositories exactly where they belong in the local filesystem, but plots the conceptual rhumb lines, spatial anchorages, and topological routes connecting them.

---

## 2. The Four Pillars of the Cartographic Model

```
 ┌──────────────────────────────────────────────────────────┐
 │                        PORTOLAN                          │
 │                   CARTOGRAPHIC SYSTEM                    │
 └─────────────┬──────────────────────────────┬─────────────┘
               │                              │
       ┌───────▼───────┐              ┌───────▼───────┐
       │   A. PLACES   │              │ B. CONNECTIONS│
       │ (Context Hubs)│              │ (Rhumb Lines) │
       └───────┬───────┘              └───────┬───────┘
               │                              │
       ┌───────▼───────┐              ┌───────▼───────┐
       │ C. NAVIGATION │              │ D. PROVENANCE │
       │ (Wayfinding)  │              │ (Coordinates) │
       └───────────────┘              └───────────────┘
```

### A. Places (Context Anchorages)
A **Place** is a meaningful conceptual or physical context in the user's intellectual territory. Places are not raw files; they are named entities that anchor understanding.

Portolan categorizes Places into six primary archetypes:
1. **`COURSE`**: An academic course (e.g. `CS 161: Design and Analysis of Algorithms`, `EE 201: Circuit Theory`). Holds syllabi, lecture slides, assignments, and grade boundaries.
2. **`SUBJECT`**: A broad academic discipline or topic domain (e.g. `Distributed Systems`, `Linear Algebra`, `Compilers`). Groups related courses, projects, and study notes across terms.
3. **`PROJECT`**: An engineering endeavor, coding workspace, or research initiative (e.g. `Portolan Desktop Shell`, `Portfolio Engine`). Linked to a local Git repository or workspace folder.
4. **`DOCUMENT`**: A primary reference file residing on disk (e.g. `syllabus.pdf`, `assignment-02.pdf`, `paper-draft.md`, `dataset.csv`).
5. **`NOTE`**: A synthesised conceptual text or field journal entry written by the user (e.g. `Master Theorem Complexity Analysis`, `WAL Protocol Invariants`).
6. **`TOPIC`**: A key concept, algorithm, formula, or architectural pattern (e.g. `Divide and Conquer`, `Two-Phase Commit`, `B-Tree Indexing`).

Every Place has:
- `id`: Stable unique identifier.
- `title`: Human-readable name.
- `placeType`: One of the 6 archetypes.
- `summary`: Concise excerpt or description.
- `provenance`: Concrete filesystem or database coordinate.
- `tags`: Associative keywords.
- `metrics`: Counts of connected places, tasks, or documents.

### B. Connections (Rhumb Lines)
A **Connection** represents an explicit, verified relationship between two places. Portolan strictly forbids fabricating artificial relationships between unrelated documents.

Connections are typed, directional, and verifiable:
1. **`BELONGS_TO`**: Hierarchical containment or course affiliation.
   - *Example:* `Assignment 2 (DOCUMENT)` `BELONGS_TO` `CS 161 (COURSE)`.
   - *Example:* `Algorithms Note (NOTE)` `BELONGS_TO` `Algorithms (SUBJECT)`.
2. **`REFERENCES`**: Informational citation or syllabus guidance.
   - *Example:* `Assignment 2 (DOCUMENT)` `REFERENCES` `Lecture 4 Notes (DOCUMENT)`.
3. **`DEPENDS_ON`**: Sequential prerequisite or operational dependency.
   - *Example:* `Advanced Algorithms (COURSE)` `DEPENDS_ON` `Data Structures (COURSE)`.
   - *Example:* `Project Portolan (PROJECT)` `DEPENDS_ON` `Node.js 22 Runtime (TOPIC)`.
4. **`EXPLAINS`**: Pedagogical or conceptual exposition.
   - *Example:* `Master Theorem Note (NOTE)` `EXPLAINS` `Divide & Conquer (TOPIC)`.
5. **`IMPLEMENTS`**: Code or execution artifact embodying a concept.
   - *Example:* `BTree.ts (DOCUMENT)` `IMPLEMENTS` `B-Tree Indexing (TOPIC)`.
6. **`DERIVED_FROM`**: Analysis, summary, or student plan extracted from a source.
   - *Example:* `Assignment Plan (NOTE)` `DERIVED_FROM` `assignment-02.pdf (DOCUMENT)`.
7. **`RELATED_TO`**: Explicit user-created bidirectional knowledge link.
   - *Example:* `Operating Systems (SUBJECT)` `RELATED_TO` `Computer Architecture (SUBJECT)`.

**Epistemic Rule:** Connections must declare `verified: boolean`. A relationship derived from folder containment, explicit database foreign keys, or user links is `verified: true`. Any future heuristic suggestion must be marked `verified: false` and displayed with distinct dashed styling.

### C. Navigation (Wayfinding)
Wayfinding in Portolan is spatial, continuous, and reversible:
- **Pan & Zoom Anchor:** The user pans and zooms smoothly over the knowledge territory using native vector rendering (zero WebGL/Three.js overhead).
- **Node Selection & Inspection:** Selecting any Place highlights its primary rhumb lines, dims unrelated contexts, and opens the **Context Waypoint Panel**.
- **Context Waypoint Panel:** Displays full metadata, source location, and direct clickable jump-targets for all connected places.
- **Continuous Traversal:** Clicking a connected Place in the panel smoothly pivots the viewport and focuses on that destination.
- **Reversible Trail (Breadcrumbs):** Every movement pushes to a linear history stack. The user can jump back along their route using breadcrumbs or the `Backspace` / `Alt+Left` keyboard shortcut.
- **Search & Highlighting:** Real-time search filters matching places and pulses their anchors on the map.
- **Filtering by Archetype:** Users can filter the display to see only Courses, Documents, Notes, or Projects.

### D. Provenance (Geographic Coordinates)
Portolan does not swallow files into an opaque blob. Every Place retains clear origin metadata:
- `sourcePath`: The canonical absolute path on the host filesystem (`C:\Users\...\Desktop\algorithms\hw2.pdf`).
- `openAction`: Ability to launch the default system application via `bridge.library.openFile(path)`.
- `revealAction`: Ability to highlight the file in Windows File Explorer via `bridge.library.revealFile(path)` or `bridge.openFileLocation(path)`.
- `sha256`: Cryptographic fingerprint ensuring that changes or moves are detected honestly.

---

## 3. Product Experience Non-Goals

1. **No Infinite Autonomous Agent Loops:** Portolan is not a bot simulation where agents talk to each other while the student watches. The user is always the navigator.
2. **No Hallucinated Knowledge Connections:** Portolan never uses an LLM to hallucinate random connections between files without citation.
3. **No Lock-in:** The underlying database is open SQLite WAL in `%APPDATA%\gravitas\ideas-vault.db` and files remain regular PDFs, Markdown files, and Git repositories.
4. **Offline First:** Navigation, searching, filtering, and inspection must work at 100% functionality without internet access or an active local LLM daemon.
