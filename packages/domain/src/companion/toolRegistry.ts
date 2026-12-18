/**
 * Portolan Companion Tool Registry & Deterministic Authorization
 *
 * Pure, zero-dependency domain policy.
 * Authorization is strictly deterministic and never delegated to an AI model.
 */

export type CompanionToolTier =
  | 'READ_ONLY'
  | 'PROPOSE'
  | 'USER_APPROVED_WRITE'
  | 'EXTERNAL_ACTION'

export interface CompanionToolDefinition {
  readonly id: string
  readonly tier: CompanionToolTier
  readonly name: string
  readonly description: string
  readonly requiresUserApproval: boolean
  readonly requiresExternalConsent: boolean
  readonly surface: 'COMPANION' | 'ADA_FOLIO' | 'DSA' | 'PROJECTS' | 'RADAR' | 'CAREER' | 'COMPASS'
}

export const COMPANION_TOOL_REGISTRY: readonly CompanionToolDefinition[] = [
  // READ_ONLY
  {
    id: 'read_knowledge_graph',
    tier: 'READ_ONLY',
    name: 'Read Knowledge Graph',
    description: 'Inspect bounded knowledge graph nodes, edges, and engineering knowledge state.',
    requiresUserApproval: false,
    requiresExternalConsent: false,
    surface: 'COMPANION',
  },
  {
    id: 'read_daily_compass',
    tier: 'READ_ONLY',
    name: 'Read Daily Compass',
    description: 'Read current Daily Compass recommendations and genuine progress summary.',
    requiresUserApproval: false,
    requiresExternalConsent: false,
    surface: 'COMPASS',
  },
  {
    id: 'read_evidence_summary',
    tier: 'READ_ONLY',
    name: 'Read Learning Evidence Summary',
    description: 'Read verified learning evidence levels and crutch-velocity diagnostics.',
    requiresUserApproval: false,
    requiresExternalConsent: false,
    surface: 'ADA_FOLIO',
  },
  {
    id: 'read_personal_memories',
    tier: 'READ_ONLY',
    name: 'Read Active Personal Memories',
    description: 'Read active, non-deleted personal memory records for local context.',
    requiresUserApproval: false,
    requiresExternalConsent: false,
    surface: 'COMPANION',
  },

  // PROPOSE (non-mutating proposals)
  {
    id: 'propose_study_plan',
    tier: 'PROPOSE',
    name: 'Propose Study Plan',
    description: 'Generate a non-mutating exam or study preparation proposal.',
    requiresUserApproval: false,
    requiresExternalConsent: false,
    surface: 'ADA_FOLIO',
  },
  {
    id: 'propose_knowledge_collision',
    tier: 'PROPOSE',
    name: 'Propose Knowledge Collision',
    description: 'Propose an inferred cross-workspace connection for user review.',
    requiresUserApproval: false,
    requiresExternalConsent: false,
    surface: 'COMPANION',
  },
  {
    id: 'propose_adr_draft',
    tier: 'PROPOSE',
    name: 'Propose ADR Draft',
    description: 'Draft an Architectural Decision Record candidate without saving to storage.',
    requiresUserApproval: false,
    requiresExternalConsent: false,
    surface: 'PROJECTS',
  },

  // USER_APPROVED_WRITE (local mutations requiring explicit user approval)
  {
    id: 'write_personal_memory',
    tier: 'USER_APPROVED_WRITE',
    name: 'Save Personal Memory',
    description: 'Persist or update a personal memory record in local SQLite storage.',
    requiresUserApproval: true,
    requiresExternalConsent: false,
    surface: 'COMPANION',
  },
  {
    id: 'write_compass_disposition',
    tier: 'USER_APPROVED_WRITE',
    name: 'Update Daily Compass Disposition',
    description: 'Mark a Daily Compass item as ACCEPTED, COMPLETED, PRIORITIZED, POSTPONED, or DISMISSED.',
    requiresUserApproval: true,
    requiresExternalConsent: false,
    surface: 'COMPASS',
  },
  {
    id: 'write_collision_decision',
    tier: 'USER_APPROVED_WRITE',
    name: 'Record Knowledge Collision Decision',
    description: 'Accept or dismiss a proposed cross-workspace knowledge collision.',
    requiresUserApproval: true,
    requiresExternalConsent: false,
    surface: 'COMPANION',
  },
  {
    id: 'write_evidence_override',
    tier: 'USER_APPROVED_WRITE',
    name: 'Record Evidence Override',
    description: 'Record a user-authored learning evidence override with reason.',
    requiresUserApproval: true,
    requiresExternalConsent: false,
    surface: 'ADA_FOLIO',
  },

  // EXTERNAL_ACTION (requires BOTH explicit user approval AND explicit external consent)
  {
    id: 'send_cloud_byok_prompt',
    tier: 'EXTERNAL_ACTION',
    name: 'Send Cloud BYOK Prompt',
    description: 'Transmit redacted, public-safe prompt context to an opted-in Mode 3 BYOK provider.',
    requiresUserApproval: true,
    requiresExternalConsent: true,
    surface: 'COMPANION',
  },
  {
    id: 'fetch_public_radar_url',
    tier: 'EXTERNAL_ACTION',
    name: 'Fetch Public Radar URL',
    description: 'Fetch a validated public URL for Radar opportunity ingestion.',
    requiresUserApproval: true,
    requiresExternalConsent: true,
    surface: 'RADAR',
  },
  {
    id: 'export_resume_pdf',
    tier: 'EXTERNAL_ACTION',
    name: 'Export Resume PDF',
    description: 'Export a resume version to an external PDF file on disk.',
    requiresUserApproval: true,
    requiresExternalConsent: true,
    surface: 'CAREER',
  },
] as const

