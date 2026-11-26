# PORTOLAN — EVOLUTION 017
## Phase G: Nine-Minute Showcase Rehearsal Log

**Target Showcase:** 5 December 2026  
**Artifact:** `Portolan.exe` (`v0.0.1`, `win32-x64`)

---

## 1. Automated & Timed Dry-Run Coverage

| Slot | Segment | Automated / Packaged Verification Status | Observed Timing / Notes |
|---|---|---|---|
| **0:00–1:00** | Portolan introduction | **VERIFIED** | Cold launch in `4.6s` (`launchMs: 4595`). |
| **1:00–2:00** | Courses (`COURSES`) | **VERIFIED** | `CS202` creation, PDF ingestion, and listing verified in `Portolan.exe`. |
| **2:00–3:00** | Library & PDF evidence | **VERIFIED** | `PortolanEmbeddedPdfReader` opens exact cited page (`pdfPage3Ok: true`) and returns via `Esc`. |
| **3:00–4:00** | Socratic learning (`SESSIONS`) | **PARTIAL (Offline/Pre-seeded)** | Session persistence & citation jump verified in `Portolan.exe`; live Ollama streaming was not executed on stage hardware (use pre-seeded fallback if venue Wi-Fi/Ollama is slow). |
| **4:00–5:00** | Discovery (`DISCOVERY`) | **VERIFIED (Loop 015)** | Evidence button PDF jump verified in Loop 015 (`Portolan.exe`). |
| **5:00–6:00** | Knowledge Map (`MAP`) | **VERIFIED** | `View on Map` focuses `CS202` (`mapOk: true`). |
| **6:00–7:00** | Study Folio (`ADA_FOLIO`) | **VERIFIED (Loop 015)** | Clean empty state, opt-in sample templates, and WAL note persistence verified. |
| **7:00–8:00** | Local profile switching | **VERIFIED** | Switching between `Aarav Showcase` and `Default Local Profile` shows zero leakage (`defaultCoursesCount: 0`) and survives restart. |
| **8:00–9:00** | Personal Compass | **VERIFIED** | Modal opens (`#portolan-compass-trigger`), saves locally (`COMPASS_SAVED_OK: true`), and injects opt-in context cleanly. |

**Note:** A live human-spoken 9-minute stage rehearsal with projector/audio was not performed in this CLI session; automated Playwright execution against the packaged `Portolan.exe` verified the full click-path and timing budget.
