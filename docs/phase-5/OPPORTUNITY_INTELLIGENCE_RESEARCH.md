# Opportunity Intelligence Research

## Core Design Principles
1. **Fact vs. Inference Separation:** Upstream listings are often incomplete (missing deadlines, ambiguous graduation-year rules, or unstated skill levels). Portolan strictly separates `OpportunitySourceFacts` (observed), `OpportunityInferredAttributes` (deterministic inference with `confidenceScore`), and `OpportunityUserInfo` (user notes/overrides never overwritten by sync).
2. **Conservative Eligibility:** Unverified eligibility never masquerades as confirmed eligibility. Missing or ambiguous criteria resolve to `UNKNOWN_ELIGIBILITY` rather than `ELIGIBLE` or `INELIGIBLE`.
3. **Evidence-Weighted Matching:** Matching (`matchOpportunity`) weighs verified `SqliteEvidenceStorage` levels (`LearningEvidenceLevel`), `SqliteDsaStorage` solved topics, and `SqliteProjectStorage` artifacts higher than unverified `selfReportedSkills`.
4. **Anti-Overwhelm & Anti-Spam:** `rankOpportunities` surfaces bounded, explainable match scores (`0..100`) with `supportingEvidence`, `missingSkills`, and `TrustWarning` flags (`MISSING_DEADLINE`, `AMBIGUOUS_ELIGIBILITY`, `STALE_CACHE`, `POSSIBLE_PAY_TO_PLAY`, `EXCESSIVE_PII_REQUEST`).
