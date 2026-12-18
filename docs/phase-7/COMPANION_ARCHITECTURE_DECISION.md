# Companion Architecture Decision

## 1. Context
Portolan needed a unified intelligence layer ("Universal Engineering Companion") that reasons across Study, DSA, Projects, Radar, and Career without violating local-first privacy, Mode 0 deterministic operation, or `@portolan/domain` purity.

## 2. Decision
1. **Pure Domain Intelligence (`packages/domain/src/companion/`):**
   - Implement intent classification (`classifyCompanionIntent`), bounded context assembly (`assembleBoundedContext`), graph projection/traversal (`buildKnowledgeGraphProjection`, `traverseKnowledgeNeighbors`), knowledge state (`buildEngineeringKnowledgeState`), collision discovery (`discoverKnowledgeCollisions`), personal memory policy (`filterActiveMemories`, `selectMemoriesForPrompt`), tiered tool authorization (`authorizeToolExecution`), Daily Compass (`buildDailyCompass`), and Workflows A–E (`workflows.ts`) as pure, deterministic TypeScript functions.
2. **Profile-Scoped SQLite Persistence (`apps/desktop/src/companion/`):**
   - `SqliteMemoryAndKnowledgeStorage` stores `personal_memories`, `personal_memory_category_prefs`, `knowledge_links`, `knowledge_collisions`, and `companion_tool_audit` in the active profile's SQLite WAL database.
3. **Orchestration & Untrusted Context Boundaries (`CompanionContextService`):**
   - Mode 0 (`MODE_0_DETERMINISTIC`) is the default and requires zero AI.
   - Optional Mode 2/3 synthesis (`AI_SYNTHESIZED`) is opt-in, strips `SENSITIVE` memories, and wraps local context in `<UNTRUSTED_LOCAL_CONTEXT_DATA>...</UNTRUSTED_LOCAL_CONTEXT_DATA>` delimiters.

## 3. Consequences
- Deterministic tests run in milliseconds in-memory (`node:sqlite` `:memory:`).
- Zero silent egress; deleted or `SENSITIVE` memories cannot leak into prompts or search.
- UI (`UniversalCompanionView`) remains thin and delegates all state/logic to `assertSender`-guarded IPC (`companionIpc.ts`).
