/**
 * @gravitas/core — Multi-Agent Continuity & Fallback Type Contracts (M2-F1)
 *
 * Mode B (Assisted Fallback): Standardized, provider-neutral continuation schema
 * enabling an interrupted coding agent to hand off an authorized milestone to
 * another agent (including Freebuff/Codebuff) via owner inspection and approval.
 */

export type ContinuityInterruptionReason =
  | 'RATE_LIMIT_EXCEEDED'
  | 'SESSION_EXPIRED'
  | 'MODEL_UNAVAILABLE'
  | 'OWNER_MANUAL_SWITCH'
  | 'UNFINISHED_CHECKPOINT'

export interface HandoffProjectIdentity {
  readonly projectNodeId: string
  readonly projectTitle: string
  readonly repositoryRoot: string
  readonly activeBranch: string
}

export interface HandoffMilestone {
  readonly milestoneId: string
  readonly authorizedObjective: string
  readonly priorTaskId: string
  readonly sourceAgentId: string
  readonly sourceRoleId: string
  readonly interruptionReason: ContinuityInterruptionReason
}

export interface HandoffUntrackedFile {
  readonly path: string
  readonly sha256: string
}

export interface HandoffVerifiedFacts {
  readonly baseSha: string
  readonly headSha: string
  readonly workingTreeClean: boolean
  readonly stagedDiffSha256: string | null
  readonly unstagedDiffSha256: string | null
  readonly untrackedFiles: readonly HandoffUntrackedFile[]
  readonly compositeTreeHash: string
  readonly lastPassedVerificationPlanId?: string | undefined
  readonly lastPassedReceiptId?: string | undefined
}

export interface HandoffAgentClaim {
  readonly claimId: string
  readonly reportingAgentId: string
  readonly statement: string
  readonly unverifiedRationale: string
}

export type HandoffAssumptionCategory =
  | 'STALE_EVIDENCE'
  | 'AMBIGUOUS_SPEC'
  | 'CONTRADICTED_FACT'
  | 'ENVIRONMENT_GAP'

export type HandoffBlockerSeverity = 'BLOCKER' | 'WARNING' | 'INFO'

export interface HandoffUnresolvedAssumption {
  readonly assumptionId: string
  readonly category: HandoffAssumptionCategory
  readonly description: string
  readonly blockerSeverity: HandoffBlockerSeverity
}

export interface HandoffBoundaries {
  readonly allowedPaths: readonly string[]
  readonly forbiddenPaths: readonly string[]
  readonly networkAccessPermitted: boolean
  readonly maxByteMutationBudget: number
  readonly requiredVerificationPlanId: string
}

export interface HandoffNextAction {
  readonly goalStatement: string
  readonly targetTaskId: string
  readonly exactNextRecommendedAction: string
  readonly verificationCommands: readonly string[]
  readonly stopConditions: readonly string[]
}

export type CanonicalVaultDocType =
  | 'PROJECT.md'
  | 'ARCHITECTURE.md'
  | 'DECISIONS.md'
  | 'PROGRESS.md'
  | 'NEXT_STEPS.md'
  | 'AGENTS.md'
  | 'HANDOFF.md'

export interface HandoffVaultSlice {
  readonly docType: CanonicalVaultDocType
  readonly revisionNumber: number
  readonly contentSha256: string
  readonly content: string
}

export interface HandoffIntegrity {
  readonly manifestSha256: string
  readonly fileHashes: Record<string, string>
}

/**
 * Standardized provider-neutral manifest for assisted multi-agent continuity.
 */
export interface GravitasHandoffManifest {
  readonly schemaVersion: 'gravitas.handoff.v1'
  readonly manifestId: string
  readonly createdAt: string
  readonly expiresAt?: string | undefined

  /** 1. Project & Repository Identity */
  readonly project: HandoffProjectIdentity

  /** 2. Active Milestone & Session Origin */
  readonly milestone: HandoffMilestone

