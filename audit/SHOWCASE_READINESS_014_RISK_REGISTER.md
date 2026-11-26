# PORTOLAN — SHOWCASE READINESS 014
## Risk Register & Scope Guardrails

**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Baseline Commit:** `4ec91e59e16effdb17595b1487276a6c8443311b`  
**Date:** 26 November 2026

---

## 1. Risk Register

| ID | Priority | Risk | Likelihood | Impact | Mitigation | Rollback / Fallback |
|---|---|---|---|---|---|---|
| **R-01** | **P0** | Clicking a citation in `SESSIONS` or evidence in `DISCOVERY` fails to open the PDF at the cited page (`DEF-01`). | Low (verified in packaged `Portolan.exe`) | High (core trust demo) | Fixed via `pdfNavigation.ts` + `App.tsx` direct PDF overlay (`handleOpenPdfEvidence`) and verified in packaged `Portolan.exe` (`02-sessions-pdf-page3.png`). | Open the PDF directly from `MAP` Document waypoint as backup. |
| **R-08** | **P0** | `PortolanCartographicWorkspace` crashed on `MAP` when real `CourseDocumentRecord`s existed (`doc.filename` vs `doc.fileName`). | Closed (fixed & verified in `Portolan.exe`) | High | Fixed `knowledgeGraphResolver.ts` (`doc.fileName || doc.filename`) + null-safe `place.title` in `PortolanCartographicWorkspace.tsx`; verified in `Portolan.exe` (`04-course-to-map.png`). | N/A — resolved and covered by `showcase-readiness-014.test.ts`. |
| **R-09** | **P1** | Multi-profile switching in Electron Main could serve stale cached SQLite handles across profiles. | Low (mitigated) | High | `gravitas:profiles-switch` calls `resetAllProfileBoundServices()` and renderer reloads; physical DB isolation verified in `product-evolution-016.test.ts`. | `git checkout showcase/dec-2026-readiness` (`c80a355`). |
| **R-02** | **P0** | Local LLM (Ollama) is slow, unresponsive, or unavailable on showcase machine/venue. | Medium | High | Pre-warm the configured Ollama model before the demo; keep SESSIONS pre-seeded with a real completed session + verified citations so offline replay is seamless. | Demonstrate deterministic offline features (Courses, Library, Discovery, Map, PDF Reader, Notes) which require zero LLM. |
| **R-03** | **P1** | Hardcoded `DEFAULT_FOLIO_NOTES` (`AdaStudyFolio.tsx`) confuse faculty/students into thinking demo data is faked. | Low (resolved in `showcase/dec-2026-readiness`) | Medium | `AdaStudyFolio.tsx` now initializes empty `[]`, never mixes `DEFAULT_FOLIO_NOTES` with SQLite notes, and badges opt-in templates as `SAMPLE TEMPLATE`. | N/A — fixed and covered by `showcase-readiness-014.test.ts`. |
| **R-04** | **P2** | Personal Compass prompt injection or override of Socratic/provenance rules. | Low | High | Place Compass inside delimited user-context block, keep `TUTOR_CORE_PHILOSOPHY` immutable, and never feed Compass into `candidateCitations` or `classifyGroundingBasis`. Add adversarial test. | Toggle `personalizationEnabled = false` in UI. |
| **R-05** | **P2** | Personal Compass feels like "AI career steering" or makes unverified assumptions. | Medium | Medium | Require 100% explicit user input, include `EXPLORATION` and `UNDECIDED` options, display "User-Provided • Local Only" label, and allow one-click reset. | Omit P2 and show Compass as design mockup only if incomplete by Day 6. |
| **R-06** | **P1** | Live personal student data (`%APPDATA%\gravitas\ideas-vault.db`) accidentally exposed during showcase. | Low | High | Always launch showcase with an isolated `PORTOLAN_DATA_ROOT` containing synthetic B.Tech CSE 2nd-year data. | Never use default `%APPDATA%` profile on stage. |
| **R-07** | **P2** | Scope creep before 5 Dec 2026 causes regressions in RC-001 stability. | Medium | High | Enforce strict P0->P1->P2 gate; freeze feature work by 3 Dec; keep `main` (`4ec91e59`) untouched. | `git checkout main` and run RC-001 `dist-package/Portolan-Setup.exe`. |

---

## 2. Explicit Non-Goals (Out of Scope for Showcase 014)

- Do **not** rewrite the Electron/SQLite/IPC architecture.
- Do **not** replace `ideas-vault.db` or `kernel.db`.
- Do **not** introduce an autonomous multi-agent system.
- Do **not** add unverified career/course recommendation algorithms.
- Do **not** compute psychological or medical burnout scores.
- Do **not** modify or migrate the Gravitas donor repository (`C:\Users\smara\Desktop\Multi-agent`).
- Do **not** move or relocate original student files on disk.
- Do **not** claim tests or manual GUI verifications that were not actually executed.
