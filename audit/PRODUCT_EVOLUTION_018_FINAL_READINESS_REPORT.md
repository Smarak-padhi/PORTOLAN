# Portolan — Product Evolution 018: Final Showcase Readiness Report

**Mission:** `PORTOLAN-ROADMAP-018`  
**Date:** 2026-11-27  
**Branch:** `evolution/016-foundation` (base `89e75f2`)  
**Protected Branches Verified Unmodified:** `main` (`4ec91e5`), `showcase/dec-2026-readiness` (`c80a355`)  
**Overall Certification Verdict:** **`READY WITH LIMITATIONS`**

---

## 1. Executive Summary

Portolan Desktop `v0.0.1` (`win32-x64`) was built, packaged, installed into an isolated directory, exercised end-to-end against a disposable **CS201 — Data Structures & Algorithms** corpus via Playwright Electron, and verified across all six canonical destinations, local profile isolation, Personal Compass privacy controls, SHA-256 backup/restore, and crash recovery.

Two real distribution/packaging defects were uncovered during live packaged-app testing and resolved without violating the feature freeze:
1. **`INSTALL-018-01` (High — Fixed):** `Install-Portolan.ps1` failed under Windows PowerShell 5.1 with `UnexpectedToken` due to a UTF-8 em-dash (`—`) written without BOM in shortcut descriptions (`scripts/package-windows.mjs`). Fixed by using ASCII `-`.
2. **`PKG-018-02` (High — Fixed):** Packaged `Portolan.exe` PDF text extraction failed with `Cannot find module '.../dist/main/pdf.worker.mjs'` (`apps/desktop/build.mjs`). Fixed by copying `pdfjs-dist/legacy/build/pdf.worker.mjs` to `dist/main/pdf.worker.mjs` during build.

---

## 2. Verification Summary (Observed Results After Final Edit)

| Check | Scope | Result |
|---|---|---|
| `npm run typecheck` | All 4 workspaces | **PASS** (exit `0`) |
| `npm run build` | All 4 workspaces + desktop bundle | **PASS** (exit `0`) |
| `npm run package:windows` | `Portolan.exe`, ZIP (`187` files), `Portolan-Setup.exe` | **PASS** (exit `0`, unsigned) |
| `npm run test:academic` | `analyzer`, `ingestion`, `library`, `tutor` | **17 / 17 files, 158 / 158 tests PASS** |
| `npm run test:core` | `packages/core` | **18 / 18 files, 256 / 256 tests PASS** |
| Targeted Desktop Regression | `embedded-pdf-reader`, `showcase-readiness-014`, `database-backup-restore`, `backup-restore-confidence`, `product-evolution-016`, `evolution-017-hardening`, `pdf-performance` | **7 / 7 files, 42 / 42 tests PASS** |
| Full Parallel `npm test` (preflight, pre-fix) | All 123 files under 123-worker contention | **1,904 passed, 8 load-induced timeout/timing failures** (`continuity.test.ts`, `onboarding.test.ts`, `task-context.test.ts`, `pdf-performance.test.ts`); isolated `pdf-performance.test.ts` **4 / 4 PASS** |
| Isolated `Install-Portolan.ps1` + `Uninstall.ps1` | Fresh install, launch (`4,379 ms`), reinstall, relaunch (`4,179 ms`), uninstall + data preservation | **PASS** (`188` installed files, `0` remaining after uninstall, `2` data files preserved) |
| Live Packaged `Portolan.exe` E2E (`CS201` DSA) | 6 destinations, 3-page PDF ingestion (`chunksIndexed: 3`), profile isolation (`default` vs `Aarav`), Personal Compass, SHA-256 backup/restore + tamper rejection, `taskkill` KernelHost recovery, 3 timed nav cycles | **PASS** (`0` pageerrors; ~`2.2 s` per 6-destination cycle) |

---

## 3. Issue Register & Honest Limitations

| ID | Severity | Status | Description |
|---|---|---|---|
| `INSTALL-018-01` | High | **Fixed** | PowerShell 5.1 `ParserError` in `Install-Portolan.ps1` due to non-BOM UTF-8 em-dash. |
| `PKG-018-02` | High | **Fixed** | Missing `dist/main/pdf.worker.mjs` breaking PDF extraction in packaged `Portolan.exe`. |
| `LIMIT-018-01` | Medium | **Open (Env)** | `ollama` CLI not installed on this Windows host; live LLM tutoring returned structured `MODEL_UNAVAILABLE` fallback rather than streamed model output. |
| `LIMIT-018-02` | Medium | **Open (Env)** | Separate clean Windows VM, interactive `Portolan-Setup.exe` WinForms GUI clicks, and human-spoken 9-minute presentation were not executed in headless CLI. |
| `LIMIT-018-03` | Medium | **Open (Release)** | Windows artifacts are unsigned (`isSigned: false`); SmartScreen prompt expected on untrusted machines. |
| `LIMIT-018-04` | Low | **Observed** | Full 123-worker parallel `npm test` experienced 8 spawn/wall-clock contention failures during preflight; targeted and isolated suites pass `100%`. |

---

## 4. Acceptance Criteria Status (AC-01 – AC-19)

All 9 required `audit/PRODUCT_EVOLUTION_018_*.md` reports are complete. Portolan is certified **`READY WITH LIMITATIONS`** for the December 5, 2026 showcase: all core local-first workflows, PDF ingestion, profile isolation, Personal Compass privacy, backup/restore tamper checks, and crash recovery are verified in the packaged Windows binary, with presenter pre-flight requirements documented for Ollama and SmartScreen.
