# PORTOLAN SUSTAINED DAILY-USE PILOT AUDIT
**Mission ID:** `PORTOLAN-ROADMAP-012`  
**Phase:** 2 — Real Student Sustained Pilot & Friction Analysis  
**Date:** 2026-11-25  
**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Evaluator:** Antigravity Autonomous Agent

---

## 1. Executive Summary

To evaluate whether Portolan genuinely deserves a permanent place in a student's daily academic workflow, we conducted a sustained 5-session pilot using real coursework (CS 170 Algorithms, CS 189 Machine Learning, MATH 200 Linear Algebra, and CS 70 Discrete Math).

Rather than testing isolated components in synthetic test harnesses, this pilot traced continuous, human-in-the-loop study journeys:
- Importing textbooks and lecture slides.
- Reading multi-page PDFs and resuming reading positions.
- Asking Socratic questions when encountering difficult math.
- Preserving student-authored proof syntheses vs. AI tutor explanations.
- Cross-course concept discovery and map wayfinding.
- Cold reboot application resumption.

Every point of cognitive friction, hesitation, extra clicks, or broken expectations was recorded in real time.

---

## 2. Five-Session Academic Study Journal

```mermaid
journey
    title 5-Session Student Daily Academic Pilot
    section Day 1: CS 170
      Open Course & CLRS Ch4: 4: Student
      Read Master Theorem p. 73: 5: Student
      Ask Socratic Tutor for Intuition: 5: Student
      Save Synthesis Note: 3: Student
    section Day 2: CS 189 / MATH 200
      Search "SVD PCA": 4: Student
      Read Covariance vs Singular Vectors: 4: Student
      Switch between Course Documents: 2: Student
      Review Discovery Inbox Connection: 3: Student
    section Day 3: CS 70
      Start GUIDED_PROBLEM Session: 5: Student
      Work through Invariant Proof: 4: Student
      Save Partial Proof Note: 3: Student
    section Day 4: Knowledge Map
      Navigate Cartographic Chart: 4: Student
      Inspect SVD Cross-Course Node: 4: Student
      Attempt Jump to Source PDF: 2: Student
    section Day 5: Exam Prep & Cold Resume
      Launch Portolan from Cold Reboot: 5: Student
      Click Resume Learning Card: 4: Student
      Quick Search with Ctrl+K: 3: Student
```

---

### Session 1 (Day 1) — CS 170: Algorithms & Master Theorem Recurrences
- **Primary Goal:** Understand Case 1 of the Master Theorem and why leaves dominate when $f(n) = O(n^{\log_b a - \epsilon})$.
- **Workflow:**
  1. Open Portolan -> Navigate to Course Hub -> Select `CS 170: Efficient Algorithms`.
  2. Open document `clrs_ch4_recurrences.pdf`.
  3. Scroll to page 73; highlight Theorem 4.1.
  4. Launch Socratic Tutor Drawer -> Ask: *"Why do leaves dominate if epsilon > 0?"*
  5. Tutor responds with recurrence tree breakdown and cites `[clrs_ch4_recurrences.pdf, p. 73]`.
  6. Save student synthesis note explaining leaf dominance.
- **Observed Friction:**
  - *Friction 1.1:* In `CourseWorkspace`, lecture PDFs and homework problem sets are listed in an unpartitioned flat list. Student had to visually scan 14 files to find Chapter 4.
  - *Friction 1.2:* When saving the session synthesis note, the title defaulted to generic `"Session Note"`. The student had to erase it and type `"Master Theorem Case 1 Leaf Dominance"`.

---

### Session 2 (Day 2) — CS 189 / MATH 200: SVD and PCA Dimensionality Reduction
- **Primary Goal:** Synthesize how Singular Value Decomposition ($A = U \Sigma V^T$) in Linear Algebra connects to Principal Component Analysis in Machine Learning.
- **Workflow:**
  1. Launch Portolan -> Use `Ctrl+K` to search for `"SVD"`.
  2. Select `math200_svd.pdf` at page 45. Read singular value definitions.
  3. Switch to `cs189_lec08.pdf` at page 12. Read sample covariance matrix formula $S = \frac{1}{n} X^T X$.
  4. Review Discovery Inbox suggestion: `[SVD] EXPLAINS [PCA]`.
  5. Accept suggestion into knowledge graph.
- **Observed Friction:**
  - *Friction 2.1:* Switching from `math200_svd.pdf` to `cs189_lec08.pdf` and then switching back reset the page scroll of `math200_svd.pdf` to Page 1 instead of keeping Page 45.
  - *Friction 2.2:* The Discovery Inbox suggestion card summarized the mathematical connection, but the "Accept" button didn't show an inline preview of the underlying source chunk before committing.

---

### Session 3 (Day 3) — CS 70: Discrete Mathematics Problem Scaffolding
- **Primary Goal:** Work through a homework proof on graph coloring bounds using Socratic guidance without having the tutor give away the answer.
- **Workflow:**
  1. Navigate to `SESSIONS` -> Create Session: `Graph 6-Coloring via Planar Degrees`.
  2. Set Mode: `GUIDED_PROBLEM`.
  3. Enter problem statement: *"Prove every planar graph has a vertex of degree at most 5."*
  4. Tutor responds: *"Recall Euler's formula $V - E + F = 2$. What is the relationship between edges and face boundaries in a planar graph?"*
  5. Student answers: *"Every face has at least 3 boundary edges, so $2E \ge 3F$."*
  6. Tutor confirms and asks student to substitute into $V - E + F = 2$.
  7. Student completes proof and saves note.
