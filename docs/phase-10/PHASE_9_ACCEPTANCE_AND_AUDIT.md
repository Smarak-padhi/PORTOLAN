# Phase 9 Acceptance Review & Removed Code/Test Audit

**Audited Milestone:** `phase-9` (`38c524f` on `main`, diff vs `phase-8`)  
**Diff Summary:** `41 files changed, 571 insertions(+), 20,076 deletions(-)` (`993ef63`, `edd0b8a`, `38c524f`)  

## 1. Mapping of All 136 Fewer Reported Tests (`1,480` → `1,344`)
Every removed test in `npm test` between `phase-8` (`137` files, `1,480` tests) and `phase-9` (`136` files, `1,344` tests) targeted unbundled `apps/desktop/src/renderer/renderer.ts` or unmounted legacy Gravitas studio components:

| Test File | Phase 8 → Phase 9 | Delta | Removed / Modified Cases | Classification |
|---|---:|---:|---|---|
| `apps/desktop/src/vault-ui.test.ts` | 126 → 0 (deleted) | `-126` | Imported exclusively deleted `ProjectMemoryVault.tsx`, `WorkspaceRepositoryCard.tsx`, `TaskComposer.tsx` | **Unreachable legacy functionality** |
| `apps/desktop/src/desktop-v1e-nvidia-router.test.ts` | 10 → 9 | `-1` | Removed `it('9. UI Controller Wiring...')` (`initModelDispatch` from unbundled `renderer.ts`) | **Unreachable legacy functionality** |
| `apps/desktop/src/phase-c-visual-system.test.ts` | 10 → 7 | `-3` | Removed `applyTheme`, `toggleTheme`, `initTheme` (`renderer.ts`); retained `companion.ts` theme sync | **Unreachable legacy functionality** |
| `apps/desktop/src/phase-d-companion-settings.test.ts` | 11 → 8 | `-3` | Removed `describe('5. navigateToTarget and setupSettingsController...')` (`renderer.ts`); retained `companion.ts` groups 1–4 | **Unreachable legacy functionality** |
| `apps/desktop/src/living-studio.test.ts` | 53 → 51 | `-2` | Removed `describe('19. Living Studio UX Refinement...')` (read deleted `StudioScene.tsx`); repointed `panelTypes` & `markdown.ts` | **Unreachable legacy functionality** |
| `apps/desktop/src/desktop-v1b-offline.test.ts` | 4 → 3 | `-1` | Removed `it('3. Renderer contains Model Intelligence diagnostic rows...')` (read deleted `renderer.ts`) | **Unreachable legacy functionality** |
| `apps/desktop/src/phase-a-notes.test.ts` | 11 → 11 | `0` | Repointed `renderMarkdownSafe` → production `renderMarkdownWithMath` (`utils/markdown.ts`) | **Still-required product behavior** (preserved) |
| `apps/desktop/src/phase-b-workspace-subjects.test.ts` | 9 → 9 | `0` | Inlined `isSemesterCourse` predicate; preserved `KnowledgeHubStore` & `ICloudAssignmentInbox` checks | **Retired helper** (preserved) |
| `apps/desktop/src/__tests__/renderer-security.test.ts` | 5 → 5 | `0` | Repointed `SafeTextContent` & `sanitizeUrl` → `renderer/utils/safeText.tsx` | **Still-required product behavior** (preserved) |
| **Total** | **1,480 → 1,344** | **`-136`** | **Zero active Portolan product coverage lost** | **Verified** |

## 2. Phase 9 Outstanding Decisions & Dispositions

| Item | Verified Status at Phase 10 | Disposition |
|---|---|---|
| **Windows Installer (`Setup.cs` vs NSIS)** | `scripts/installer/Setup.cs` retained & hardened (Zip-Slip containment + manifest-allowlist `Uninstall-Portolan.ps1`). No NSIS config exists. | **DEFER TO PHASE 12** (polished NSIS/signing at public release) |
| **Gravitas Legacy Retirement** | `136` `gravitas:*` handlers in `main/index.ts` still serve active callers (`App.tsx`, `companion.ts`, `SpecialistEngine.ts`) and `test:gravitas` (`430/430`). `DesktopSupervisor`/`WorkSessionKernel` gated behind `PORTOLAN_ENABLE_KERNEL=1`. | **RETIRE** incrementally after Phase 12 UI consolidation |
| **`FloatingPanels.tsx` Disposition** | Deleted in `993ef63`; `panelTypes.ts` extracted. Minor leftover `activePanel` state in `App.tsx` / `OPEN_PANEL` in `SpecialistEngine.ts`. | **RETIRE** (cleanup leftover state in Phase 12) |
| **Vector Search (`sqlite-vec`)** | `VectorSearchService` (`searchHybrid`, `indexChunkEmbedding`) is unit-tested only; zero production callers. FTS5 + LIKE active. | **DEFER TO PHASE 11** (wire with local/BYOK embeddings) |
| **Google Drive OAuth** | `portolan:academic:gdrive-connect` persists status/hint metadata; live Drive API requires `accessToken` (no interactive PKCE flow yet). | **DEFER TO PHASE 11** |
| **Browser Navigator** | Deferred per `docs/phase-8/BROWSER_NAVIGATOR_DECISION.md` (Option E). | **DEFER TO PHASE 11** |
| **Tauri 2 Comparison** | Pending `cargo-tauri` + MSVC Build Tools benchmark. Electron 44 retained for V1. | **POST-V1** |
| **Low-Spec Hardware Compatibility** | Measured portable `Portolan.exe`: `290.0 MB` idle private commit (`525.9 MB` WS), `348.86 MB` settled private commit (`601.17 MB` WS) across 5 processes; fits 8 GB laptops comfortably and 4 GB laptops with single-app focus. | **DEFER TO PHASE 12** (add 4 GB low-memory profile toggle) |
| **Release CI Workflow** | `.github/workflows/release-windows.yml` fixed in `bd8dd29` & `7b0f555` (`build` before `typecheck`, scoped `contents: read` / `publish-release` `contents: write`, CI-safe tests) and verified via `gh workflow run`. | **FIX NOW** (Completed in Phase 10) |
| **Native Python vs Pyodide** | `SandboxedPythonRunner` (`trustedLocalCodeOptIn: true`) is active; `PyodideWorkerAdapter` is disabled/unwired (`connect-src 'none'` preserved). | **DISABLE** (keep Pyodide disabled until local WASM bundle) |
| **`InstrumentSpine` Overflow & A11y** | `aside#instrument-spine` clipped at 640px height; missing `type="button"` / `aria-current`. Fixed in `bd8dd29`. | **FIX NOW** (Completed in Phase 10) |
