# Portolan — Performance & Resource Baseline (Phase B / H)

> **Measured Hardware:** Intel Core i5-12450H (8C/12T), 15.73 GB RAM (~6.05 GB free), NVIDIA RTX 3050 (4 GB VRAM), Windows 11 x64, Node `v24.13.0` (Electron `v24.24.0`).

---

## 1. Build & Artifact Footprint (Measured)
- `apps/desktop/dist`: **14.86 MB**
- `packages/core/dist`: **0.64 MB**
- `packages/gateways/dist`: **0.36 MB**
- Total compiled JS/CSS bundle: **15.86 MB** (excluding `node_modules` and Electron binary ~200+ MB when packaged).

## 2. Test Suite Execution & Contention (Measured)
- **Full `npm test` (`vitest run`):**
  - **Duration:** `456.19s` (~7.6 minutes).
  - **Worker Overhead:** Spawns `122` isolated workers (~2.77s startup each).
  - **Contention Result:** 4 files failed (`continuity.test.ts` timeouts at 30s, `vault-ipc.test.ts` 30s timeout, `onboarding.test.ts` supervisor startup lag, `knowledge-hub.test.ts` STT timeout).
- **Isolated Re-run of Failing 4 Files:**
  - **Duration:** `96.05s`.
  - **Result:** **242/242 tests passed** (`continuity.test.ts` 142/142, `vault-ipc.test.ts` 68/68, `onboarding.test.ts` 23/23, `knowledge-hub.test.ts` 9/9).
  - **Root Cause:** Heavy git-repo creation + SQLite + child-process spawning across 122 concurrent Vitest workers saturates disk I/O and CPU.

## 3. Live Electron Startup & Runtime (Measured)
- **Cold launch to CDP ready:** **501 ms** (`electron.exe apps/desktop/dist/main/index.js`).
- **Processes spawned:** Main process (`mainPid`) + Kernel Host utility process (`kernelPid`), plus Chromium renderer/GPU processes.
- **Discovery Benchmark (from `vitest run` output):**
  - 20 documents (60 chunks): `1,060 ms`
  - 100 documents (300 chunks): `1,898 ms`
  - 250 documents (750 chunks): `4,822 ms`

## 4. Student Laptop Constraint Implications (4 GB / 8 GB RAM, No dGPU)
- **Electron + Dual-Process Overhead:** Running Chromium + Node main + `kernel-host` utility process consumes ~250–450 MB RAM idle before any PDF rendering or AI inference.
- **Mandatory Local Ollama (`llama3.2:1b` = 1.3 GB) + No dGPU:** On a 4 GB RAM laptop without a dedicated GPU, running Windows/Linux + Electron + a 1.3 GB–4 GB quantized LLM in CPU RAM causes severe swapping and multi-minute cold starts. Moreover, `PRODUCT_EVOLUTION_020_FINAL_REPORT.md` documented that `1.2B` (`llama3.2:1b`) fails multi-step reasoning (`D4`, `G5`, `S2`) even at 85 tok/s on RTX 3050.
- **Conclusion:** Local Ollama must be **optional**, not mandatory; and the desktop shell should eliminate unnecessary background processes (like `kernel-host` when unused) and avoid heavy ML runtimes by default.
