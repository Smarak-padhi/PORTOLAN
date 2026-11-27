# PORTOLAN — USABILITY VALIDATION 022

**Mission:** `PORTOLAN-EXPERIENCE-022`  
**Date:** 2026-11-27  
**Validated Binary:** `dist/windows/portolan-desktop-win32-x64/Portolan.exe` (rebuilt & packaged in Loop 022)  
**Data Root:** `%TEMP%\portolan-021-data` (`ShowcaseAI`, `CS201`)

---

## 1. Automated Packaged GUI & Interaction Validation (`verify_022_ux.mjs`)

> [!NOTE]
> **Evaluation Mode:** Automated Playwright/Electron GUI checks against the packaged `Portolan.exe`. Live human usability testing with external students was not conducted in this autonomous CLI session.

| Check | Result | Measured Evidence |
| :--- | :---: | :--- |
| **Expandable Navigation Rail** | ✅ PASS | `#spine-toggle-expand` toggled `#instrument-spine` from `44px` to `184px` with visible labels (`Courses`, `Sessions`, `Library`, `Discovery`, `Knowledge Map`, `Study Folio`). |
| **Keyboard Destination Shortcuts (`Alt+1..6`)** | ✅ PASS | `6/6` passed (`Alt+1` → `COURSES`, `Alt+2` → `SESSIONS`, `Alt+3` → `LIBRARY`, `Alt+4` → `DISCOVERY`, `Alt+5` → `MAP`, `Alt+6` → `ADA_FOLIO`). |
| **Global Search Shortcut (`Ctrl+K` / `Esc`)** | ✅ PASS | `Ctrl+K` opened `Universal Academic Search`; `Escape` dismissed cleanly. |
| **Sessions Markdown & Overlap Fix** | ✅ PASS | `hasStrongBold: true`, `hasDoublePlus: false`, `compassInBanner: true` (zero overlap over `Ask` button). |
| **Study Folio Copy Fix** | ✅ PASS | `saveBtnText: "Save Note"`, `hasSavedLocally: true` (no `WAL` jargon). |
| **Vellum Light Theme Contrast** | ✅ PASS | Verified via `after_08_vellum_courses.png`: top bar, `Resume Session`, `Search (Ctrl+K)`, and secondary `+ Add Subject Workspace` buttons all legible. |
| **Minimum Window Resize (`1024×640`)** | ✅ PASS | `scrollWidth: 1024`, `clientWidth: 1024` (`noHorizontalOverflow: true`). |
