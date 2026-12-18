# Knowledge Collision Engine

## 1. Purpose
`discoverKnowledgeCollisions` (`packages/domain/src/companion/contextIntelligence.ts`) surfaces non-obvious cross-workspace connections (e.g. a Study course overlapping a Project ADR, a DSA topic matching a Radar fellowship's required skills, or a Career claim supported by a Project milestone).

## 2. Collision Lifecycle & Decisions
- Each `KnowledgeCollision` records `pairKind`, `leftRef`, `rightRef`, `relationship`, `rationale`, `provenance`, `sharedTokens`, and `status` (`SUGGESTED` | `ACCEPTED` | `DISMISSED`).
- `applyCollisionDecision(collision, decision)` transitions `SUGGESTED` -> `ACCEPTED` or `DISMISSED`.
- In `apps/desktop/src/companion/memoryStorage.ts`, `knowledge_collisions` persists user decisions across restarts; `ACCEPTED` collisions can materialize explicit `knowledge_links` in the knowledge graph.

## 3. UI Integration
`UniversalCompanionView.tsx` (`Knowledge & Collisions` tab) displays discovered collisions with `Accept Link` and `Dismiss` actions backed by `portolan:companion:respond-collision`.
