# Phase 7 Performance Benchmark Report

## 1. Compiled Bundle Sizes
Measured on disk after `npm run build`:
- `apps/desktop/dist`: **`15.72 MB`**
- `packages/domain/dist`: **`0.95 MB`**
- `packages/core/dist`: **`0.64 MB`**
- `packages/gateways/dist`: **`0.38 MB`**

## 2. Live Electron Startup, Companion Latency & Memory (`benchmark-phase7.mjs`)
Measured via CDP against `apps/desktop/dist/main/index.js` in isolated `PORTOLAN_USER_DATA_DIR` and `PORTOLAN_DATA_ROOT` (`PORTOLAN_ENABLE_KERNEL` unset, Mode 0):

| Metric | Cold Launch | Warm Launch |
| :--- | ---: | ---: |
| CDP Ready | `585 ms` | `503 ms` |
| Interactive (`#spine-nav-companion` + IPC ready) | `1,527 ms` | `1,289 ms` |
| Idle Process-Tree Working Set (`5` processes) | `501.00 MB` | `493.74 MB` |
| Universal Companion Query (`companionQuery`) | `57.70 ms` | `40.50 ms` |
| Bounded Graph Traversal (`companionGetState`, `maxNodes: 50, maxDepth: 2`) | `9.60 ms` | `14.80 ms` |
| FTS5 Search (`searchUnified`, DSA query) | `3.10 ms` | `4.10 ms` |
| Cross-Workspace Search (`searchUnified`, `B-Tree`) | `3.10 ms` | `3.90 ms` |
| Daily Compass Planning (`getDailyCompass`) | `32.90 ms` | `8.40 ms` |
| `10x` Workspace Navigation | `1,517 ms` | `1,488 ms` |
| Post-Navigation Settled Working Set (`5` processes) | `529.88 MB` (`+28.88 MB`) | `520.46 MB` (`+26.72 MB`) |
