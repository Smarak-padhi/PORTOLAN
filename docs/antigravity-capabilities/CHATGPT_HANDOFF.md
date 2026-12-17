# Antigravity Capability Handoff for ChatGPT

**Audit Date:** 2026-12-17  
**Purpose:** Read this file before designing prompts, workflows, or tool plans for the user's Antigravity environment.

---

## 1. Environment Snapshot
- **OS & Shell:** Windows, PowerShell 5.1 (no bash `&&`/`||` chaining; use `;`).
- **Active Project:** `C:/Users/smara/Desktop/PROJECTS/PORTOLAN` (Electron 44 + React 19 + TypeScript + `node:sqlite` + Vitest 5).
- **CLI Tools on `PATH`:** `agy`, `node`, `python`, `git`, `gh`, `uvx`, `coderabbit`, `npx`, `playwright`.
- **Permission Mode:** `AGENT_PERMISSION_PRESET_TURBO`, terminal sandbox `false`.

---

## 2. Available Slash Commands (User-Only Shortcuts)
*Note: The user types these; the AI agent cannot run slash commands directly.*

- **Native Antigravity:** `/plan`, `/goal`, `/boost`, `/teamwork`, `/swarm`, `/browser`, `/grill-me`, `/learn`, `/compact`, `/schedule`, `/automation`, `/plugin`, `/btw`.
- **Ponytail (`v4.9.0`):** `/ponytail [lite|full|ultra]`, `/ponytail-review`, `/ponytail-audit`, `/ponytail-debt`, `/ponytail-gain`, `/ponytail-help`.
- **CodeRabbit (`v1.2.0`):** `/coderabbit:review [scope]`.
- **GSD (`v1.13.0`, 72 commands):** `/gsd:new-project`, `/gsd:map-codebase`, `/gsd:explore`, `/gsd:spec-phase`, `/gsd:discuss-phase`, `/gsd:ui-phase`, `/gsd:plan-phase`, `/gsd:execute-phase`, `/gsd:autonomous`, `/gsd:quick`, `/gsd:fast`, `/gsd:verify-work`, `/gsd:code-review`, `/gsd:secure-phase`, `/gsd:audit-fix`, `/gsd:debug`, `/gsd:pause-work`, `/gsd:resume-work`, `/gsd:thread`, `/gsd:ship`, `/gsd:next`, `/gsd:progress`, `/gsd:help` (full 72-command list in `SLASH_COMMAND_REFERENCE.md`).

---

## 3. Skills Inventory (151 UI-Surfaced / 155 `SKILL.md` Files)
Invoke by natural-language match or `"Use the <skill-name> skill to ..."`:
- **Built-in (20 files):** `agy-customizations`, `antigravity-guide`, `automation`, `conversations`, `document_deliverables`, `generative_ui`, `mcp-app-development`, `migrate-agent-settings`, `migrate-workflows`, `swarm` (x3 internal variants, user-only `/swarm`), `permissioned-github`, `plugin`, `run-workflow`, `swarm_monitor`, `swarm_narrator`, `swarm_pane`, `theme`, `ui-plugin-navigation`.
- **Plugins (10):** `autofix`, `code-review` (CodeRabbit); `context7-mcp` (Context7); `gdrive` (Google Drive, signed in); `ponytail`, `ponytail-audit`, `ponytail-debt`, `ponytail-gain`, `ponytail-help`, `ponytail-review` (Ponytail).
- **Global Engineering & Design (11):** `a-philosophy-of-software-design`, `android-cli`, `diwali-video-editor`, `graphify`, `refactoring`, `unslop`, plus 22 Android skills and 25 Apple/iOS/Swift skills.
- **Global GSD (72):** `gsd-*` mirroring the 72 `/gsd:*` commands.
*(Full per-skill table in `SKILL_INVENTORY.md`.)*

---

## 4. MCP Servers & Tools
- **Active & Operational (3 servers, 47 tools):**
  - `context7_context7` (`resolve-library-id`, `query-docs`) — Live library/API docs.
  - `playwright` (26 tools) — Browser automation, screenshots, DOM/a11y snapshots, console/network.
  - `stitch` (19 tools) — UI generation, variants, `DESIGN.md` design systems.
- **Configured but Unmounted in Current Session (3 servers):**
  - `reticle` (18 tools, React/DOM runtime state), `gsd`, `kinocut`. Do not assume these are active unless the user launches a session where they are mounted.

---

## 5. Agent Orchestration & Model Tiers
- **Native Subagents (`invoke_subagent`):** `self`, `research` (read-only), `browser` (defaults to `flash`), `image-generator`, `autofix`, `code-reviewer`.
- **Multi-Agent:** `/swarm` (parallel workers on shared board with `share`/`branch` workspaces) and `run_workflow` (Python `parallel`/`pipeline` script).
- **GSD Agents:** 35 `gsd-*.md` specialized agents.
- **Compatibility Restrictions:**
  - Do not combine `/swarm` and `/teamwork` in the same prompt.
  - Do not ask the AI to "run `/plan`"—tell the user to type `/plan`, or describe the behavior directly.
  - Respect `AGENTS.md` in Portolan (Zero Silent Egress, Renderer Isolation, `isPathContained`, `sanitizeFts5Query`, no fabricated citations).

---

## 6. Persistent Memory & Context Rules
- Precedence: Workspace (`AGENTS.md`, `GEMINI.md`, `.agents/`) > Global (`~/.gemini/config/`) > Built-in.
- Use `MEMORY.md` for verified state, `AGENTS.md` for invariants, `/learn` for persistent rules, `/compact` to free context, and `research` subagents to keep main context clean.

---

## 7. Optimized Prompt Templates for Antigravity

1. **Architecture & Planning:**
   > `/plan`
   > `Use the a-philosophy-of-software-design skill and context7-mcp to design the extraction of @portolan/core-domain from apps/desktop/src/main/index.ts. Output a phased PLAN.md without editing code yet.`
2. **Minimal, Bloat-Free Feature Implementation:**
   > `/ponytail full`
   > `Fix the Windows drive-letter case bug in isAuthorizedWindowFrame (apps/desktop/src/main/index.ts:818) and add a focused Vitest regression test.`
3. **Parallel Multi-File Audit:**
   > `/swarm`
   > `Audit apps/desktop/src/main/ and packages/core/ for Zero Silent Egress and path-traversal invariants. Assign one read-only worker per directory and one verifier.`
4. **UI Redesign + Visual Verification:**
   > `Use the unslop skill (and stitch MCP if generating new layouts) to fix the horizontal overflow in LearningSessionWorkspace, then verify with playwright MCP screenshot and console check.`
5. **Pre-Ship Verification:**
   > `Run code-reviewer subagent and /ponytail-review on the current diff, then run npm run typecheck, npm run build, and isolated Vitest checks.`
