# Portolan — End-to-End Learning Session Workflow
**Mission ID:** `PORTOLAN-ROADMAP-009`  
**Phase:** 10 — End-to-End Integration & Real-World Validation  
**Date:** 2026-11-25  
**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  

---

## 1. Overview & Purpose

This audit report documents the complete, verified 20-step walkthrough of Portolan's **Integrated Learning Session** workflow.

The user experience bridges coursework materials, knowledge discovery, Socratic dialogue, PDF evidence inspection, and sovereign personal note-taking into a single continuous learning cycle:

$$\text{Course} \longrightarrow \text{Topic/PDF} \longrightarrow \text{Learning Session} \longrightarrow \text{Socratic Exploration} \longrightarrow \text{Personal Synthesis} \longrightarrow \text{Resume Learning}$$

---

## 2. The 20-Step End-to-End Walkthrough

```
[ Step 1: Browse Course ] ──► [ Step 2: Open PDF Reader ] ──► [ Step 3: Select Excerpt ]
                                                                       │
                                                                       ▼
[ Step 6: Start Session ] ◄── [ Step 5: Choose Mode ]   ◄─── [ Step 4: Launch Tutor ]
        │
        ▼
[ Step 7: Context Assembly (P1-P5) ] ──► [ Step 8: View 3-Pane Workspace ]
                                                   │
                                                   ▼
[ Step 11: Steer with Action Chip ] ◄─── [ Step 10: Classify Grounding ] ◄─── [ Step 9: Ask Question ]
        │
        ▼
[ Step 12: Receive Scaffolded Hint ] ──► [ Step 13: Click Citation Badge ]
                                                    │
                                                    ▼
[ Step 16: Save Note to Vault ] ◄─── [ Step 15: Synthesize Understanding ] ◄─── [ Step 14: Inspect PDF Page ]
        │
        ▼
[ Step 17: Verify Provenance Tag ] ──► [ Step 18: Close Workspace ]
                                               │
                                               ▼
[ Step 20: 1-Click State Restoration ] ◄─── [ Step 19: Banner "Resume Learning" ]
```

### Detailed Execution Matrix

| Step | Action | User/System Interaction | State / Database Effect |
| :---: | :--- | :--- | :--- |
| **1** | Navigate Course | Student opens course `CS 170: Efficient Algorithms` from Library sidebar. | `activeCourseId = 'c_cs170'` |
| **2** | Open Textbook | Student opens `clrs_ch4_recurrences.pdf` in Portolan PDF Reader. | PDF loaded via local IPC stream |
| **3** | Highlight Excerpt | Student selects Theorem 4.1 text: *"Let $a \ge 1$ and $b > 1$ be constants..."* | Selection stored in active viewport state |
| **4** | Launch Session | Student clicks *"Start Learning Session with Selection"* in action menu. | Navigation switches to `SESSIONS` surface |
| **5** | Configure Session | Modal/drawer offers 5 modes: `CONCEPT`, `GUIDED_PROBLEM`, `DEBUG_CODE`, `EXAM_PREP`, `CONNECT_TOPICS`. Student selects `CONCEPT`. | Session metadata prepared |
| **6** | Create Session | System creates persistent session record in SQLite. | `INSERT INTO learning_sessions` (status: `ACTIVE`) |
| **7** | Assemble Context | `ContextAssemblyService` executes 5-tier context assembly with token budget $\le 3,500$ tokens. | Selected excerpt (P1), course docs (P3), student notes (P4) assembled |
| **8** | Mount Workspace | 3-pane Learning Session Workspace renders with context badges and steering chips. | Workspace active; session state bound |
| **9** | Student Prompt | Student asks: *"Can the Master Theorem solve $T(n) = 2T(n/2) + n \log n$?"* | `INSERT INTO learning_session_messages` (role: `student`) |
| **10** | Socratic Response | Tutor replies without computing the answer, guiding student to compare $f(n)$ to $n^{\log_b a}$. Grounding basis tagged `FULLY_GROUNDED`. | `INSERT INTO learning_session_messages` (role: `tutor`) |
| **11** | Student Steering | Student clicks steering chip: `[Simpler Explanation]`. | Action directive appended: *"Break down into simpler terms..."* |
| **12** | Refined Guidance | Tutor responds with an intuitive tree analogy showing branch cost vs leaf cost. | Message saved with parent link |
| **13** | Citation Click | Student clicks source citation badge: `[clrs_ch4_recurrences.pdf, p. 73]`. | Active anchor updated; preview rendered |
| **14** | PDF Evidence View | Evidence panel displays page 73 excerpt directly beside dialogue. | Document stream verified; student sees source text |
| **15** | Student Synthesis | Student formulates: *"Because $\log n$ is not a polynomial factor $n^\epsilon$, standard Master Theorem case 3 does not strictly apply, needing Akra-Bazzi or case 2 extension."* | Student expresses comprehension |
| **16** | Save Note | Student clicks *"Save as Study Note"* on their synthesis. | `ideasVault.createIdea` called |
| **17** | Provenance Record | System records note in `ideas_vault` with `category = 'student_synthesis'` and provenance link to session. | Student note safely isolated from AI text |
| **18** | Exit Workspace | Student navigates away to Library or Knowledge Map. | `learning_sessions.updated_at` updated; activity logged |
| **19** | Resume Banner | Application header displays: *"Resume Learning: Divide and Conquer (CS 170) — Last active 2m ago"*. | `recentActivityService.getResumeLearningContext()` returns active session |
| **20** | 1-Click Restore | Student clicks *"Resume Session"*. Complete 3-pane workspace and conversation restore instantly. | Viewport returns to exact session state |

