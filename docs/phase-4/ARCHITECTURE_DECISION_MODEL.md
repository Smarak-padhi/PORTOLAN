# Architecture Decision Model

## `ArchitectureDecisionRecord` (`packages/domain/src/projects/types.ts`)
Recorded ADRs are persisted in `project_adrs` (`SqliteProjectStorage`) and indexed by `UnifiedSearchService`.
Each ADR captures:
- `id`, `projectId`, `title`, `status` (`PROPOSED` | `ACCEPTED` | `REVISED` | `SUPERSEDED`).
- `context`, `constraints`, `chosenApproach`, `rejectedAlternatives` (`AdrAlternative[]` with `pros` / `cons`).
- `studentReasoning`, `tradeoffs`, `counterfactualChallenge`, `counterfactualRevision`.
- `revisionHistory` (`AdrRevisionEntry[]` with `revisedAt`, `previousApproach`, `newApproach`, `trigger`, `reasoning`).

## Creation & Revision Lifecycle
- `buildAdrFromMentorSession()` synthesizes an `ACCEPTED` ADR from a completed or finalized `DesignMentorSession`.
- `reviseAdr()` updates `chosenApproach`, sets `status = 'REVISED'`, and appends an immutable `AdrRevisionEntry` to `revisionHistory` without overwriting prior decision context.
