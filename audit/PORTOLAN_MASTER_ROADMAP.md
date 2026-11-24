# PORTOLAN — MASTER ENGINEERING & PRODUCT ROADMAP
## From Incubation to Autonomous Personal Knowledge & Learning Workspace

**Document ID:** `PORTOLAN-ROADMAP-001`  
**Date:** November 23, 2026  
**Auditor:** Antigravity Autonomous Engineering Agent  
**Product Vision:** A Map for Navigating What You Know  

---

## 1. Roadmap Architecture & Progression

The development of Portolan follows a disciplined, evidence-backed phased progression. Each milestone is decoupled, self-verifying, and grounded in working software rather than speculative architecture.

```
┌────────────────────────────────────────────────────────────────────────┐
│ MILESTONE 0: REALITY AUDIT & GENESIS PREPARATION (CURRENT — COMPLETE)   │
│ - Forensic verification of repositories, Git branches, and user data   │
│ - Identification of 208 ideas in ideas-vault.db and data safety rules   │
│ - 7 authoritative audit deliverables authored under PORTOLAN/audit/   │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ MILESTONE 1: CLEAN GENESIS & UNIFIED DESKTOP CORE                      │
│ - Dedicated Git repository initialized in C:\Users\smara\Desktop\PORTOLAN│
│ - Pruning of 140,000 LOC of legacy multi-agent/Three.js/container code  │
│ - Unified getDesktopBridge() helper across all React 19 subcomponents  │
│ - Zero data loss: verified dual-root resolution via hasPopulatedDB()   │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ MILESTONE 2: CARTOGRAPHIC KNOWLEDGE NAVIGATION & IN-PLACE SCANNER       │
│ - Rhumb-line thematic connection graph between files, notes, and courses│
│ - Zero-copy filesystem indexing with SQLite FTS5 for instant search    │
│ - Folder root watcher with incremental delta updates                    │
│ - Fast snippet preview and native OS file reveal                       │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ MILESTONE 3: ACADEMIC COURSEWORK & ASSIGNMENT DECOMPOSITION             │
│ - Course workspace: syllabus, lecture notes, problem sets, rubrics     │
│ - Assignment Breaker: multi-page PDF decomposition via pdfjs-dist      │
│ - Milestone timeline extraction with estimated effort and prerequisites│
│ - Grounded citation anchors linking deliverables to textbook passages  │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ MILESTONE 4: SOCRATIC TUTOR & LOCAL OLLAMA GUIDANCE LOOP                │
│ - Contextual Socratic Drawer embedded in Course Workspace              │
│ - 4-tier progressive scaffolding (prevents blind AI answer generation)  │
│ - Local Ollama SSE streaming with loopback validation & byte caps       │
│ - Ada Study Folio: Markdown and local KaTeX mathematical typesetting   │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ MILESTONE 5: PRODUCTION DESKTOP DISTRIBUTION & POLISH                  │
│ - Standalone self-extracting Windows installer (Setup.exe)             │
│ - Deterministic portable ZIP package with signed cryptographic manifest│
│ - Optional local-first macOS universal binary build (.dmg)             │
│ - Complete user documentation, keyboard navigation shortcuts & guides   │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Detailed Milestone Specifications

### Milestone 0: Reality Audit & Genesis Preparation
- **Status:** **COMPLETE & VERIFIED**
- **Core Deliverables:**
  - `PORTOLAN_CURRENT_STATE_AUDIT.md`: Complete repository discovery, test verification, and data reality.
  - `PORTOLAN_COMPONENT_TRANSFER_MATRIX.md`: 20-component keep/adapt/leave-behind analysis.
  - `PORTOLAN_IDENTITY_AUDIT.md`: User-facing brand vs technical contract separation.
  - `PORTOLAN_RISK_REGISTER.md`: 12 failure modes with mitigations and rollback strategies.
  - `PORTOLAN_FOUNDATION_PROPOSAL.md`: Minimum clean foundation proposal.
  - `PORTOLAN_GENESIS_NEXT_MILESTONE.md`: Step-by-step specification for Milestone 1.
  - `PORTOLAN_MASTER_ROADMAP.md`: Master phased plan.
- **Verification Gate:** All 7 files authored and cross-verified against live tests in `Multi-agent`.

---

### Milestone 1: Clean Genesis & Unified Desktop Core
- **Status:** **READY FOR EXECUTION (Next Turn)**
- **Objective:** Establish `C:\Users\smara\Desktop\PORTOLAN` as an independent Git repository, transfer only the verified academic and personal library core, and normalize bridge calls.
- **Scope & Deliverables:**
  - `git init -b main` in `PORTOLAN`
  - Lean `package.json` with 3 workspaces (`apps/desktop`, `packages/core`, `packages/gateways`)
  - Pruned desktop shell (Three.js and container runner removed)
  - `apps/desktop/src/renderer/bridge.ts` providing `getDesktopBridge()`
  - Regression verification: All 154 academic/library tests and 5 path-migration tests pass
- **Definition of Done:** `npm run typecheck` (0 errors), `npm test` (100% pass), `npm run build` (success).

---

### Milestone 2: Cartographic Knowledge Navigation & In-Place Scanner
- **Status:** **SPECIFIED**
- **Objective:** Deepen Portolan's core capability as a navigational map for existing information without moving user files.
- **Scope & Deliverables:**
  - Enhanced in-place folder scanner supporting Markdown, PDF, LaTeX, Code, and Plain Text.
  - Incremental file watching with debounced SQLite FTS5 index updates.
  - Cartographic visual graph: Visualizing rhumb lines connecting course topics to personal library books and notes.
  - Fast keyboard-centric navigation (Cmd/Ctrl+K quick open).
- **Definition of Done:** Scans and indexes a 1,000-document folder in under 5 seconds; instant full-text search with sub-10ms query latency.

---

### Milestone 3: Academic Coursework & Assignment Decomposition
- **Status:** **SPECIFIED**
- **Objective:** Complete the student workflow from syllabus and assignment PDF import to actionable milestones.
- **Scope & Deliverables:**
  - Drag-and-drop course document ingestion.
  - Assignment Breaker UI: interactive checklist of deliverables and prerequisites.
  - Grounding evidence inspector: clicking any requirement jumps to the exact source page and paragraph in the course PDF.
  - Export plan to Markdown (`TODO.md`) or calendar ICS format.
- **Definition of Done:** End-to-end import of a multi-page CS/engineering assignment PDF produces verifiable milestones and prerequisites with 100% accurate page citations.

---

### Milestone 4: Socratic Tutor & Local Ollama Guidance Loop
- **Status:** **SPECIFIED**
- **Objective:** Empower students to solve challenging problems through guided understanding rather than passive answer copying.
- **Scope & Deliverables:**
  - Contextual Socratic drawer dockable alongside course assignments.
  - 4-Tier hint progression strictly enforcing pedagogical boundaries:
    - Tier 1: Question re-orientation
    - Tier 2: Conceptual scaffolding
    - Tier 3: Algorithmic pseudo-code / strategy
    - Tier 4: Targeted syntax clue
  - Local Ollama SSE streaming integration (supports `llama3`, `mistral`, `deepseek-r1`, `phi-4`).
  - Strict text-node rendering and URL sanitization.
- **Definition of Done:** 100% passing IPC security and stream lifecycle tests; verified offline operation when internet is disconnected.

---

### Milestone 5: Production Desktop Distribution & Polish
- **Status:** **SPECIFIED**
- **Objective:** Package Portolan into a rock-solid, production-ready installer and portable application.
- **Scope & Deliverables:**
  - Single-click C# self-extracting Windows installer (`Portolan-Setup.exe`).
  - Deterministic ZIP archive with SHA-256 build manifest.
  - Complete keyboard shortcut reference guide and built-in onboarding tour.
  - Automated Doctor diagnostic utility verifying SQLite, Node, and Ollama health.
- **Definition of Done:** Clean test installation on a virgin Windows 11 machine; successful launch, library indexing, and course assignment breakdown with zero crashes.

---

## 3. Engineering Standard & Long-Term Maintenance

Portolan will be maintained under the **Ponytail Standard**:
- **Simplicity Over Abstraction:** Reach for the standard library before adding npm packages; native SQLite before external vector stores; native Electron IPC before complex micro-protocols.
- **Sovereignty Over Convenience:** Never sacrifice local data privacy for easy cloud features.
- **Measured Quality:** Every milestone must be accompanied by empirical test evidence, typecheck logs, and clean git custody.
