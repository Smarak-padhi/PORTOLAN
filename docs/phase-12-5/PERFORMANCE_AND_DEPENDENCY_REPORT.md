# Performance & Dependency Report (Phase 12.5)

## Dependency Discipline

- **New External Packages Added:** `0`.
- Reused existing `framer-motion` (`^12.43.0`) via tree-shaken `LazyMotion` (`domAnimation`) and `lucide-react` (`^1.47.0`); did **not** install `tailwindcss`, `react-resizable-panels`, `cmdk`, or `@radix-ui/*`.
- `npm audit --omit=dev`: `0` vulnerabilities.

## Bundle & Package Footprint (`1f5c9e9` vs `1402d6c`)

| Metric | Phase 12 Baseline (`1402d6c`) | Phase 12.5 Verified (`1f5c9e9`) | Budget / Status |
|---|---|---|---|
| `apps/desktop/dist` total | `10.44 MB` (`57` files) | `10.59 MB` (`59` files) | `/ 12.00 MB` (`PASS`, `+0.15 MB`) |
| `renderer/renderer.js` | `1,357.4 KB` | `1,388.9 KB` | `/ 1,638.4 KB` (`PASS`, `+31.5 KB`) |
| `main/index.js` | `2,320.0 KB` | `2,320.0 KB` | `/ 2,560.0 KB` (`PASS`, `0` delta) |
| `preload/index.cjs` | `26.2 KB` | `26.2 KB` | `/ 100.0 KB` (`PASS`) |
| `Portolan-Portable-x64.zip` | `146.19 MiB` (`153,296,476` B) | `146.24 MiB` (`153,345,283` B) | `0` forbidden artifacts (`103` files scanned) |
| `Portolan-Setup-x64.exe` | `146.22 MiB` (`153,318,912` B) | `146.26 MiB` (`153,367,552` B) | Unsigned local testing installer |

## Runtime Measurements (`verify-phase12-portable.mjs` on `Portolan-Portable-x64.zip`, stripped `PATH`, isolated `userData`)

- **Cold Startup:** `2,988 ms` (first-launch extraction + cold Electron start) | **Warm Startup:** `1,623 ms`
- **Idle Memory:** `537.10 MB` working set / `292.75 MB` private commit (`5` processes)
- **Post-10x Workspace Navigation:** `674.47 MB` working set / `433.26 MB` private (`5` processes)
- **Settled Memory (+5s):** `658.22 MB` working set / `416.65 MB` private (`5` processes)
- **Offline Unified Search:** `11 ms`

## Scope Note

Repeated 3-run median/variation benchmarking across physical 4 GB RAM low-spec hardware and dedicated hidden-window idle CPU profiling were not run on separate hardware in this session; local Electron CDP + portable E2E runs confirmed `0` console/page errors and `0` horizontal overflow at `1.0x` and `fontScale = 1.15`.
