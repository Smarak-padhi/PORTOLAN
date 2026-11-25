# Portolan — Work Loop 010 Preflight & Existing Tutor Investigation

**Mission ID:** `PORTOLAN-ROADMAP-009`  
**Phase:** 0 (Preflight & Existing Tutor Investigation)  
**Date:** 2026-11-25  
**Author:** Antigravity  
**Baseline Git HEAD:** `5e1e3236f27b2fab4e693e14709853f6a9c45be5` (`feat(portolan): improve discovery quality and provenance`)  
**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Donor Repository:** `C:\Users\smara\Desktop\Multi-agent` (Strictly read-only / untouched)  
**Status:** COMPLETE & VERIFIED  

---

## 1. Executive Summary

Portolan has established a verified academic library, folder import, embedded PDF reader, note vault, offline search, cartographic knowledge map, and evidence-grounded discovery inbox.

The objective of Work Loop 010 is to connect these capabilities into a **coherent, source-grounded Learning Session workflow**, providing Socratic tutoring that helps students understand, reason, and explain their own work—rather than acting as an automated answer generator.

This preflight investigation examines the inherited tutoring foundations from Gravitas (`apps/desktop/src/tutor/`, `SocraticTutorDrawer.tsx`, `llmClient.ts`, and `@gravitas/gateways`), assesses existing strengths and gaps, and establishes a clear **KEEP / ADAPT / REBUILD / LEAVE BEHIND** strategy.

---

## 2. Inventory of Existing Tutoring Capabilities

| Component | Path | Current Status | Description |
|:---|:---|:---|:---|
| **Tutor Contracts & Types** | `apps/desktop/src/tutor/types.ts` | Functional | Defines `TutorHelpLevel` (`NUDGE`, `CONCEPT_STRATEGY`, `DEEP_HELP`), `TutorContextAnchor`, `TutorCitation`, `TutorQueryInput`, and `TutorQueryResult`. |
| **Tutor Engine** | `apps/desktop/src/tutor/tutorEngine.ts` | Functional | Validates inputs, coordinates FTS5 document retrieval, constructs prompt messages, executes LLM completion, and extracts citations. |
| **Tutor Prompts** | `apps/desktop/src/tutor/prompts.ts` | Functional | Implements immutable educational guardrails (`TUTOR_CORE_PHILOSOPHY`), progressive assistance levels, untrusted document boundary tags (`<<<UNTRUSTED_COURSE_DOCUMENTS_START>>>`), and regex citation extraction (`[Document, p. X]`). |
| **Context Retrieval** | `apps/desktop/src/tutor/retrieval.ts` | Functional | Extracts keywords from student query and focus anchor; executes SQLite FTS5 queries against course document chunks. |
| **LLM Client Abstraction** | `apps/desktop/src/analyzer/llmClient.ts` | Functional | `OllamaAnalysisLlmClient` wraps `@gravitas/gateways/LocalOllamaAdapter` with timeout, abort signal handling, and fallback error typing. `MockAnalysisLlmClient` enables offline deterministic unit testing. |
| **Gateway & Ollama Adapter** | `packages/gateways/src/providers/localOllama.ts` | Functional | Supports streaming NDJSON chat completions over HTTP to local Ollama daemon (`http://127.0.0.1:11434`), abort signal cancellation, and error categorization (`DAEMON_UNAVAILABLE`, `TIMEOUT`). |
| **Desktop IPC Handlers** | `apps/desktop/src/main/index.ts` | Functional | Registers `gravitas:tutor-query` and `gravitas:tutor-cancel` with active query map and AbortController tracking. |
| **Preload Bridge** | `apps/desktop/src/preload/index.ts` | Functional | Exposes typed `queryTutor` and `cancelTutorQuery` methods on `window.portolanBridge`. |
| **Tutor UI Component** | `apps/desktop/src/renderer/components/courses/SocraticTutorDrawer.tsx` | Incomplete / Limited | Slide-over drawer currently mounted *only* within `AssignmentBreakdownView`. In-memory `useState` message history only; no SQLite persistence, no cross-view entry points, no notes integration, no session resume. |
| **Activity Tracking** | `apps/desktop/src/activity/recentActivityService.ts` | Functional | Persists recent documents, notes, courses, and map places in `recent_learning_activity` table for Resume Learning. Does not yet record Learning Sessions. |

