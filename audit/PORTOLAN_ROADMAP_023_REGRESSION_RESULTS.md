# PORTOLAN ROADMAP 023 — REGRESSION & VALIDATION RESULTS

**Mission:** `PORTOLAN-ROADMAP-023`  
**Date:** 2026-11-27

---

## 1. Engineering Checks (All Post-Edit)

| Check | Command | Outcome | Notes |
| :--- | :--- | :---: | :--- |
| **Build** | `npm run build` | ✅ PASS | `@gravitas/core`, `@gravitas/gateways`, `@gravitas/prompts`, `@portolan/desktop` built cleanly. |
| **Typecheck** | `npm run typecheck` | ✅ PASS | `0` TypeScript errors across all 4 workspaces. |
| **Targeted AI, Citation & IPC Suites (Post-Final Edit)** | `npx vitest run localOllama.test.ts tutorEngine.test.ts tutorIpc.test.ts adversarialCitationAndReliability.test.ts socratic-tutoring-modes.test.ts ipc-parity.test.ts ollama-stream-ipc.test.ts` | ✅ PASS | `80/80` tests passed across all 7 suites (`15 + 32 + 4 + 12 + 4 + 5 + 8`). |
| **Full Suite (Controlled Concurrency, Pre-Review Hardening Tweak)** | `npx vitest run --maxWorkers=2` | ✅ PASS | **`125/125` test files, `1927/1927` tests passed** (note: unbounded worker runs in Loop 022 had 3 CPU-contention timing flakes; `--maxWorkers=2` eliminated worker contention). |
| **Windows Packaging** | `npm run package:windows` | ✅ PASS | Produced `Portolan.exe`, `Portolan-Setup.exe`, and `Portolan-0.0.1-win32-x64.zip`. |
| **Packaged GUI Validation** | `verify_023_gui.mjs` against `Portolan.exe` (`PORTOLAN_DATA_ROOT=%TEMP%\portolan-021-data`) | ✅ PASS | Offline status pill, 28 fenced `<pre><code>` blocks, formatted timestamps, centered Map + `Course Document` label, and `pdfOpened: true` verified. |
