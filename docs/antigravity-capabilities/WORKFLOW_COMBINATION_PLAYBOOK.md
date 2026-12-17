# Capability Combination Playbook (18 Workflows)

**Audit Date:** 2026-12-17  
*Rule: Use the smallest combination that verifies the outcome. Avoid mounting unnecessary tools.*

| # | Goal | Execution Sequence & Exact Syntax | Compatible Skills / Agents | Stopping Condition & Verification |
|---|---|---|---|---|
| 1 | **Deep GitHub Repo Research** | `search_web` / `gh` CLI + `research` subagent (or `graphify` on local clone) | `graphify`, `gsd-map-codebase` | Structured summary with verified file paths and line citations. |
| 2 | **Academic Research & Literature** | `search_web` (scoped domains) + `research` subagent synthesis | `gsd-domain-researcher`, `gsd-research-synthesizer` | Annotated bibliography with URLs; no uncited claims. |
| 3 | **Product Discovery & Competitive Intel** | `/grill-me` -> `browser` subagent + `search_web` | `gsd-explore`, `gsd-spec-phase` | Feature/gap matrix saved to markdown artifact. |
| 4 | **Challenging Product Assumptions** | `/grill-me` -> `/gsd:spec-phase` | `gsd-assumptions-analyzer` | Ambiguity score resolved; explicit non-goals documented. |
| 5 | **Architecture Planning** | `/plan` + `a-philosophy-of-software-design` + `context7-mcp` | `gsd-planner`, `gsd-plan-checker` | Approved `PLAN.md` or design doc with module boundaries. |
| 6 | **Building a Project from Scratch** | `/gsd:new-project` -> `/gsd:plan-phase` -> `/gsd:execute-phase` (or `/ponytail lite`) | `ponytail`, `context7-mcp` | Build + tests pass; `ROADMAP.md` initialized. |
| 7 | **Refactoring a Large Codebase** | `graphify` -> `refactoring` + `a-philosophy-of-software-design` -> `/ponytail-review` | `gsd-codebase-mapper`, `code-reviewer` | Zero behavior regressions; full test suite passes. |
| 8 | **Autonomous Multi-Milestone** | `/goal` (or `/gsd:autonomous`) with `/compact` between phases | `gsd-executor`, `gsd-verifier` | All milestone UAT & automated tests pass. |
| 9 | **Premium UI/UX Design** | `stitch` (`create_project`, `generate_screen_from_text`, `create_design_system_from_design_md`) -> `unslop` | `gsd-ui-phase`, `image-generator` | `DESIGN.md` + implemented components matching spec. |
| 10 | **Browser Visual Verification** | Start local server -> `browser` subagent (or `playwright` MCP `browser_snapshot` + `browser_take_screenshot`) | `gsd-ui-review`, `gsd-dom-verifier` | Zero console/network errors; screenshot visually verified. |
| 11 | **Security & Privacy Auditing** | `/gsd:secure-phase` + `code-reviewer` subagent + `run_command` static checks | `gsd-security-auditor`, `swift-security` / `android-intent-security` | All trust boundaries verified; zero secret/egress leaks. |
| 12 | **Performance Optimization** | Baseline benchmark (`run_command`) -> `/boost` -> targeted fix -> re-measure | `ponytail` (cut bloat), `android-profiler` / `swiftui-performance` | Before/after numbers compared on identical workload. |
| 13 | **Debugging Complex Failures** | `/gsd:debug` (or `/boost`) -> minimal repro test -> fix -> regression test | `gsd-debugger`, `research` | Root cause proven; failing test now passes. |
| 14 | **Reverse Engineering (Permitted)** | `research` subagent + `run_command` (AST/binary/protocol inspection on permitted targets) | `graphify` | Documented interfaces/behavior; no access-control bypass. |
| 15 | **Test-Driven Development** | Write failing test -> verify failure -> implement minimal code (`ponytail`) -> verify pass | `/gsd:add-tests`, `swift-testing` / `testing-setup` | Red -> Green -> Refactor verified via test runner. |
| 16 | **Long-Running Development** | `/gsd:thread` + `/gsd:pause-work` / `/gsd:resume-work` + `/compact` | `MEMORY.md`, `gsd-mempalace-capture` | Clean git commits and updated `MEMORY.md` per session. |
| 17 | **Persistent Memory Management** | `/learn` for rules + `MEMORY.md` for state + `/gsd:extract-learnings` | `agy-customizations`, `gsd-mempalace-recall` | Concise rules; no duplicate/stale instructions. |
| 18 | **Final Production Verification** | `code-reviewer` (`coderabbit`) + `/ponytail-review` + `/gsd:audit-milestone` + full test suite + `playwright` smoke check | `gsd-verifier`, `gsd-nyquist-auditor` | `typecheck`, `build`, `test`, and E2E checks all green. |
