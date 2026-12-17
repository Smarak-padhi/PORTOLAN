# Antigravity Slash Command Reference

**Audit Date:** 2026-12-17  
**Important Rule:** Slash commands are **user-only chat shortcuts**; the AI agent cannot invoke them itself.

---

## 1. Native Antigravity Slash Commands

| Command | Behavior & Purpose | Arguments | Subagents / Autonomous | Persistence | Status |
|---|---|---|---|---|---|
| `/plan` | Forces structured step-by-step planning before execution (creates/updates plan artifact or checklist). | Optional task description | Optional | Artifact / conversation | `VERIFIED OPERATIONAL` |
| `/goal` | Long-running autonomous mode (e.g., overnight); instructs agent not to stop until the goal is fully achieved. | Goal description | Often spawns subagents | Conversation + artifacts | `VERIFIED OPERATIONAL` |
| `/boost` | Deep-thinking mode for complex coding/research: strategic planning, multiple perspectives, rigorous verification. | Task prompt | Can invoke subagents | Conversation | `VERIFIED OPERATIONAL` |
| `/teamwork` | Coordinates a team of autonomous agents working together on a large project. | Project/task brief | Yes (multi-agent) | Conversation / board | `VERIFIED OPERATIONAL` |
| `/swarm` | Launches native Swarm (`disable-model-invocation: true` in `native_swarm/SKILL.md`): coordinator + parallel workers on a shared message board + narrator + stall monitor. | Task description | Yes (swarm workers) | Swarm board sidecar | `VERIFIED OPERATIONAL` |
| `/browser` | Routes web browsing, search, or interactive web-app tasks to the `browser` subagent. | URL or task | Yes (`browser`, Flash) | Browser tab state | `VERIFIED OPERATIONAL` |
| `/grill-me` | Interactive interview mode to stress-test assumptions and resolve design decisions before building. | Topic / plan | No | Conversation | `VERIFIED OPERATIONAL` |
| `/learn` | Persists a user correction or complex setup into memory/rules/skills for future tasks. | Lesson / pattern | No | Rules / memory files | `VERIFIED OPERATIONAL` |
| `/compact` | Summarizes and compacts conversation context to free up the context window. | Optional focus | No | Current conversation | `VERIFIED OPERATIONAL` |
| `/schedule` | Schedules a one-shot timer or recurring cron job via the `schedule` tool. | Cadence / prompt | No | Daemon cron if `IsDaemon` | `VERIFIED OPERATIONAL` |
| `/automation` | Triggers the `automation` skill: 5-turn interactive wizard to create persistent cron sidecars in `~/.gemini/config/sidecars/<id>/sidecar.json`. | Optional schedule/task | Spawns `agentapi new-conversation` | Persistent sidecar | `VERIFIED OPERATIONAL` |
| `/plugin` | Triggers the `plugin` skill to list, enable/disable, install, or author plugins. | Optional plugin name | No | `~/.gemini/config/plugins/` | `VERIFIED OPERATIONAL` |
| `/btw` | Side-channel quick question in Antigravity TUI/App without derailing the main task context. | Quick question | No | Ephemeral | `DOCUMENTED / HOST-UI` |
| `/help`, `/usage`, `/credits`, `/exit`, `/quit` | Built-in `agy` CLI TUI commands for help, quota summary, personal AI credits, and exiting. | None | No | Session-only | `VERIFIED OPERATIONAL` (via `cli.md`) |

### Native Command Combinations
- **Sequential vs Combined:** In chat, you typically invoke **one primary mode command per turn** (e.g., `/grill-me` -> `/plan` -> `/goal` or `/swarm`).
- **Compatible pairings:**
  - `/grill-me` followed by `/plan` -> `/goal` (or `/swarm`).
  - `/compact` can be run between phases of `/goal` or `/teamwork`.
  - `/btw` can be used mid-stream without interrupting `/goal` or `/swarm`.