export function getCompanionToolsByTier(
  tier: CompanionToolTier
): readonly CompanionToolDefinition[] {
  return COMPANION_TOOL_REGISTRY.filter((tool) => tool.tier === tier)
}

export type ToolAuthorizationReason =
  | 'READ_ONLY_PERMITTED'
  | 'PROPOSAL_ONLY_NO_MUTATION'
  | 'USER_APPROVED_WRITE_PERMITTED'
  | 'EXTERNAL_ACTION_PERMITTED'
  | 'UNKNOWN_TOOL'
  | 'USER_APPROVAL_REQUIRED'
  | 'EXTERNAL_CONSENT_REQUIRED'

export interface AuthorizeToolExecutionInput {
  readonly toolId: string
  readonly userApproved?: boolean
  readonly externalConsentGranted?: boolean
  /**
   * Indicates whether an AI model suggested this call.
   * Model suggestions can NEVER bypass user approval or external consent.
   */
  readonly requestedByModel?: boolean
}

export interface ToolAuthorizationDecision {
  readonly allowed: boolean
  readonly toolId: string
  readonly tier: CompanionToolTier | null
  readonly reason: ToolAuthorizationReason
  readonly requiresUserApproval: boolean
  readonly requiresExternalConsent: boolean
}

/**
 * Deterministically authorizes a companion tool execution.
 * Never delegates authorization to an AI model.
 */
export function authorizeToolExecution(
  input: AuthorizeToolExecutionInput
): ToolAuthorizationDecision {
  const tool = COMPANION_TOOL_REGISTRY.find((t) => t.id === input.toolId)
  if (!tool) {
    return {
      allowed: false,
      toolId: input.toolId,
      tier: null,
      reason: 'UNKNOWN_TOOL',
      requiresUserApproval: true,
      requiresExternalConsent: true,
    }
  }

  if (tool.tier === 'READ_ONLY') {
    return {
      allowed: true,
      toolId: tool.id,
      tier: tool.tier,
      reason: 'READ_ONLY_PERMITTED',
      requiresUserApproval: false,
      requiresExternalConsent: false,
    }
  }

  if (tool.tier === 'PROPOSE') {
    return {
      allowed: true,
      toolId: tool.id,
      tier: tool.tier,
      reason: 'PROPOSAL_ONLY_NO_MUTATION',
      requiresUserApproval: false,
      requiresExternalConsent: false,
    }
  }

  if (tool.tier === 'USER_APPROVED_WRITE') {
    if (input.userApproved === true) {
      return {
        allowed: true,
        toolId: tool.id,
        tier: tool.tier,
        reason: 'USER_APPROVED_WRITE_PERMITTED',
        requiresUserApproval: true,
        requiresExternalConsent: false,
      }
    }
    return {
      allowed: false,
      toolId: tool.id,
      tier: tool.tier,
      reason: 'USER_APPROVAL_REQUIRED',
      requiresUserApproval: true,
      requiresExternalConsent: false,
    }
  }

  // EXTERNAL_ACTION
  if (input.userApproved !== true) {
    return {
      allowed: false,
      toolId: tool.id,
      tier: tool.tier,
      reason: 'USER_APPROVAL_REQUIRED',
      requiresUserApproval: true,
      requiresExternalConsent: true,
    }
  }

  if (input.externalConsentGranted !== true) {
    return {
      allowed: false,
      toolId: tool.id,
      tier: tool.tier,
      reason: 'EXTERNAL_CONSENT_REQUIRED',
      requiresUserApproval: true,
      requiresExternalConsent: true,
    }
  }

  return {
    allowed: true,
    toolId: tool.id,
    tier: tool.tier,
    reason: 'EXTERNAL_ACTION_PERMITTED',
    requiresUserApproval: true,
    requiresExternalConsent: true,
  }
}
