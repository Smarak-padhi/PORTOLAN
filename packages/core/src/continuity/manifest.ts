/**
 * @gravitas/core — Multi-Agent Continuity Manifest & Integrity Engine (M2-F1)
 *
 * Provides pure functions for composite tree hashing, CRLF-safe normalization,
 * manifest creation, cryptographic verification, and adapter generation.
 */

import { createHash } from 'node:crypto'
import type {
  GravitasHandoffManifest,
  HandoffVaultSlice,
  HandoffUntrackedFile,
  HandoffProjectIdentity,
  HandoffMilestone,
  HandoffAgentClaim,
  HandoffUnresolvedAssumption,
  HandoffBoundaries,
  HandoffNextAction,
} from './types.js'

/**
 * Normalizes text line endings to LF (\n) to guarantee consistent cross-platform SHA-256 digests.
 */
export function normalizeLineEndings(text: string): string {
  if (!text) return ''
  return text.replace(/\r\n/g, '\n')
}

/**
 * Computes SHA-256 digest of normalized text.
 */
export function sha256Digest(text: string): string {
  return createHash('sha256').update(normalizeLineEndings(text), 'utf-8').digest('hex')
}

/**
 * Computes SHA-256 digest for diff output. Returns null if diff is empty or null.
 */
export function computeDiffSha256(diffText: string | null | undefined): string | null {
  if (!diffText || diffText.trim().length === 0) {
    return null
  }
  return sha256Digest(diffText)
}

/**
 * Computes the composite dirty tree hash across staged, unstaged, and untracked changes.
 * Formula:
 * SHA-256(stagedSha + "\n" + unstagedSha + "\n" + sorted(untracked.map(p:sha)).join("\n"))
 */
export function computeCompositeTreeHash(params: {
  readonly stagedDiff?: string | null | undefined
  readonly unstagedDiff?: string | null | undefined
  readonly untrackedFiles?: readonly HandoffUntrackedFile[] | undefined
}): string {
  const stagedSha = computeDiffSha256(params.stagedDiff) ?? 'EMPTY_STAGED'
  const unstagedSha = computeDiffSha256(params.unstagedDiff) ?? 'EMPTY_UNSTAGED'

  const sortedUntracked = [...(params.untrackedFiles ?? [])]
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((f) => `${f.path}:${f.sha256}`)
    .join('\n')

  const compositePayload = `${stagedSha}\n${unstagedSha}\n${sortedUntracked}`
  return createHash('sha256').update(compositePayload, 'utf-8').digest('hex')
}

/**
 * Computes a cryptographically bound state token for TOCTOU anti-drift verification.
 * Formula: SHA-256(branch + ":" + headSha + ":" + compositeTreeHash + ":" + nonce)
 */
export function computeStateToken(params: {
  readonly branch: string
  readonly headSha: string
  readonly compositeTreeHash: string
  readonly nonce: string
}): string {
  const payload = `${params.branch}:${params.headSha}:${params.compositeTreeHash}:${params.nonce}`
  return createHash('sha256').update(payload, 'utf-8').digest('hex')
}

export interface CompileHandoffManifestParams {
  readonly manifestId: string
  readonly createdAt: string
  readonly expiresAt?: string | undefined
  readonly project: HandoffProjectIdentity
  readonly milestone: HandoffMilestone
  readonly verifiedFacts: {
    readonly baseSha: string
    readonly headSha: string
    readonly stagedDiff?: string | null | undefined
    readonly unstagedDiff?: string | null | undefined
    readonly untrackedFiles?: readonly HandoffUntrackedFile[] | undefined
    readonly lastPassedVerificationPlanId?: string | undefined
    readonly lastPassedReceiptId?: string | undefined
  }
  readonly agentClaims: readonly HandoffAgentClaim[]
  readonly unresolvedAssumptions: readonly HandoffUnresolvedAssumption[]
  readonly boundaries: HandoffBoundaries
  readonly nextAction: HandoffNextAction
  readonly rawVaultSlices: readonly {
    readonly docType: HandoffVaultSlice['docType']
    readonly revisionNumber: number
    readonly content: string
  }[]
}

/**
 * Compiles a complete, sealed GravitasHandoffManifest with cryptographic integrity tree.
 */
