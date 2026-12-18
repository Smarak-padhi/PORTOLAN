/**
 * Portolan Companion Personal Memory Model
 *
 * Pure, zero-dependency domain model (Section 8).
 * Enforces deterministic filtering for disabled, deleted, expired, and sensitive memories.
 */

export const PERSONAL_MEMORY_CATEGORIES = [
  'LEARNING_PREFERENCE',
  'CAREER_GOAL',
  'PROJECT_CONTEXT',
  'STRENGTH_SIGNAL',
  'GAP_OR_STRUGGLE',
  'STUDY_HABIT',
  'OPPORTUNITY_PREFERENCE',
  'COMMUNICATION_STYLE',
  'SCHEDULE_CONSTRAINT',
  'PERSONAL_NOTE',
] as const

export type PersonalMemoryCategory = (typeof PERSONAL_MEMORY_CATEGORIES)[number]

export type PersonalMemoryOrigin = 'USER_EXPLICIT' | 'USER_CONFIRMED' | 'SYSTEM_OBSERVED'

export type PersonalMemoryScope =
  | 'GLOBAL'
  | 'STUDY'
  | 'DSA'
  | 'PROJECTS'
  | 'RADAR'
  | 'CAREER'

export type PersonalMemoryVerificationStatus = 'VERIFIED' | 'UNVERIFIED' | 'DISPUTED'

export type PersonalMemorySensitivity = 'PUBLIC_SAFE' | 'LOCAL_ONLY' | 'SENSITIVE'

export type PersonalMemoryRetentionPolicy = 'PERSISTENT' | 'SESSION_ONLY' | 'EXPIRING'

export interface PersonalMemoryRecord {
  readonly id: string
  readonly category: PersonalMemoryCategory
  readonly content: string
  readonly origin: PersonalMemoryOrigin
  readonly scope: PersonalMemoryScope
  readonly createdAt: string
  readonly updatedAt: string
  readonly sourceRef?: string
  readonly verificationStatus: PersonalMemoryVerificationStatus
  readonly sensitivity: PersonalMemorySensitivity
  readonly retentionPolicy: PersonalMemoryRetentionPolicy
  readonly expiresAt?: string
  readonly disabled: boolean
  readonly deleted: boolean
}

export interface FilterActiveMemoriesOptions {
  readonly nowIso?: string
  readonly disabledCategories?: readonly PersonalMemoryCategory[]
  readonly categories?: readonly PersonalMemoryCategory[]
  readonly scopes?: readonly PersonalMemoryScope[]
  readonly verifiedOnly?: boolean
}

/**
 * Deterministically filters out deleted, disabled, expired, disputed (if verifiedOnly),
 * and disabled-category memories.
 */
export function filterActiveMemories(
  memories: readonly PersonalMemoryRecord[],
  options: FilterActiveMemoriesOptions = {}
): readonly PersonalMemoryRecord[] {
  const disabledCategories = options.disabledCategories
    ? new Set(options.disabledCategories)
    : null
  const allowedCategories = options.categories ? new Set(options.categories) : null
  const allowedScopes = options.scopes ? new Set(options.scopes) : null
  const nowIso = options.nowIso ?? new Date().toISOString()

  return memories.filter((memory) => {
    if (memory.deleted) return false
    if (memory.disabled) return false
    if (disabledCategories && disabledCategories.has(memory.category)) return false
    if (allowedCategories && !allowedCategories.has(memory.category)) return false
    if (allowedScopes && !allowedScopes.has(memory.scope)) return false
    if (options.verifiedOnly && memory.verificationStatus !== 'VERIFIED') return false
    if (
      memory.retentionPolicy === 'EXPIRING' &&
      memory.expiresAt !== undefined &&
      memory.expiresAt <= nowIso
    ) {
      return false
    }
    return true
  })
}

export type PromptDestination = 'LOCAL' | 'CLOUD_BYOK'

export interface SelectMemoriesForPromptOptions {
  readonly destination: PromptDestination
  readonly scope?: PersonalMemoryScope
  readonly disabledCategories?: readonly PersonalMemoryCategory[]
  readonly maxItems?: number
  readonly maxChars?: number
  readonly nowIso?: string
  readonly includeSensitiveLocally?: boolean
}

