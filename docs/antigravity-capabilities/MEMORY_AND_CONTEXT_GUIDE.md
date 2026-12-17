# Persistent Memory & Project Intelligence Guide

**Audit Date:** 2026-12-17

---

## 1. Discovery & Loading Precedence (`agy-customizations`)

From highest priority to lowest:
1. **Workspace Project (Hierarchical):** Walks from CWD up to `.git` root, loading `GEMINI.md`, `AGENTS.md`, `.agents/rules/*.md`, `.agents/rules.json`, `.agents/skills/*/SKILL.md`, `.agents/skills.json`.
2. **Declared Workspace Configs:** `skills.json` / `plugins.json` in workspace.
3. **Global Config:** `~/.gemini/config/` (global skills, agents, plugins, `config.json`).
4. **Built-in Customizations:** `~/.gemini/antigravity/builtin/` (mounted by name).
5. **Global Declared Configs:** `~/.gemini/settings.json`, `~/.gemini/antigravity/settings.json`.

**Deduplication & Progressive Disclosure:**
- Rules are deduplicated by resolved file path. Only `always_on` rules load unconditionally; `model_decision` rules load on demand.
- Skills inject only `name` + `description` at startup; full `SKILL.md` is read only when activated.

---

## 2. Project Memory & Continuity Mechanisms

| Mechanism | Scope | Best For |
|---|---|---|
| `AGENTS.md` / `GEMINI.md` | Repo / Directory | Hard invariants, security rules, architecture boundaries, build/test commands. |
| `MEMORY.md` | Project | Verified decisions, baseline metrics, known bugs, and cross-session state. |
| `WORKFLOW.md` | Project | Repeatable dev/test/release procedures and checklists. |
| `ROADMAP.md` / `.planning/` | Project | Milestone tracking, phase plans (`PLAN.md`), and GSD state. |
| `/learn` | Global / Project | Persisting user corrections or setup fixes into rules/skills. |
| `/compact` | Conversation | Compressing long history mid-session; pair with `gsd-context-monitor.js` hook. |
| `/gsd:pause-work` & `/gsd:resume-work` | Phase | Explicit handoff state across sessions. |
| `/gsd:thread` | Cross-session | Persistent context threads for parallel workstreams. |
| `/gsd:mempalace-capture` & `/gsd:mempalace-recall` | Cross-session | Filing phase artifacts and decision facts into MemPalace temporal KG. |
| `graphify` / `/gsd:graphify` | Codebase | Persistent knowledge graph (`graphify-out/` or `.planning/graphs/`) for architecture queries. |
| `conversations` skill | Local Antigravity | HTTP+JSON API to list, rename, archive, tag, or resume conversations. |

---

## 3. Recommended Strategy for Long Sessions
1. Keep `AGENTS.md` concise (<150 lines of invariants) so it doesn't bloat every turn.
2. Store volatile baseline numbers and resolved decisions in `MEMORY.md` or `.planning/` rather than repeating them in prompts.
3. Run `/compact` between major milestones, or use `/gsd:pause-work` before closing a session and `/gsd:resume-work` in the next.
4. Offload multi-file exploration to `research` subagents so raw file contents never pollute the main context window.
