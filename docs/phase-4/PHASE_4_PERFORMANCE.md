# Phase 4 Performance Benchmarks

## Bundle & Startup Metrics (Measured on `1436d1b`)
- **`apps/desktop/dist` Total Size:** **15.01 MB** (vs. `15.13 MB` in Phase 3).
- **Live Electron Cold Interactive Startup (CDP, Mode 0):** **1802 ms**.
- **10x Workspace Transition Memory (`PROJECTS -> DSA -> COMPASS` x10, 30 switches):**
  - Before: **638.59 MB** across `5` Electron processes.
  - After: **689.68 MB** across `5` Electron processes (**+51.09 MB** delta, 0 process leaks).

## Domain & Storage Microbenchmarks (100-iteration averages via `tsx`)
| Operation | Measured Avg Latency |
| :--- | :--- |
| `personalizeProjectDiscovery()` (14 dossiers) | **0.269 ms** |
| `buildCodebaseWalkthrough()` | **0.026 ms** |
| `assessDefenseResponse()` | **0.032 ms** |
| `SqliteProjectStorage.saveProject()` (in-memory SQLite) | **0.077 ms** |