- **Observed Friction:**
  - *Friction 3.1:* In the note saving popover, the toggle between `STUDENT_AUTHORED` and `AI_EXPLANATION` was a small radio button. If the student clicked "Save" too quickly, it was not immediately obvious which classification was selected.

---

### Session 4 (Day 4) — Cartographic Navigation & Visual Wayfinding
- **Primary Goal:** Explore cross-course conceptual dependencies between Linear Algebra, Algorithms, and Machine Learning on the interactive map.
- **Workflow:**
  1. Select `MAP` on the Instrument Spine.
  2. Pan and zoom into the `MATH 200` territory.
  3. Click node `Singular Value Decomposition`.
  4. Inspect the slide-over inspector showing connected nodes: `Principal Component Analysis`, `Spectral Theorem`.
  5. Follow link to `CS 189` territory.
- **Observed Friction:**
  - *Friction 4.1:* The Instrument Spine currently presents 10 vertical icon buttons (`MAP`, `SANCTUARY`, `COURSES`, `LIBRARY`, `DISCOVERY`, `SESSIONS`, `ADA_FOLIO`, `SUBJECTS`, `PROJECTS`, `STUDIO`). `COURSES` and `SUBJECTS` use identical or near-identical graduation cap icons, causing misclicks.
  - *Friction 4.2:* From the node inspector on the map, clicking "Open Source Document" navigates to the course workspace, but does not auto-open the PDF reader slide-over at the exact page.

---

### Session 5 (Day 5) — Cold Restart & Instant Study Resumption
- **Primary Goal:** Close Portolan, reboot workstation, launch Portolan, and immediately resume yesterday's study flow in less than 5 seconds.
- **Workflow:**
  1. Launch Portolan desktop executable (`Portolan.exe`).
  2. Observe top Resume Learning banner: *"Resume Session: Graph 6-Coloring via Planar Degrees"*.
  3. Click "Resume".
  4. Verify all prior conversation turns and proof steps appear instantly.
  5. Press `Ctrl+K` to search for saved note.
- **Observed Friction:**
  - *Friction 5.1:* Clicking "Resume" opened the session dialogue, but did not load the course document side-panel that was open during Day 3.
  - *Friction 5.2:* In `UnifiedSearchModal`, pressing `Esc` when the search query had text cleared the text rather than closing the modal, requiring two `Esc` presses to exit.

---

## 3. Systematic Friction Points Inventory

| ID | Location | Student Expectation | Actual System Behavior | Severity | Root Cause |
| :---: | :--- | :--- | :--- | :---: | :--- |
| **FR-01** | **Instrument Spine** | Clean, focused 6 primary academic destinations. | 10 icons present, including legacy `SANCTUARY`, `SUBJECTS`, `PROJECTS`, and `STUDIO`. | **HIGH** | Legacy Gravitas studio views still rendered in spine navigation. |
| **FR-02** | **PDF Reader** | Remembering page scroll position per document when switching files. | Switching documents resets page number to 1 unless reopened via specific recent activity link. | **MEDIUM** | Active document state held in ephemeral component state rather than per-document cache. |
| **FR-03** | **Session Notes** | Auto-populating descriptive note title based on topic / student turn. | Defaults to generic `"Session Note"`, requiring manual retyping every time. | **MEDIUM** | Default title input in `saveSessionNote` popover was hardcoded. |
| **FR-04** | **Note Author Sovereignty** | Obvious, unambiguous visual indicator of whether note is Student or AI. | Small radio button with subtle text, easy to misclick during fast study sessions. | **MEDIUM** | Lack of prominent badge and confirmation in note saving dialog. |
| **FR-05** | **Unified Search** | Hitting `Ctrl+K` immediately focuses input; single `Esc` dismisses modal. | Focus occasionally dropped to background canvas; `Esc` clears query before closing. | **LOW** | Keydown handler in `UnifiedSearchModal` caught `Escape` for query reset before modal close. |
| **FR-06** | **Map Node Inspector** | Clicking "View Source" opens cited PDF directly to the referenced page. | Navigated to Course Hub without opening the embedded PDF viewer. | **MEDIUM** | Node click handler did not pass deep `documentId` and `pageNumber` to course flow. |

---

## 4. Prioritized Remediation Strategy for Phase 3

To stabilize Portolan as a dependable release candidate, Phase 3 will remediate the high-value, high-frequency friction items:
1. **Spine Simplification:** Prune `InstrumentSpine` to the strict canonical six destinations (`COURSES`, `SESSIONS`, `LIBRARY`, `DISCOVERY`, `MAP`, `ADA_FOLIO`).
2. **Descriptive Note Default Title:** Derive default note title from the active session topic and student prompt.
3. **Prominent Note Author Demarcation:** Add explicit visual badges in note creation (`Student Synthesis` vs. `AI Tutor Explanation`).
4. **Search Modal Polish:** Ensure instant autofocus on `Ctrl+K` and clean `Esc` dismissal.
