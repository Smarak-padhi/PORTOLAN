# Phase D — Evaluation of `morluto/rea` (Reverse Engineer Anything)

> **Repository:** `https://github.com/morluto/rea` (`rea-agents` v7.1.0) | **License:** MIT | **Language:** TypeScript | **Active:** Yes (pushed `2026-12-17`)

---

## 1. Architecture, Capabilities & Requirements
- **What REA is:** A CLI + local MCP server (`npx -y rea-agents@7.1.0 mcp`) that connects AI agents to static and runtime reverse-engineering tools across native binaries, Electron/JS, .NET, Android, SQLite, browser/WebAssembly, and Windows/macOS/Linux processes.
- **Key Source Modules Inspected (`gh api`):**
  - `src/electron/`: Electron Fuse static inspection (`ElectronFuseReader.ts`, `ElectronFuseProvider.ts`).
  - `src/windows/`: Native Windows helper (`native/windows/build/rea-windows-x64.node`, `WindowsNativeLoader.ts`, `WindowsOwnedProcess.ts`, `WindowsPrivateDacl.ts`, `WindowsPrivateRuntime.ts`).
  - `src/javascript/`, `src/v8/`, `src/sqlite/`, `src/inspector/`, `src/browser/`, `src/desktop/`.
- **Host Compatibility & Installation Requirements:**
  - **Node.js Engine Constraint:** `^22.23.4 || ^24.22.1 || >=26.12.1`. **Local mismatch:** Our host runs Node `v24.13.0` (below `24.22.1`). Prior isolated trial in `audit/PORTOLAN_FEASIBILITY_001_REA_TRIAL.md` on `rea-agents@6.10.1` hit `EBADENGINE`, pulled 43 dependencies (including `@lydell/node-pty`, `playwright-core`), and exited with code `1` (`ECOMPROMISED`).
  - **Windows x64 Support:** Supports `native/windows/build/rea-windows-x64.node`, experimental read-only Ghidra, and IDA; **no** Hopper, **no** native Kuna, **no** live terminal capture (WSL2 required for ELF/Kuna).
  - **Security Boundary (`SECURITY.md`):** Runs with full host OS account permissions (not a sandbox). Static JS/.NET inspection does not execute target code, whereas runtime/Frida/browser/debugger tools do. Plain HTTP MCP mode has no TLS/auth; stdio MCP is recommended.
  - **External Data Transfers:** Runs locally; no telemetry egress claimed, though `npx` downloads packages from npm and optional engines (Ghidra/IDA/Frida) are external executables.

---

## 2. Applicability to Portolan

| Question | Assessment |
|---|---|
| Supports current OS (Windows 11 x64)? | **Partial** — Windows x64 helper supported, but Node `v24.13.0` is below `>=24.22.1` engine floor. |
| Supports Antigravity via MCP? | **Yes** — standard stdio MCP (`npx -y rea-agents@7.1.0 mcp`). |
| Can analyze Portolan's Electron build? | **Partially** — useful only for inspecting packaged `.asar` / Electron Fuses on release builds. Since we have Portolan's full TypeScript source, direct source inspection + CDP (`--remote-debugging-port`) is vastly superior and faster. |
| Useful for performance / workflow investigation? | **Limited on Windows** — no live terminal capture on Windows; CDP + Vitest + Node profiling are better for Portolan's Electron/React stack. |
| Should REA be bundled inside Portolan? | **No (REJECT for bundling).** 43+ native/reverse-engineering deps violate Portolan's lightweight student-laptop constraint. Keep strictly as an optional external developer/researcher MCP tool (after upgrading Node to `>=24.22.1`). |

---

## 3. Investigation Record (Portolan Source + CDP vs. Packaged Inspection)
- **Target:** Portolan Electron Desktop (`apps/desktop/dist/main/index.js`)
- **Research Question:** How does Portolan's Electron main/preload boundary behave at runtime, and why do some IPC calls fail on fresh launch?
- **Tools Used:** Direct source inspection (`read_file` on `main/index.ts`, `preload/index.ts`), Chromium DevTools Protocol (`--remote-debugging-port=9229`), `gh api` inspection of `morluto/rea`.
- **Observed Behavior & Evidence:** On initial launch with lowercase `c:/` path, `isAuthorizedWindowFrame` (`apps/desktop/src/main/index.ts:818`) rejected IPC calls with `Unauthorized GRAVITAS IPC caller (Portolan)` because `event.senderFrame.url !== pathToFileURL(expectedHtmlPath).href` is case-sensitive on Windows drive letters. Launching with `C:/` resolved IPC (`coursesCount: 1`, `createFlashcard` + `reviewFlashcard` succeeded).
- **Proposed Improvement:** Normalize `file://` URLs / Windows drive letters case-insensitively in `isAuthorizedWindowFrame`, and verify via `scripts/test-packaged-smoke.mjs` with mixed-case paths.
