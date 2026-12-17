# Career Foundations & Resume Provenance

## Grounded Evidence Policy
Portolan **never** fabricates resume bullets, job titles, or skill claims. `buildCareerFoundationsSeed({ profile, applications })` in `packages/domain/src/radar/readiness.ts` compiles a read-only `CareerFoundationsSeed` strictly from observed local artifacts.

## Provenance Classification (`CareerClaimProvenance`)
Every `CareerArtifactEntry` is explicitly tagged with its origin:
- `VERIFIED_PROJECT`: Projects from `SqliteProjectStorage` with `milestones` and `provenance` (`INDEPENDENT` vs. `GUIDED` vs. `CODE_GEN_ASSISTED`).
- `VERIFIED_DSA`: Solved DSA count and topics from `SqliteDsaStorage` (`passed` attempts).
- `VERIFIED_LEARNING_EVIDENCE`: Skill levels from `SqliteEvidenceStorage` (`effectiveLevel`, `verifiedLevel`, `unassistedPassCount`).
- `SELF_REPORTED`: Passport entries (`selfReportedSkills`) clearly separated from verified evidence.

## Exportable Seed
`CareerFoundationsSeed` exposes `verifiedStrengths`, `selfReportedSkills`, `projectArtifacts`, `activeApplicationsSummary`, and `nextEvidenceGaps` in the `CAREER` tab of `RadarWorkspace`.
