# Portolan — Work Loop 011 Preflight & Product Inventory

**Mission ID:** `PORTOLAN-ROADMAP-010`  
**Execution Agent:** Antigravity  
**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Branch:** `main`  
**Baseline Git HEAD:** `2784a77cded3e17bf9fd64187023dc13b9cf4ca7`  
**Date:** 2026-11-25  

---

## 1. Baseline Verification & Safety Confirmation

- **Baseline HEAD Verified:** `2784a77cded3e17bf9fd64187023dc13b9cf4ca7` (`feat(portolan): integrate source-grounded learning sessions`).
- **Working Tree Cleanliness:** Confirmed clean; 0 unstaged modifications, 0 untracked files prior to this loop.
- **Donor Repository Isolation:** `C:\Users\smara\Desktop\Multi-agent` re-verified; completely untouched, 0 modifications.
- **Safety Boundaries:**
  - Zero deletion of student course files or original documents.
  - Zero modification of external Git remotes (strictly local execution).
  - Preserved backward compatibility across all SQLite schemas and migrations.

---

## 2. Complete Product Inventory & Architectural Classification

An in-depth code and UX inspection of the Portolan desktop application (`apps/desktop/src/renderer`) yields the following inventory and classification:

| Surface / Component | Current Implementation | Classification | Usability & Product Role Evaluation |
| :--- | :--- | :---: | :--- |
| **Application Shell (`App.tsx`)** | Horizontal flex layout: 44px `InstrumentSpine` + Flex-1 Main Workspace + optional 300px `CompanionDialogueFlap`. | **IMPROVE** | Robust chassis; needs global keyboard shortcut listener for `Ctrl+P` (Search), `Ctrl+F` (PDF search), and smoother transitions. |
| **Instrument Spine (`InstrumentSpine.tsx`)** | 44px fixed dark bezel holding 11 surface mode icons, telemetry status, theme toggle, dialogue flap toggle. | **CONSOLIDATE** | 11 navigation buttons creates cognitive overload. Legacy donor surfaces (`STUDIO`, `GRAV_PROTOTYPE`, `SANCTUARY`) crowd out core academic navigation. Core should be grouped: Learning (Courses, Sessions, Library), Navigation (Map, Discovery), Notes (Study Folio). Legacy tools should be grouped or de-emphasized. |
| **Resume Learning Banner** | Top banner in main workspace showing active document, incomplete milestones, active learning session, and 1-click restore buttons. | **KEEP** | Highly effective 1-click entrypoint to active student context. Needs dismiss memory and cleaner badge contrast. |
| **Unified Search (`UnifiedSearchModal.tsx`)** | Modal overlay searching courses, documents, chunks, notes, milestones, citations via SQLite FTS5. | **IMPROVE** | Excellent multi-entity search; needs global `Ctrl+P` listener binding, clear result type icons, and arrow key navigation. |
| **Course Hub (`CourseHub.tsx`)** | Grid of enrolled courses, course creation modal, stats (documents, notes, hours studied). | **KEEP** | Clear entry point for academic courses. Empty states provide clear guidance on adding courses. |
| **Course Workspace (`CourseWorkspace.tsx`)** | 3-tab layout: Documents, Notes, Assignments/Milestones. Includes quick learning session trigger and embedded PDF view. | **KEEP** | Core daily workspace. Integrates document reading, study notes, and assignments under a single course identity. |
| **Personal Library (`LibraryView.tsx`)** | In-place filesystem folder scanner, file integrity checker, duplicate detection, and file indexer. | **KEEP** | Guarantees non-destructive folder referencing. Transparent file integrity and unlinking safeguards. |
| **Discovery Inbox (`DiscoveryInboxView.tsx`)** | List of pending connection suggestions with explainability cards, acceptance/dismissal actions, and cross-course concept summaries. | **KEEP** | High student trust calibration. Preserves immutable `origin` (`SYSTEM_DERIVED`) while giving full control over `review_state`. |
| **Knowledge Map (`PortolanCartographicWorkspace.tsx`)** | SVG/Canvas topological chart rendering places, rhumb lines, cross-course links, and assignment milestones. | **KEEP** | Portolan's defining cartographic identity. Provides visual topological wayfinding without forcing all workflows through it. |
| **Embedded PDF Reader (`PortolanEmbeddedPdfReader.tsx`)** | PDF.js-backed offline viewer with page navigation, zoom, in-document search, and citation excerpt synchronization. | **IMPROVE** | Fast and secure via local IPC; needs reliable text selection export to Learning Session and persistent page position memory. |
| **Learning Sessions (`LearningSessionWorkspace.tsx`)** | 3-pane persistent Socratic workspace: Session List/Controls, Dialogue Stream with steering chips, Source & Evidence panel. | **IMPROVE** | Complete functionality; needs collapsible side panels for focused dialogue on smaller laptop screens and clear grounding badges. |
| **Study Folio (`AdaStudyFolio.tsx`)** | Markdown note editor with KaTeX math rendering, SM-2 flashcard reviews, and Obsidian export. | **KEEP** | Sovereign student note-taking environment. |
| **Workspace Explorer (`WorkspaceExplorer.tsx`)** | Tree views for `SUBJECTS` and `PROJECTS` from SQLite ideas vault. | **CONSOLIDATE** | Redundant with Course Workspace and Library; should be unified under Courses/Library navigation rather than two separate spine icons. |
| **Living Studio & Mascots (`StudioScene.tsx`, `GravPrototypeInspector.tsx`)** | 2D office environment with mascot avatars inherited from Gravitas donor. | **CONSOLIDATE** | Unrelated to core academic study workflows. Keep accessible as secondary studio surface, but remove prominent spine dominance. |

