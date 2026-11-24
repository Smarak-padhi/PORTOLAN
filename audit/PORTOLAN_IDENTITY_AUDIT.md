# PORTOLAN — COMPREHENSIVE IDENTITY AUDIT & REBRAND RECONCILIATION
## Separation of User-Facing Brand Identity from Persistent Technical Contracts

**Document ID:** `PORTOLAN-IDENTITY-001`  
**Date:** November 23, 2026  
**Auditor:** Antigravity Autonomous Engineering Agent  
**Standard:** Strict Preservation of User Data & Backward Compatibility  

---

## 1. Architectural Philosophy of Renaming

A cosmetic or brand rename must never destabilize a functioning runtime or orphan user data.

> **Golden Rule of Renaming:**  
> A user-visible brand rename authorizes updating **visual UI elements, window titles, logos, tooltips, dialogs, and marketing copy**.  
> It does **NOT** authorize blindly renaming **filesystem directories, database filenames, table schemas, persistent configuration keys, or low-level IPC contracts** when doing so breaks compatibility or risks user data loss.

Portolan implements a **Dual-Identity Architecture**:
1. **User-Visible Surface:** 100% Portolan branding, cartographic navigation terminology, brass-and-navy visual motifs, and clean typography.
2. **Technical Underpinning:** Backward-compatible resolution supporting both `portolan` and `gravitas` namespaces simultaneously, ensuring zero disruption to existing users, scripts, or local SQLite databases.

---

## 2. Identity Element Audit & Reconciliation Matrix

| Surface / Identifier Category | Existing / Legacy Identifier | Portolan Current / Proposed Target | Disposition & Compatibility Rationale |
|---|---|---|---|
| **Product Name** | Gravitas | **Portolan** | **User-Facing Brand:** Complete. Reflects navigation and knowledge mapping rather than corporate gravity. |
| **Alternative Working Title** | Sarani | *Omitted* | **Discontinued:** "Sarani" was an uncommitted candidate concept; never implemented in code. |
| **Brand Tagline** | "Multi-agent autonomous engineering platform" | **"A map for navigating what you know"** | **User-Facing:** Reflects personal knowledge sovereignty, learning, and orientation. |
| **Main Window Title** | "Gravitas Personal Studio" | **"Portolan — Personal Academic & Knowledge Environment"** | **User-Facing:** Implemented in `apps/desktop/src/main/index.ts` and `index.html`. |
| **Companion Window Title** | "Gravitas Companion" | **"Portolan Companion"** | **User-Facing:** Implemented in `companion.html` and `apps/desktop/src/main/index.ts`. |
| **Emblem & Logo Asset** | Isometric cube / gravity sphere | **Cartographic 8-Point Compass Rose & Rhumb Lines** | **Visual Asset:** Authored in `apps/desktop/assets/` (`portolan-mark.svg`, `portolan-logo.svg`, `portolan-mono.svg`). Warm brass (`#D4A373`) and nautical cyan (`#56B6C2`). |
| **Application Icons** | `gravitas.ico`, `icon.png` | `icon.png`, `icon-16.png`, `icon-48.png`, `icon-512.png` | **Visual Asset:** Generated and placed in `apps/desktop/assets/`. |
| **System Tray Icon & Tooltip** | "Gravitas — Status: <STATE>" | **"Portolan — Status: <STATE>"** / "Quit Portolan" | **User-Facing:** Implemented in `apps/desktop/src/main/index.ts`. |
| **Windows Installer & Executable** | `Gravitas.exe`, `Gravitas-Setup.exe` | **`Portolan.exe`**, **`Portolan-Setup.exe`** | **Packaging:** Generated via `scripts/package-windows.mjs` and C# `Setup.cs`. |
| **Install Directory** | `%LOCALAPPDATA%\Programs\Gravitas` | **`%LOCALAPPDATA%\Programs\Portolan`** | **Packaging:** Isolated destination; shortcuts point to `Portolan.exe`. |
| **Desktop / Start Shortcuts** | `Gravitas.lnk` | **`Portolan.lnk`** | **Packaging:** Shortcuts target `Portolan.exe` with description "Portolan — A map for navigating what you know". |
| **Root Package Manifest** | `"name": "gravitas-monorepo"` | **`"name": "portolan"`** | **Build Identity:** Updated in root `package.json`. |
| **Desktop Workspace Manifest** | `"name": "@gravitas/desktop"` | **`"@gravitas/desktop"`** (Genesis: `@portolan/desktop`) | **Technical Identifier:** Retained in incubation repo to prevent npm workspace link breaks; will transition to `@portolan/*` upon dedicated repository genesis. |
| **Core Workspace Manifest** | `"name": "@gravitas/core"` | **`"@gravitas/core"`** (Genesis: `@portolan/core`) | **Technical Identifier:** Retained in incubation repo; cleanly aliased for Genesis. |
| **Preload Bridge Interface** | `window.gravitasDesktop` | **`window.portolanDesktop`** + **`window.gravitasDesktop`** | **Technical Contract:** Dual-exposed in `apps/desktop/src/preload/index.ts` via `contextBridge`. Both point to identical frozen bridge. |
| **Renderer Subcomponent Bridge Lookups** | `window.gravitasDesktop` | **`(window.portolanDesktop \|\| window.gravitasDesktop)`** | **Technical Hygiene:** Identified 190 occurrences across subcomponents (`CourseHub.tsx`, etc.). Must be normalized to unified accessor helper `getDesktopBridge()`. |
| **IPC Channel Namespace** | `gravitas:<channel>` | **`portolan:<channel>`** + **`gravitas:<channel>`** | **Technical Contract:** Dual registration in `apps/desktop/src/main/index.ts`. Handlers automatically respond to both prefixes with identical frame validation. |
| **Data Root Resolution** | `%APPDATA%\gravitas` | **`%APPDATA%\portolan`** (with `%APPDATA%\gravitas` fallback) | **Data Safety Contract:** Handled via `hasPopulatedDatabase()` in `paths.ts`. If `%APPDATA%\portolan` lacks a populated DB, automatically uses `%APPDATA%\gravitas` to prevent orphaning 208 user notes. |
| **Environment Variable Override** | `GRAVITAS_DATA_ROOT` | **`PORTOLAN_DATA_ROOT`** (prioritized) + **`GRAVITAS_DATA_ROOT`** (fallback) | **Configuration:** Implemented in `packages/core/src/paths.ts`. |
| **Primary SQLite Database** | `ideas-vault.db` | **`ideas-vault.db`** (Unchanged) | **Data Invariant:** Retained permanently. Renaming the SQLite filename provides zero user benefit and introduces catastrophic data-split risk. |
| **Kernel SQLite Database** | `gravitas_kernel.db` / `kernel.db` | **`kernel.db`** / **`gravitas_kernel.db`** | **Data Invariant:** Both filenames detected by `hasPopulatedDatabase()`. |
| **GitHub Remote URL** | `https://github.com/Smarak-padhi/Gravitas.git` | `https://github.com/Smarak-padhi/Portolan.git` (or clean repo) | **Repository:** Incubation remote remains untouched. Clean target repository will be initialized in `C:\Users\smara\Desktop\PORTOLAN`. |

