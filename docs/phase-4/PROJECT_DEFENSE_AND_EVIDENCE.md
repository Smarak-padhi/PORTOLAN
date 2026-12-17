# Project Defense & Evidence

## Grounded Defense (`packages/domain/src/projects/defense.ts`)
- `generateDefenseQuestions()` produces project-specific questions across 10 `DefenseTopic` areas (`PROBLEM_SELECTION`, `ADRS`, `ALGORITHMS`, `TRADEOFFS`, `DB_DESIGN`, `SECURITY`, `FAILURE_SCENARIOS`, `TESTING`, `SCALABILITY`, `IMPROVEMENTS`), grounded in `StudioProjectRecord`, `ArchitectureDecisionRecord[]`, and `RepoIndexSummary`.
- `assessDefenseResponse()` evaluates student responses deterministically across 5 numeric rubric dimensions (`conceptualScore`, `reasoningScore`, `tradeoffScore`, `implementationScore`, `independentJudgmentScore`) and produces `overallVerdict`: `STRONG` | `DEVELOPING` | `NEEDS_DEPTH`.

## Evidence Honesty & Portfolio (`projectIpc.ts` + `SqliteEvidenceStorage`)
- Milestone completion (`completeMilestone`) requires `manualVerificationConfirmed: true` and non-empty `evidenceRef`; AI-assisted-only claims cannot be marked as independent verification.
- In `projectIpc.ts`, `portolan:projects:complete-milestone` records `APPLIED_UNFAMILIAR` (or `GUIDED_SOLVED` if `aiAssistedOnly` or `CODE_GEN_ASSISTED`) into `SqliteEvidenceStorage`.
- `portolan:projects:defense-assess` maps rubric verdict + `project.provenance` to `LearningEvidenceLevel` (`CODE_GEN_ASSISTED` -> capped at `GUIDED_SOLVED` with `assistanceLevel: 3`; `STRONG` + `INDEPENDENT`/`MENTORED` -> `EXPLAINED`; `DEVELOPING` -> `EXPOSED`; `NEEDS_DEPTH` -> not recorded), never overstating independent mastery.
- `buildPortfolioRecord()` aggregates `provenance`, `verifiedMilestonesCompleted`, `adrCount`, `averageDefenseScore`, and editable `portfolioNotes`.
