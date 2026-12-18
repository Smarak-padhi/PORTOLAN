# Windows Installation, Packaging, Storage & Performance Acceptance

**Test Hardware & OS:** Windows 11 Home Single Language (`10.0.26300`), 12th Gen Intel Core i5-12450H (`8C/12T`), `15.73 GB` RAM, NVIDIA RTX 3050 Laptop GPU, `73.05 GB` free on `C:`.  

## 1. Windows Packaging & Portable Acceptance
- **Artifacts Built (`npm run package:windows`):**
  - Unpacked `dist-package/portolan-desktop-win32-x64/`: **`331.57 MB`** (`83` files; `54` non-`en-US` locales pruned).
  - Portable Archive `Portolan-Portable-x64.zip`: **`145.98 MB`**.
  - Standalone Installer `Portolan-Setup-x64.exe`: **`146.00 MB`** (**UNSIGNED** — `isSigned: false` in `dist/windows/manifest.json`; requires Authenticode signing before public distribution).
- **Zero-Dev-Tool Portable Verification (`verify-phase10-all.mjs`):**
  - Extracted `Portolan-Portable-x64.zip` (`12,785 ms`) into an isolated temp directory and launched `Portolan.exe` with stripped `PATH` (`C:\Windows\System32;C:\Windows` — **no Node.js, npm, Rust, Visual Studio, Docker, or Git**).
  - Verified offline launch, first-launch profile creation, `node:sqlite` WAL initialization, Compass/Memory persistence across full process termination & warm relaunch, and `0` console/page errors.

## 2. Performance Acceptance (Packaged Portable `Portolan.exe`)
| Metric | Measured Value | Notes |
|---|---:|---|
| Portable ZIP extraction | `12,785 ms` | PowerShell `Expand-Archive` |
| Cold startup (stripped `PATH`) | `3,132 ms` | Until `#spine-nav-courses` mounted |
| Warm startup (Session 2) | `1,578 ms` | `-49.6%` vs cold |
| Idle memory (5 processes) | `525.90 MB` WS / `290.00 MB` private commit | Electron main + GPU + renderer + utility |
| Post-10-transition memory | `613.15 MB` WS / `360.59 MB` private commit | After visiting all 7 workspaces + 10 switches |
| Settled memory (after 5s) | `601.17 MB` WS / `348.86 MB` private commit | `-11.98 MB` WS / `-11.73 MB` private reclaimed |
| Offline Unified Search latency | `11 ms` | `searchUnified({ query: 'dynamic programming' })` |

**Memory Analysis:** Private commit rose `+58.86 MB` (`290.00 MB` -> `348.86 MB`) after loading all 7 workspaces (Chromium code cache, V8 heap, `pdfjs-dist`/CodeMirror/SQLite page caches) and reclaimed `11.73 MB` during a 5s idle settle. No unbounded leak observed across the 10-transition cycle. On 4 GB RAM laptops, single-workspace usage remains viable (`~290–350 MB` private commit), though keeping multiple browser tabs open alongside Electron requires care.

## 3. Data Migration & Recovery
- Additive SQLite migrations across `PersonalCompassStorage`, `SqliteEvidenceStorage`, `SqliteDsaStorage`, `SqliteProjectStorage`, `SqliteRadarStorage`, `SqliteCareerStorage`, `SqliteMemoryAndKnowledgeStorage`, `SqliteAcademicIntelligenceStorage`, and `IdeasVaultStore` (`legacy ideas_vault` migration tested in `knowledge-hub.test.ts`).
- `backupDatabase` and `restoreDatabase` IPCs (`studyDataIpc.ts`) verified by existing tests; `PRAGMA journal_mode = WAL`, `PRAGMA synchronous = NORMAL`, and `PRAGMA busy_timeout = 5000` enforced across core SQLite stores.
