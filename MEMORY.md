# MEMORY.md — Persistent Project Knowledge

## Vision & Identity
- **Product:** Portolan — Personal Engineering Companion ("Engineering OS") from university to professional life.
- **Approved Architecture Direction:** Strategy B — Selective Refactoring into modular `@portolan/domain` + slim Electron 44 shell, with a controlled Tauri 2 feasibility benchmark planned after Phase 2.
- **Hackathon Radar:** Kept as an independent application (`c:\Users\smara\Desktop\PROJECTS\HACKATHON RADAR`); integrated later via `@portolan/domain`'s `RadarFeedEnvelope` contract.

## Key Decisions (Phase 0 & Phase 1)
1. **Recovery & Archive Tags:** `checkpoint/pre-phase1-b4e042b` (pre-Phase 1), `checkpoint/recovered-baseline`, and `archive/gravitas-kernel-and-continuity`.
2. **Phase 1A Stabilization:**
   - Fixed Windows drive-letter case sensitivity in `apps/desktop/src/main/ipcAuth.ts` without weakening frame/origin/traversal checks.
   - Capped `vitest.config.ts` `maxWorkers: 4` to eliminate 122-worker disk/CPU contention.
   - Removed silent sample-data fallbacks in `knowledgeGraphResolver.ts` and `AdaStudyFolio.tsx` (demo mode opt-in only via `portolan_demo_mode=1`).
   - Fixed horizontal pill overflow in `LearningSessionWorkspace.tsx`.
   - Fixed scanned-PDF OCR in `ocrService.ts` via zero-dependency `encodeRawPixelsToBmp` + `tesseract.js`.
3. **Phase 1B Decoupling:**
   - Created portable `@portolan/domain` (`packages/domain`) with AI contracts, Shared Companion & Learning Evidence model, Radar contract, and RRF search ranking.
   - Extracted `academicServices.ts` (fixing `activeFlashcardService` profile-switch leak) and `ipc/studyDataIpc.ts` from `main/index.ts`.
4. **Phase 1C Empirical Baseline:**
   - Electron idle working set measured at `567.76 MB` (`6` processes), interactive startup `1,999 ms`, compiled dist `15.90 MB`.
