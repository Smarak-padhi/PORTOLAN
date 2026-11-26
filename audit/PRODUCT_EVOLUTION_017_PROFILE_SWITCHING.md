# PORTOLAN — EVOLUTION 017
## Phase C: Profile Switching & Lifecycle

**Files:** `apps/desktop/src/main/index.ts`, `apps/desktop/src/main/supervisor.ts`, `apps/desktop/src/renderer/components/compass/PersonalCompassModal.tsx`

---

## 1. Implemented Behavior **[IMPLEMENTED & GUI-VERIFIED]**

- **Deterministic Connection Closure:** `resetAllProfileBoundServices()` explicitly closes `activeDocumentIngestionService` and `activeLibraryService` SQLite handles before nulling all cached service singletons.
- **Kernel Host Restart:** `gravitas:profiles-switch` updates `sup.setDataRoot(switched.dataRoot)` and restarts `sup.start()` so `KERNEL_HOST_PATH` (`IdeasVaultStore`) rebinds to the new profile's `dataRoot`.
- **Renderer Clean Reload:** `PersonalCompassModal` triggers `window.location.reload()` on profile switch, clearing all React state, search results, and active tutor context.
- **Verified in Packaged `Portolan.exe`:** Created `"Aarav Showcase"`, switched to `"Default Local Profile"` (`defaultCoursesCount: 0` — zero leakage), switched back to `"Aarav Showcase"`, restarted `Portolan.exe` (`activeAfterRestart: "🧭 Aarav Showcase"`, `coursesAfterRestart: 1`).
