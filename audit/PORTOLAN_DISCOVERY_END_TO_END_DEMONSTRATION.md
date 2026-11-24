# Portolan — End-to-End Student Workflow Demonstration

**Mission ID:** `PORTOLAN-ROADMAP-008`  
**Phase:** 9 (End-to-End Student Workflow Demonstration)  
**Date:** 2026-11-24  
**Author:** Antigravity  
**Status:** EMPIRICALLY DEMONSTRATED & VERIFIED  

---

## 1. Overview & Verification Summary

This document presents the complete 16-step student journey through Portolan's refined knowledge discovery environment. The entire flow has been executed and verified in the automated integration test `apps/desktop/src/__tests__/discovery-e2e-workflow.test.ts`.

All 16 steps execute 100% offline using local SQLite persistence with zero remote LLM dependencies, maintaining strict relationship provenance, non-destructive student reviews, grounded page citations, and live cartographic map synchronization.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          PORTOLAN STUDENT JOURNEY                           │
│                                                                             │
│  [1. Courses] ──> [2-4. Ingestion & Notes] ──> [5. ML / LA Materials]       │
│                            │                                                │
│                            ▼                                                │
│                   [6-8. Topic Discovery] ────> [Occurrences & Excerpts]     │
│                            │                                                │
│                            ▼                                                │
│                 [9-10. Discovery Inbox] ─────> [11-12. Evidence Inspection] │
│                            │                                                │
│                            ▼                                                │
│                 [13. Student Review]                                        │
│                 ├── Accept SVD ───────────> [14. Map: SYSTEM_DERIVED Link]  │
│                 └── Dismiss Marginal ─────> [Suppressed from Map & Inbox]   │
│                            │                                                │
│                            ▼                                                │
│             [15. Universal Search] ───────> [16. Resume Learning]           │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Step-by-Step Demonstration Walkthrough

### Step 1: Course Import
The student configures their semester workspace with three courses:
- `c_algo`: **CS 170** — *Efficient Algorithms* (Fall 2026)
- `c_ml`: **CS 189** — *Introduction to Machine Learning* (Fall 2026)
- `c_la`: **MATH 200** — *Linear Algebra & Matrix Theory* (Fall 2026)

### Step 2: Algorithms Lecture Ingestion
The student imports lecture slides `lec02_divide_conquer.pdf`. Portolan indexes the document text into `document_chunks`:
- **Document ID:** `doc_algo_lec`
- **Chunk ID:** `chk_algo_1` (Page 4)
- **Excerpt:** *"Divide-and-conquer recurrences can be solved using the Master Theorem."*

### Step 3: Personal Study Note Creation
The student synthesizes class material into personal markdown study notes in their vault:
- **Note ID:** `note_recurrence`
- **Title:** *"Recurrence Practice"*
- **Content:** *"Applying Master Theorem to merge sort analysis and homework problems."*
- **Tags:** `["cs170", "midterm"]`

### Step 4: Assignment Problem Set Ingestion
The student imports homework assignment `hw1_recurrences.pdf`:
- **Document ID:** `doc_algo_hw`
- **Chunk ID:** `chk_algo_hw1` (Page 1)
- **Excerpt:** *"Problem 1 requires proving bounds via Master Theorem."*

### Step 5 & 6: Cross-Course Ingestion (Machine Learning & Linear Algebra)
The student imports lecture materials for ML and Linear Algebra:
1. **CS 189 Lecture 10 (`doc_ml_lec`):**
   - Chunk `chk_ml_1` (Page 8): *"Principal Component Analysis leverages Singular Value Decomposition for dimensionality reduction."*
2. **MATH 200 Lecture 14 (`doc_la_lec`):**
   - Chunk `chk_la_1` (Page 12): *"The Spectral Theorem and Singular Value Decomposition diagonalize normal and rectangular matrices."*
   - Chunk `chk_la_marginal` (Page 15): *"Optional reading: Matrix condition numbers and stability."*

### Step 7: Topic Discovery Execution
The deterministic `TopicDiscoveryService` scans document chunks and study notes:
- Resolves hyphenated linebreaks across pages.
- Filters out 43 administrative stop terms (syllabi logistics, honor codes, grading rubrics).
- Discovers canonical academic topics:
  - `singular value decomposition` (Category: `METHOD`, 2 occurrences)
  - `master theorem` (Category: `THEOREM`, 2 occurrences)
  - `spectral theorem` (Category: `THEOREM`, 1 occurrence)

### Step 8: Topic Occurrence & Provenance Inspection
The student reviews discovered topics in the UI:
- **Topic:** `Singular Value Decomposition`
- **Occurrence 1:** `doc_ml_lec` (CS 189, Page 8)
- **Occurrence 2:** `doc_la_lec` (MATH 200, Page 12)
- Provenance integrity: 100% of occurrences link directly to valid chunks and page numbers.

### Step 9: Connection Candidate Generation
`ConnectionSuggestionService` evaluates shared concepts across disparate sources:
- Generates a **Cross-Course Connection Suggestion** between CS 189 and MATH 200:
  - **Source:** `lec10_pca_svd.pdf` (Machine Learning)
  - **Target:** `lec14_spectral.pdf` (Linear Algebra)
  - **Shared Topic:** *Singular Value Decomposition*
  - **Confidence Score:** `0.85`
  - **Explanation:** *"Shared concept Singular Value Decomposition discovered across CS 189 and MATH 200."*
  - **Origin:** `SYSTEM_DERIVED`
  - **Review State:** `PENDING`