export function compileHandoffManifest(params: CompileHandoffManifestParams): GravitasHandoffManifest {
  const stagedSha = computeDiffSha256(params.verifiedFacts.stagedDiff)
  const unstagedSha = computeDiffSha256(params.verifiedFacts.unstagedDiff)
  const untracked = params.verifiedFacts.untrackedFiles ?? []

  const compositeTreeHash = computeCompositeTreeHash({
    stagedDiff: params.verifiedFacts.stagedDiff,
    unstagedDiff: params.verifiedFacts.unstagedDiff,
    untrackedFiles: untracked,
  })

  const workingTreeClean =
    stagedSha === null && unstagedSha === null && untracked.length === 0

  const vaultSlices: HandoffVaultSlice[] = params.rawVaultSlices.map((s) => ({
    docType: s.docType,
    revisionNumber: s.revisionNumber,
    content: s.content,
    contentSha256: sha256Digest(s.content),
  }))

  const fileHashes: Record<string, string> = {}
  for (const slice of vaultSlices) {
    fileHashes[`vault/${slice.docType}`] = slice.contentSha256
  }

  const unsignedManifest: Omit<GravitasHandoffManifest, 'integrity'> = {
    schemaVersion: 'gravitas.handoff.v1',
    manifestId: params.manifestId,
    createdAt: params.createdAt,
    expiresAt: params.expiresAt,
    project: params.project,
    milestone: params.milestone,
    verifiedFacts: {
      baseSha: params.verifiedFacts.baseSha,
      headSha: params.verifiedFacts.headSha,
      workingTreeClean,
      stagedDiffSha256: stagedSha,
      unstagedDiffSha256: unstagedSha,
      untrackedFiles: untracked,
      compositeTreeHash,
      lastPassedVerificationPlanId: params.verifiedFacts.lastPassedVerificationPlanId,
      lastPassedReceiptId: params.verifiedFacts.lastPassedReceiptId,
    },
    agentClaims: params.agentClaims,
    unresolvedAssumptions: params.unresolvedAssumptions,
    boundaries: params.boundaries,
    nextAction: params.nextAction,
    vaultSlices,
  }

  const manifestCanonicalJson = JSON.stringify(unsignedManifest)
  const manifestSha256 = createHash('sha256').update(manifestCanonicalJson, 'utf-8').digest('hex')

  return {
    ...unsignedManifest,
    integrity: {
      manifestSha256,
      fileHashes,
    },
  }
}

/**
 * Validates the schema, field presence, and cryptographic integrity of a GravitasHandoffManifest.
 */
