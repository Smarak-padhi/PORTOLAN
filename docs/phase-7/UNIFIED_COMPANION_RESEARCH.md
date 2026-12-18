# Unified Companion Research

## 1. Problem Statement
By Phase 6, Portolan accumulated five rich, profile-scoped workspaces: **Study / Courses / Flashcards / Notes**, **DSA Lab**, **Project Studio**, **Opportunity Radar**, and **Career Navigator / Resume Vault / Interview Lab**. Each workspace persisted its own SQLite tables and fed `DailyCompassView`, but lacked:
1. A single unified query & synthesis surface across all workspaces (`UniversalCompanionView`).
2. A typed cross-workspace entity/relationship graph (`KnowledgeNode`, `KnowledgeEdge`) with contradiction and uncertainty tracking (`EngineeringKnowledgeStateItem`).
3. Explicit, inspectable, deletable **Personal Memory** (`PersonalMemoryRecord`) with sensitivity and retention boundaries.
4. Proactive **Knowledge Collision** discovery connecting concepts across Study, DSA, Projects, Radar, and Career.

## 2. Design Constraints
- **Deterministic Mode 0 Default:** All queries, knowledge state projections, collision discovery, Daily Compass planning, and Workflows A–E must run 100% offline with zero AI keys or Ollama required.
- **Domain Purity:** Core graph, memory filtering, context assembly, collision discovery, tool authorization, and workflows live in `packages/domain/src/companion/` with zero Electron, `node:sqlite`, `node:fs`, or AI SDK imports.
- **Evidence & Privacy Honesty:** `SENSITIVE` memories never enter `LOCAL` or `CLOUD_BYOK` prompts (`selectMemoriesForPrompt`); deleted/disabled/expired memories are purged from retrieval and `UnifiedSearchService`; AI-assisted work never promotes to independent mastery.