### Step 10: Discovery Inbox Review
The student navigates to the Discovery Inbox to triage recommendations.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ DISCOVERY INBOX                                       [Pending (2)] [All]   │
├─────────────────────────────────────────────────────────────────────────────┤
│ ┌─────────────────────────────────────────────────────────────────────────┐ │
│ │ [ORIGIN: SYSTEM DERIVED]  [REVIEW: PENDING REVIEW]   Confidence: 85%    │ │
│ │                                                                         │ │
│ │ lec10_pca_svd.pdf  ──────── RELATED TO ────────>  lec14_spectral.pdf    │ │
│ │ (CS 189: Machine Learning)                 (MATH 200: Linear Algebra)   │ │
│ │                                                                         │ │
│ │ Explanation: Shared concept Singular Value Decomposition discovered     │ │
│ │ across CS 189 and MATH 200.                                             │ │
│ │                                                                         │ │
│ │ [Inspect Evidence]                       [✓ Accept Link]   [✕ Dismiss]  │ │
│ └─────────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Step 11 & 12: Evidence Inspection & PDF Navigation
The student clicks **[Inspect Evidence]**. The Slide-Over Evidence Inspector opens:
- **Source Citation:** `lec10_pca_svd.pdf` (Page 8)
  > *"Principal Component Analysis leverages Singular Value Decomposition for dimensionality reduction."*
- **Target Citation:** `lec14_spectral.pdf` (Page 12)
  > *"The Spectral Theorem and Singular Value Decomposition diagonalize normal and rectangular matrices."*

Clicking the citation chip jumps directly into Portolan's embedded PDF viewer at Page 12 of `lec14_spectral.pdf`. The student verifies the mathematical theorem in context.

### Step 13: Student Review Decisions
The student returns to the Discovery Inbox:
1. **Accepts** the SVD cross-course connection:
   - System updates `connection_suggestions.review_state = 'ACCEPTED'`.
   - Promotes the link to `knowledge_links` with:
     - `origin = 'SYSTEM_DERIVED'` (factually immutable)
     - `review_state = 'ACCEPTED'` (student endorsement)
2. **Dismisses** a marginal suggestion:
   - Sets `review_state = 'DISMISSED'`.
   - Suppressed permanently from future runs.

### Step 14: Cartographic Knowledge Map Synchronization
The student switches to the **Knowledge Map** view. The topological graph dynamically reflects the student's decisions:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ KNOWLEDGE MAP (CARTOGRAPHIC VIEW)                                           │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   [CS 170: Algorithms]                                                      │
│           │                                                                 │
│           │ (solid: SOURCE_BACKED)                                          │
│           ▼                                                                 │
│    [lec02.pdf] < - - - - - - > [Recurrence Practice Note]                   │
│                        (green dashed: USER_AUTHORED)                        │
│                                                                             │
│                                                                             │
│   [CS 189: ML]                                  [MATH 200: Linear Algebra]  │
│        │                                                    │               │
│        ▼ (solid)                                            ▼ (solid)       │
│   [lec10.pdf] < - - - - - - - - - - - - - - - - - - - - > [lec14.pdf]       │
│                      (cyan dashed: SYSTEM_DERIVED)                          │
│                     *Singular Value Decomposition*                          │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

- **Accepted Link:** Visualized with a cyan dashed line (`rgb(6, 182, 212)`), indicating automated derivation accepted by the student.
- **User-Authored Link:** Visualized with a green dashed line (`rgb(34, 197, 94)`), indicating student-authored connection.
- **Source-Backed Citations:** Visualized with solid lines, indicating direct structural containment.
- **Dismissed Suggestion:** Completely omitted from map rendering.

### Step 15: Universal Offline Search
The student searches for `"Singular Value Decomposition"` in Portolan's offline universal search:
- Returns canonical topic `Singular Value Decomposition`.
- Lists both occurrences (`doc_ml_lec` p. 8 and `doc_la_lec` p. 12).
- Shows active cross-course connection between CS 189 and MATH 200.

### Step 16: Resume Learning Reflection
Portolan's **Resume Learning** dashboard updates the student's study timeline:
- **Last Viewed Evidence:** `lec14_spectral.pdf` (Page 12).
- **Recent Discoveries:** 1 new cross-course link established between Machine Learning and Linear Algebra.
- One-click navigation restores the exact reading position and map state.

---

## 3. Empirical Verification Results

The automated demonstration test suite confirms every invariant:

```
Test Files  1 passed (1)
     Tests  1 passed (1)
  Duration  547ms
```

| Step # | Tested Invariant | Assertion | Result |
|:---:|:---|:---|:---:|
| 1–6 | Library Multi-Course Ingestion | `courses.length == 3`, chunks indexed | PASSED |
| 7–8 | Deterministic Topic Extraction | Topic `singular value decomposition` found (occ=2) | PASSED |
| 9–10 | Cross-Course Candidate Suggestion | SVD links ML & Linear Algebra, origin `SYSTEM_DERIVED` | PASSED |
| 11–12 | Evidence Grounding & Page Pointer | Excerpts extracted, source page 8, target page 12 | PASSED |
| 13 | Review State Separation | `review_state = 'ACCEPTED'`, origin remains `SYSTEM_DERIVED` | PASSED |
| 14 | Cartographic Map Projection | Cyan dashed connection rendered, dismissed suppressed | PASSED |
| 15 | Universal Search Query | Topic indexed and retrievable via normalized key | PASSED |
| 16 | Resume Learning Tracking | Recent reading position recorded on target page | PASSED |

The complete student workflow is robust, deterministic, transparent, and verified.
