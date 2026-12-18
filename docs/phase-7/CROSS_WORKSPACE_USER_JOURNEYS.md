# Cross-Workspace User Journeys (Verified E2E)

## 1. 12-Area Visible-Control Electron CDP E2E (`verify-phase7-e2e.mjs`)
Executed against `apps/desktop/dist/main/index.js` in Mode 0 with isolated `PORTOLAN_USER_DATA_DIR` and `PORTOLAN_DATA_ROOT`:
1. **Engineering Passport UI:** Opened `PersonalCompassModal` from `DailyCompassView`, entered `IIT Madras` / `B.Tech` / `Computer Science & Engineering`, clicked `Save Compass`.
2. **Academic Material & `Ctrl+K` Search:** Added `CS410: Distributed Storage & B-Trees`, pressed `Ctrl+K` (`Input.dispatchKeyEvent`), typed `Distributed Storage`, verified `UnifiedSearchModal` match (`01-ctrl-k-search.png`).
3. **DSA Independent Exercise:** Solved `two-sum` (`assistanceLevel: 0`), verified `SqliteEvidenceStorage` recorded grounded evidence.
4. **Project Studio & Mentor:** Created project from dossier (`Power-Resilient Ring-Buffer Environmental Logger`) and advanced Design Mentor.
5. **Opportunity Radar:** Imported `Distributed Systems Research Fellowship` and exercised Radar sync path.
6. **Career Navigator, Resume Vault & PDF Export:** Imported verified claims, saved student claim, exported `p7-e2e-resume.pdf`, verified `%PDF-` + text via `pdfjs-dist` (`1` page).
7. **Project-Based Interview Practice:** Completed `PROJECT_DEEP_DIVE` mock interview (`score: 33`).
8. **Universal Companion (`#spine-nav-companion`):** Typed query into `Ask Companion` input, clicked submit, verified `MODE_0_DETERMINISTIC` answer and `Citations:` (`02-companion-ask.png`).
9. **Knowledge & Collisions:** Inspected `39` discovered collisions, clicked `Accept Link` (`03-companion-knowledge-collisions.png`).
10. **Personal Memory & Workflows:** Saved `QUANTUM_TURBINE_MEMORY_991`, toggled `Disable`/`Enable`, deleted memory, verified deletion purged it from both `Ask Companion` and `Ctrl+K` search (`04-companion-personal-memory.png`), and ran `E: Weekly Reflection` (`05-companion-workflows.png`).
11. **Daily Compass:** Applied `45` available minutes, clicked `Accept`, `Complete`, and `Reopen` (`06-daily-compass-updated.png`).
12. **Restart Persistence & Profile Isolation:** Relaunched Electron against same `PORTOLAN_DATA_ROOT` (persisted `35` skills, `1` claim, `1` session), switched to Profile B (`prof_7f3ee59254ff`), confirmed `0` claims and `0` memories leaked.

**Result:** `0` console errors, `0` page errors, `6` screenshots captured.