- **Incompatible pairings:** Do not combine `/swarm` with `/teamwork` simultaneously (both are top-level multi-agent orchestrators).

---

## 2. Skill-Backed Slash Commands

### A. Ponytail Plugin Commands (`~/.gemini/config/plugins/ponytail/commands/*.toml`)
| Command | Purpose | Arguments | Status |
|---|---|---|---|
| `/ponytail` | Activates lazy senior-dev mode (YAGNI, stdlib first, minimal code). | `[lite \| full \| ultra]` + task | `VERIFIED OPERATIONAL` |
| `/ponytail-review` | Diff review focused exclusively on over-engineering and what to delete. | Optional diff/scope | `INSTALLED BUT UNTESTED` |
| `/ponytail-audit` | Whole-repo audit for bloat, dead abstractions, and stdlib replacements (read-only). | Optional path | `INSTALLED BUT UNTESTED` |
| `/ponytail-debt` | Harvests all `ponytail:` comments into a tracked debt ledger (read-only). | None | `INSTALLED BUT UNTESTED` |
| `/ponytail-gain` | Shows ponytail's benchmark median impact scoreboard. | None | `INSTALLED BUT UNTESTED` |
| `/ponytail-help` | Quick-reference card for all ponytail modes and commands. | None | `INSTALLED BUT UNTESTED` |

### B. CodeRabbit Plugin Command (`~/.gemini/config/plugins/coderabbit/commands/coderabbit/review.toml`)
| Command | Purpose | Arguments | Status |
|---|---|---|---|
| `/coderabbit:review` | Activates `code-review` skill to run CodeRabbit CLI review. | Optional scope (`committed`, `uncommitted`, dir) | `INSTALLED BUT UNTESTED` |

### C. GSD (Get Shit Done) Commands (`~/.gemini/antigravity/gsd-core/commands/gsd/` — 72 commands)
Invoked as `/gsd:<command>` (or via the matching `gsd-<command>` skill). Key lifecycle groups:
- **Setup & Onboarding:** `/gsd:new-project`, `/gsd:new-milestone`, `/gsd:map-codebase`, `/gsd:onboard`, `/gsd:ingest-docs`, `/gsd:import`, `/gsd:settings`, `/gsd:config`, `/gsd:surface`.
- **Ideation & Spec:** `/gsd:explore`, `/gsd:spec-phase`, `/gsd:sketch`, `/gsd:spike`, `/gsd:capture`, `/gsd:discuss-phase`, `/gsd:ui-phase`.
- **Planning & Execution:** `/gsd:plan-phase`, `/gsd:mvp-phase`, `/gsd:execute-phase`, `/gsd:autonomous`, `/gsd:quick`, `/gsd:quick-batch`, `/gsd:fast`, `/gsd:ultraplan-phase`, `/gsd:manager`.
- **Verification & Review:** `/gsd:verify-work`, `/gsd:validate-phase`, `/gsd:code-review`, `/gsd:audit-fix`, `/gsd:audit-milestone`, `/gsd:audit-uat`, `/gsd:secure-phase`, `/gsd:ui-review`, `/gsd:eval-review`, `/gsd:review`, `/gsd:plan-review-convergence`.
- **Progress, Memory & Git:** `/gsd:next`, `/gsd:progress`, `/gsd:pause-work`, `/gsd:resume-work`, `/gsd:thread`, `/gsd:workstreams`, `/gsd:workspace`, `/gsd:ship`, `/gsd:pr-branch`, `/gsd:undo`, `/gsd:extract-learnings`, `/gsd:mempalace-capture`, `/gsd:mempalace-recall`, `/gsd:graphify`, `/gsd:docs-update`, `/gsd:health`, `/gsd:forensics`, `/gsd:stats`, `/gsd:help`.

*(Note: Individual skills like `a-philosophy-of-software-design` are not native slash commands unless mapped; invoke them explicitly via `"Use the a-philosophy-of-software-design skill to ..."`.)*