export function verifyManifestIntegrity(manifest: GravitasHandoffManifest): {
  readonly valid: boolean
  readonly errors: readonly string[]
} {
  const errors: string[] = []

  if (!manifest) {
    return { valid: false, errors: ['Manifest is null or undefined'] }
  }

  if (manifest.schemaVersion !== 'gravitas.handoff.v1') {
    errors.push(`Invalid schemaVersion: expected "gravitas.handoff.v1", got "${manifest.schemaVersion}"`)
  }

  if (!manifest.manifestId || typeof manifest.manifestId !== 'string') {
    errors.push('Missing or invalid manifestId')
  }

  if (!manifest.project || !manifest.project.projectNodeId || !manifest.project.repositoryRoot) {
    errors.push('Missing or invalid project identity in manifest')
  }

  if (!manifest.milestone || !manifest.milestone.milestoneId || !manifest.milestone.authorizedObjective) {
    errors.push('Missing or invalid milestone contract in manifest')
  }

  if (!manifest.verifiedFacts || !manifest.verifiedFacts.headSha || !manifest.verifiedFacts.compositeTreeHash) {
    errors.push('Missing or invalid verifiedFacts in manifest')
  }

  if (!manifest.boundaries || !Array.isArray(manifest.boundaries.allowedPaths)) {
    errors.push('Missing or invalid boundaries in manifest')
  }

  if (!manifest.nextAction || !manifest.nextAction.goalStatement) {
    errors.push('Missing or invalid nextAction in manifest')
  }

  if (!manifest.integrity || !manifest.integrity.manifestSha256) {
    errors.push('Missing or invalid integrity block in manifest')
  } else {
    // Recompute manifestSha256 over unsigned content
    const { integrity, ...unsigned } = manifest
    const canonicalJson = JSON.stringify(unsigned)
    const computedSha = createHash('sha256').update(canonicalJson, 'utf-8').digest('hex')
    if (computedSha !== integrity.manifestSha256) {
      errors.push(`Manifest integrity mismatch: expected ${computedSha}, recorded ${integrity.manifestSha256}`)
    }
  }

  // Verify slice hashes
  if (manifest.vaultSlices && Array.isArray(manifest.vaultSlices)) {
    for (const slice of manifest.vaultSlices) {
      const computedContentSha = sha256Digest(slice.content)
      if (computedContentSha !== slice.contentSha256) {
        errors.push(`Vault slice ${slice.docType} content SHA mismatch`)
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  }
}

/**
 * Generates the standardized HANDOFF.md markdown document from the manifest.
 */
export function generateHandoffMarkdown(manifest: GravitasHandoffManifest): string {
  const untrackedList =
    manifest.verifiedFacts.untrackedFiles.length === 0
      ? '*(None)*'
      : manifest.verifiedFacts.untrackedFiles.map((f) => `- \`${f.path}\` (${f.sha256.slice(0, 10)})`).join('\n')

  const claimsList =
    manifest.agentClaims.length === 0
      ? '*(None recorded)*'
      : manifest.agentClaims
          .map((c) => `- **[${c.claimId}]** by \`${c.reportingAgentId}\`: ${c.statement}\n  *Rationale:* ${c.unverifiedRationale}`)
          .join('\n')

  const assumptionsList =
    manifest.unresolvedAssumptions.length === 0
      ? '*(None)*'
      : manifest.unresolvedAssumptions
          .map((a) => `- **[${a.assumptionId} / ${a.blockerSeverity}]** (${a.category}): ${a.description}`)
          .join('\n')

  const allowedPaths = manifest.boundaries.allowedPaths.map((p) => `- \`${p}\``).join('\n')
  const forbiddenPaths = manifest.boundaries.forbiddenPaths.map((p) => `- \`${p}\``).join('\n')
  const verificationCmds = manifest.nextAction.verificationCommands.map((c) => `  \`\`\`powershell\n  ${c}\n  \`\`\``).join('\n')
  const stopConds = manifest.nextAction.stopConditions.map((s) => `- ${s}`).join('\n')

  return `# GRAVITAS Multi-Agent Continuity Handoff

**Manifest ID:** \`${manifest.manifestId}\`  
**Created At:** ${manifest.createdAt}  
**Milestone:** \`${manifest.milestone.milestoneId}\` — ${manifest.milestone.authorizedObjective}  
**Interruption Reason:** \`${manifest.milestone.interruptionReason}\`  
**Source Agent:** \`${manifest.milestone.sourceAgentId}\` (\`${manifest.milestone.sourceRoleId}\`)  

---

## 1. Machine-Attested Verified Facts

- **Repository Root:** \`${manifest.project.repositoryRoot}\`
- **Active Branch:** \`${manifest.project.activeBranch}\`
- **Base SHA:** \`${manifest.verifiedFacts.baseSha}\`
- **HEAD SHA:** \`${manifest.verifiedFacts.headSha}\`
- **Working Tree Clean:** \`${manifest.verifiedFacts.workingTreeClean}\`
- **Composite Tree Hash:** \`${manifest.verifiedFacts.compositeTreeHash}\`
- **Staged Diff SHA:** \`${manifest.verifiedFacts.stagedDiffSha256 ?? 'NONE'}\`
- **Unstaged Diff SHA:** \`${manifest.verifiedFacts.unstagedDiffSha256 ?? 'NONE'}\`

### Untracked Files in Scope
${untrackedList}

---

## 2. Authorized Guardrails & Boundaries

> [!IMPORTANT]
> The fallback agent operates strictly under owner supervision. Do not exceed these authorized boundaries.

### Permitted Path Allowlist
${allowedPaths}

### Prohibited / Sensitive Paths
${forbiddenPaths}

- **Network Access Permitted:** \`${manifest.boundaries.networkAccessPermitted}\`
- **Max Byte Mutation Budget:** ${manifest.boundaries.maxByteMutationBudget} bytes
- **Required Verification Plan:** \`${manifest.boundaries.requiredVerificationPlanId}\`

---

## 3. Objective & Recommended Next Actions

### Target Goal
${manifest.nextAction.goalStatement}

### Recommended Next Action
${manifest.nextAction.exactNextRecommendedAction}

### Required Verification Commands
${verificationCmds}

### Stop Conditions
${stopConds}

---

## 4. Agent Claims & Subjective Statements (Untrusted)

> [!NOTE]
> The following statements are unverified claims from the prior agent session. Verify independently before acting.

${claimsList}

---

## 5. Unresolved Assumptions & Gaps

${assumptionsList}
`
}

/**
 * Generates provider-specific knowledge.md for Codebuff / Freebuff adaptation.
 */
export function generateProviderKnowledgeMd(manifest: GravitasHandoffManifest): string {
  return `# Codebuff / Freebuff Handoff Knowledge Adapter

You are continuing an authorized GRAVITAS engineering milestone on behalf of the project owner.

## Execution Rules
1. Work strictly within the authorized repository root: \`${manifest.project.repositoryRoot}\`.
2. Modify ONLY files within the authorized allowlist:
${manifest.boundaries.allowedPaths.map((p) => `   - \`${p}\``).join('\n')}
3. NEVER touch prohibited paths:
${manifest.boundaries.forbiddenPaths.map((p) => `   - \`${p}\``).join('\n')}
4. Do NOT attempt to run git commit, git push, or alter database files (*.db, *.sqlite).
5. Run the required verification command before completing:
   \`${manifest.nextAction.verificationCommands[0] || 'npm test'}\`
6. When complete or if blocked, inform the owner to resume in GRAVITAS Studio.
`
}

/**
 * Generates prompt.txt containing the exact terminal briefing for the fallback agent.
 */
export function generatePromptTxt(manifest: GravitasHandoffManifest): string {
  return `Review .gravitas/handoffs/${manifest.manifestId}/HANDOFF.md. Resume milestone "${manifest.milestone.milestoneId}". Goal: ${manifest.nextAction.goalStatement}. Follow authorized path boundaries strictly.`
}
