# Intelligence Evaluation

## 1. Automated Evaluation Suite (`apps/desktop/src/companion/__tests__/companionAndKnowledge.test.ts`)
Test #7 evaluates deterministic intent routing and cross-workspace FTS5 retrieval over a seeded multi-workspace corpus (`courses`, `projects`, `dsa`, `radar_opportunities`, `personal_memories`):

| Metric | Evaluated Scope | Threshold | Status |
| :--- | :--- | ---: | :--- |
| Intent-Routing Accuracy (`classifyCompanionIntent`) | `8` cross-workspace intent queries | `>= 85%` | **Passed** |
| Cross-Workspace `Recall@5` (`UnifiedSearchService`) | `5` multi-entity queries | `>= 80%` | **Passed** |
| Cross-Workspace `MRR@5` (`UnifiedSearchService`) | `5` multi-entity queries | `>= 70%` | **Passed** |

## 2. Adversarial & Privacy Evaluation (`companionAndKnowledge.test.ts` Tests #1–#6)
- **Deleted Memory Exclusion:** Deleted memories never return in `listActiveMemories`, `listManageableMemories`, `searchMemories`, or `UnifiedSearchService.search`.
- **Delete + Resave PK Safety:** Re-saving a custom memory ID after deletion succeeds without SQLite primary-key collision (`68e3346`).
- **Prompt-Injection & `SENSITIVE` Isolation:** Malicious memory text is wrapped in `<UNTRUSTED_LOCAL_CONTEXT_DATA>...</UNTRUSTED_LOCAL_CONTEXT_DATA>`, never triggers tools, and `SENSITIVE` memories (`TOP_SECRET_API_KEY_12345`) never appear in `LOCAL` or `CLOUD_BYOK` context items or answers.
- **Mode 0 Workflows A–E:** All 5 workflows execute deterministically offline.