---

## 3. Investigation Findings: Answers to the 10 Core Questions

### 1. What tutoring capabilities already exist?
A complete backend engine exists in `apps/desktop/src/tutor/`: input validation, FTS5 retrieval over indexed PDF chunks, progressive Socratic prompts (Levels 1–3), Ollama completion, citation parsing, cancellation support, and IPC bridging.

### 2. Which features are functional?
- Single-turn and multi-turn query execution via `SocraticTutorEngine.queryTutor()`.
- Untrusted document boundary containment (guarding against prompt injection in course PDFs).
- Citation extraction matching `[Document, p. X]` against retrieved candidate chunks.
- AbortController-driven cancellation (`cancelTutorQuery`).
- Mock LLM harness for automated offline testing.

### 3. Which features are incomplete or missing?
- **Zero Session Persistence:** Chat messages reside strictly in React component state (`useState<TutorMessage[]>`). Closing the drawer or restarting Portolan loses the entire conversation.
- **Narrow Context Scope:** The existing drawer is tightly coupled to `assignmentId` inside `AssignmentBreakdownView`. Students cannot start tutoring from a lecture PDF, a selected excerpt, a discovered topic, a personal note, or the knowledge map.
- **Missing Socratic Modes:** Only 3 generic help levels exist (`NUDGE`, `CONCEPT_STRATEGY`, `DEEP_HELP`). The required pedagogical modes (Concept Understanding, Guided Problem Solving, Code Debugging, Exam Prep, Concept Connection) are not implemented.
- **Lack of Grounding Calibration:** Responses do not declare their grounding basis (`SOURCE_GROUNDED`, `GENERAL_KNOWLEDGE`, `MIXED`, `INSUFFICIENT_CONTEXT`).
- **No Note Synthesis:** Students cannot save tutor explanations or their own insights directly into the note vault with clear provenance separation.
- **No Resume Integration:** Learning sessions are not tracked in `recent_learning_activity`.

### 4. Which can be reused without major modification?
- `SocraticTutorEngine` core pipeline and error handling.
- `TUTOR_CORE_PHILOSOPHY` and untrusted document boundary containment in `prompts.ts`.
- `retrieveTutorContext` FTS5 search logic in `retrieval.ts`.
- `OllamaAnalysisLlmClient` and `LocalOllamaAdapter` gateway streaming.
- `MockAnalysisLlmClient` for regression testing.

### 5. How is source context currently passed to the tutor?
Via `TutorQueryInput`: includes `courseId`, optional `assignmentSummary`, `requirements`, and `anchor` (`TutorContextAnchor`). `retrieveTutorContext` queries `document_chunks_fts` using keywords from the anchor and student message, injecting matching excerpts under `=== RELEVANT COURSE DOCUMENTS ===`.

### 6. Are citations preserved in generated responses?
Yes. The prompt instructs the model to cite using `[DocumentName, p. X]`. `extractCitationsFromResponse` extracts matching tokens and validates them against the candidate chunks provided in the context block.

### 7. Can tutoring work without a configured provider?
Currently, if Ollama is not running, `OllamaAnalysisLlmClient` throws `AnalysisLlmError('MODEL_UNAVAILABLE')`, and the UI displays an error banner. Tutoring does not currently offer an offline fallback mode or graceful guidance when no model is active.

### 8. Does the existing tutor distinguish student-authored content from extracted material?
Partially in the prompt header (`[STUDENT CONTEXT]` vs `<<<UNTRUSTED_COURSE_DOCUMENTS_START>>>`), but NOT in storage or UI. The UI does not separate student notes from AI explanations.

