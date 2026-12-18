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
| CDP Ready | `313 ms` | `—` |
| Interactive (`#spine-nav-companion` + IPC ready) | `719 ms` | `665 ms` |
| Idle Process-Tree Working Set (`5` processes) | `501.04 MB` | `499.38 MB` |
| Universal Companion Query (`companionQuery`) | `25.50 ms` | `18.60 ms` |
| Bounded Graph Traversal (`companionGetState`, `maxNodes: 50, maxDepth: 2`) | `5.00 ms` | `5.40 ms` |
| FTS5 Search (`searchUnified`, DSA query) | `1.30 ms` | `1.20 ms` |
| Daily Compass Planning (`getDailyCompass`) | `13.30 ms` | `2.80 ms` |
| `10x` Workspace Navigation | `1,430 ms` | `—` |
| Post-Navigation Settled Working Set (`5` processes) | `529.30 MB` (`+28.26 MB`) | `—` |
