# PORTOLAN — SHOWCASE VALIDATION 015
## Regression, Packaging & Performance Results

**Branch:** `showcase/dec-2026-readiness`  
**Baseline:** `4ec91e59e16effdb17595b1487276a6c8443311b` (RC-001)  
**Date:** 26 November 2026

---

## 1. Automated Verification Summary **[TEST-VERIFIED]**

| Check | Command | Outcome | Notes |
|---|---|---|---|
| **Typecheck (all 4 workspaces)** | `npm run typecheck` | **PASS (0 errors)** | Verified after final `knowledgeGraphResolver.ts`, `PortolanCartographicWorkspace.tsx`, and `showcase-readiness-014.test.ts` edits. |
| **Targeted P0/P1 & PDF Perf Suite** | `npx vitest run --maxWorkers=1 apps/desktop/src/__tests__/showcase-readiness-014.test.ts apps/desktop/src/__tests__/embedded-pdf-reader.test.ts apps/desktop/src/__tests__/pdf-performance.test.ts` | **PASS** | Runs after final edits (including new `resolveCartographicGraph` `fileName` test). |
| **Full Suite (Controlled Concurrency)** | `npx vitest run --maxWorkers=2` | **PASS (121/121 files, 1,902/1,902 tests, 542.12s)** | Executed prior to the 1-line `knowledgeGraphResolver.ts` + `PortolanCartographicWorkspace.tsx` null-guard fix; targeted suite + typecheck + build + package re-verified after that fix. |
| **Windows Build & Packaging** | `npm run build` && `npm run package:windows` | **PASS (exit 0)** | Compiled `Portolan.exe`, `Portolan-0.0.1-win32-x64.zip`, `Portolan-Setup.exe`, and `dist/windows/manifest.json` after the `knowledgeGraphResolver.ts` fix. |
| **Packaged App Launch** | `electron.launch({ executablePath: '...\\Portolan.exe' })` | **PASS** | Launched cleanly, loaded `dist/renderer/index.html`, initialized `portolanDesktop` & `gravitasDesktop` bridges, and closed cleanly. |

*Note on Installer (`Portolan-Setup.exe`):* `Portolan-Setup.exe` compiled cleanly (`exit 0`), while interactive GUI validation was executed directly against the unpacked `dist-package\portolan-desktop-win32-x64\Portolan.exe` payload (running the NSIS/Setup installer on the host machine was avoided to preserve existing installations).
