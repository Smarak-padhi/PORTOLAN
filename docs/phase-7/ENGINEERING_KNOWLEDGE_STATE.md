# Engineering Knowledge State

## 1. Purpose
`buildEngineeringKnowledgeState` (`packages/domain/src/companion/knowledgeModel.ts`) synthesizes a per-skill assessment (`EngineeringKnowledgeStateItem`) across all workspaces without conflating AI-assisted work with independent mastery.

## 2. State Dimensions
- **Effective Level (`effectiveLevel`):** Derived from `LearningEvidenceLevel` (`UNVERIFIED` through `INDEPENDENT_MASTERY`) and `EvidenceOverrideRecord` (reversible user overrides).
- **Prerequisite Readiness (`PrerequisiteReadiness`):** `'READY' | 'PARTIAL' | 'BLOCKED' | 'UNKNOWN'`.
- **Uncertainty (`KnowledgeUncertainty`):** `'LOW' | 'MEDIUM' | 'HIGH'` — rises when evidence is stale, sparse, or exclusively `AI_ASSISTED`.
- **Contradictions:** Flags skills where high self-reported/resume claims conflict with recent failing attempts, recurring `MistakeRecord` entries, or `ASSISTANCE_LADDER` reliance.

## 3. Companion Integration
`CompanionContextService.buildKnowledgeStateAndGraph` returns `knowledgeState`, `graph`, `collisions`, and `summary` (`totalSkills`, `independentOrHigherCount`, `contradictoryCount`, `highUncertaintyCount`, `activeMemoryCount`, `acceptedCollisionsCount`, `suggestedCollisionsCount`), rendered in `UniversalCompanionView` (`Knowledge & Collisions` tab).
