# Opportunity Matching & Evaluation

## Deterministic Matching (`packages/domain/src/radar/matcher.ts`)
`matchOpportunity(opportunity, profile)` computes `OpportunityMatchResult`:
1. **Eligibility Evaluation (`eligibilityStatus`):** Checks `graduationYear`, `locations` / `remoteAllowed`, and `studentEligible`, honoring `userProvidedInfo.manualEligibilityOverride` when set. Missing/ambiguous upstream criteria yield `UNKNOWN_ELIGIBILITY`.
2. **Evidence-Weighted Skill Alignment:** Compares `requiredSkills` and `preferredSkills` against:
   - Verified `SqliteEvidenceStorage` summaries (`effectiveLevel`, `verifiedLevel`, `unassistedPassCount`)
   - Solved `SqliteDsaStorage` topics (`solvedDsaTopics`)
   - `SqliteProjectStorage` artifacts (`projects` + `provenance`)
   - Self-reported `PersonalCompassStorage` skills (`selfReportedSkills`, weighted lower than verified evidence)
3. **Explainable Output:** Produces `suitabilityScore` (`0..100`), `supportingEvidence` (`MatchSupportingEvidence[]`), `missingPrerequisites`, `explainableReasons`, `prepSteps`, and `uncertainties`.
4. **Effective Deadline Ranking:** `rankOpportunities` honors `userProvidedInfo.customDeadlineIso ?? sourceFacts.deadlineIso` (hardened in `323a287`) so user-corrected deadlines govern urgency ordering.
