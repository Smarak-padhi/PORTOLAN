# Portolan — Learning Session UX & Spatial Architecture

**Mission ID:** `PORTOLAN-ROADMAP-009`  
**Phase:** 2 (Learning Session UX Architecture)  
**Date:** 2026-11-25  
**Author:** Antigravity  
**Status:** SPECIFIED & READY FOR IMPLEMENTATION  

---

## 1. UX Philosophy & Visual Language

A Learning Session in Portolan must feel like an **integrated academic workshop**, not a detached conversational chatbot widget.

The visual language follows Portolan's precision telemetry design system:
- High contrast, legible typography (Geist Sans for prose, Geist Mono for code, coordinates, and tokens).
- Dark slate (`#0B0D0F`, `#14181B`) and warm vellum palettes.
- Subtle hairline borders (`#1F2429`), muted brass accents (`#D4A373`), and calm status indicators.
- Non-distracting, uncluttered surfaces focused on reading and deep thinking.

---

## 2. The Restrained Three-Pane Workspace

On standard desktop viewports ($\ge 1100\text{px}$), the Learning Session presents a balanced 3-part layout:

```
┌────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│ HEADER: [CS 170: Algorithms] • "Master Theorem Recurrence Cases" • Mode: Concept • [Active] • [Done]  │
├─────────────────────────┬──────────────────────────────────────────────┬───────────────────────────────┤
│ 1. LEARNING CONTEXT     │ 2. SOCRATIC TUTOR WORKSPACE                  │ 3. SOURCE & EVIDENCE PANEL    │
│                         │                                              │                               │
│ • Course: CS 170        │ Student:                                     │ 📄 Attached Documents         │
│ • Focus: Asymptotics    │ "Why does Case 1 require an epsilon gap?"    │   • lec02.pdf (Page 4)        │
│ • Objective: Master     │                                              │     [Open in PDF Reader]      │
│   Theorem Recurrences   │ Tutor [Source Grounded] [Concept]:           │                               │
│                         │ "Consider what happens if the work at the    │ 📝 Related Notes              │
│ 🎯 Mode Selector        │ root level matches the recursive branching..."│   • "Recurrence Practice"     │
│   [A. Understand]       │ [lec02.pdf, p. 4]                            │                               │
│   [B. Guided Problem]   │                                              │ 🔗 Connected Concepts         │
│   [C. Debug Code]       │ Socratic Check:                              │   • "Akra-Bazzi Method"       │
│   [D. Exam Prep]        │ "What would happen if epsilon = 0?"          │     (Accepted Knowledge Link) │
│   [E. Connect Topics]   │                                              │                               │
│                         │ [💡 Hint] [🌱 Simpler] [🔍 Example]          │ 🔍 Grounded Excerpt           │
│ 📌 Saved Notes (1)      │                                              │ "Divide-and-conquer recurrences│
│   • "Case 1 Intuition"  │ ┌──────────────────────────────────────────┐ │ can be solved using..."       │
│                         │ │ Ask tutor or try an answer...            │ │                               │
│                         │ └──────────────────────────────────────────┘ │                               │
└─────────────────────────┴──────────────────────────────────────────────┴───────────────────────────────┘
```

### Pane 1: Learning Context (Left Sidebar — 260px)
- Displays parent course metadata, learning objective, and entry point anchor.
- Socratic Mode Switcher (Modes A through E).
- List of personal notes created during the session.
- Session status controls (`Pause`, `Complete`, `Archive`).

### Pane 2: Tutor Dialogue Workspace (Center Main — Flexible 500–800px)
- Message stream with clean role differentiation.
- Tutor responses display Grounding Basis badges (`[Source Grounded]`, `[General Knowledge]`, `[Mixed]`).
- Inline citations (`[lec02.pdf, p. 4]`) render as interactive click targets.
- Student Steering Action Chips (`[💡 Hint]`, `[🌱 Simpler]`, `[🔍 Example]`, `[🔬 Deeper]`, `[📝 Worked Example]`).
- Auto-expanding textarea with keyboard shortcuts (`Enter` to submit, `Shift+Enter` for newline).

### Pane 3: Source & Evidence Panel (Right Inspector — 300px)
- Displays all cited and assembled course documents, PDF excerpts, and page coordinates.
- Direct jump button: **[Open in PDF Reader]** opens Portolan's embedded PDF viewer at the exact cited page.
- Related personal notes from the vault.
- Accepted cross-course connections with supporting evidence.

---

## 3. Responsive Collapse & Keyboard Ergonomics

On narrower displays ($< 1100\text{px}$) or when the student focuses entirely on dialogue:
- The Left and Right panels can be collapsed with header toggles.
- Standard keyboard shortcuts apply:
  - `Escape`: Close drawer or exit full-screen session.
  - `Ctrl + Enter`: Submit answer.
  - `Ctrl + P`: Open Universal Search.
  - `Ctrl + F`: Jump to embedded PDF reader search.
