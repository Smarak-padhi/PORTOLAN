# PORTOLAN ROADMAP 023 — UX IMPROVEMENTS

**Mission:** `PORTOLAN-ROADMAP-023`  
**Date:** 2026-11-27

---

## 1. Student-Facing AI Status & Recovery (`LearningSessionWorkspace.tsx`)
- Added non-blocking header indicator `#sessions-local-ai-status` displaying honest local states (`Checking AI...`, `Local AI Ready` + installed model dropdown, `No Model Installed`, `Local AI Offline`, `Loading / Thinking`) via `gravitas:ollama-status`.
- Replaced raw error codes (`MODEL_UNAVAILABLE`, `MODEL_NOT_FOUND`, `TIMEOUT`, `CANCELLED`) with concise, actionable student-friendly guidance keeping PDFs and Study Folio 100% accessible offline.
- Upgraded `Verify Source Citations` chips to navigate directly via `cite.documentId` + `cite.pageNumber`.

## 2. Independent Experience Polish (Verified in Packaged `Portolan.exe`)
- **Sessions Fenced Code Blocks:** `preCodeBlocks: 28` rendered cleanly in `023_sessions.png` inside `<pre><code>` blocks styled with `tokens.codeBg` and `tokens.codeBorder`.
- **Study Folio Timestamps (`AdaStudyFolio.tsx`):** Replaced raw `.187Z` ISO tail slice with readable local formatting (`Nov 27, 01:14 PM` in `023_folio.png`, `hasRawIsoTail: false`).
- **Knowledge Map Initial Fit-to-Content (`PortolanCartographicWorkspace.tsx`):** Auto-centered and scaled initial graph bounds to the canvas area right of the inspector drawer (`023_map.png` shows `CS201` + document/subject nodes centered without clipping).
