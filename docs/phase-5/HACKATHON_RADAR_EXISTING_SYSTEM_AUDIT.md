# HACKATHON RADAR Existing System Audit

## Scope & Constraint
`HACKATHON RADAR` and `Study-Wise` were **not modified** during Phase 5. A backup exists at `docs/hackathon-radar-backup`.

## Observed Capabilities in `HACKATHON RADAR`
1. **Exchange Contract (`RadarFeedEnvelope` v1.0):** Defines `schemaVersion: '1.0'`, `generatedAt`, `source`, and `opportunities: RadarOpportunity[]` with `RadarOpportunityKind` (`HACKATHON`, `CONTEST`, `INTERNSHIP`, `JOB`, `RESEARCH`, `OPEN_SOURCE`, `SCHOLARSHIP`), `RadarEligibility`, and `RadarSourceProvenance`.
2. **SSRF & URL Validation (`validate_public_url`):** Python guard enforcing `http:`/`https:` schemes, ports `80`/`443` only, no embedded credentials, blocking loopback, private, link-local, multicast, CGNAT, and cloud metadata IPs.
3. **Deduplication & Canonicalization:** URL tracking parameter stripping, deterministic hashing, and identity-key matching across feeds.

## Gaps Relative to Portolan Phase 5 Requirements
- No direct integration with Portolan's `PersonalCompassStorage`, `SqliteEvidenceStorage`, `SqliteDsaStorage`, or `SqliteProjectStorage`.
- No separated `sourceFacts` vs. `inferred` vs. `userInfo` data layers or `OpportunityChangeLogEntry` audit trail.
- No 5-band readiness assessment, reverse roadmapping to `DSA`/`COURSES`/`PROJECTS`, Hackathon Command Center, `.ics` export, or grounded Career Foundations provenance.