export interface PromptMemorySelectionResult {
  readonly selected: readonly PersonalMemoryRecord[]
  readonly totalChars: number
  readonly excludedCount: number
  readonly excludedReasons: readonly string[]
}

const VERIFICATION_WEIGHT: Record<PersonalMemoryVerificationStatus, number> = {
  VERIFIED: 3,
  UNVERIFIED: 1,
  DISPUTED: 0,
}

/**
 * Selects bounded memories safe for prompt injection.
 * Strictly excludes disabled, deleted, expired, and sensitive/local-only memories for cloud BYOK.
 */
export function selectMemoriesForPrompt(
  memories: readonly PersonalMemoryRecord[],
  options: SelectMemoriesForPromptOptions
): PromptMemorySelectionResult {
  const rawMaxItems =
    options.maxItems !== undefined && Number.isFinite(options.maxItems) ? options.maxItems : 12
  const rawMaxChars =
    options.maxChars !== undefined && Number.isFinite(options.maxChars) ? options.maxChars : 2400
  const maxItems = Math.max(0, Math.floor(rawMaxItems))
  const maxChars = Math.max(0, Math.floor(rawMaxChars))
  const active = filterActiveMemories(memories, {
    ...(options.nowIso !== undefined ? { nowIso: options.nowIso } : {}),
    ...(options.disabledCategories !== undefined
      ? { disabledCategories: options.disabledCategories }
      : {}),
  })

  const excludedReasons: string[] = []
  let excludedCount = memories.length - active.length
  if (excludedCount > 0) {
    excludedReasons.push(
      `${excludedCount} memory record(s) excluded (disabled, deleted, expired, or category disabled).`
    )
  }

  const sensitivityFiltered: PersonalMemoryRecord[] = []
  let sensitivityExcluded = 0

  for (const memory of active) {
    if (memory.verificationStatus === 'DISPUTED') {
      sensitivityExcluded += 1
      continue
    }
    if (options.destination === 'CLOUD_BYOK') {
      if (memory.sensitivity !== 'PUBLIC_SAFE') {
        sensitivityExcluded += 1
        continue
      }
    } else if (memory.sensitivity === 'SENSITIVE' && !options.includeSensitiveLocally) {
      sensitivityExcluded += 1
      continue
    }
    sensitivityFiltered.push(memory)
  }

  if (sensitivityExcluded > 0) {
    excludedCount += sensitivityExcluded
    excludedReasons.push(
      `${sensitivityExcluded} memory record(s) excluded by sensitivity/disputed policy for ${options.destination}.`
    )
  }

  const scored = [...sensitivityFiltered].sort((a, b) => {
    const aScopeScore =
      options.scope && a.scope === options.scope ? 2 : a.scope === 'GLOBAL' ? 1 : 0
    const bScopeScore =
      options.scope && b.scope === options.scope ? 2 : b.scope === 'GLOBAL' ? 1 : 0
    if (bScopeScore !== aScopeScore) return bScopeScore - aScopeScore

    const aVerify = VERIFICATION_WEIGHT[a.verificationStatus]
    const bVerify = VERIFICATION_WEIGHT[b.verificationStatus]
    if (bVerify !== aVerify) return bVerify - aVerify

    return b.updatedAt.localeCompare(a.updatedAt)
  })

  const selected: PersonalMemoryRecord[] = []
  let totalChars = 0
  let budgetDropped = 0

  for (const memory of scored) {
    if (selected.length >= maxItems) {
      budgetDropped += 1
      continue
    }
    const nextChars = totalChars + memory.content.length
    if (nextChars > maxChars) {
      budgetDropped += 1
      continue
    }
    selected.push(memory)
    totalChars = nextChars
  }

  if (budgetDropped > 0) {
    excludedCount += budgetDropped
    excludedReasons.push(`${budgetDropped} memory record(s) omitted due to prompt budget.`)
  }

  return {
    selected,
    totalChars,
    excludedCount,
    excludedReasons,
  }
}
