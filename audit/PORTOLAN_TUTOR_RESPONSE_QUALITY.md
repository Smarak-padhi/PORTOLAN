# Portolan — Tutor Response Quality & Student Control Specification

**Mission ID:** `PORTOLAN-ROADMAP-009`  
**Phase:** 5 (Tutor Response Quality & Student Control)  
**Date:** 2026-11-25  
**Author:** Antigravity  
**Status:** SPECIFIED & IMPLEMENTED  

---

## 1. Response Quality & Trust Calibration

A major source of user frustration in AI tutoring is false authority: models presenting guesswork as authoritative fact, or hiding when context was inadequate.

Portolan enforces strict **epistemic honesty** through explicit response grounding classifications and student steering controls.

### Grounding Basis Taxonomy

Every tutor response is evaluated and tagged with an objective Grounding Basis badge:

| Grounding Label | Meaning | Visual Indicator |
|:---|:---|:---|
| `SOURCE_GROUNDED` | Response is directly supported by citations from the student's indexed course documents. | Teal badge with document icon |
| `GENERAL_KNOWLEDGE`| Response relies on foundational domain principles without specific course document citations. | Slate badge with globe icon |
| `MIXED` | Synthesizes verified course document excerpts with general theoretical reasoning. | Indigo badge with layers icon |
| `INSUFFICIENT_CONTEXT`| Course documents provided lacked the necessary details; the tutor explicitly flags the gap. | Amber badge with alert icon |

> [!IMPORTANT]
> **No Fabricated Confidence Percentages:** Portolan never presents artificial percentages (e.g. "97.4% confident"). The grounding basis describes the **provenance basis** of the response, not a probabilistic claim of absolute truth.

---

## 2. Student Steering Controls (Action Chips)

Rather than forcing the student to re-type standard pedagogical steering requests, Portolan provides one-click action chips above the message input:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ [💡 Hint]  [🌱 Simpler]  [🔍 Example]  [🔬 Deeper]  [📝 Worked Example]   │
│ [⚔️ Challenge]  [🔄 Retry Attempt]                                          │
└─────────────────────────────────────────────────────────────────────────────┘
```

1. **[💡 Hint]:** Requests the smallest incremental nudge to overcome an impasse without revealing the next step.
2. **[🌱 Simpler]:** Prompts for an intuitive, everyday analogy breaking down difficult technical jargon.
3. **[🔍 Example]:** Asks for a concrete illustration of the concept in action.
4. **[🔬 Deeper]:** Directs the tutor to provide formal mathematical proofs or architectural depth.
5. **[📝 Worked Example]:** Prompts for a step-by-step solution using an **analogous problem domain**, demonstrating problem-solving technique without violating homework ethics.
6. **[⚔️ Challenge]:** Engages the tutor in critical debate over an edge case, alternate paradigm, or counter-example.
7. **[🔄 Retry Attempt]:** Lets the student submit a revised attempt at an understanding-check question.

---

## 3. Response Structure & Formatting Standards

Tutor responses in Portolan adhere to disciplined formatting:
- **Concise & Direct:** Answers start with the core answer or question, avoiding empty conversational filler ("Certainly! I would be delighted to assist you with...").
- **Exact Citation Syntax:** Citations appear inline as `[lec02_divide_conquer.pdf, p. 4]`.
- **LaTeX Math Rendering:** Multi-term mathematical expressions render cleanly with KaTeX (`$$...$$` or `\(...\)`).
- **Interactive Checkpoints:** Explanations conclude with an actionable Socratic prompt or follow-up question.
