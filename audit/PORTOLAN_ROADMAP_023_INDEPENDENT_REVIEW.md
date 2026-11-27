# PORTOLAN ROADMAP 023 — INDEPENDENT SECURITY & CITATION REVIEW

**Mission:** `PORTOLAN-ROADMAP-023`  
**Reviewer:** Independent `research` Subagent (`6af5b80e-4fde-4ae0-8d13-d4a897a2df21`)  
**Date:** 2026-11-27

---

## 1. Core Security & Isolation Findings
- **Loopback / SSRF Protection:** Preserved in `resolveLoopbackEndpoints()` (`localOllama.ts:79-125`). Reviewer noted `health()` and `execute()` previously lacked `redirect: 'error'`, which was **fixed immediately post-review**.
- **Personal Compass Isolation:** Confirmed `PersonalCompassProfile` never enters `items`, `candidateCitations`, `document_chunks`, or `TutorCitation[]`.
- **IPC Parity & Sender Authorization:** `gravitas:ollama-status` registered via dual-namespace `handle(...)` and gated by `validateOllamaStreamSender()`.
- **UI XSS Safety:** Fenced code blocks render via pure React JSX (`<pre><code>`), zero `dangerouslySetInnerHTML`.

## 2. Review Challenges Raised & Resolved Post-Review

| Finding | Severity | Resolution Applied in Loop 023 |
| :--- | :---: | :--- |
| Loose substring match (`rawStem.length >= 2`) in `extractCitationsFromResponse` could promote `[FakeNotes.pdf, p. 2]` to `notes.pdf` | **Medium** | **FIXED:** Tightened matching in `prompts.ts` to exact/hyphenated/prefix matches with `rawStem.length >= 4` and best-overlap chunk selection on multi-chunk pages. |
| Single-token overlap (`overlap >= 1`) and dropping `<4`-char CS acronyms in `isCitationClaimSupported` | **Medium** | **FIXED:** Added `TECHNICAL_SHORT_TOKENS` (`BFS`, `DFS`, `MST`, `SQL`, `TCP`, `DAG`, etc.), expanded discourse stop-words, and required `>= 2` stems on longer excerpts. |
| Legacy `queryTutor()` downgraded `MODEL_NOT_FOUND` to `INTERNAL_ERROR` | **Medium** | **FIXED:** Added explicit `MODEL_NOT_FOUND` branch in `tutorEngine.ts`. |
| `listModels()` only probed `/api/tags` (failing on LM Studio `/v1/models`) and cleared timeout before `.json()` | **Low** | **FIXED:** Added `/v1/models` fallback and wrapped `.json()` inside `try / finally { clearTimeout(timer) }`. |
| `candidateCitations` populated prior to `14,000`-char `charBudget` trimming | **Low** | Documented as carry-forward improvement (all entries remain real course DB rows). |
| `localOllama.test.ts` `REQ-SEC-PRO-01` & `tutorEngine.test.ts:476` | **Verified** | Confirmed intentionally updated to assert `404 → MODEL_NOT_FOUND` and no manufactured citations. |
