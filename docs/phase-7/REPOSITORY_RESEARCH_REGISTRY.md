# Repository Research Registry (Phase 7)

## 1. Domain Package (`packages/domain/src/companion/`)
| File | Primary Responsibility | Key Exported Symbols |
| :--- | :--- | :--- |
| `types.ts` | Shared Companion & Evidence types | `LearningEvidenceLevel`, `DemonstratedAbility`, `SkillEvidenceSummary` |
| `assistance.ts` | 8-stage adaptive assistance ladder | `ASSISTANCE_LADDER`, `getAssistanceStageSpec`, `selectNextAssistanceStage` |
| `knowledgeModel.ts` | Unified graph & knowledge state | `KNOWLEDGE_ENTITY_KINDS`, `KNOWLEDGE_RELATION_TYPES`, `buildKnowledgeGraphProjection`, `traverseKnowledgeNeighbors`, `buildEngineeringKnowledgeState` |
| `personalMemory.ts` | Scoped memory filtering & prompt selection | `PERSONAL_MEMORY_CATEGORIES`, `filterActiveMemories`, `selectMemoriesForPrompt` |
| `contextIntelligence.ts` | Intent routing, bounded assembly, collisions | `classifyCompanionIntent`, `assembleBoundedContext`, `discoverKnowledgeCollisions`, `applyCollisionDecision` |
| `toolRegistry.ts` | Tiered tool authorization | `COMPANION_TOOL_REGISTRY`, `getCompanionToolsByTier`, `authorizeToolExecution` |
| `dailyCompass.ts` | Deterministic daily planner | `buildDailyCompass`, `CompassDisposition`, `DailyCompassSummary` |
| `workflows.ts` | Workflows A–E | `buildExamPreparationWorkflow`, `buildTheoryToProjectWorkflow`, `buildOpportunityPreparationWorkflow`, `buildResumeToInterviewWorkflow`, `buildWeeklyReflection` |

## 2. Desktop Runtime (`apps/desktop/src/`)
| File | Primary Responsibility | Key Exported Symbols |
| :--- | :--- | :--- |
| `companion/evidenceStorage.ts` | Learning evidence & overrides | `SqliteEvidenceStorage` |
| `companion/memoryStorage.ts` | Memory, links, collisions, tool audit | `SqliteMemoryAndKnowledgeStorage`, `MEMORY_AND_KNOWLEDGE_SCHEMA_DDL` |
| `companion/contextService.ts` | Cross-workspace orchestration | `CompanionContextService` |
| `search/unifiedSearchService.ts` | Cross-workspace FTS5 + hybrid search | `UnifiedSearchService`, `UnifiedSearchItem` |
| `main/ipc/companionIpc.ts` | `assertSender`-guarded IPC handlers | `registerCompanionIpcHandlers` |
| `renderer/components/companion/UniversalCompanionView.tsx` | 4-tab Companion UI | `UniversalCompanionView` |
| `renderer/components/compass/DailyCompassView.tsx` | Daily Compass UI | `DailyCompassView` |
| `renderer/components/search/UnifiedSearchModal.tsx` | `Ctrl+K` universal search modal | `UnifiedSearchModal` |
