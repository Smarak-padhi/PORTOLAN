# PORTOLAN — SHOWCASE READINESS 014
## Regression, Performance & Failure Investigation Results

**Branch:** `showcase/dec-2026-readiness`  
**Baseline:** `4ec91e59e16effdb17595b1487276a6c8443311b` (RC-001)  
**Date:** 26 November 2026

---

## 1. Typecheck & Build Verification **[TEST-VERIFIED]**

| Command | Outcome | Notes |
|---|---|---|
| `npm run typecheck` | **PASS (0 errors)** | Verified across `@gravitas/core`, `@gravitas/gateways`, `@gravitas/prompts`, and `@portolan/desktop`. |
| `npm run build` | **PASS (exit 0)** | `tsc` across workspaces + `node ./build.mjs` (`Desktop package bundled successfully.`). |
| `npm run package:windows` | **PASS (exit 0)** | Generated `dist-package/Portolan-0.0.1-win32-x64.zip`, `dist-package/Portolan-Setup.exe`, and `dist/windows/manifest.json`. |

---

## 2. Targeted P0 & P1 Regression Suite **[TEST-VERIFIED]**

Command: `npx vitest run apps/desktop/src/__tests__/showcase-readiness-014.test.ts apps/desktop/src/__tests__/embedded-pdf-reader.test.ts apps/desktop/src/tutor/__tests__/tutorEngine.test.ts`

- **Result:** **3 / 3 files passed, 50 / 50 tests passed** (`5.19s`).
  - `showcase-readiness-014.test.ts`: **7/7 passed** (`29ms`) — P0 PDF ID normalization, filename resolution, 1-based page preservation, missing-doc rejection; P1-C course-specific note filtering; P1-B & P1-D static contracts.
  - `embedded-pdf-reader.test.ts`: **11/11 passed** (`22ms`).
  - `tutorEngine.test.ts`: **32/32 passed** (`2065ms`).

---

## 3. Investigation of Prior Parallel-Load Failures **[TEST-VERIFIED]**

In the baseline preflight run (`npm test` with default full worker parallelism), two timing-sensitive tests failed:
1. `apps/desktop/src/onboarding.test.ts:206` (`procSupervisor.getStatus()` was `'STARTING'` instead of `'READY'`).
2. `apps/desktop/src/__tests__/pdf-performance.test.ts:27` (`loadDuration` was `467.55ms` vs `< 350ms` threshold).

**Controlled Investigation (`--maxWorkers=1`):**
Command: `npx vitest run --maxWorkers=1 apps/desktop/src/onboarding.test.ts apps/desktop/src/__tests__/pdf-performance.test.ts apps/desktop/src/__tests__/showcase-readiness-014.test.ts`
- **Result:** **3 / 3 files passed, 34 / 34 tests passed** (`9.41s`).
  - `onboarding.test.ts`: **23/23 passed** (`3075ms`; cross-process spawn test completed in `2031ms`).
  - `pdf-performance.test.ts`: **4/4 passed** (`292ms`):
    - Initial PDF Load Duration: **127.66ms** (well under 350ms threshold).
    - Page Text Extraction Duration: **50.81ms**.
    - 10-Page In-Document Search Duration: **21.37ms**.
    - 100 Page Flips Memory Delta: **-2.54 MB** (26.76 MB -> 24.22 MB).
- **Conclusion:** Both failures in the unconstrained default run were caused by CPU/process-spawn contention across 120 parallel Vitest workers, not code defects or threshold regressions. No performance thresholds were relaxed.

---

## 4. Full Test Suite Run (`--maxWorkers=2`) **[TEST-VERIFIED]**

Command: `npx vitest run --maxWorkers=2`
- **Result:** **121 / 121 test files passed, 1,902 / 1,902 tests passed** (`542.12s`).
- `pdf-performance.test.ts` passed in `172ms` (`100 Page Flips Memory Delta: 4.36 MB`, Initial 24.17 MB -> Final 28.53 MB).
- `onboarding.test.ts` passed completely.

---

## 5. Manual GUI Verification Status **[NOT-MANUALLY-VERIFIED]**

Interactive Electron GUI click-through (`Portolan.exe`) was **not** executed in this headless CLI session. The following manual checks remain required on the Windows desktop before 5 December 2026:
- Live click-through of `DISCOVERY` -> "Open Page X" and `SESSIONS` -> citation pill -> `PortolanEmbeddedPdfReader` -> `Esc` return.
- Live click-through of `CourseWorkspace` -> "View on Map" -> `course_<id>` selection.
- Visual inspection of `AdaStudyFolio` with empty vs populated SQLite DB and `InstrumentSpine` telemetry bezel.
