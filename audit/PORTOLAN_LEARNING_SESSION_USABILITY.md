# Portolan — Learning Session Usability Review
**Mission ID:** `PORTOLAN-ROADMAP-010`  
**Phase:** 5 — Socratic Workspace & Learning Session Usability  
**Date:** 2026-11-25  
**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  

---

## 1. Executive Summary

The Socratic Learning Session workspace (`LearningSessionWorkspace.tsx`) is Portolan's dedicated environment for guided conceptual understanding and problem-solving without direct answer generation.

This review evaluates:
1. Entry point flexibility (launching from Course, PDF excerpt, or Discovered Topic).
2. Workspace ergonomics (responsive 3-pane layout, collapsible sidebars for compact screens).
3. Grounding clarity (distinguishing context assembly inputs, cited sources, and general knowledge).
4. Dialogue stability (streaming rendering, cancellation, failure preservation).
5. Student voice sovereignty (explicit separation of student syntheses vs. AI explanations).

---

## 2. Workspace Ergonomics & Layout Refinements

### The 3-Pane Structure
1. **Left Pane (Learning Context & Modes):** Displays session status (`ACTIVE`, `PAUSED`), learning objective, and quick-switch buttons across all 5 pedagogical modes (`CONCEPT`, `GUIDED_PROBLEM`, `DEBUG_CODE`, `EXAM_PREP`, `CONNECT_TOPICS`).
2. **Center Pane (Socratic Dialogue Stream):** Houses the conversational exchange, steering chips, and response action buttons.
3. **Right Pane (Source & Evidence Inspector):** Displays attached course PDFs with page numbers, student notes from `ideas_vault`, and accepted knowledge links.

### Usability Enhancement: Collapsible Panels
On 13-inch and 14-inch laptop screens (e.g., 1366x768 or 1080p), three open panels can constrain reading width. In Loop 011, we introduced header toggle buttons:
- `[⊟ / ⊞ Modes]`: Collapses or expands the Left Context Pane.
- `[⊟ / ⊞ Sources]`: Collapses or expands the Right Source Inspector Pane.

When collapsed, the center Socratic dialogue smoothly expands to occupy 100% of the workspace, providing an immersive reading and typing canvas.

---

## 3. Evidence Attribution & Grounding Classification

To prevent students from placing unwarranted trust in unverified statements, Portolan explicitly labels every tutor turn:

| Grounding Basis | UI Badge Style | Meaning to the Student |
| :--- | :--- | :--- |
| **`SOURCE_GROUNDED`** | Emerald Badge (`#34D399`): *"Source Grounded"* | The explanation cites and aligns directly with verified excerpts from attached course PDFs. |
| **`PARTIALLY_GROUNDED`**| Amber Badge (`#D4A373`): *"Partially Grounded"* | The response combines course document principles with broader contextual explanations. |
| **`GENERAL_KNOWLEDGE`** | Slate Badge (`#8B949E`): *"General Knowledge"* | The explanation draws on general academic algorithms/math knowledge (no direct course text cited). |

---

## 4. Student Steering & Note Taking Sovereignty

### Steering Controls
Situated directly below the dialogue stream, steering chips allow students to recalibrate the pedagogical interaction in 1 click:
- `[Hint]`: Solicits a scaffolded clue rather than an explanation.
- `[Simpler]`: Prompts for physical analogies and intuitive mental models.
- `[Example]`: Requests a concrete worked example.
- `[Deeper]`: Demands formal mathematical definitions and edge case proofs.
- `[Challenge]`: Quizzes the student on their understanding.

### Sovereign Note Persistence
Students can save notes directly from the workspace via two distinct actions:
1. `[Save Explanation to Notes]`: Saves the tutor's response to `ideas_vault` with an explicit attribution header: `> [AI Tutor Explanation — Mode: CONCEPT — Date: 2026-11-25]`, stored under `category = 'ai_explanation'`.
2. `[Save Synthesis to Notes]`: Allows the student to type their own understanding in their own words, stored under `category = 'student_synthesis'`.

Student-authored notes are permanently sovereign and cannot be overwritten by AI output.
