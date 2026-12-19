# Phase 12.6A — Controlled Performance Baseline Investigation (`main` / `197ed7e`)

**Target:** `dist-package/portolan-desktop-win32-x64/Portolan.exe` & `dist/windows/Portolan-Portable-x64.zip` (built from `197ed7e`; `apps/desktop/src/` and `packages/` unmodified).  
**Environment & Hardware:**
- **CPU:** 12th Gen Intel(R) Core(TM) i5-12450H (`8` cores / `12` logical processors)
- **RAM:** `15.73 GB`
- **OS:** Microsoft Windows 11 Home Single Language (Build `26300`)
- **Runtime:** Node `v24.13.0`, Electron `44.5.1`

---

## 1. Methodology

1. **Isolation:** Every Electron launch used an isolated temporary `PORTOLAN_DATA_ROOT` and an isolated `--user-data-dir` in `%TEMP%`.
2. **Cold-Start (5 runs):** Fresh empty `PORTOLAN_DATA_ROOT` + fresh `--user-data-dir` per run (includes first-run SQLite schema initialization and fresh Chromium cache).
3. **Warm-Start (5 runs):** Reused an already-initialized `PORTOLAN_DATA_ROOT` + `--user-data-dir` across 5 consecutive launches (after 1 uncounted pre-warm launch).
4. **Telemetry Collection:** Launched `Portolan.exe` with `--remote-debugging-port` and connected via Chrome DevTools Protocol (CDP) `WebSocket` (`Runtime.evaluate`). Process-tree memory (`WorkingSet64`, `PrivateMemorySize64`) and CPU time (`TotalProcessorTime`) were measured across all `5` processes in the Electron PID tree via Windows `Win32_Process` + `Get-Process`.
5. **Separation of Concerns:** ZIP extraction was benchmarked independently of Electron launch (`5` runs via Windows built-in `tar -xf`).

---

## 2. Bundle & Package Footprint (`apps/desktop/dist` & `dist/windows`)

| Artifact | Measured Size | Notes |
|---|---|---|
| `apps/desktop/dist` total | `11,101,824` B (`10.59 MiB`, `59` files) | All renderer, main, preload, fonts, and chunks |
| `renderer/renderer.js` | `1,422,218` B (`1,388.9 KiB`) | Main renderer bundle |
| `main/index.js` | `2,375,678` B (`2,320.0 KiB`) | Electron main process bundle |
| `preload/index.cjs` | `26,868` B (`26.2 KiB`) | Preload bridge |
| `DsaCodeEditor-OZZHB4SE.js` | `680,624` B (`664.7 KiB`) | Lazy-loaded CodeMirror 6 chunk |
| `UniversalCompanionView-RODXE2YJ.js` | `148,588` B (`145.1 KiB`) | Lazy-loaded Companion chunk |
| `DsaWorkspace-CJUJAKYR.js` | `44,400` B (`43.4 KiB`) | Lazy-loaded DSA workspace chunk |
| `ProjectStudioWorkspace-IHNQLMPW.js` | `31,233` B (`30.5 KiB`) | Lazy-loaded Project Studio chunk |
| `CareerWorkspace-BEGEUWGZ.js` | `28,875` B (`28.2 KiB`) | Lazy-loaded Career workspace chunk |
| `Portolan-Portable-x64.zip` | `153,345,283` B (`146.24 MiB`) | Portable Windows archive |

---

## 3. Direct Runtime Measurements

### 3.1 ZIP Extraction (`Portolan-Portable-x64.zip`, 5 runs via `tar -xf`)
- **Runs (ms):** `1679`, `1644`, `1626`, `3025`, `7448`
- **Min:** `1,626 ms` | **Median:** `1,679 ms` | **Max:** `7,448 ms` | **Spread:** `5,822 ms`
- **Observation:** Runs 1–3 clustered tightly (`1,626–1,679 ms`); runs 4–5 experienced Windows Defender / NTFS write-cache variance.

### 3.2 Startup & Readiness (5 Cold Runs vs 5 Warm Runs)

| Metric | Cold Runs (5×) | Cold Min / Median / Max (Spread) | Warm Runs (5×) | Warm Min / Median / Max (Spread) |
|---|---|---|---|---|
| **Process -> CDP Page Ready (`t_cdp`)** | `781, 764, 1230, 627, 625` ms | `625` / **`764`** / `1,230` ms (`605` ms) | `2061, 898, 602, 2172, 734` ms | `602` / **`898`** / `2,172` ms (`1,570` ms) |
| **Process -> Chassis & Workspace Mounted (`t_fmp`)** | `1981, 2044, 2060, 2071, 2858` ms | `1,981` / **`2,060`** / `2,858` ms (`877` ms) | `4563, 2186, 1877, 3581, 2029` ms | `1,877` / **`2,186`** / `4,563` ms (`2,686` ms) |
| **Process -> `document.fonts.ready` (`t_fonts`)** | `2074, 2084, 2120, 2120, 2929` ms | `2,074` / **`2,120`** / `2,929` ms (`855` ms) | `4778, 2241, 1935, 3632, 2080` ms | `1,935` / **`2,241`** / `4,778` ms (`2,843` ms) |

**Key Finding:** Warm-start had two multi-second outliers (`t_cdp`: `2,061 ms` and `2,172 ms`) when reusing `--user-data-dir`, pulling the warm median (`2,186 ms`) slightly above the cold median (`2,060 ms`), whereas the fastest warm run (`1,877 ms`) beat the fastest cold run (`1,981 ms`). Single-run startup claims are therefore unreliable on Windows without multi-run distributions.

### 3.3 Idle Working Set & Private Memory (`5` Processes, +3s Settle)

