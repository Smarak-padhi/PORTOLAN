# Portolan — Product Evolution 019: Presentation Recovery Playbook

**Mission:** `PORTOLAN-ROADMAP-019`  
**Date:** 2026-11-27  
**One-Page Presenter Quick-Recovery Sheet**

---

## Executed Failure Drills (`dist/windows/portolan-desktop-win32-x64/Portolan.exe`)

| # | Scenario | Observed Symptom / Verification | Presenter Recovery Action | Recovery Time | Data Preserved? | Demo Continues? |
| :---: | :--- | :--- | :--- | :---: | :---: | :---: |
| **1** | **App fails to launch / hangs** | Relaunched `Portolan.exe` cleanly from frozen directory (`relaunchMs: 1,713 ms`) | Close window (or `taskkill /F /IM Portolan.exe`) and relaunch `Portolan.exe` | `< 3.5 s` | **Yes** | **Yes** |
| **2** | **Profile fails to load / invalid ID** | `switchLocalProfile('../escape')` rejected cleanly (`invalidProfileRejected: true`) | Select `Showcase2026` from Profile Switcher (or restore snapshot) | `< 2 s` | **Yes** | **Yes** |
| **3** | **PDF cannot be opened** | `readDocumentBinary('nonexistent_doc_id')` returned structured error without crash | Open pre-indexed `dsa-lecture-notes.pdf` in `CS201` | `< 2 s` | **Yes** | **Yes** |
| **4** | **PDF search returns no results** | `searchCourseDocuments` for unknown term returned empty cleanly without UI error | Search `"Dijkstra"` or `"greedy"` in `CS201` | `< 1 s` | **Yes** | **Yes** |
| **5** | **Map fails to render / empty profile** | Switched to empty `default` profile (`defaultCoursesCount: 0`) -> rendered cleanly without crash | Switch back to `Showcase2026` (`CS201`) | `< 1 s` | **Yes** | **Yes** |
| **6** | **Local model unavailable** | `queryLearningSession` returned `errorCode: "MODEL_UNAVAILABLE"`, `groundingBasis: "INSUFFICIENT_CONTEXT"` | Acknowledge honest offline boundary; save student synthesis note to `ADA_FOLIO` | `0 s` | **Yes** | **Yes (Offline)** |
| **7** | **Model response is slow** | UI remains non-blocking; `LIBRARY`, `MAP`, `ADA_FOLIO` remain responsive | Switch to `ADA_FOLIO` or `MAP` without waiting on LLM stream | `< 1 s` | **Yes** | **Yes (Offline)** |
| **8** | **KernelHost unexpectedly exits** | Killed `KernelHost` (`PID 15156`) -> status transitioned to `OFFLINE`; relaunch recovered to `READY` in `1,713 ms` with `["CS201"]` | Close and relaunch `Portolan.exe` | `~1.7 s` | **Yes** | **Yes** |
| **9** | **Backup verification fails** | 1-byte flip in `.db` rejected by `restoreDatabase(..., { verifyManifest: true })` with `Backup manifest SHA-256 mismatch!` | Use the verified un-tampered `.db` + `-manifest.json` pair | `< 2 s` | **Yes** | **Yes** |

**Golden Rule:** Portolan's core value (`COURSES`, `LIBRARY`, `PDF Reader`, `MAP`, `DISCOVERY`, `ADA_FOLIO`, and `Personal Compass`) is **100% demonstrable offline without AI**.
