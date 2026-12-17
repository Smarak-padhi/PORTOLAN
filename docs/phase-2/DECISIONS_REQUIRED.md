# Decisions Required Before Phase 2 Execution

Please review and confirm the following 5 decisions:

1. **Gate `DesktopSupervisor` / `kernel-host` Behind Opt-In Flag (`PORTOLAN_ENABLE_KERNEL=1`):**
   - *Context:* `main/index.ts` currently forks `kernel-host/index.mjs` on every academic launch, contributing to the `567.76 MB` idle working set.
   - *Recommendation:* Disable `kernel-host` by default for academic Portolan launches (preserving all `archive/gravitas-kernel-and-continuity` code & tests) to reclaim RAM immediately.

2. **Working Tree Hygiene (`audit/` & `eng.traineddata`):**
   - *Context:* `audit/*.zip` (~4 archives + extracted folders) and `eng.traineddata` (5.2 MB) sit untracked in the repo root.
   - *Recommendation:* Add `eng.traineddata` and `audit/*.zip` to `.gitignore`, and keep `docs/research/` + `docs/phase-2/` as the canonical tracked documentation.

3. **Mode 3 BYOK Cloud Provider Initial Set:**
   - *Context:* Consumer ChatGPT/Claude subscriptions cannot be used as APIs; GitHub Models is retired.
   - *Recommendation:* Support **Google Gemini API**, **Groq**, **OpenAI Platform**, **Anthropic Console**, and **OpenRouter** via user-supplied API keys encrypted with Electron `safeStorage`, with an explicit privacy warning on free tiers.

4. **Re-Enabling Excluded Kernel Tests (`vitest.config.ts:23`):**
   - *Context:* `packages/core/src/kernel/__tests__/**` is currently excluded from `npm test`.
   - *Recommendation:* Add a dedicated `npm run test:kernel` script so kernel tests remain runnable on demand without slowing the main academic test suite.

5. **Controlled Electron-vs-Tauri 2 Benchmark Timing:**
   - *Context:* Host already has WebView2 `159.0.4402.55` and Rust `1.100.1`.
   - *Recommendation:* Execute the equivalent-workload Tauri 2 benchmark (specified in `PERFORMANCE_BUDGET.md`) **after Slice 3** (once `kernel-host` is gated and `@portolan/domain` is wired), so we compare against an optimized Electron baseline.
