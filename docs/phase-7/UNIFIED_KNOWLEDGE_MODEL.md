# Unified Knowledge Model

## 1. Entity & Relationship Taxonomy (`packages/domain/src/companion/knowledgeModel.ts`)
- **Entity Kinds (`KNOWLEDGE_ENTITY_KINDS`):** `SKILL`, `COURSE`, `CONCEPT`, `DSA_PROBLEM`, `PROJECT`, `ADR`, `OPPORTUNITY`, `CAREER_ROLE`, `RESUME_CLAIM`, `MEMORY`, `DOCUMENT`, `MILESTONE`.
- **Relation Types (`KNOWLEDGE_RELATION_TYPES`):** `REQUIRES`, `PRACTICES`, `DEMONSTRATES`, `APPLIES_IN`, `SUPPORTS`, `CONFLICTS_WITH`, `ALIGNS_WITH`, `DERIVED_FROM`, `RELATES_TO`.
- **Edge Provenance (`KnowledgeEdgeProvenance`):** `USER_CONFIRMED` | `EVIDENCE_LINKED` | `INFERRED`.

## 2. Graph Projection & Bounded Traversal
- `buildKnowledgeGraphProjection(params)` projects cross-workspace entities (`KnowledgeNode`) and typed edges (`KnowledgeEdge`) into a bounded graph.
- `traverseKnowledgeNeighbors(params)` performs bounded BFS traversal from `focusNodeId` respecting `maxDepth` and `maxNodes` (e.g., `maxDepth: 2`, `maxNodes: 50` in `UniversalCompanionView`), returning `KnowledgeTraversalResult` (`nodes`, `edges`, `neighbors`, `truncated`).

## 3. SQLite Persistence (`apps/desktop/src/companion/memoryStorage.ts`)
- Table `knowledge_links`: `id`, `source_id`, `source_kind`, `target_id`, `target_kind`, `relation`, `provenance`, `confidence`, `rationale`, `created_at`, indexed on `source_id` and `target_id`.
