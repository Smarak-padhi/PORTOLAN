# Personal Memory Architecture

## 1. Domain Model (`packages/domain/src/companion/personalMemory.ts`)
- **Categories (`PERSONAL_MEMORY_CATEGORIES`):** `LEARNING_PREFERENCE`, `CAREER_GOAL`, `STUDY_HABIT`, `CONSTRAINT`, `PROJECT_CONTEXT`, `PERSONAL_NOTE`, etc.
- **Scopes (`PersonalMemoryScope`):** `GLOBAL`, `STUDY`, `DSA`, `PROJECTS`, `RADAR`, `CAREER`.
- **Sensitivity (`PersonalMemorySensitivity`):** `PUBLIC_SAFE`, `LOCAL_ONLY`, `SENSITIVE`.
- **Retention (`PersonalMemoryRetentionPolicy`):** `PERSISTENT`, `SESSION_ONLY`, `EXPIRING`.

## 2. Filtering & Prompt Selection Guarantees
- `filterActiveMemories(memories, options)` excludes `deleted === true`, `disabled === true`, expired (`expiresAt <= now`), and disabled categories (`personal_memory_category_prefs`).
- `selectMemoriesForPrompt(memories, { destination })` **never** includes `SENSITIVE` memories in either `LOCAL` or `CLOUD_BYOK` prompts (`68e3346` + `companionAndKnowledge.test.ts` test #5).

## 3. Storage & Lifecycle (`apps/desktop/src/companion/memoryStorage.ts`)
- Tables: `personal_memories` and `personal_memory_category_prefs`.
- Supports `saveMemory`, `correctMemory`, `deleteMemory` (hard/clean removal preventing PK collisions on delete+resave, verified in `68e3346`), `toggleMemoryCategory`, `clearTempMemories`, and `exportMemories`.
- Deleted memories are excluded from `UnifiedSearchService` and `CompanionContextService`.
