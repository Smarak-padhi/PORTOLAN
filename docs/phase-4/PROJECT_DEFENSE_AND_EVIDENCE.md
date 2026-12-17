# Project Defense & Evidence

## Grounded Defense (`packages/domain/src/projects/defense.ts`)
- `generateDefenseQuestions()` produces project-specific questions across 10 `DefenseTopic` areas (`PROBLEM_SELECTION`, `ADRS`, `ALGORITHMS`, `DATA_MODEL`, `FAILURE_MODES`, `TESTING`, `SECURITY`, `PERFORMANCE`, `TRADEOFFS`, `EXTENSIBILITY`), grounded in `StudioProjectRecord`, `ArchitectureDecisionRecord[]`, and `RepoIndexSummary`.
- `assessDefenseResponse()` evaluates student responses deterministically across 6 rubric dimensions (`conceptualScore`, `reasoningScore`, `tradeoffScore`, `implementationScore`, `independentJudgmentScore`, plus `overallVerdict`: `STRONG` | `SOLID` | `NEEDS_REVISION` | `SHALLOW`).

## Evidence Honesty & Portfolio (`projectIpc.ts` + `SqliteEvidenceStorage`)
- Milestone completion (`completeMilestone`) requires `manualVerificationConfirmed: true` and non-empty `evidenceRef`; AI-assisted-only claims cannot be marked as independent verification.
- In `projectIpc.ts`, `portolan:projects:complete-milestone` records `APPLIED_UNFAMILIAR` (or `ASSISTED` if `aiAssistedOnly`) into `SqliteEvidenceStorage`.
- `portolan:projects:defense-assess` maps rubric verdict + `project.provenance` to `LearningEvidenceLevel` (`STRONG` + `INDEPENDENT` -> `EXPLAINED`; `SOLID` -> `APPLIED_UNFAMILIAR`; `NEEDS_REVISION`/`SHALLOW` -> `EXPOSED`; `CODE_GEN_ASSISTED` -> capped at `ASSISTED`), never overstating independent mastery.
- `buildPortfolioRecord()` aggregates `provenance`, `verifiedMilestonesCompleted`, `adrCount`, `averageDefenseScore`, and editable `portfolioNotes`.
