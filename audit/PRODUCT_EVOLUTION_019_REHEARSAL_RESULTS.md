# Portolan — Product Evolution 019: Rehearsal Results

**Mission:** `PORTOLAN-ROADMAP-019`  
**Date:** 2026-11-27  
**Target Binary:** `dist/windows/portolan-desktop-win32-x64/Portolan.exe` (`0.0.1`)

---

## 1. Automated UI & Sequence Rehearsals (Observed on Frozen Build)

Three complete end-to-end 6-destination showcase cycles were executed via Playwright Electron against the frozen `Portolan.exe` binary (`PORTOLAN_DATA_ROOT=%TEMP%\portolan-019-showcase-data`):

| Rehearsal | Total 6-Dest Nav Cycle (ms) | `COURSES` | `LIBRARY` | `MAP` | `DISCOVERY` | `SESSIONS` | `ADA_FOLIO` | `pageerror` Count |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Rehearsal 1** (with screenshots) | `3,403` | `394 ms` | `420 ms` | `360 ms` | `400 ms` | `459 ms` | `395 ms` | `0` |
| **Rehearsal 2** | `2,169` | `417 ms` | `341 ms` | `353 ms` | `347 ms` | `367 ms` | `344 ms` | `0` |
| **Rehearsal 3** | `2,086` | `403 ms` | `337 ms` | `330 ms` | `337 ms` | `340 ms` | `338 ms` | `0` |

- **Cold Startup (`#instrument-spine`):** `3,198 ms`
- **Clean Reset Verification:** Restored from snapshot -> `activeDisplayName: "Showcase2026"`, `courses: ["CS201"]`.

---

## 2. Honest Distinction: Automated UI Rehearsals vs. Human-Spoken Delivery

Per Mission Sections 8.2 and 15:
- **What WAS executed:** Three automated UI sequence, rendering, persistence, and reset rehearsals on the frozen Windows binary (`2,086–3,403 ms` total UI transition overhead, leaving `> 8.5 minutes` of the 9-minute slot for live narration and reading).
- **What was NOT executed in this headless agent session:** Three live human-spoken 9-minute vocal deliveries in front of an independent human audience, and audio recording. The presenter should run one timed spoken dry-run using `PRODUCT_EVOLUTION_019_FINAL_PRESENTATION_SCRIPT.md` prior to December 5.
