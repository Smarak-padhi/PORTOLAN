# Antigravity Master Capability Registry

**Audit Date:** 2026-12-17  
**Environment:** Windows (PowerShell 5.1) | Host: Google Antigravity (`agy` CLI + Antigravity App/IDE)  
**Primary Reference Project:** `C:/Users/smara/Desktop/PROJECTS/PORTOLAN`  
**GSD Core Version:** `1.13.0` (`~/.gemini/antigravity/gsd-core`)

---

## Executive Summary of Discovered Capabilities

| Capability Layer | Discovered Count | Operational Status | Notes |
|---|---:|---|---|
| **Skills (`SKILL.md` files)** | **155** (153 unique names; **151** UI-surfaced) | `VERIFIED OPERATIONAL` (loader) / `INSTALLED BUT UNTESTED` (individual) | 20 built-in, 125 global (`~/.gemini/config/skills`), 10 plugin skills; plus 7 Codex `.system` skills |
| **Native Antigravity Slash Commands** | **13+** (`/plan`, `/goal`, `/boost`, `/teamwork`, `/browser`, `/grill-me`, `/learn`, `/compact`, `/schedule`, `/btw`, `/swarm`, `/plugin`, `/automation`) | `VERIFIED OPERATIONAL` | User-only chat shortcuts; `/btw`, `/plan`, `/goal`, etc. are host UI/TUI commands |
| **Plugin & Skill Slash Commands** | **79+** (72 `/gsd:*`, 6 `/ponytail*`, 1 `/coderabbit:review`) | `INSTALLED BUT UNTESTED` | Backed by `gsd-core` v1.13.0, `ponytail` v4.9.0, and `coderabbit` v1.2.0 |
| **MCP Servers (Active in Session)** | **3** (`context7_context7`, `playwright`, `stitch`) | `VERIFIED OPERATIONAL` | 47 tools exposed (`context7`: 2, `playwright`: 26, `stitch`: 19) |
| **MCP Servers (Configured, Unmounted)** | **3** (`reticle`, `gsd`, `kinocut`) | `CONFIGURED BUT UNAVAILABLE` | `reticle` (18 tools in `~/.gemini/settings.json`), `gsd` & `kinocut` in `~/.gemini/antigravity/mcp_config.json` |
| **Installed Plugins** | **5** (`swarm`, `context7`, `gdrive`, `ponytail`, `coderabbit`) | 4 `VERIFIED OPERATIONAL`, 1 `INSTALLED BUT UNTESTED` | `gdrive` authenticated as `smarak113509@gmail.com` |
| **Native Subagents** | **6** (`self`, `research`, `browser`, `image-generator`, `autofix`, `code-reviewer`) | `VERIFIED OPERATIONAL` | Invoked via `invoke_subagent` or `run_workflow` |
| **GSD Agent Definitions** | **35** (`gsd-*.md` in `~/.gemini/config/agents`) | `INSTALLED BUT UNTESTED` | Role-specialized agents used by GSD workflows |
| **Lifecycle Hooks** | **23** scripts (`~/.gemini/antigravity/hooks/`) | `VERIFIED OPERATIONAL` | Registered in `~/.gemini/antigravity/settings.json` (`SessionStart`, `BeforeTool`, `AfterTool`) |
| **Native CLI Tools on `PATH`** | **9** (`agy`, `node`, `python`, `git`, `gh`, `uvx`, `coderabbit`, `npx`, `playwright`) | `VERIFIED OPERATIONAL` | Verified via `Get-Command` |

---

## Companion Documents in `docs/antigravity-capabilities/`

1. [`SKILL_INVENTORY.md`](./SKILL_INVENTORY.md) — Complete table of all 155 `SKILL.md` files (151 UI-surfaced) with exact invocation, scope, and purpose.
2. [`SLASH_COMMAND_REFERENCE.md`](./SLASH_COMMAND_REFERENCE.md) — Native Antigravity, GSD, Ponytail, and CodeRabbit slash commands, lifecycles, and compatibility.
3. [`MCP_TOOL_REGISTRY.md`](./MCP_TOOL_REGISTRY.md) — All 6 configured MCP servers (65 tool schemas) distinguishing active vs unmounted servers.
4. [`AGENT_ORCHESTRATION_GUIDE.md`](./AGENT_ORCHESTRATION_GUIDE.md) — Native subagents, `/swarm`, `run_workflow`, 35 GSD agents, and Ralph/iterative loops.
5. [`MEMORY_AND_CONTEXT_GUIDE.md`](./MEMORY_AND_CONTEXT_GUIDE.md) — Precedence and usage of `AGENTS.md`, `MEMORY.md`, `WORKFLOW.md`, rules, hooks, and compaction.
6. [`WORKFLOW_COMBINATION_PLAYBOOK.md`](./WORKFLOW_COMBINATION_PLAYBOOK.md) — 18 curated command + skill + agent + MCP workflows with stopping conditions.
7. [`PORTOLAN_CAPABILITY_STRATEGY.md`](./PORTOLAN_CAPABILITY_STRATEGY.md) — Advisory capability mapping for Portolan Phases 0–4 and core modules.
8. [`capabilities.json`](./capabilities.json) — Machine-readable capability registry.
9. [`CHATGPT_HANDOFF.md`](./CHATGPT_HANDOFF.md) — Self-contained prompt-engineering reference for ChatGPT.

---

## Unavailable, Misconfigured, or Restricted Capabilities

- **`reticle` MCP server (18 tools):** Configured in `~/.gemini/settings.json` (`npx @reticlehq/server mcp`) with schemas in `~/.gemini/antigravity/mcp/reticle/`, but **not mounted** in the current Antigravity session's `<mcp_servers>` list. (`CONFIGURED BUT UNAVAILABLE` in this session; usable when launched in `agy` CLI or when server is active.)
- **`gsd` and `kinocut` MCP servers:** Configured in `~/.gemini/antigravity/mcp_config.json`, but **not mounted** in the active session (`CONFIGURED BUT UNAVAILABLE`).
- **Workspace `.agents/` / `.agent/` directory:** Not present in `C:/Users/smara/Desktop/PROJECTS/PORTOLAN` (only root `AGENTS.md`, `MEMORY.md`, `WORKFLOW.md`, `ROADMAP.md`).
- **Scheduled Sidecars (`~/.gemini/config/sidecars`):** Empty (0 active cron sidecars).
- **Terminal Sandbox (`enableTerminalSandbox`):** `false` in `~/.gemini/config/config.json`; `permissionPreset` is `AGENT_PERMISSION_PRESET_TURBO`.
