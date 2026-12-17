# ROADMAP.md — Portolan Execution Roadmap

- [x] **Phase 0 — Recovery & Baseline:** Tagged `checkpoint/pre-phase1-b4e042b` and `checkpoint/recovered-baseline`; separated obsolete Gravitas deletions from functional additions; backed up `HACKATHON RADAR`.
- [x] **Phase 1A — Stabilization:** Fixed Windows IPC drive-letter auth (`ipcAuth.ts`), Vitest `maxWorkers: 4` contention, honest empty states (Knowledge Map & `AdaStudyFolio`), `LearningSessionWorkspace` pill wrap, and scanned-PDF BMP OCR (`ocrService.ts`).
- [x] **Phase 1B — Architectural Decoupling:** Created zero-dependency `@portolan/domain` (`AiProviderAdapter`, Companion/Evidence model, Radar contract, RRF ranking); extracted `academicServices.ts` & `ipc/studyDataIpc.ts` from `main/index.ts`; archived Gravitas kernel/continuity (`archive/gravitas-kernel-and-continuity`).
- [x] **Phase 1C — Performance & Search Evaluation:** Measured cold/warm interactive startup (`1,999 ms` / `2,107 ms`), process-tree memory (`567.76 MB` idle, `603.48 MB` active), and FTS5 vs Vector vs Hybrid RRF retrieval.
- [ ] **Phase 2 — Pedagogical Core, Portolan DSA & Controlled Tauri Prototype:** Implement Mode 0/1/3 AI adapters, CodeAid/PRIMM/Fading tutor modes, Pyodide + `web-tree-sitter` DSA lab, and benchmark a Tauri 2 prototype.
- [ ] **Phase 3 — Portolan Build & Prep:** Repo scanner, 10-step ADR mentor, `.tours/` walkthroughs, AI-code accountability, and Project Defense interviews.
- [ ] **Phase 4 — Portolan Radar & Career:** Connect `HACKATHON RADAR` via `RadarFeedEnvelope`, add `ats-job-board-apis`, and build Provenance Resume Vault.
