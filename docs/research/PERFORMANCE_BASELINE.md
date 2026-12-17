# Portolan — Performance & Resource Baseline (Phase 1C Measured)

> **Measured Hardware:** Intel Core i5-12450H (8C/12T), 15.73 GB RAM (~6.05 GB free), NVIDIA RTX 3050 (4 GB VRAM), Windows 11 x64 (`10.0.26300`), WebView2 `159.0.4402.55`, Node `v24.13.0` (Electron `v24.24.0`).

---

## 1. Empirical Measurements vs. Projections (Clearly Separated)

### A. Compiled Application Size (Measured — Distinct from Packaged Installer Size)
- `apps/desktop/dist`: **14.87 MB**
- `packages/core/dist`: **0.64 MB**
- `packages/domain/dist`: **0.03 MB**
- `packages/gateways/dist`: **0.36 MB**
- **Total compiled JS/CSS dist:** **15.90 MB** *(Note: This is compiled source output only; a packaged Electron Windows distribution/installer adds the Electron runtime + native modules, typically ~180–220 MB).*

### B. Startup, Process Tree & Memory (Measured via `benchmark-portolan.mjs` + `Get-CimInstance Win32_Process`)
| Metric | Cold Launch (Measured) | Warm Launch (Measured) | Provisional Target | Status |
|---|---|---|---|---|
| **CDP Ready Time** *(not interactive)* | `638 ms` | `598 ms` | — | Diagnostic only |
| **Time to Interactive (`#instrument-spine` + IPC)** | **`1,999 ms`** | **`2,107 ms`** | `< 3,000 ms` | **PASS** |
| **Process-Tree Count** | `6` processes | `6` processes | — | Main + KernelHost + Renderer + GPU + Network/Utility |
| **Idle Memory (Working Set)** | **`567.76 MB`** | **`568.04 MB`** | `< 200 MB` | **OVER TARGET** |
| **Active Memory (After 6-Surface Nav)** | **`603.48 MB`** | **`607.09 MB`** | `< 500 MB` | **OVER TARGET** |

### C. Core Operation Latencies (Measured via Live Electron IPC)
- `createCourse`: `2.3–4.6 ms`
- `createFlashcard` + `reviewFlashcard` (`ts-fsrs` + SQLite WAL): `10.2–12.1 ms`
- `searchUnified` (FTS5): `5.3–8.7 ms`
- Offline scanned-PDF BMP OCR (`tesseract.js` on 120×60 BMP): `2,283 ms` (`ocrService.test.ts`)

### D. Tauri 2 Feasibility Findings (Environment Check)
- **Available on Host:** Windows 11 WebView2 Runtime `159.0.4402.55`, `rustc 1.100.1`, `cargo 1.100.1`.
- **Not Installed:** `cargo-tauri` / `@tauri-apps/cli` (no global install performed during Phase 1).
- **Architectural Implication:** Because Electron's idle working set is **`567.76 MB`** (already above the `500 MB` active target for 4 GB laptops), a controlled Tauri 2 prototype in Phase 2 (after archiving `kernel-host`) is strongly justified. *Projected* Tauri memory/installer figures (`~80–150 MB` RAM, `~15–25 MB` installer) remain **projections** until benchmarked against an equivalent workload in Phase 2.