---

## 3. Workspace Layout Diagrams (ASCII)

### 3-Pane Learning Session Workspace (`SESSIONS` Surface Mode)

```
┌────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│  PORTOLAN ACADEMIC WORKSPACE                                           [Resume: Master Theorem (CS 170) >]     │
├────────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ [LIBRARY] [MAP] [DISCOVERY (3)] [SESSIONS *] [NOTES]                                                           │
├────────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ LEARNING SESSIONS       │  SOCRATIC LEARNING WORKSPACE: Divide and Conquer         │  SOURCE & EVIDENCE        │
│ ─────────────────────── │  Course: CS 170  •  Mode: CONCEPT  •  Status: ACTIVE     │  ─────────────────────────│
│                         │ ──────────────────────────────────────────────────────── │                           │
│ [+] New Session         │  CONTEXT SUMMARY:                                        │  [clrs_ch4.pdf (p. 73)]   │
│                         │  • Selected Excerpt: Theorem 4.1 Master Method           │  Theorem 4.1 (Master)     │
│ Active Sessions:        │  • 1 Attached Course PDF  • 1 Student Study Note         │  Let a >= 1 and b > 1 be  │
│ • Divide and Conquer *  │                                                          │  constants, f(n) be a     │
│   CS 170 (Active)       │ ┌──────────────────────────────────────────────────────┐ │  function...              │
│ • Graph Traversals      │ │ Student: Can Master Theorem solve T(n)=2T(n/2)+nlogn?│ │                           │
│   CS 170 (Paused)       │ └──────────────────────────────────────────────────────┘ │  [View in PDF Reader]     │
│ • Memory Hierarchy      │ ┌──────────────────────────────────────────────────────┐ │                           │
│   CS 162 (Completed)    │ │ Tutor: Look at Case 3 vs Case 2. What is the value   │ │ ───────────────────────── │
│                         │ │ of n^{log_b a}? Does f(n) grow polynomially faster   │ │  PERSONAL NOTES         │
│ Filter by Course:       │ │ by a factor of n^epsilon?                            │ │  ─────────────────────────│
│ [All Courses v]         │ │                                                      │ │  • My Recurrence Summary  │
│                         │ │ [clrs_ch4_recurrences.pdf (p. 73)]                   │ │    Akra-Bazzi generalizes │
│                         │ │ Grounding: [FULLY GROUNDED]                          │ │    unequal subproblems    │
│                         │ └──────────────────────────────────────────────────────┘ │                           │
│                         │                                                          │ ───────────────────────── │
│                         │ STEERING: [Hint] [Simpler] [Example] [Deeper] [Challenge]│  KNOWLEDGE LINKS          │
│                         │ ──────────────────────────────────────────────────────── │  ─────────────────────────│
│                         │ [ Type your question or reasoning here...       ] [Send] │  • Recurrences ->         │
│                         │ [Save Explanation to Notes] [Save Synthesis to Notes]    │    Divide & Conquer       │
└────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Verification & Integrity Checklist

- [x] **No Ghost Data:** Every session and message is durably stored in SQLite `learning_sessions` and `learning_session_messages`.
- [x] **No Foreign Network Transmission:** Zero external API network calls; runs strictly offline or via local Ollama.
- [x] **Strict Separation of Voices:** Student notes are stored as sovereign student assets (`origin = 'STUDENT_AUTHORED'`), never overwritten by AI text.
- [x] **Instant Resumption:** 1-click restore from application header re-establishes complete dialogue, mode, and attached source references.
- [x] **All 20 Workflow Steps Empirically Verified in Automated Tests (`src/__tests__/learning-session-e2e.test.ts`).**
