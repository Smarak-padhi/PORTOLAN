# Portolan — Product Evolution 018: Data Recovery & Privacy Validation

**Date:** 2026-11-27  
**Target Binary:** `dist/windows/portolan-desktop-win32-x64/Portolan.exe`  
**Isolation Root:** Temporary `PORTOLAN_DATA_ROOT` (`%TEMP%\portolan-018-e2e-data`)

---

## 1. Local Profiles & Physical Isolation

- **Initial state:** `1` profile (`default`).
- **Profile creation & switch:** Created `Aarav` (`prof_88d285080d01`) and switched active profile.
- **Zero cross-profile leakage:** `Aarav` started with `0` courses and `0` learning sessions (zero leakage from `default`'s `CS201`). Created `MATH301 — Discrete Mathematics` inside `Aarav`.
- **Switch back & invalid ID guard:** Switching to `../escape` was rejected (`invalidRejected: true`). Switching back to `default` showed `["CS201"]` only.
- **Restart persistence:** After closing and relaunching `Portolan.exe`, active profile remained `default` and `Aarav` retained `["MATH301"]`.

---

## 2. Personal Compass Privacy & Controls

| Check | Observed Value | Expected |
|---|---|---|
| Initial state (`personalizationEnabled`) | `false` | Disabled by default |
| Save (`personalizationEnabled: true`, `institution: "MIT"`) | `true`, `"MIT"` | Opt-in saved |
| Disable (`personalizationEnabled: false`) | `false` | Toggles off cleanly |
| Export (`exportPersonalCompass()`) | `true` (valid JSON) | User-owned export |
| Reset (`resetPersonalCompass('ALL')`) | `personalizationEnabled: false`, `institution: null` | Cleared cleanly |

---

## 3. Backup, Restore & Tamper Detection

- **Backup creation (`backupDatabase`):** `success: true`, `bytesWritten: 684,032`, `sha256: 9374c7e128e89f1a208d3841624b7ce6a9cfca39c5c2a371e9610d8b9de0edc5`, `integrityCheck: "ok"`.
- **Restore into disposable profile (`RestoreVerify`, `prof_4f0672e49010`):**
  - `restoreSuccess: true`, `restoreIntegrity: "ok"`.
  - Restored courses in `RestoreVerify`: `["CS201"]`.
  - Unrelated profile `Aarav` preserved untouched: `["MATH301"]`.
- **Tampered backup rejection:** Flipping 1 byte in a copy of the backup `.db` caused `restoreDatabase(..., { verifyManifest: true })` to fail closed with `Backup manifest SHA-256 mismatch!`.
