# Performance Budget & Electron-vs-Tauri Benchmark Specification

> **Current Measured Baseline (`5fbea35`):** `15.90 MB` compiled dist | `1,999 ms` cold interactive startup | **`567.76 MB` idle working set** (`6` processes) | **`603.48 MB` active working set**.

---

## 1. Root Causes of the `567.76 MB` Idle Working Set & Mitigation Plan
1. **Unconditional `kernel-host` Utility Process (`main/index.ts:3429`):** Spawns an extra Node/V8 process (`DesktopSupervisor`) on every academic launch even when Gravitas multi-agent orchestration is unused.
   - *Phase 2 Action:* Gate `DesktopSupervisor` / `kernel-host` behind an opt-in flag (`PORTOLAN_ENABLE_KERNEL=1`) and lazy-start only if legacy Vault/Continuity is invoked.
2. **Eager Main-Process Module Loading:** `main/index.ts` imports `pdfjs-dist`, `tesseract.js`, and all services at startup.
   - *Phase 2 Action:* Dynamic `import()` for `pdfjs-dist`, `tesseract.js`, and `transformers.js`; run OCR and embeddings inside short-lived, terminable `utilityProcess`/Worker threads that exit after idle timeout.
3. **SQLite & Cache Bounding:** Set `PRAGMA cache_size = -8000` (8 MB cap), `PRAGMA temp_store = MEMORY`, and `PRAGMA journal_size_limit = 16777216`.

---

## 2. Reproducible Laptop Workload Profiles & Targets
| Profile | Hardware Constraint | Target Idle RAM | Target Active RAM | Target Cold Interactive | Max Base Install |
|---|---|---|---|---|---|
| **4 GB Student Laptop** | Dual/Quad CPU, 4 GB RAM, no dGPU, Mode 0/1 | `< 200 MB` | `< 450 MB` | `< 3,000 ms` | `< 100 MB` (Tauri) / `< 200 MB` (Electron) |
| **8 GB Student Laptop** | 4–8C CPU, 8 GB RAM, no dGPU, Mode 0/1/2(1B) or 3 | `< 250 MB` | `< 500 MB` | `< 2,500 ms` | `< 200 MB` |

*(Note: Full packaged installer size (`dist-package/`) must be measured separately from `15.90 MB` compiled `dist`.)*

---

## 3. Controlled Electron-vs-Tauri 2 Benchmark Specification (Post-Phase 2 Decision)
Do **not** compare an empty Tauri shell against full Electron. Both prototypes must execute the exact same workload:
1. Render the React 19 `Telemetry Codex` shell (`InstrumentSpine` + `DailyCompass` + `CourseHub`).
2. Open a 50-document / 500-chunk SQLite WAL + FTS5 database and run 10 search queries + 5 FSRS card reviews.
3. Open and scroll a 20-page synthetic PDF.
4. Measure: packaged installer size (`.exe`/NSIS), cold interactive startup, idle working set (all processes summed), active working set after PDF + search, and 10-minute idle CPU/battery impact.
