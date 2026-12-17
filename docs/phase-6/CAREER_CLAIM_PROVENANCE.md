# Career Claim Provenance

## 1. Five-Tier Provenance Model (`ClaimProvenance`)
Every `ResumeClaim` in `packages/domain/src/career/types.ts` carries an explicit provenance tag:
1. `VERIFIED_PROJECT`: Promoted from a `ProjectPortfolioRecord` whose `provenance !== 'CODE_GEN_ASSISTED'` and whose milestones are verified.
2. `DEMONSTRATED_SKILL`: Promoted from `SqliteEvidenceStorage` records with `INDEPENDENTLY_DEMONSTRATED` or `RETAINED` mastery (`assistanceLevel === 0`).
3. `STUDENT_PROVIDED`: Manually authored by the student (`portolan:career:save-claim`).
4. `AI_ASSISTED`: Originating from `CODE_GEN_ASSISTED` projects or AI-assisted sessions; held back from automatic verified promotion (`heldBackAiClaims` in `promoteVerifiedRecordsToClaims`) and explicitly badged `AI-Assisted (Not Mastery)` in `CareerWorkspace.tsx`.
5. `UNVERIFIED_CLAIM`: Parsed from an untrusted external Markdown/JSON Resume import (`parseUntrustedResumePreview`).

## 2. Untrusted Import Quarantine
- `portolan:career:untrusted-preview-import` parses raw Markdown or JSON Resume text into preview claims marked `UNVERIFIED_CLAIM` with `verifiedByStudent: false` without writing to `resume_claims`.
- `portolan:career:commit-imported-claims` requires `confirmedByStudent === true` before persisting.
- `reviseResumeClaim` records every edit in `revisionHistory` with timestamp and reason, and `confirmResumeClaim` explicitly marks a claim as student-confirmed.
