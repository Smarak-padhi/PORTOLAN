# PORTOLAN — FIRST EXECUTION MILESTONE SPECIFICATION
## Milestone `PORTOLAN-GENESIS-001`: Clean Genesis & Unified Bridge Normalization

**Milestone ID:** `PORTOLAN-GENESIS-001`  
**Target Window:** Immediate Next Autonomous Loop  
**Mode:** Controlled Execution & Verification  
**Prerequisite:** Owner Authorization of `PORTOLAN-AUDIT-001` Findings  
**Target Repository:** `C:\Users\smara\Desktop\PORTOLAN`  
**Incubation Source:** `C:\Users\smara\Desktop\Multi-agent`  

---

## 1. Milestone Objective

Establish **Portolan** as an independent, clean, stand-alone Git repository in `C:\Users\smara\Desktop\PORTOLAN` containing exclusively the verified personal academic, library, and desktop components, free from legacy multi-agent and container baggage.

This milestone delivers:
1. A clean, independent Git repository initialized in `C:\Users\smara\Desktop\PORTOLAN`.
2. A streamlined monorepo structure containing only:
   - `apps/desktop` (Electron shell + React 19 UI + Ingestion + Library + Tutor)
   - `packages/core` (Paths, doctor, FSM, SQLite persistence)
   - `packages/gateways` (Local Ollama streaming provider)
   - `scripts/` (Windows packaging & standalone installer)
3. Elimination of unused packages (`packages/orchestrator`, `packages/harnesses`, `packages/agents`, `apps/server`, `apps/web`, `ThreeOfficeViewport`).
4. Bridge normalization in `apps/desktop/src/renderer`: introducing `getDesktopBridge()` and replacing direct `window.gravitasDesktop` calls across all subcomponents with the unified accessor.
5. Verification that 100% of academic, library, tutor, and path-migration tests pass in the clean repository, with zero TypeScript errors and a clean build.

---

## 2. Definition of Done (DoD)

The milestone is declared **COMPLETE** if and only if all following criteria are empirically satisfied:

1. **Clean Repository Initialized:**
   - `C:\Users\smara\Desktop\PORTOLAN` is an initialized Git repository with an initial commit on branch `main`.
   - Incubation repository `C:\Users\smara\Desktop\Multi-agent` remains 100% intact with zero branch or commit mutations.
2. **Lean Dependency Manifest:**
   - `package.json` contains only necessary workspaces (`apps/desktop`, `packages/core`, `packages/gateways`).
   - `three`, `next`, `docker`, and unused dependencies are absent from `package.json`.
3. **Bridge Normalization:**
   - `apps/desktop/src/renderer/bridge.ts` exports `getDesktopBridge(): PortolanDesktopBridge`.
   - Subcomponents (`CourseHub.tsx`, `AssignmentBreakdownView.tsx`, `CourseWorkspace.tsx`, `OllamaStreamChat.tsx`, `App.tsx`) use `getDesktopBridge()`.
   - Dual-exposure in preload (`window.portolanDesktop` and `window.gravitasDesktop`) remains intact for backwards compatibility.
4. **Compilation & Typecheck Verification:**
   - `npm run typecheck` passes with **0 errors** across all clean workspaces.
   - `npm run build` succeeds, generating bundled `main`, `preload`, and `renderer`.
5. **Automated Test Verification:**
   - Core path migration tests pass (5/5).
   - Desktop academic and library test suites pass (154/154).
   - IPC parity test suite passes (5/5).
   - Ollama streaming tests pass (26/26).
6. **Data Safety Verification:**
   - Launching the clean build on the host cleanly resolves `%APPDATA%\gravitas\ideas-vault.db` and reveals existing 208 ideas and 10 subjects via `hasPopulatedDatabase()`. Zero user data loss.

---

## 3. Step-by-Step Task Breakdown

### Task 1: Repository Genesis & Scaffolding
- Initialize Git in `C:\Users\smara\Desktop\PORTOLAN` (`git init -b main`).
- Create standard `.gitignore` (ignoring `node_modules`, `dist`, `dist-package`, `*.db`, `*.lock`, `coverage`).
- Create root `package.json` with name `"portolan"`, version `"0.0.1"`, and workspaces `["packages/*", "apps/*"]`.
- Author `tsconfig.base.json` with modern, strict TypeScript settings.

### Task 2: Selective Core Transfer & Scoped Pruning
- Copy `packages/core/src/paths.ts`, `paths.test.ts`, `paths-migration.test.ts`, `fsm.ts`, `doctor.ts` into `PORTOLAN/packages/core/`.
- Copy `packages/gateways/src/providers/localOllama.ts` and tests into `PORTOLAN/packages/gateways/`.
- Ensure package manifests use `@portolan/core` and `@portolan/gateways` or maintain clean internal aliases.

### Task 3: Selective Desktop Shell Transfer
- Copy `apps/desktop/` from `Multi-agent` into `PORTOLAN/apps/desktop/`.
- Exclude `ThreeOfficeViewport.tsx`, `renderAdapter.ts`, and legacy runner files under `apps/desktop/runner/`.
- Remove `"three"` and `"@types/three"` from `apps/desktop/package.json`.

### Task 4: Unified Bridge Accessor Normalization
- Create `apps/desktop/src/renderer/bridge.ts`:
  ```typescript
  import type { PortolanDesktopBridge } from '../types.js'

  export function getDesktopBridge(): PortolanDesktopBridge {
    const bridge = (window as any).portolanDesktop || (window as any).gravitasDesktop
    if (!bridge) {
      throw new Error('Portolan desktop bridge is not available in window context')
    }
    return bridge
  }
  ```
- Refactor all subcomponents in `apps/desktop/src/renderer/components/courses/` to call `getDesktopBridge()`.

### Task 5: Packaging & Asset Verification
- Copy `apps/desktop/assets/` (`portolan-mark.svg`, `portolan-logo.svg`, `portolan-mono.svg`, `icon.png`, `tray-icon.png`).
- Copy `scripts/package-windows.mjs` and `scripts/installer/Setup.cs`.
- Update package script metadata to Portolan Genesis.

### Task 6: Empirical Execution & Test Gate
- Run `npm install` in `C:\Users\smara\Desktop\PORTOLAN`.
- Execute `npm run typecheck` -> must be 0 errors.
- Execute `npm test` -> all core, academic, library, and tutor tests must pass.
- Run `npm run build` -> bundling must succeed.
- Commit initial genesis state: `feat: portolan clean workspace genesis (PORTOLAN-GENESIS-001)`.

---

## 4. Rollback & Failsafe Plan

If any unexpected obstacle occurs during `PORTOLAN-GENESIS-001`:
1. The incubation monorepo at `C:\Users\smara\Desktop\Multi-agent` is **never touched or modified**. It remains the 100% working fallback.
2. The user's active database at `%APPDATA%\gravitas\ideas-vault.db` is read-only during genesis; zero schema changes are executed.
3. If `PORTOLAN` setup encounters issues, deleting `C:\Users\smara\Desktop\PORTOLAN` (except `audit/`) returns the system to the exact pre-milestone state with zero residual footprint.