  /** 3. Machine-Attested Verified Facts */
  readonly verifiedFacts: HandoffVerifiedFacts

  /** 4. Agent Claims & Subjective Statements (Untrusted) */
  readonly agentClaims: readonly HandoffAgentClaim[]

  /** 5. Known Gaps & Unresolved Assumptions */
  readonly unresolvedAssumptions: readonly HandoffUnresolvedAssumption[]

  /** 6. Owner-Authorized Guardrails (Never Inherited Automatically) */
  readonly boundaries: HandoffBoundaries

  /** 7. Target Objective & Next Action for Fallback Agent */
  readonly nextAction: HandoffNextAction

  /** 8. Memory Vault Folio Slices */
  readonly vaultSlices: readonly HandoffVaultSlice[]

  /** 9. Cryptographic Integrity Tree */
  readonly integrity: HandoffIntegrity
}

/**
 * State token binding a preview to the exact repository and worktree state.
 * Any worktree drift invalidates this token and forces preview re-capture.
 */
export interface ContinuityStateToken {
  readonly branch: string
  readonly headSha: string
  readonly compositeTreeHash: string
  readonly nonce: string
  readonly tokenHash: string
}

export interface HandoffPreviewPayload {
  readonly manifest: GravitasHandoffManifest
  readonly stateToken: string
  readonly previewNonce: string
  readonly redactedManifestJson: string
  readonly promptText: string
  readonly codebuffKnowledgeMd: string
  readonly bundleDestinationPath: string
  readonly recommendedLaunchCommand: string
  readonly warnings: readonly string[]
  readonly fileInventory: readonly {
    readonly path: string
    readonly sizeBytes: number
    readonly sha256: string
  }[]
}

export interface PrepareHandoffPreviewInput {
  readonly projectNodeId: string
  readonly milestoneId?: string | undefined
  readonly interruptionReason?: ContinuityInterruptionReason | undefined
  readonly targetProvider?: 'freebuff' | 'codebuff' | 'generic' | undefined
  readonly allowedPaths?: readonly string[] | undefined
  readonly targetGoal?: string | undefined
}

export interface ExportHandoffBundleInput {
  readonly projectNodeId: string
  readonly stateToken: string
  readonly previewNonce: string
  readonly manifest: GravitasHandoffManifest
  readonly targetProvider?: 'freebuff' | 'codebuff' | 'generic' | undefined
}

export interface ExportHandoffBundleResult {
  readonly success: boolean
  readonly manifestId: string
  readonly bundleDirectory: string
  readonly filesWritten: readonly string[]
  readonly launchSnippet: string
  readonly exportedAt: string
}

export interface ReconcileHandoffInput {
  readonly projectNodeId: string
  readonly manifestId: string
}

export interface ReconcileHandoffResult {
  readonly success: boolean
  readonly manifestId: string
  readonly baselineMatch: boolean
  readonly modifiedFiles: readonly string[]
  readonly unexpectedChanges: readonly string[]
  readonly passedVerification: boolean
  readonly receiptId?: string | undefined
  readonly message: string
}

export interface ActiveHandoffSummary {
  readonly manifestId: string
  readonly createdAt: string
  readonly milestoneId: string
  readonly authorizedObjective: string
  readonly targetProvider: string
  readonly allowedPaths: readonly string[]
  readonly headSha: string
  readonly baseSha: string
  readonly isDrifted: boolean
  readonly hasReceipt: boolean
  readonly receiptId?: string | undefined
}

export interface GetContinuityStatusInput {
  readonly projectNodeId: string
}

export interface ContinuityStatusResult {
  readonly projectNodeId: string
  readonly isEligible: boolean
  readonly activeBranch: string
  readonly currentHeadSha: string
  readonly workingTreeClean: boolean
  readonly modifiedFilesCount: number
  readonly hasActiveHandoff: boolean
  readonly activeHandoff?: ActiveHandoffSummary | undefined
  readonly warnings: readonly string[]
}
