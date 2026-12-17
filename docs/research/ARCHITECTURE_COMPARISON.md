# Phase H — Architectural Strategy Comparison

> **Target Constraint:** Must run smoothly on ordinary student laptops (4–8 GB RAM, limited storage, no dedicated GPU, Windows/macOS/Linux) with offline core capability and zero mandatory large model downloads.

---

## 1. The Five+ Candidate Strategies
- **Strategy A — Extend Current Portolan As-Is:** Keep Electron 44, `WorkSessionKernel`, `DesktopSupervisor`, monolithic `main/index.ts`, and React 19 UI unchanged; bolt on DSA/Radar/Career.
- **Strategy B — Selectively Refactor (Modular Electron + Domain Core):** Extract `@portolan/domain` (SQLite, FSRS, Ingestion, Search, Tutor, DSA, Radar, Career, Security) from Electron; archive Gravitas `WorkSessionKernel`/`continuity`; split `main/index.ts` and `App.tsx`; make AI multi-mode (No-AI / Local / BYOK).
- **Strategy C — Rebuild as Modular Tauri 2 Desktop App:** Rust core (`rusqlite` + FTS5 + `sqlite-vec` + `tree-sitter`) + OS native WebView (WebView2 on Windows, WebKit on macOS/Linux) + React 19 UI.
- **Strategy D — Connected Ecosystem (Shared Local Core + Optional Web/Mobile Companion):** Local desktop core exposing localhost/encrypted-sync API + lightweight web/mobile companion for FSRS review & Radar alerts.
- **Strategy E — Dedicated Engineering OS / Linux Distro:** Custom Linux ISO / desktop environment pre-configured with compilers, containers, and Portolan shell.
- **Hybrid Web + Desktop Variant:** Web SaaS/PWA + optional local CLI/bridge agent.

---

## 2. 18-Criteria Evaluation Matrix (1 = Poor, 5 = Excellent)

| Criterion | A: Extend As-Is | B: Selective Refactor (Electron) | C: Rebuild (Tauri 2) | D: Connected Ecosystem | E: Dedicated Linux OS | Hybrid Web + Local Agent |
|---|---|---|---|---|---|---|
| 1. Student Accessibility | 3 | **4** | **5** | 4 | 1 (requires dual-boot/VM) | 4 |
| 2. Installation Size | 2 (~220 MB) | 2 (~200 MB) | **5 (~15–25 MB)** | 3 | 1 (2–4+ GB ISO) | 4 |
| 3. Memory Consumption (4/8 GB) | 2 (~350–450 MB) | 3 (~220–320 MB) | **5 (~80–150 MB)** | 3 | 2 | 3 |
| 4. CPU Usage | 3 | 4 | **5** | 4 | 3 | 4 |
| 5. Battery Impact | 2 | 3 | **5** | 3 | 3 | 3 |
| 6. Startup Time | 4 (501ms CDP) | 4 | **5 (<300ms)** | 4 | 2 | 4 |
| 7. Offline Capabilities | **5** | **5** | **5** | 4 | **5** | 2 (needs host/cache) |
| 8. Native Integration | 4 | 4 | **5** | 4 | **5** | 2 |
| 9. Cross-Platform Compat | 4 | 4 | 4 (WebView diffs) | 4 | 1 | **5** |
| 10. Code Reuse (Existing) | **5** | **5** | 2 (rewrite main in Rust) | 4 | 2 | 3 |
| 11. Modularity | 1 (3.9k-line main) | **5** | **5** | **5** | 3 | 4 |
| 12. Security | 4 (drive-case bug) | **5** | **5** | 4 | 4 | 3 |
| 13. Maintenance | 2 | **5** | 3 (Rust+TS) | 3 | 1 (OS patching!) | 3 |
| 14. Synchronization | 2 | 3 | 3 | **5** | 2 | **5** |
| 15. Development Effort | **5** | 4 | 2 (8–12 wks rewrite) | 2 | 1 | 3 |
| 16. Distribution | 3 | 3 | **5** | 3 | 1 | **5** |
| 17. User Experience | 3 | **5** | **5** | 4 | 2 | 4 |
| 18. Future Extensibility | 2 | **5** | **5** | **5** | 2 | 4 |
| **Total Score (/90)** | **56** | **75** | **78** | **69** | **43** | **64** |

---

## 3. Architectural Verdict
- **Reject Strategy E (Dedicated OS/Distro):** Maintaining a Linux distribution, hardware drivers, and dual-boot friction actively *excludes* 90%+ of ordinary Windows/macOS students. Nothing in Portolan requires custom kernel/OS ownership—sandboxing Python/DSA is cleanly solved by **Pyodide (WASM)** and local toolchains.
- **Recommended Path: Strategy B Now → Strategy C/D Evolution Path:**
  1. **Immediate (Phase 1–2):** Execute **Strategy B (Selective Refactor)** — decouple all business logic (`@portolan/core-domain`: SQLite, FSRS, Ingestion, Search, Tutor, DSA, Radar, Career) from Electron into pure TypeScript packages, archive Gravitas `WorkSessionKernel`/`continuity`, and split `main/index.ts`. This delivers a clean, fast, 100%-reusable core in weeks instead of months.
  2. **Medium-Term (Phase 3+):** Because `@portolan/core-domain` is decoupled from Electron, we can either ship a **Tauri 2 shell (Strategy C)** with a Node/Rust sidecar (cutting installer from ~200 MB to ~20 MB and idle RAM by ~50% for 4 GB laptops) OR add an **optional encrypted sync / mobile FSRS+Radar companion (Strategy D)** without rewriting business logic.
