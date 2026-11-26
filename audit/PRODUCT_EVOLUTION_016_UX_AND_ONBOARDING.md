# PORTOLAN — PRODUCT EVOLUTION 016
## Phase H: UX, Navigation & Onboarding Architecture

**Date:** 26 November 2026

---

## 1. Preserving the Six Canonical Destinations

`InstrumentSpine.tsx` retains strictly six primary destinations: `COURSES`, `SESSIONS`, `LIBRARY`, `DISCOVERY`, `MAP`, `ADA_FOLIO`.
- **Profile & Personal Compass** live in a compact modal (`PersonalCompassModal.tsx`) opened from the bottom-right pill (`#portolan-compass-trigger`), avoiding navigation bloat.
- **Future Controls** (Workspace Permissions, Sync Status, Device Management, External AI Privacy) belong inside tabbed sections of the Profile/Settings modal rather than new spine icons.

---

## 2. First-Launch & Returning-User States

- **First Launch (Target UX):** Present three clear paths: *Continue with Local Profile* (immediate, zero account), *Create Cloud Account* (P4), *Sign In* (P4). Never block local use behind mandatory registration.
- **Returning User:** Resume last active local profile (`profiles.json`) and surface `ResumeLearningContext` banner (`App.tsx:773`) when prior documents/sessions exist.
- **State Coverage:** Empty states (`AdaStudyFolio` prompt), loading/unknown states (`InstrumentSpine` `WAL: Unknown`), error states (`pdfNavigationError` alert banner), offline states (100% local-first operation).