### 9. Does the tutor support streaming and cancellation?
Backend gateway `LocalOllamaAdapter.streamChat` supports streaming NDJSON chunks, and `SocraticTutorEngine` supports cancellation via `AbortSignal`. However, `SocraticTutorDrawer` uses the non-streaming `queryTutor` IPC invoke call and accumulates the full response before rendering.

### 10. Can a session be resumed without reconstructing its entire context manually?
No. Because sessions are not persisted in SQLite, restarting the application or navigating to another screen destroys the conversation.

---

## 4. KEEP / ADAPT / REBUILD / LEAVE BEHIND Classification

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           ARCHITECTURE CLASSIFICATION                       │
├─────────────────────────────────────────────────────────────────────────────┤
│  KEEP                               ADAPT                                   │
│  ├── TUTOR_CORE_PHILOSOPHY          ├── SocraticTutorEngine                 │
│  ├── Untrusted Document Isolation   ├── Context Retrieval (Multi-Source)    │
│  ├── Citation Regex & Validation    ├── Socratic Help Levels -> Modes A-E   │
│  ├── Ollama Gateway & Client        ├── Recent Learning Activity Tracking   │
│  └── Cancellation Mechanics         └── Preload Bridge & IPC Contracts      │
│                                                                             │
│  REBUILD / NEW                      LEAVE BEHIND                            │
│  ├── Learning Session SQLite Model  ├── Ephemeral Component-Only State     │
│  ├── Multi-Context Assembly Layer   ├── Assignment-Only Drawer Coupling     │
│  ├── Restrained 3-Part Workspace    └── Unlabeled AI-Generated Notes        │
│  └── Provenance-Preserving Note Save                                        │
└─────────────────────────────────────────────────────────────────────────────┘
```

1. **KEEP:**
   - Socratic prompt principles and anti-cheating guardrails.
   - Untrusted course document delimiters (`<<<UNTRUSTED_COURSE_DOCUMENTS_START>>>`).
   - Grounded citation validation logic.
   - Ollama gateway integration and mock test client.

2. **ADAPT:**
   - `SocraticTutorEngine`: Extend input payload to accept generalized `LearningSessionContext` (courses, documents, excerpts, topics, notes).
   - `prompts.ts`: Add system prompt templates for the 5 distinct Socratic modes (Concept, Problem Solving, Code Debugging, Exam Prep, Concept Connection).
   - `recentActivityService.ts`: Add `SESSION` to `activity_type` enum to make active and paused sessions first-class resumable entities.
   - `InstrumentSpine.tsx` & `App.tsx`: Provide universal navigation entry into Learning Sessions.

3. **REBUILD / NEW:**
   - **Learning Session Data Model & Storage:** Lightweight SQLite persistence in `learning_sessions` and `learning_session_messages` tables.
   - **Source-Grounded Context Assembly Service:** Bounded, prioritized multi-source context builder supporting documents, citations, notes, topics, and code.
   - **Learning Session Workspace Component:** A 3-pane restrained environment (Learning Context, Tutor Dialogue, Source & Evidence Panel).
   - **Student Note Vault Synthesis:** One-click saving of student reflections and AI explanations with explicit, immutable provenance tags.

4. **LEAVE BEHIND:**
   - Hardcoded requirement that every tutoring query must belong to an assignment milestone.
   - Ephemeral in-memory message arrays that lose student study history.

---

## 5. Non-Negotiable Safety Checklist

- [x] Donor repository `C:\Users\smara\Desktop\Multi-agent` verified untouched.
- [x] Baseline HEAD `5e1e3236f27b2fab4e693e14709853f6a9c45be5` verified with clean working tree.
- [x] Zero cloud AI dependencies made mandatory (local Ollama + offline mock support).
- [x] Student files on disk remain strictly read-only.
- [x] Database migrations are additive and defensive (zero drop/truncate).

Preflight investigation is complete. Proceeding to Phase 1: Define the Learning Session Model.
