# Phase 0 — Module & Runtime Dependency Map

---

## 1. Workspace Package Graph
```
@portolan/desktop (apps/desktop)
  ├── @gravitas/core (packages/core)       [node:sqlite, node:fs, node:path, node:crypto]
  ├── @gravitas/gateways (packages/gateways) [zod, @gravitas/core]
  └── External deps: electron@44.5.1, react@19, pdfjs-dist, tesseract.js, ts-fsrs, sqlite-vec, katex, marked, lucide-react, framer-motion, zod
```

## 2. Gravitas Kernel & Continuity Callers (Blast Radius Audit)
Direct non-test callers of `WorkSessionKernel`, `DesktopSupervisor`, `kernel-host`, `continuity`, `task-export`, `repository-binding`, and `ideasVault`:
- **Main / Process Host:** `apps/desktop/src/main/index.ts` (78 refs), `apps/desktop/src/main/supervisor.ts` (37 refs), `apps/desktop/src/main/continuity.ts` (136 refs), `apps/desktop/src/kernel-host/kernelHost.ts` (41 refs).
- **Preload / Types:** `apps/desktop/src/preload/index.ts` (12 refs), `apps/desktop/src/types.ts` (28 refs).
- **Continuity & Vault Services:** `repository-binding.ts` (28 refs), `task-context.ts`, `task-export.ts`, `task-provenance.ts`, `task-staging.ts`, `task-verification.ts`.
- **Assistant / Onboarding:** `assistant/ideasVault.ts` (7 refs), `assistant/icloudInbox.ts` (4 refs), `assistant/studyGuardian.ts` (3 refs), `assistant/onboardingService.ts` (2 refs), `assistant/commandParser.ts` (1 ref).
- **Renderer Components:** `ProjectMemoryVault.tsx` (91 refs), `WorkspaceRepositoryCard.tsx` (23 refs), `WorkspaceExplorer.tsx` (1 ref).

## 3. Academic Core Independence
- `apps/desktop/src/ingestion/`, `analyzer/`, `flashcards/`, `search/`, `library/`, `discovery/`, `compass/`, `activity/` have **zero runtime dependency** on `WorkSessionKernel`, `DesktopSupervisor`, `continuity.ts`, or `task-export.ts`.
- **Databases:**
  - `gravitas_kernel.db` (shared by `WorkSessionKernel`, `ingestion`, `analyzer`, `flashcards`, `tutor`, `discovery`, `compass`, `library`, `activity`).
  - `ideas-vault.db` (used by `IdeasVaultStore` / `ProjectMemoryVault`).
  - Note: Academic services obtain `DatabaseSync` via `DocumentIngestionService` / `gravitas_kernel.db` in `PORTOLAN_DATA_ROOT`, completely independent of the `kernel-host` utility process!
