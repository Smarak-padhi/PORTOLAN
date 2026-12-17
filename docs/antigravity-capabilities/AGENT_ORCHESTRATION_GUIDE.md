# Agent & Multi-Agent Orchestration Guide

**Audit Date:** 2026-12-17

---

## 1. Native Antigravity Subagents (`invoke_subagent`)

All 6 native subagents are `VERIFIED OPERATIONAL` and communicate asynchronously via `send_message`:

| TypeName | Default Model | Workspace Modes | Purpose & Guardrails |
|---|---|---|---|
| `self` | `inherit` | `inherit`, `branch`, `share` | Inherits parent's full toolset, prompt, and model in a fresh conversation. |
| `research` | `inherit` | `inherit` (read-only) | Read-only codebase exploration, file reading, and web search; no write/shell/network side effects. |
| `browser` | `flash` | Sandbox (`browser_sandbox`) | Built-in webview browser for live web apps; staged uploads/references via `<ArtifactDir>/browser_sandbox/`. Verified via `BROWSER_HOST_FACTS`. |
| `image-generator` | `inherit` | Artifact output | Generates/edits images (Nano Banana) and returns saved file paths. |
| `autofix` | `inherit` | `inherit` | Collects unresolved CodeRabbit PR threads and returns a fix plan with proposed diffs (never edits/pushes). |
| `code-reviewer` | `inherit` | `inherit` | Runs CodeRabbit CLI review in its own context and returns findings by severity. |

**Model Selection Tiers (`invoke_subagent` & `run_workflow`):** `inherit` (current model, e.g. Gemini 4 Hydrogen Medium), `flash_lite`, `flash`, `pro`.

---

## 2. Multi-Agent Orchestration Frameworks

### A. Native Swarm (`/swarm`) — Shared Message Board
- **Skill:** `native_swarm` (`disable-model-invocation: true` — user must invoke `/swarm`).
- **Architecture:** Coordinator + named workers (`swarm{action:"add", name:"...", workspace:"share"|"branch"|"inherit"}`), plus automatic `narrator` (`swarm_narrator`) and stall `monitor` (`swarm_monitor`), communicating on a shared board (`post_message`, `read_board`, `swarm_wait`, `swarm_board` sidecar).
- **Best For:** Independent parallel edits across non-overlapping files/modules (`workspace: "share"` or `"branch"`) with dedicated verifier workers.

### B. Dynamic Python Workflows (`run_workflow`)
- **Tool:** `run_workflow(Script | ScriptPath, Description, Args, Cwd, WaitMsBeforeAsync)`.
- **Primitives:** `agent(...)`, `parallel(items, fn)`, `pipeline(items, fn)`, `phase(name)`, `log(...)`, `trajectory(...)`.
- **Best For:** Code-driven fan-out/fan-in pipelines (e.g., auditing 20 files in parallel, then aggregating into one report). Requires Python 3.8+ on `PATH`.

### C. `/teamwork` vs `/boost` vs `/goal`
| Command | Primary Mechanism | Best Use Case |
|---|---|---|
| `/teamwork` | Multi-agent team coordination | Large projects needing parallel specialized roles working together. |
| `/boost` | Deep single-lead reasoning + strategic planning + verification | Complex architecture, hard debugging, or high-rigor research. |
| `/goal` | Persistent autonomous execution loop | Long-running (e.g., overnight) milestone completion until all criteria pass. |

---

## 3. GSD Agent Harness (35 Specialized Agents)
Located in `~/.gemini/config/agents/gsd-*.md` (`INSTALLED BUT UNTESTED` in this session; invoked by `/gsd:*` workflows):
- **Research & Discovery:** `gsd-advisor-researcher`, `gsd-ai-researcher`, `gsd-assumptions-analyzer`, `gsd-codebase-mapper`, `gsd-domain-researcher`, `gsd-framework-selector`, `gsd-pattern-mapper`, `gsd-phase-researcher`, `gsd-project-researcher`, `gsd-research-synthesizer`, `gsd-ui-researcher`.
- **Planning & Architecture:** `gsd-planner`, `gsd-plan-checker`, `gsd-roadmapper`, `gsd-eval-planner`, `gsd-ui-checker`.
- **Execution & Fixing:** `gsd-executor`, `gsd-code-fixer`, `gsd-debugger`, `gsd-debug-session-manager`.
- **Verification & Auditing:** `gsd-verifier`, `gsd-code-reviewer`, `gsd-security-auditor`, `gsd-nyquist-auditor`, `gsd-ui-auditor`, `gsd-eval-auditor`, `gsd-dom-verifier`, `gsd-integration-checker`.
- **Docs & Memory:** `gsd-doc-classifier`, `gsd-doc-synthesizer`, `gsd-doc-verifier`, `gsd-doc-writer`, `gsd-intel-updater`, `gsd-mempalace-curator`, `gsd-user-profiler`.

### Iterative / "Ralph" Loops & Guardrails
- **GSD Autonomous / Verify-Fix Loops:** `/gsd:autonomous`, `/gsd:audit-fix`, `/gsd:plan-review-convergence`, and `/gsd:execute-phase` implement bounded iterative loops with `gsd-context-monitor.js` and `gsd-phase-boundary.sh` hooks.
- **Safety Hooks (`~/.gemini/antigravity/settings.json`):** `gsd-agent-isolation-guard.js`, `gsd-worktree-path-guard.js`, `gsd-workflow-guard.js`, `gsd-prompt-guard.js`, `gsd-secret-read-guard.js`, `gsd-validate-commit.sh`.
