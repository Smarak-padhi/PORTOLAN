# PORTOLAN — PRODUCT EVOLUTION 016
## Phase I: Phased Implementation Roadmap

**Date:** 26 November 2026

---

| Priority | Initiative | Dependencies | Status | Showcase 5 Dec Suitability |
|---|---|---|---|---|
| **P0** | **Security, Data Integrity & Reliability** (PDF evidence jumps, Course-to-Map, Study Folio isolation, Backup/Restore) | `ingestionStorage.ts`, `ideasVault.ts`, `pdfNavigation.ts` | **IMPLEMENTED & VERIFIED** | **Ship & Demo** |
| **P1** | **Identity & Local Profile Foundation** (`LocalProfileRegistry`, per-profile isolated `dataRoot`, single-user preservation) | `@gravitas/core/profiles.ts`, `main/index.ts` | **IMPLEMENTED & VERIFIED** | **Ship & Demo** |
| **P2** | **Personal Compass & Contextual Learning** (`PersonalCompassStorage`, `PersonalCompassModal`, opt-in `ContextAssemblyService` hook) | `personalCompassStorage.ts`, `contextAssemblyService.ts` | **IMPLEMENTED (BOUNDED)** | **Safe to Demo (Opt-In)** |
| **P3** | **Workspace Intelligence** (Permission Broker, `.ipynb` non-exec parser, code-aware chunking, secret ignore list) | `library/`, `pathUtils.ts` | **ARCHITECTURALLY RESEARCHED** | **Slide / Concept Only** |
| **P4** | **Cloud Accounts, E2EE Sync & Project Momentum** (OAuth 2.1 PKCE, `safeStorage`, client-side E2EE, append-only momentum log) | Identity provider + sync backend | **ARCHITECTURALLY RESEARCHED** | **Future Roadmap Only** |