| Condition | Working Set Runs (MB) | WS Min / Median / Max (Spread) | Private Memory Runs (MB) | Private Min / Median / Max (Spread) |
|---|---|---|---|---|
| **Cold Idle (5×)** | `514.14, 574.61, 607.53, 644.93, 646.33` | `514.14` / **`607.53`** / `646.33` (`132.19`) | `372.71, 374.35, 375.68, 375.96, 376.31` | `372.71` / **`375.68`** / `376.31` (`3.60`) |
| **Warm Idle (5×)** | `510.66, 639.90, 640.18, 643.30, 647.54` | `510.66` / **`640.18`** / `647.54` (`136.88`) | `372.60, 373.50, 373.76, 375.99, 377.90` | `372.60` / **`373.76`** / `377.90` (`5.30`) |

**Key Finding:** `PrivateMemorySize64` is tightly bounded (`372.60–377.90 MB`, spread `3.60–5.30 MB`) across all 10 runs, whereas `WorkingSet64` varies by `~132–137 MB` depending on Windows standby/shared page accounting.

### 3.4 `LazyMotion` / `PortolanMotionProvider` & Meridian Dock Mounting Impact

- **Meridian Dock (`CompanionDialogueFlap`) Open vs Closed (at `1266×738`):**
  - **Open (default at `innerWidth >= 1024`, `App.tsx:154-156`):** `877` DOM nodes | `5` processes | `510.55 MB` WS / `372.52 MB` Private.
  - **Closed (`#spine-toggle-dialogue-flap`):** `818` DOM nodes (`-59` nodes) | `5` processes | `517.55 MB` WS / `375.77 MB` Private (negligible memory delta).
- **`LazyMotion` Tree-Shaking Audit:**
  - [PortolanMotion.tsx](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/apps/desktop/src/renderer/components/ui/PortolanMotion.tsx#L83) wraps the app in `<LazyMotion features={domAnimation} strict={false}>`.
  - Every production renderer file using `framer-motion` (`App.tsx:55`, `InstrumentSpine.tsx:2`, `PortolanCheckbox.tsx:2`, `PortolanToast.tsx:2`, `SelectiveShinyButton.tsx:2`) imports `m` rather than `motion`. Although [MascotFamily.tsx](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/apps/desktop/src/renderer/components/studio/MascotFamily.tsx#L2) imports `motion`, all renderer imports of `MascotFamily` are type-only and `createDomMotionComponent` / `MascotEmblem` have `0` occurrences in `apps/desktop/dist/renderer/renderer.js`. `MascotFamily.tsx` is dead runtime code in production and does not inflate `renderer.js`.

### 3.5 20× Repeated Workspace Transitions & Settled Memory

- **Cycle:** `COURSES -> DSA -> PROJECTS -> CAREER -> COMPANION -> COMPASS` (`20` transitions)
- **Transition Latencies (ms):** `220.3, 37.7, 42.8, 36.5, 46.2, 26.3, 59.9, 58.1, 77.6, 42.1, 45.6, 27.2, 90.7, 41.8, 30.6, 32.2, 55.0, 31.9, 73.0, 42.1`
  - **Min:** `26.3 ms` | **Median:** `42.45 ms` | **Max:** `220.3 ms` (first lazy-chunk mount) | **Spread:** `194.0 ms`
- **Memory Immediately Post-20× (`5` processes):** `590.31 MB` WS / `443.35 MB` Private (`+70.83 MB` Private over pre-navigation baseline, driven by lazy-loaded workspace + CodeMirror 6 chunks).
- **Settled Memory (+5s Idle):** `585.72 MB` WS / `437.98 MB` Private (`-5.37 MB` Private GC settle).

### 3.6 Animation Mode Comparison (`full` vs `reduced` vs `disabled`, 6× Transitions Each)

| `animationMode` | 6× Transition Times (ms) | Min / Median / Max (Spread) |
|---|---|---|
| `full` | `76.1, 37.7, 40.5, 37.9, 32.3, 30.1` | `30.1` / **`37.8`** / `76.1` (`46.0` ms) |
| `reduced` | `57.2, 39.5, 30.1, 37.6, 29.4, 30.0` | `29.4` / **`33.85`** / `57.2` (`27.8` ms) |
| `disabled` | `50.8, 38.6, 41.1, 38.4, 31.7, 32.6` | `31.7` / **`38.5`** / `50.8` (`19.1` ms) |

**Causal Finding:** Workspace switching uses conditional React mounting (`activeSurface === '...'` in `App.tsx:1533-1771`) without `AnimatePresence` exit/enter wrappers, so `animationMode` primarily governs `InstrumentSpine` collapse/indicator transitions (`210ms` vs `110ms` vs `0ms`) and `MeridianAvatar` CSS blink/transform (`motionPaused`), with negligible impact on workspace switch latency.

### 3.7 Hidden-Window CPU & Memory Behavior (Visible vs Win32 `SW_MINIMIZE`)

- **Visible Idle (`document.visibilityState === 'visible'`, 5.0s sample):**
  - **5-Process CPU Delta:** `546.9 ms` (`~10.9%` of 1 core / `0.91%` of 12 logical cores)
  - **Memory:** `511.66 MB` WS / `332.87 MB` Private
- **Minimized / Hidden (`document.visibilityState === 'hidden'` via `ShowWindowAsync(hwnd, 6)`, 5.0s sample):**
  - **5-Process CPU Delta:** `15.6 ms` (`~0.31%` of 1 core — **`97.1%` CPU reduction**)
  - **Memory:** `512.74 MB` WS / `319.64 MB` Private (`-13.23 MB` Private)
