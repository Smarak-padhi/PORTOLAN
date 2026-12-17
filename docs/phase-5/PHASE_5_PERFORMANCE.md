# Phase 5 Performance Benchmark Report

## 1. Compiled Bundle Sizes (`apps/desktop/dist`)
Measured directly on disk (`apps/desktop/dist`):
- **Total `apps/desktop/dist`:** `15.18 MB`
  - `main/`: `5.25 MB`
  - `preload/`: `0.03 MB`
  - `renderer/`: `7.43 MB`

## 2. Live Electron Process-Tree Memory & Startup Latency
Measured via CDP (`benchmark-radar.mjs`) against `apps/desktop/dist/main/index.js` in an isolated `PORTOLAN_DATA_ROOT` and `--user-data-dir` with `PORTOLAN_ENABLE_KERNEL` unset:
- **Idle Startup (cold launch to `#instrument-spine` + IPC ready):** `1,913 ms`
- **Idle Process-Tree Memory:** `502.14 MB` working set across `5` processes
- **Radar Workspace Startup (`#spine-nav-radar` to `#radar-workspace`):** `375 ms`
- **Radar Workspace Process-Tree Memory:** `507.62 MB` across `5` processes (`+5.48 MB` delta)
- **Cache Refresh (`radarListOpportunities` on `90` cached unique items):** `27 ms`
- **Repeated Navigation (`10` cycles x `4` surfaces = `40` transitions):** `3,362 ms` total (`590.78 MB` post-navigation)
- **Settled Memory (after `5 s` inactivity):** `582.37 MB` across `5` processes (`-8.41 MB` reclaimed)

## 3. Synthetic Opportunity Scale Benchmarks (`100` / `1,000` / `10,000`)
Measured in Node (`packages/domain/dist/index.js` + `node:sqlite`) with a `10%` duplicate ratio:

| Input Opportunities | Unique After Merge | Merged Duplicates | Deduplication (`deduplicateAndMergeOpportunities`) | Matching (`rankOpportunities`) | SQLite `LIKE` Search | In-Memory Filter |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `100` | `90` | `10` | `14.30 ms` | `6.61 ms` | `0.26 ms` | `0.26 ms` |
| `1,000` | `900` | `100` | `66.85 ms` | `23.43 ms` | `0.26 ms` | `0.88 ms` |
| `10,000` | `9,000` | `1,000` | `561.14 ms` | `173.34 ms` | `0.31 ms` | `4.90 ms` |

### Bottleneck Caught & Fixed
Benchmarking `10,000` opportunities exposed an `O(N^2)` `Array.findIndex` scan inside `deduplicateAndMergeOpportunities` (`packages/domain/src/radar/dedup.ts`). Replacing it with `Map<string, number[]>` indexes (`urlToIdx`, `identityToIdx`, `orgTitleToIdx`) while preserving `areSameOpportunityCohort` checks brought `10,000`-item deduplication down from `>120,000 ms` to `561.14 ms`.
