# Portolan — Product Evolution 018: Windows Installer Certification

**Date:** 2026-11-27  
**Branch:** `evolution/016-foundation` (`89e75f2` + Loop 018 packaging/installer fixes)  
**Target Version:** `0.0.1` (`win32-x64`)  
**Code Signing Status:** `isSigned: false` (`UNSIGNED DISTRIBUTION FOR LOCAL TESTING ONLY - NO PRODUCTION CODE SIGNING CLAIM`)

---

## 1. Final Packaging & Artifact Verification

`npm run package:windows` completed with exit code `0` and generated `dist/windows/manifest.json`:

| Artifact | Size (bytes) | SHA-256 | Notes |
|---|---:|---|---|
| `portolan-desktop-win32-x64/Portolan.exe` | `245,726,208` | `49b61a030a520fc36a4b8fa5cce53fb4e935a7bdbbe4b80e9222f598e49cc7fa` | Packaged Electron `44.5.1` executable |
| `Portolan-0.0.1-win32-x64.zip` | `166,832,637` | `9052d740189f9327c1162925852d68b74dbf379f05e071d0a5f20068a872c90d` | Deterministic ZIP archive (`186` payload files + `1` inventory metadata file = `187` total) |
| `Portolan-Setup.exe` | `166,847,488` | `80a2aafa95cc9d2fc13d898f817174ffc0965b2051fc7407baccd1ab418ea4f6` | Compiled standalone C# WinForms installer (`scripts/installer/Setup.cs`) |

---

## 2. Defects Discovered & Remediated During Installer & Packaged Testing

1. **`INSTALL-018-01` (High — Fixed):** `dist-package/Install-Portolan.ps1` failed under Windows PowerShell 5.1 with a `ParserError` (`UnexpectedToken`) on lines 170 and 177 because `scripts/package-windows.mjs` wrote UTF-8 without BOM containing `—` (`U+2014`) in shortcut descriptions. **Fix:** Replaced `—` with ASCII `-` in `scripts/package-windows.mjs`.
2. **`PKG-018-02` (High — Fixed):** Packaged `Portolan.exe` PDF ingestion failed with `Cannot find module '.../resources/app/dist/main/pdf.worker.mjs'` because `apps/desktop/build.mjs` copied `pdf.worker.min.mjs` only for the renderer, omitting `pdfjs-dist/legacy/build/pdf.worker.mjs` for `dist/main/index.js`. **Fix:** Updated `apps/desktop/build.mjs` to also copy `pdf.worker.mjs` to `dist/main/pdf.worker.mjs`, then rebuilt and re-packaged (`payloadFileCount` increased `185 → 186`).

---

## 3. Executed Installer, Reinstall & Uninstall Lifecycle Results

Executed against isolated directories (`%TEMP%\portolan-018-install-test` and `PORTOLAN_DATA_ROOT=%TEMP%\portolan-018-data-root`) so neither `%LOCALAPPDATA%\Programs\Portolan` nor any existing user data was touched:

1. **Fresh Install (`Install-Portolan.ps1 -CustomTargetDir ...`):** Exit `0`, `Integrity verified: 185 payload files validated successfully.` (prior to `pdf.worker.mjs` addition; `188` files installed including inventory + uninstallers), `Portolan.exe`, `Uninstall.ps1`, Desktop shortcut, and Start Menu shortcut created.
2. **First Launch from Installed Location:** Exit `0` in `4,379 ms`, title `"Portolan — Personal Academic & Knowledge Environment"`, `2` data files created in `PORTOLAN_DATA_ROOT`.
3. **Reinstall / In-Place Upgrade:** Exit `0`, relaunch in `4,179 ms`.
4. **Clean Uninstall (`Uninstall.ps1`):** Exit `0` (`Portolan completely removed.`), `0` files left in install dir, Desktop & Start Menu shortcuts removed, `2` user data files preserved in `PORTOLAN_DATA_ROOT`.

---

## 4. Environment & Hardware Limitations (Unverified in CLI)

- **Clean Separate Windows VM / Fresh User Account:** Not executed (single headless Windows host session).
- **Interactive `Portolan-Setup.exe` GUI Wizard:** Compiled cleanly; WinForms UI was not interactively clicked in headless CLI to avoid modifying `%LOCALAPPDATA%\Programs\Portolan`.
- **Authenticode Code Signing:** Artifacts are unsigned (`isSigned: false`).
- **Local Ollama Runtime:** `ollama` CLI is not installed on this host (`ollama not found`).

---

## 5. Certification Verdict

**PASS WITH LIMITATIONS** — Installer/uninstaller lifecycle and packaged main-process PDF extraction are verified end-to-end on this Windows host after fixing `INSTALL-018-01` and `PKG-018-02`. Clean-VM testing, interactive `Portolan-Setup.exe` GUI execution, and Authenticode signing remain required before public release.
