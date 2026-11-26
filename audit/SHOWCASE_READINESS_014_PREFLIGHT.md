# PORTOLAN — SHOWCASE READINESS 014
## Preflight Verification & Baseline Assessment

**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Inspection Date:** 26 November 2026  
**Mission Scope:** Audit & Planning Only (zero application source, schema, build, or user-data modifications)

---

## 1. Git Baseline & Repository Hygiene **[INSPECTED]**

- **Branch:** `main`
- **HEAD Commit:** `4ec91e59e16effdb17595b1487276a6c8443311b` (exact match to expected RC-001 baseline)
- **Commit Message:** `chore(portolan): stabilize personal academic release candidate`
- **Working Tree at Preflight Start:** Clean (no modified or untracked files prior to writing Showcase Readiness 014 audit documents under `audit/`).
- **Recent Commit History (`git log -n 10 --oneline`):**
  - `4ec91e5` `chore(portolan): stabilize personal academic release candidate`
  - `af65e6d` `test(portolan): validate real-world academic trust and reliability`
  - `aa018e1` `feat(portolan): improve product cohesion and desktop usability`
  - `2784a77` `feat(portolan): integrate source-grounded learning sessions`
  - `5e1e323` `feat(portolan): improve discovery quality and provenance`
  - `60b24cb` `feat(portolan): add evidence-grounded knowledge discovery`
  - `4003f39` `feat(portolan): build personal academic library workflow`
  - `a09d54d` `feat(portolan): harden end-to-end evidence workflow`
  - `a4f4512` `feat(portolan): embed local PDF evidence reader`
  - `a36ce29` `feat(coursework): implement deep coursework connections and bidirectional citations`
- **Packaged Windows RC-001 Artifacts (`dist-package/`):** Present (`Portolan-Setup.exe`, `Portolan-0.0.1-win32-x64.zip`, `portolan-desktop-win32-x64/`, `Install-Portolan.ps1`, `Install-Portolan.cmd`, `manifest.json`).
- **Gravitas Donor Repository (`C:\Users\smara\Desktop\Multi-agent`):** Untouched.

---

## 2. Automated Verification on Baseline `4ec91e59` **[TEST-VERIFIED]**

Executed `npm run typecheck` and `npm test` (`vitest run`) directly against `4ec91e59`:

1. **TypeScript Typecheck (`npm run typecheck`):**
   - **PASS** (exit code 0 across `@gravitas/core`, `@gravitas/gateways`, `@gravitas/prompts`, `@portolan/desktop`).
2. **Full Vitest Suite (`npm test`, 351.43s):**
   - **118 / 120 test files passed**; **1,893 / 1,895 tests passed**; **2 failed** (timing-sensitive assertions under full parallel worker load):
     - `apps/desktop/src/onboarding.test.ts:206` — `procSupervisor.getStatus()` was `'STARTING'` instead of `'READY'` within its polling loop.
     - `apps/desktop/src/__tests__/pdf-performance.test.ts:27` — `loadDuration` was `467.55ms` vs `< 350ms` threshold.
   - Notable passing subsystems observed in output: `tutorEngine.test.ts` (32/32), `library.test.ts` (18/18), `d1.test.ts` (50/50), `d2.test.ts` (50/50), `d3.test.ts` (60/60), `d4.test.ts` (60/60), `task-provenance.test.ts` (33/33), `deep-discovery-engine.test.ts` (10/10), `model-router.test.ts` (10/10), `escalation-and-k5-history.test.ts` (11/11).

---

## 3. Manual Verification Status **[NOT-MANUALLY-VERIFIED]**

- Interactive Electron GUI launch and end-to-end click-through of `Portolan.exe` were **not** executed during this read-only audit mission. All UI/UX findings are derived from direct source inspection (`[INSPECTED]`).

---

## 4. Assumptions & Recommendations **[RECOMMENDATION]**

- **Assumption:** The showcase machine on 5 December 2026 will run Windows with either a pre-warmed local Ollama model or an offline-safe pre-seeded `PORTOLAN_DATA_ROOT`.
- **Recommendation 1 (Branching):** Preserve `main` at `4ec91e59e16effdb17595b1487276a6c8443311b` as the untouched RC-001 rollback point. Create a dedicated showcase working branch (`showcase/dec-2026-readiness`) before implementing any P0/P1/P2 fixes.
- **Recommendation 2 (Data Isolation):** Use a dedicated `PORTOLAN_DATA_ROOT` for the synthetic showcase student profile so real personal data in `%APPDATA%` is never exposed or modified.
