# Opportunity Domain Architecture (`@portolan/domain`)

## Module Layout (`packages/domain/src/radar/`)
Zero-dependency TypeScript module exported via `packages/domain/src/index.ts`:
- `types.ts`: Defines `Opportunity` (`sourceFacts`, `inferredAttributes`, `userProvidedInfo`, `provenance`, `freshness`, `uncertainty`), `RadarFeedEnvelope`, `OpportunityChangeLogEntry`, `RadarSourceConfig`, `RadarSourceHealth`, `LearnerOpportunityProfile`, `OpportunityMatchResult`, `ReadinessAssessment`, `PreparationSprintPlan`, `ReverseRoadmap`, `ApplicationRecord`, `HackathonWorkspaceState`, and `CareerFoundationsSeed`.
- `dedup.ts`: URL canonicalization (`canonicalizeUrl`), deterministic hashing (`computeDeterministicHash`), cohort identity keys (`computeIdentityKey`, `areSameOpportunityCohort`), legacy v1.0 normalization (`normalizeFromLegacyRadarOpportunity`, `toLegacyRadarOpportunity`), trust warnings (`evaluateTrustWarnings`, `withEvaluatedUncertainty`), and multi-source merge (`deduplicateAndMergeOpportunities`).
- `matcher.ts`: Deterministic eligibility, skill-evidence alignment, and ranking (`matchOpportunity`, `rankOpportunities`).
- `readiness.ts`: 5-band readiness (`assessOpportunityReadiness`), prep sprints (`generatePreparationSprint`), reverse roadmaps (`buildReverseRoadmap`), Hackathon Command Center helpers (`createDefaultHackathonWorkspace`, `buildHackathonBriefMarkdown`), `.ics` export (`generateIcsCalendarEvent`), and provenance-backed career seeds (`buildCareerFoundationsSeed`).
