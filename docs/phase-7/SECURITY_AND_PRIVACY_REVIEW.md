# Security & Privacy Review (Phase 7)

## 1. IPC & Renderer Isolation
- All `portolan:companion:*` handlers in `apps/desktop/src/main/ipc/companionIpc.ts` validate callers via `assertSender` (`validateSender(event, mainWin, companionWin)`).
- Renderer remains isolated (`nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity: true`).

## 2. Memory Sensitivity, Deletion & Prompt-Injection Containment
- **Sensitive Memory Isolation (`68e3346`):** `SENSITIVE` memories are excluded from `UnifiedSearchService` and `CompanionContextService.queryUniversalCompanion` for both `LOCAL` and `CLOUD_BYOK` destinations (`companionAndKnowledge.test.ts` test #5).
- **Deleted/Disabled Memory Purge:** Deleted, disabled, expired, and disabled-category memories are excluded from all Companion queries and `Ctrl+K` search (`verify-phase7-e2e.mjs` Step 10).
- **Untrusted Context Boundaries:** Opt-in AI synthesis wraps local context in `<UNTRUSTED_LOCAL_CONTEXT_DATA>...</UNTRUSTED_LOCAL_CONTEXT_DATA>`.
- **Tool Authorization & Audit:** `authorizeToolExecution` gates tool execution deterministically and records every decision in `companion_tool_audit`.

## 3. Profile Isolation & Zero Silent Egress
- Cross-profile isolation verified in both unit tests (`companionAndKnowledge.test.ts` test #4) and live Electron E2E (`verify-phase7-e2e.mjs` Step 12: Profile B `0` claims, `0` memories).
- Mode 0 operates 100% offline with zero network egress.