---

## 3. Identification of Friction, Redundancies & Deficiencies

### A. Navigation & Information Architecture Friction
1. **Spine Button Clutter:** 11 vertical buttons in a 44px strip make the primary student workflow (`COURSES` $\to$ `SESSIONS` $\to$ `LIBRARY` $\to$ `MAP`) hard to scan.
2. **Competing Knowledge Hierarchies:** `COURSES` vs. `SUBJECTS` vs. `PROJECTS` duplicate concept organization. For a student, `COURSES` is the natural daily organizing unit.
3. **Modal & Shortcut Trapping:** `Ctrl+P` is shown on the banner, but not globally handled in `App.tsx` via `window.addEventListener('keydown')`.
4. **Context Loss on Reader Close:** Opening a source PDF from Discovery or Socratic Session sometimes resets the previous surface mode unless explicitly restored.

### B. Visual Design Inconsistencies
1. **Contrasting Color Palettes:** Mixed usage of legacy amber/teal (`#D4A373`, `#56B6C2`) with raw Tailwind colors (`#34D399`, `#3B82F6`) across different views.
2. **Card Density Variance:** Course cards use generous padding and typography, while some list items in the Discovery Inbox and Library are tightly compressed.
3. **Empty State Variability:** Some empty states provide clear call-to-action buttons (Course Hub), while others show static gray text without guidance.

### C. Desktop Reliability & Resource Safety
1. **PDF Worker Cache Stability:** Multiple rapid PDF viewings need strict cancelation of active render tasks to prevent canvas memory leaks.
2. **Local IPC Failure Feedback:** When local Ollama is offline or uninstalled, the UI must give clean, non-disruptive feedback explaining that local simulated Socratic mode is active.

---

## 4. Work Loop 011 Action Plan

1. **Information Architecture Consolidation:**
   - Streamline `InstrumentSpine` to group academic essentials: `COURSES`, `LIBRARY`, `MAP`, `SESSIONS`, `DISCOVERY`, `NOTES` (`ADA_FOLIO`).
   - Group legacy experimental surfaces (`STUDIO`, `GRAV_PROTOTYPE`, `SANCTUARY`, `EXPLORER`) into a dedicated secondary tools menu or consolidate.
2. **Global Keyboard Navigation & Accessibility:**
   - Wire global keyboard listener: `Ctrl+P` (Universal Search), `Ctrl+K` (Map Filter), `Escape` (Close modals/drawers).
   - Ensure proper focus trapping and restoration.
3. **Learning Session Workspace Ergonomics:**
   - Add toggle buttons to collapse Left (Session List) and Right (Source Inspector) panels for focused study mode on 13-inch displays.
   - Clarify citation badges vs. context assembly evidence tags.
4. **PDF Reader Context Preservation:**
   - Enhance "Return to Previous Context" button in the embedded PDF viewer so students immediately return to their exact Socratic session or Discovery item.
5. **Systematic Usability & Desktop Validation:**
   - Execute all daily student workflows (A through E).
   - Verify packaged Windows execution, startup, memory, and error recovery.
