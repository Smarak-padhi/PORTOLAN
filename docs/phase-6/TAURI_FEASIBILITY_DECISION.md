# Tauri 2 Feasibility Decision

## 1. Current Environment Status
As documented in `docs/phase-3/DSA_PERFORMANCE.md` and `docs/phase-5/PHASE_6_HANDOFF.md`, `cargo-tauri` and MSVC Build Tools are not installed on the current Windows build host.

## 2. Architectural Readiness (`@portolan/domain`)
- Portolan's domain logic (`packages/domain/src/`, including `career/`, `radar/`, `projects/`, `dsa/`, `companion/`) has **zero** Electron, `node:sqlite`, `node:fs`, `node:os`, or AI SDK imports.
- Electron 44 remains the production desktop shell for Phase 6 (`5` processes, ~`500–585 MB` working set, `BrowserWindow.printToPDF()` + `node:sqlite` WAL + `safeStorage`), while `@portolan/domain` remains 100% portable for a future Tauri 2 shell comparison once Rust/MSVC tooling is provisioned.

## 3. Decision
**Defer Tauri 2 binary comparison to Phase 7 / post-MSVC provisioning**; do not introduce unverified Rust/Tauri build targets into `feat/phase-6-career`.
