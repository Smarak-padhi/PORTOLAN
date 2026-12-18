# Context Intelligence

## 1. Intent Classification (`classifyCompanionIntent`)
`packages/domain/src/companion/contextIntelligence.ts` deterministically routes natural-language queries across 8+ intents (`STUDY_EXAM`, `DSA_MISTAKES`, `PROJECT_ADR`, `OPPORTUNITY_RADAR`, `CAREER_RESUME_INTERVIEW`, `MEMORY`, `DAILY_COMPASS`, `WEEKLY_REFLECTION`, etc.) and maps each to a `CompanionTargetSurface` (`STUDY`, `DSA`, `PROJECTS`, `RADAR`, `CAREER`, `COMPASS`, `COMPANION`).

## 2. Bounded Context Assembly (`assembleBoundedContext`)
- Accepts `ContextSourceItem[]` from FTS5 search, active memories, knowledge state, DSA mistakes, project ADRs, radar opportunities, and career claims.
- Enforces `maxItems` and `maxChars` budgets, deduplicates, ranks by relevance/recency, and tracks `omittedCount` and `missingContext` honestly.

## 3. Mode 0 vs. Opt-In AI Synthesis (`CompanionContextService.queryUniversalCompanion`)
- **Mode 0 Default (`MODE_0_DETERMINISTIC`):** Synthesizes structured, citation-backed answers offline with zero AI calls.
- **Opt-In AI (`AI_SYNTHESIZED`):** Wraps all local context in `<UNTRUSTED_LOCAL_CONTEXT_DATA>...</UNTRUSTED_LOCAL_CONTEXT_DATA>` delimiters and excludes `SENSITIVE` memories.
