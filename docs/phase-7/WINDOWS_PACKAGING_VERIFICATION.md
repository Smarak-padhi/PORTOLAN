# Windows Packaging Verification (Section 3A)

## 1. Build & Artifact Measurements (`npm run package:windows`)
Executed `node scripts/package-windows.mjs` (build epoch `2026-12-18T04:30:08.000Z`), producing both `dist-package/` and `dist/windows/`:

| Artifact | Size (Bytes) | Size (MB) | SHA-256 |
| :--- | ---: | ---: | :--- |
| `Portolan-Setup.exe` (`csc.exe` WinForms self-extractor) | `168,016,896` | `160.23 MB` | `aa841caf28bc517f42f89d7398d8d470ba1b3ae8553e80d164499b9a491ebde0` |
| `Portolan-0.0.1-win32-x64.zip` | `168,002,263` | `160.22 MB` | `d948cea15abeb72101714d51b3e44097dbfe72f126bd93fcc85509d11047f324` |
| `portolan-desktop-win32-x64/Portolan.exe` | `247,875,584` | `236.39 MB` | `60cbd755807103f347dd23147eb3f2d85820d509d1b37880d556c041715bdd49` |
| Unpacked `portolan-desktop-win32-x64/` (`187` files) | `404,152,390` | `385.43 MB` | Inventoried in `resources/app/payload-inventory.json` (`186` payload + `1` metadata) |

- **Signing Status:** `isSigned: false` (`UNSIGNED DISTRIBUTION FOR LOCAL TESTING ONLY - NO PRODUCTION CODE SIGNING CLAIM`).

## 2. Isolated Runtime Launch Verification (`Portolan.exe`)
Launched `dist-package/portolan-desktop-win32-x64/Portolan.exe` against isolated temp `--user-data-dir`, `PORTOLAN_USER_DATA_DIR`, and `PORTOLAN_DATA_ROOT`:
- **Offline Launch & Interactive Time:** `3,393 ms` cold packaged startup.
- **SQLite (`node:sqlite`):** Initialized cleanly (`ideas-vault.db` created in isolated `dataRoot`); `searchUnified('Two Sum')` returned `2` FTS5 hits; `companionGetState` projected `20` graph nodes.
- **Optional `sqlite-vec` Status:** `package-windows.mjs` bundles `apps/desktop/dist` + `apps/desktop/assets` without `node_modules/sqlite-vec`; `VectorSearchService` gracefully degrades to FTS5-only mode with zero errors (`0` console errors, `0` page errors).

## 3. Install & Uninstall Policy (`Install-Portolan.ps1` / `Uninstall.ps1`)
- **Install Target:** Per-user `%LOCALAPPDATA%\Programs\Portolan` (non-admin; rejects drive root, Windows dir, `%APPDATA%\portolan`, `%APPDATA%\gravitas`, and reparse points).
- **Uninstall Verification (`Uninstall.ps1`):** Uses a build-time embedded SHA-256 allowlist (`$EmbeddedAllowlist`), checks for reparse points, removes only verified application binaries + shortcuts, preserves unrelated files, and explicitly preserves user data under `%APPDATA%\portolan`.
