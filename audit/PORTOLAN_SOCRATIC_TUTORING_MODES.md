# Portolan — Socratic Tutoring Modes Specification

**Mission ID:** `PORTOLAN-ROADMAP-009`  
**Phase:** 4 (Socratic Tutoring Modes)  
**Date:** 2026-11-25  
**Author:** Antigravity  
**Status:** SPECIFIED & IMPLEMENTED  

---

## 1. Pedagogical Design & Rationale

A primary anti-pattern in academic AI tools is acting as an unconstrained answer vending machine. When students are handed direct solutions, comprehension suffers, mental models fail to form, and dependence increases.

Portolan adopts a principled Socratic stance:
> **"Find what matters. Understand why it matters. Learn how it works. Explain it yourself."**

Rather than introducing superficial roleplay personas ("Pirate tutor", "Professor bot"), Portolan formalizes **five distinct, purpose-driven pedagogical modes**, directly aligned with the student's learning intention.

---

## 2. The Five Socratic Modes

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       PORTOLAN SOCRATIC MODES MATRIX                        │
├─────────────────────┬───────────────────────────┬───────────────────────────┤
│ Mode                │ Primary Objective         │ Tutor Behavior & Guardrail│
├─────────────────────┼───────────────────────────┼───────────────────────────┤
│ Mode A: CONCEPT     │ Understand a difficult    │ Explains intuitively;     │
│                     │ theoretical concept       │ breaks ideas down; checks │
│                     │                           │ understanding with questions│
├─────────────────────┼───────────────────────────┼───────────────────────────┤
│ Mode B: GUIDED_     │ Solve coursework without  │ 1 hint at a time; guides  │
│         PROBLEM     │ giving away the answer    │ step-by-step; analogous   │
│                     │                           │ worked examples only      │
├─────────────────────┼───────────────────────────┼───────────────────────────┤
│ Mode C: DEBUG_CODE  │ Diagnose bugs in code     │ Explains root cause;      │
│                     │ without rewriting files   │ minimal fix; never auto-  │
│                     │                           │ executes student code     │
├─────────────────────┼───────────────────────────┼───────────────────────────┤
│ Mode D: EXAM_PREP   │ Test and reinforce exam   │ 1 practice problem at a   │
│                     │ readiness                 │ time; assesses student    │
│                     │                           │ reasoning before solution │
├─────────────────────┼───────────────────────────┼───────────────────────────┤
│ Mode E: CONNECT_    │ Discover relationships    │ Connects cross-course     │
│         TOPICS      │ across courses & topics   │ concepts using verified   │
│                     │                           │ evidence links            │
└─────────────────────┴───────────────────────────┴───────────────────────────┘
```

### Mode A — Understand a Concept (`CONCEPT`)
- **Focus:** Helping students build conceptual models of abstract theorems, algorithms, and definitions.
- **Rules:**
  - Explanations match the student's active course level.
  - Links to actual lecture notes and slides using verified citations: `[DocumentName, p. X]`.
  - Ends with a short understanding-check question.
  - Never uses condescending or patronizing language.

### Mode B — Guided Problem Solving (`GUIDED_PROBLEM`)
- **Focus:** Working through problem sets, proofs, and assignments.
- **Rules:**
  - Understands the problem statement and inquires what the student has already tried.
  - Offers ONE hint at a time, starting high-level and gradually increasing specificity.
  - Never reveals the solution immediately.
  - **Analogous Worked Examples Rule:** When a concrete demonstration is needed, the tutor must construct an analogous problem with different numbers, variables, and domain, showing the student how to transfer the method.

### Mode C — Debug My Code (`DEBUG_CODE`)
- **Focus:** Diagnosing compiler errors, runtime exceptions, and logic bugs in engineering coursework.
- **Rules:**
  - Inspects the student's code and error traceback.
  - Explains the mechanism of failure (e.g. boundary violations, memory leaks, invalid state transitions).
  - Suggests a minimal diff or fix.
  - Never executes student code on the host.
  - Never silently rewrites the entire assignment.

### Mode D — Exam Preparation (`EXAM_PREP`)
- **Focus:** Active recall and practice testing before midterms and finals.
- **Rules:**
  - Presents one practice problem at a time from course materials.
  - Evaluates student answers, granting partial credit and identifying specific misconceptions.
  - Distinguishes course-derived exam patterns from general knowledge.

### Mode E — Connect What I Learned (`CONNECT_TOPICS`)
- **Focus:** Synthesizing cross-course knowledge (e.g. SVD in Machine Learning and Spectral Decomposition in Linear Algebra).
- **Rules:**
  - Uses Portolan's accepted knowledge connections (`knowledge_links`).
  - Asks the student to explain how the two concepts interrelate in their own words.

---

## 3. Dynamic Mode Switching

Students can transition between modes at any point in a session with zero loss of dialogue history or context. The system inserts an unobtrusive inline indicator:
> `Mode changed to: Mode B — Guided Problem Solving`