---

## 3. Detailed Audit of Codebase Identity Occurrences

### 3.1 User-Facing Surfaces: 100% Portolan Verified
Audited all user-facing surfaces in `apps/desktop/src/renderer`:
- Main Window title: `Portolan — Personal Academic & Knowledge Environment`
- Companion Window title: `Portolan Companion`
- HTML header titles: `PORTOLAN` (in `index.html` and `companion.html`)
- Instrument Spine Emblem: SVG Portolan 8-point compass rose with tooltip `Portolan — A Map for Navigating What You Know`
- Settings & Setup dialog titles: "Portolan Owner Acceptance", "Portolan Owner Discard", "Portolan Setup"
- Folder selection dialog: `Select Windows iCloud Drive Inbox Folder (iCloud Drive/Portolan/Inbox)`

### 3.2 Internal Technical References: Cleanly Preserved
1. **Low-level SQLite table schemas:**
   - Table `ideas_vault` remains named `ideas_vault` (holds 208 user entries).
   - Table `semester_subjects` remains named `semester_subjects` (holds 10 user courses).
   - Table `workspace_nodes` remains named `workspace_nodes` (holds 8 user nodes).
   - Tables `courses`, `course_documents`, `document_chunks`, `assignment_analyses`, `library_files`, `library_document_chunks` remain intact.
2. **Dual IPC Registration (`apps/desktop/src/main/index.ts`):**
   ```typescript
   function handle(channel: string, listener: (event: Electron.IpcMainInvokeEvent, ...args: any[]) => any): void {
     const channels = new Set<string>([channel])
     if (channel.startsWith('gravitas:')) {
       channels.add('portolan:' + channel.slice('gravitas:'.length))
     } else if (channel.startsWith('portolan:')) {
       channels.add('gravitas:' + channel.slice('portolan:'.length))
     }
     // Registered with identical security checks on all aliases
     ...
   }
   ```
3. **Dual Preload Bridge (`apps/desktop/src/preload/index.ts`):**
   ```typescript
   contextBridge.exposeInMainWorld('portolanDesktop', bridge)
   contextBridge.exposeInMainWorld('gravitasDesktop', bridge)
   ```

### 3.3 Identified Technical Cleanups for Genesis
While the dual-bridge architecture prevents any runtime failure, the following internal cleanups are recommended for the clean Genesis milestone:
1. **Renderer Bridge Helper:** Introduce a single typed accessor in `apps/desktop/src/renderer/bridge.ts`:
   ```typescript
   export function getDesktopBridge(): PortolanDesktopBridge {
     return window.portolanDesktop || window.gravitasDesktop
   }
   ```
   Replace raw `window.gravitasDesktop` calls across `CourseHub.tsx`, `AssignmentBreakdownView.tsx`, and `CourseWorkspace.tsx` with `getDesktopBridge()`.
2. **Package Scope Migration:** In the new clean repository, update `@gravitas/*` package scopes to `@portolan/*`.
3. **Environment Variable Documentation:** Ensure `PORTOLAN_DATA_ROOT` is prominently documented in developer setup guides.

---

## 4. Rebrand Invariant Certification

- [x] **Zero Data Loss Invariant:** Existing user databases are discovered and preserved without requiring manual copying or renaming.
- [x] **Zero Schema Breaking Invariant:** SQLite schemas remain 100% compatible with existing data.
- [x] **Zero IPC Fracture Invariant:** IPC handlers respond to both `portolan:*` and legacy `gravitas:*` messages.
- [x] **Zero Git Disruption Invariant:** Incubation repository history remains unrewritten and intact.
