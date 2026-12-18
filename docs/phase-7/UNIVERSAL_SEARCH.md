# Universal Search (`UnifiedSearchService` & `Ctrl+K`)

## 1. Cross-Workspace Coverage (`apps/desktop/src/search/unifiedSearchService.ts`)
`UnifiedSearchService` provides 100% offline, zero-cloud search across 10 result types (`UnifiedResultType`):
`course`, `document`, `note`, `milestone`, `citation`, `project`, `dsa`, `opportunity`, `career`, and `memory`.

## 2. Query Safety & Privacy Filtering
- **FTS5 Sanitization:** All user queries pass through `sanitizeFts5Query` before executing SQLite FTS5 `MATCH` queries.
- **Deleted & Sensitive Memory Exclusion:** Deleted, disabled, expired, disabled-category, and `SENSITIVE` memories are excluded from `UnifiedSearchService` results (`68e3346`).
- **Optional Hybrid Retrieval:** `searchHybrid()` combines FTS5 with `VectorSearchService` (`sqlite-vec`) via `reciprocalRankFusion` only when explicitly enabled.

## 3. UI Surface (`UnifiedSearchModal.tsx`)
- Triggered globally via `Ctrl+K` / `Ctrl+P` (`App.tsx`), debounced at `150 ms`, with keyboard navigation (`ArrowUp`, `ArrowDown`, `Enter`, `Escape`) and category filtering.
- Measured live latency: `3.1 ms` cold / `4.1 ms` warm for FTS5 DSA search; `3.1 ms` cold / `3.9 ms` warm for cross-workspace search.
