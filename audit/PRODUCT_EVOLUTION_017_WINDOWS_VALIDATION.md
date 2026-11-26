# PORTOLAN — EVOLUTION 017
## Phase F: Windows Packaging & Packaged App Validation

**Packaged Artifact:** `dist-package\portolan-desktop-win32-x64\Portolan.exe` (`v0.0.1`, `win32-x64`) + `dist-package\Portolan-Setup.exe`  
**Manifest:** `dist\windows\manifest.json`  
**Date:** 27 November 2026

---

## 1. Build & Test Gates **[AUTOMATED-TESTED]**

- `npm run build`: **PASS (exit 0)** across `@gravitas/core`, `@gravitas/gateways`, `@gravitas/prompts`, `@portolan/desktop`.
- `npm run package:windows`: **PASS (exit 0)**, generating `Portolan-0.0.1-win32-x64.zip`, `Portolan-Setup.exe`, and `dist/windows/manifest.json`.
- `evolution-017-hardening.test.ts`: **5 / 5 passed** (`439ms`).
- Prior Evolution 016 + core regression suite (`product-evolution-016.test.ts`, `showcase-readiness-014.test.ts`, `embedded-pdf-reader.test.ts`, `database-backup-restore.test.ts`, `backup-restore-confidence.test.ts`, `tutorEngine.test.ts`): **65 / 65 passed**.

---

## 2. Live Packaged `Portolan.exe` Validation (`validate-017-packaged.cjs`) **[PACKAGED-GUI-VERIFIED]**

Executed against `Portolan.exe` with isolated `PORTOLAN_DATA_ROOT`:
- Cold launch: `4,595ms`
- Profile creation & switch (`"Aarav Showcase"`): `triggerTextAfterSwitch: "🧭 Aarav Showcase"`
- Filesystem inspection: `aaravDbExists: true`, `backupInProfileDir: true` (`...\profiles\prof_48efa0ff9144\backups\...`)
- PDF Evidence Navigation (`SESSIONS` -> `Page 3 of 4`): `pdfPage3Ok: true`
- Course-to-Map (`CS202` -> `View on Map`): `mapOk: true`
- Cross-Profile Isolation (`Default Local Profile`): `defaultCoursesCount: 0` (zero leakage)
- Restart Persistence (`Aarav Showcase`): `activeAfterRestart: "🧭 Aarav Showcase"`, `coursesAfterRestart: 1`

*Unverified:* Interactive `Portolan-Setup.exe` installation on a clean Windows user account was not executed (validation ran directly against the unpacked `Portolan.exe` payload).
