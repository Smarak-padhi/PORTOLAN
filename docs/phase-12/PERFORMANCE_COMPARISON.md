# Phase 12 Performance & Footprint Comparison

All Phase 12 metrics were measured on commit `7036f80` against the packaged Windows x64 portable build (`Portolan-Portable-x64.zip`, stripped `PATH`, isolated `userData`, Mode 0 offline).

| Metric | Phase 11 Baseline (`31797d6`) | Phase 12 Verified (`7036f80`) | Delta / Notes |
|---|---|---|---|
| Compiled `apps/desktop/dist` | Within 12 MB budget | `10.44 MB` / `12.00 MB` (`57` files) | Includes bundled Cinzel/Newsreader/Plus Jakarta Sans/JetBrains Mono + CodeMirror 6 + SVG/PNG brand assets |
| `renderer/renderer.js` | Within 1638.4 KB budget | `1357.4 KB` / `1638.4 KB` | Lazy-loaded `DsaWorkspace` keeps initial bundle lean |
| `main/index.js` | Within 2560 KB budget | `2320.0 KB` / `2560.0 KB` | `0` budget warnings |
| `Portolan-Portable-x64.zip` | ~146 MB | `153,296,476` bytes (`146.19 MiB`) | Verified `0` forbidden artifacts (`101` scanned files) |
| `Portolan-Setup-x64.exe` | ~146 MB | `153,318,912` bytes (`146.22 MiB`) | Unsigned testing NSIS installer |
| Packaged Cold Startup | ~1.8s – 2.0s | `1817 ms` | Stripped `PATH`, isolated `userData` |
| Packaged Warm Startup | ~0.9s – 1.0s | `934 ms` | Second launch against persisted SQLite |
| Idle Process-Tree Memory | ~500 MB | `502.16 MB` WS / `267.68 MB` private (`5` procs) | Within ordinary laptop budget |
| Post-10x Workspace Nav Memory | — | `616.48 MB` WS / `366.61 MB` private (`5` procs) | Cycled all 6 workspaces (`Compass`, `Courses`, `Practice`, `Projects`, `Career & Radar`, `Companion`) |
| Settled Memory (+5s) | — | `613.61 MB` WS / `364.30 MB` private (`5` procs) | Stabilized after navigation |
| Offline Unified Search | `< 15 ms` | `6 ms` | SQLite FTS5 local query (`dynamic programming`) |

## Explicit Hardware Scope Note

Measured on the local development Windows 11 x64 host; dedicated physical 4 GB RAM low-spec hardware testing has not been performed on separate hardware in this session.
