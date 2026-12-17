# Job Alignment & Evaluation

## 1. Deterministic Job Alignment (`analyzeJobAlignment`)
Implemented in `packages/domain/src/career/resumeVault.ts`:
- Parses target job description text (or Radar `Opportunity` `sourceFacts`) into normalized requirement tokens.
- Compares requirements against verified `ResumeDocument` claims and `CareerProfile` evidence.
- Produces `JobAlignment` containing `normalizedRequirements`, `matchedStrengths`, `genuineGaps` (with `CORE` / `NICE_TO_HAVE` severity and suggested preparation actions), `unverifiedMatches`, and `honestSummary`.

## 2. Truthful Tailoring Diff (`buildTruthfulTailoringDiff`)
- Generates `TruthfulTailoringDiff` (`TailoringDiffEntry[]`) grounded strictly in existing verified `ResumeClaim` IDs (`action`: `HIGHLIGHT`, `KEEP`, or `GAP_NOTE`).
- Missing requirements are emitted as `GAP_NOTE` entries (`claimId: gap-<n>`, `provenance: UNVERIFIED_CLAIM`) with `Never fabricate this skill on the resume` rationale—never as invented experience bullets.

## 3. Approval & Persistence (`portolan:career:approve-tailoring-diff`)
- `careerIpc.ts` verifies every approved `claimId` exists in `SqliteCareerStorage`, has `verifiedByStudent === true`, and is not `UNVERIFIED_CLAIM` (throwing `NO_VERIFIED_CLAIMS_APPROVED` otherwise).
- Saves a new immutable `ResumeVersion` linked to `targetRoleTitle` and `opportunityId`.
