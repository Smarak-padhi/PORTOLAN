# ROADMAP.md — Portolan Execution Roadmap

- [x] **Milestone 1 — Workspace Recovery & Bloat Pruning:** Restore `node_modules` & `package-lock.json`, remove stray root `.db`, fix `@gravitas/gateways` imports, prune dead 3D world & unreachable legacy UI surfaces.
- [x] **Milestone 2 — Core Trust & UX Fixes:** Fix `AdaStudyFolio` Markdown export/import, 105s Ollama cold-start timeout + warming UI, retrieved-context citation fallback, KaTeX/Markdown rendering in `LearningSessionWorkspace`, and Knowledge Map viewport auto-fitting.
- [x] **Milestone 3 — Complete Study Loop:** Implement SQLite-backed `ts-fsrs` flashcards (`FlashcardService`), opt-in local PDF OCR (`ocrService` via `tesseract.js`), and opt-in `sqlite-vec` hybrid search (`VectorSearchService`).
- [x] **Milestone 4 — Onboarding, Docs & Verification:** Skippable 3-step onboarding modal, persistent `AGENTS.md`/`MEMORY.md`/`WORKFLOW.md`, full test suite & live Electron verification.
