# Opportunity Trust, Provenance & Deduplication

## Multi-Source Deduplication (`packages/domain/src/radar/dedup.ts`)
`deduplicateAndMergeOpportunities(existing, incoming)` matches incoming opportunities against existing records using:
1. Canonicalized URL (`canonicalizeUrl` strips `utm_*`, `ref`, `fbclid`, `gclid`, trailing slashes, and fragments).
2. Cohort-aware identity key (`computeIdentityKey` + `areSameOpportunityCohort`, preventing e.g. 2025 and 2026 cohorts of the same hackathon from colliding).
3. Normalized organizer + title (`normalizeOrgAndTitle`).

When a duplicate is merged:
- `provenance.sourceReferences` appends the new `OpportunitySourceReference` without losing prior sources.
- `sourceFacts` updates with fresher non-empty upstream facts while recording field diffs (`deadlineIso`, `canonicalUrl`, `title`, `compensationOrPrize`) in `OpportunityChangeLogEntry[]`.
- `userProvidedInfo` (`userNotes`, `customTags`, `customDeadlineIso`, `manualEligibilityOverride`) is **never overwritten** by sync.

## Trust & Uncertainty Signals
`evaluateTrustWarnings` and `withEvaluatedUncertainty` compute `uncertaintyScore` (`0..1`) and emit `TrustWarning[]` for `MISSING_DEADLINE`, `AMBIGUOUS_ELIGIBILITY`, `STALE_CACHE`, `POSSIBLE_PAY_TO_PLAY`, `EXCESSIVE_PII_REQUEST`, and `DEADLINE_CHANGED`.
