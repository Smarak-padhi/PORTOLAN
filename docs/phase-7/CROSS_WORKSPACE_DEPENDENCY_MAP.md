# Cross-Workspace Dependency Map

## 1. Data & Signal Flow Across Portolan
```
  [Courses / Library / Flashcards / Notes] ──┐
  [DSA Lab (SqliteDsaStorage)] ────────────────┼──► [SqliteEvidenceStorage]
  [Project Studio (SqliteProjectStorage)] ─────┤         │
  [Opportunity Radar (SqliteRadarStorage)] ────┤         ▼
  [Career OS (SqliteCareerStorage)] ───────────┴──► [CompanionContextService]
                                                         │
        ┌────────────────────────────────────────────────┼────────────────────────────┐
        ▼                                                ▼                            ▼
  [buildKnowledgeGraphProjection]             [UnifiedSearchService]       [buildDailyCompass]
  [buildEngineeringKnowledgeState]            (FTS5 + optional vec)        (DailyCompassView)
  [discoverKnowledgeCollisions]                          │
        │                                                ▼
        └──────────────────────────────► [UniversalCompanionView (#spine-nav-companion)]
                                         [UnifiedSearchModal (Ctrl+K)]
```

## 2. Strict Boundary Rules
- **`packages/domain`:** Pure functions only. Receives plain DTOs from `apps/desktop` storage adapters; never queries SQLite or filesystem directly.
- **`apps/desktop/src/companion/contextService.ts`:** Reads from `SqliteEvidenceStorage`, `SqliteMemoryAndKnowledgeStorage`, `UnifiedSearchService`, and optional `SqliteDsaStorage`, `SqliteProjectStorage`, `SqliteRadarStorage`, `SqliteCareerStorage`.
- **Profile Isolation:** Every workspace storage and `SqliteMemoryAndKnowledgeStorage` operates on the active profile's isolated SQLite database under `PORTOLAN_DATA_ROOT`. Switching profiles tears down and rebinds services to the new profile's DB.
