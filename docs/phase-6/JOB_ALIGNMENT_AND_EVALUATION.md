# Job Alignment & Evaluation

## 1. Deterministic Job Alignment (`analyzeJobAlignment`)
Implemented in `packages/domain/src/career/resumeVault.ts`:
- Parses target job description text (or Radar `Opportunity` `sourceFacts`) into normalized requirement tokens.
- Compares requirements against verified `ResumeDocument` claims and `CareerProfile` evidence.
- Produces `JobAlignmentResult` containing `overallScore`, `matchedRequirements`, `missingRequirements`, and `genuineGaps` (with severity and suggested preparation actions).

## 2. Truthful Tailoring Diff (`buildTruthfulTailoringDiff`)
- Generates `TailoringDiff` entries grounded strictly in existing verified `ResumeClaim` IDs (`action`: `KEEP`, `REFRAME`, `EMPHASIZE`, or `GAP_NOTE`).
- Missing requirements are emitted as `GAP_NOTE` entries (`claimId: gap-<n>`, `provenance: UNVERIFIED_CLAIM`) with `Never fabricate this skill on the resume` rationale—never as invented experience bullets.

## 3. Approval & Persistence (`portolan:career:approve-tailoring-diff`)
- `careerIpc.ts` verifies every approved `claimId` exists in `SqliteCareerStorage`, has `verifiedByStudent === true`, and is not `UNVERIFIED_CLAIM` (throwing `NO_VERIFIED_CLAIMS_APPROVED` otherwise).
- Saves a new immutable `ResumeVersion` linked to `targetRoleTitle` and `opportunityId`.
