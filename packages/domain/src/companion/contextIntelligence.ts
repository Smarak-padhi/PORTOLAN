/**
 * Portolan Companion Context Intelligence, Intent Routing & Knowledge Collisions
 *
 * Pure, zero-dependency domain logic (Section 12).
 */

import type {
  KnowledgeEdgeProvenance,
  KnowledgeEntityKind,
  KnowledgeRelationType,
} from './knowledgeModel.js'
import type { PersonalMemorySensitivity, PromptDestination } from './personalMemory.js'

export type CompanionIntent =
  | 'STUDY_EXAM'
  | 'DSA_MISTAKES'
  | 'PROJECT_ADR'
  | 'OPPORTUNITY_RADAR'
  | 'CAREER_RESUME_INTERVIEW'
  | 'MEMORY'
  | 'DAILY_COMPASS'
  | 'WEEKLY_REFLECTION'
  | 'GENERAL'

export type CompanionTargetSurface =
  | 'ADA_FOLIO'
  | 'DSA'
  | 'PROJECTS'
  | 'RADAR'
  | 'CAREER'
  | 'COMPASS'
  | 'COMPANION'

export interface CompanionIntentClassification {
  readonly intent: CompanionIntent
  readonly confidence: 'HIGH' | 'MEDIUM' | 'LOW'
  readonly matchedSignals: readonly string[]
  readonly targetSurface: CompanionTargetSurface
}

interface IntentRule {
  readonly intent: CompanionIntent
  readonly targetSurface: CompanionTargetSurface
  readonly keywords: readonly string[]
  readonly phrases: readonly string[]
}

const INTENT_RULES: readonly IntentRule[] = [
  {
    intent: 'WEEKLY_REFLECTION',
    targetSurface: 'COMPASS',
    phrases: ['weekly reflection', 'week in review', 'this week', 'weekly summary', 'weekly progress'],
    keywords: ['weekly', 'reflection', 'retrospective', 'week'],
  },
  {
    intent: 'DAILY_COMPASS',
    targetSurface: 'COMPASS',
    phrases: ['daily compass', 'what should i do today', 'today plan', 'plan my day', 'available minutes'],
    keywords: ['compass', 'today', 'schedule', 'prioritize', 'plan', 'daily'],
  },
  {
    intent: 'MEMORY',
    targetSurface: 'COMPANION',
    phrases: ['personal memory', 'remember that', 'forget that', 'my preferences', 'what do you remember'],
    keywords: ['memory', 'remember', 'forget', 'preference', 'preferences'],
  },
  {
    intent: 'STUDY_EXAM',
    targetSurface: 'ADA_FOLIO',
    phrases: ['exam prep', 'study plan', 'flashcard', 'spaced repetition', 'course notes', 'midterm', 'final exam'],
    keywords: ['exam', 'study', 'quiz', 'flashcard', 'flashcards', 'syllabus', 'lecture', 'course', 'fsrs', 'revision'],
  },
  {
    intent: 'DSA_MISTAKES',
    targetSurface: 'DSA',
    phrases: ['dsa mistake', 'recurring mistake', 'algorithm practice', 'time complexity', 'dynamic programming'],
    keywords: ['dsa', 'algorithm', 'algorithms', 'leetcode', 'mistake', 'mistakes', 'recursion', 'dp', 'graph', 'tree', 'parsons'],
  },
  {
    intent: 'PROJECT_ADR',
    targetSurface: 'PROJECTS',
    phrases: ['architecture decision', 'design mentor', 'project rescue', 'walkthrough', 'trade-off'],
    keywords: ['project', 'adr', 'architecture', 'design', 'repo', 'repository', 'tradeoff', 'tradeoffs', 'walkthrough'],
  },
  {
    intent: 'OPPORTUNITY_RADAR',
    targetSurface: 'RADAR',
    phrases: ['hackathon', 'opportunity radar', 'fellowship', 'open source program'],
    keywords: ['radar', 'hackathon', 'opportunity', 'opportunities', 'contest', 'scholarship', 'deadline', 'grant'],
  },
  {
    intent: 'CAREER_RESUME_INTERVIEW',
    targetSurface: 'CAREER',
    phrases: ['mock interview', 'system design interview', 'technical interview', 'coding interview', 'resume claim', 'target role', 'job readiness', 'career roadmap'],
    keywords: ['career', 'resume', 'cv', 'interview', 'job', 'internship', 'role', 'roadmap', 'behavioral'],
  },
]

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2)
}

/**
 * Deterministically routes a companion query to one of the Portolan workflows/surfaces.
 */
export function classifyCompanionIntent(query: string): CompanionIntentClassification {
  const normalized = query.trim().toLowerCase()
  if (!normalized) {
    return {
      intent: 'GENERAL',
      confidence: 'LOW',
      matchedSignals: [],
      targetSurface: 'COMPANION',
    }
  }

  const tokens = new Set(normalizeTokens(normalized))
  let bestRule: IntentRule | null = null
  let bestScore = 0
  let bestSignals: string[] = []

  for (const rule of INTENT_RULES) {
    const signals: string[] = []
    let score = 0

    for (const phrase of rule.phrases) {
      if (normalized.includes(phrase)) {
        score += 3
        signals.push(phrase)
      }
    }

    for (const kw of rule.keywords) {
      if (tokens.has(kw)) {
        score += 1
        signals.push(kw)
      }
    }

    if (score > bestScore) {
      bestScore = score
      bestRule = rule
      bestSignals = signals
    }
  }

  if (!bestRule || bestScore === 0) {
    return {
      intent: 'GENERAL',
      confidence: 'LOW',
      matchedSignals: [],
      targetSurface: 'COMPANION',
    }
  }

  return {
    intent: bestRule.intent,
    confidence: bestScore >= 3 ? 'HIGH' : bestScore >= 2 ? 'MEDIUM' : 'LOW',
    matchedSignals: Array.from(new Set(bestSignals)),
    targetSurface: bestRule.targetSurface,
  }
}

export type EpistemicConfidence = 'VERIFIED_FACT' | 'INFERENCE' | 'UNCERTAINTY'

export interface GroundedCitation {
  readonly sourceRef: string
  readonly documentId?: string
  readonly title: string
  readonly pageNumber?: number
  readonly snippet?: string
  readonly sourceType: string
  readonly stale?: boolean
  readonly staleReason?: string
}

export interface EpistemicClaim {
  readonly statement: string
  readonly sourceRef?: string
  readonly confidence: EpistemicConfidence
}

export interface EpistemicBreakdown {
  readonly verifiedFacts: readonly EpistemicClaim[]
  readonly inferences: readonly EpistemicClaim[]
  readonly uncertainty: readonly EpistemicClaim[]
}

export function sanitizeUntrustedContextText(text: string): string {
  return text
    .replace(/<\/?UNTRUSTED_LOCAL_CONTEXT_DATA>/gi, '[REDACTED_CONTEXT_BOUNDARY]')
    .replace(/<<<(?:END_)?UNTRUSTED_RETRIEVED_DOCUMENT[^>]*>>>/gi, '[REDACTED_DOC_BOUNDARY]')
}

export interface ContextSourceItem {
  readonly id: string
  readonly kind: string
  readonly title: string
  readonly content: string
  readonly sourceRef: string
  readonly relevanceHint?: number
  readonly sensitivity?: PersonalMemorySensitivity
  readonly documentId?: string
  readonly pageNumber?: number
  readonly snippet?: string
  readonly sourceType?: string
  readonly epistemicStatus?: EpistemicConfidence
  readonly stale?: boolean
  readonly staleReason?: string
}

export interface BoundedContextItem {
  readonly id: string
  readonly kind: string
  readonly title: string
  readonly content: string
  readonly sourceRef: string
  readonly score: number
  readonly truncated: boolean
  readonly documentId?: string
  readonly pageNumber?: number
  readonly snippet?: string
  readonly sourceType?: string
  readonly epistemicStatus?: EpistemicConfidence
  readonly stale?: boolean
  readonly staleReason?: string
}

export interface BoundedContextAssembly {
  readonly query: string
  readonly items: readonly BoundedContextItem[]
  readonly totalChars: number
  readonly truncated: boolean
  readonly omittedCount: number
  readonly citations: readonly string[]
  readonly groundedCitations: readonly GroundedCitation[]
  readonly missingContext: readonly string[]
}

export interface AssembleBoundedContextOptions {
  readonly destination?: PromptDestination
  readonly expectedKinds?: readonly string[]
}

/**
 * Assembles bounded context with explicit citation refs and honest missingContext notices.
 */
export function assembleBoundedContext(
  query: string,
  sources: readonly ContextSourceItem[],
  maxItems: number,
  maxChars: number,
  options: AssembleBoundedContextOptions = {}
): BoundedContextAssembly {
  const safeMaxItems = Math.max(0, Math.floor(maxItems))
  const safeMaxChars = Math.max(0, Math.floor(maxChars))
  const queryTokens = normalizeTokens(query)
  const destination = options.destination ?? 'LOCAL'
  const missingContext: string[] = []

  if (sources.length === 0) {
    missingContext.push('No context sources were provided.')
    for (const expected of options.expectedKinds ?? []) {
      missingContext.push(`Missing expected context kind: ${expected}.`)
    }
    return {
      query,
      items: [],
      totalChars: 0,
      truncated: false,
      omittedCount: 0,
      citations: [],
      groundedCitations: [],
      missingContext,
    }
  }

  let sensitivityOmitted = 0
  const eligible = sources.filter((src) => {
    const sens = src.sensitivity ?? 'PUBLIC_SAFE'
    if (destination === 'CLOUD_BYOK' && sens !== 'PUBLIC_SAFE') {
      sensitivityOmitted += 1
      return false
    }
    if (destination === 'LOCAL' && sens === 'SENSITIVE') {
      sensitivityOmitted += 1
      return false
    }
    return true
  })

  if (sensitivityOmitted > 0) {
    missingContext.push(
      `${sensitivityOmitted} source(s) withheld due to ${destination} sensitivity policy.`
    )
  }

  const scored = eligible
    .map((src) => {
      const haystack = `${src.title} ${src.content} ${src.kind}`.toLowerCase()
      let tokenHits = 0
      for (const token of queryTokens) {
        if (haystack.includes(token)) tokenHits += 1
      }
      const score = tokenHits * 10 + (src.relevanceHint ?? 0)
      return { src, score }
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      return a.src.id.localeCompare(b.src.id)
    })

  const items: BoundedContextItem[] = []
  let totalChars = 0
  let budgetOmittedCount = 0
  let anyTruncated = false

  for (const { src, score } of scored) {
    if (items.length >= safeMaxItems || totalChars >= safeMaxChars) {
      budgetOmittedCount += 1
      anyTruncated = true
      continue
    }

    const remaining = safeMaxChars - totalChars
    const rawContent = src.content.trim()
    const metadataFields = {
      ...(src.documentId !== undefined ? { documentId: src.documentId } : {}),
      ...(src.pageNumber !== undefined ? { pageNumber: src.pageNumber } : {}),
      ...(src.snippet !== undefined ? { snippet: src.snippet } : {}),
      ...(src.sourceType !== undefined ? { sourceType: src.sourceType } : {}),
      ...(src.epistemicStatus !== undefined ? { epistemicStatus: src.epistemicStatus } : {}),
      ...(src.stale !== undefined ? { stale: src.stale } : {}),
      ...(src.staleReason !== undefined ? { staleReason: src.staleReason } : {}),
    }
    if (rawContent.length <= remaining) {
      items.push({
        id: src.id,
        kind: src.kind,
        title: src.title,
        content: rawContent,
        sourceRef: src.sourceRef,
        score,
        truncated: false,
        ...metadataFields,
      })
      totalChars += rawContent.length
    } else if (remaining >= 24) {
      const clipped = `${rawContent.slice(0, remaining - 3).trimEnd()}...`
      items.push({
        id: src.id,
        kind: src.kind,
        title: src.title,
        content: clipped,
        sourceRef: src.sourceRef,
        score,
        truncated: true,
        ...metadataFields,
      })
      totalChars += clipped.length
      anyTruncated = true
    } else {
      budgetOmittedCount += 1
      anyTruncated = true
    }
  }

  const omittedCount = sensitivityOmitted + budgetOmittedCount

  const presentKinds = new Set(items.map((item) => item.kind))
  for (const expected of options.expectedKinds ?? []) {
    if (!presentKinds.has(expected)) {
      missingContext.push(`Missing expected context kind: ${expected}.`)
    }
  }

  if (budgetOmittedCount > 0) {
    missingContext.push(
      `${budgetOmittedCount} additional context item(s) omitted by budget (${safeMaxItems} items / ${safeMaxChars} chars).`
    )
  }

  const citations = Array.from(new Set(items.map((i) => i.sourceRef).filter(Boolean)))
  const groundedCitations: GroundedCitation[] = []
  const seenCitationKeys = new Set<string>()
  for (const it of items) {
    if (!it.sourceRef) continue
    const key = `${it.sourceRef}::${it.pageNumber ?? ''}`
    if (seenCitationKeys.has(key)) continue
    seenCitationKeys.add(key)
    groundedCitations.push({
      sourceRef: it.sourceRef,
      ...(it.documentId !== undefined ? { documentId: it.documentId } : {}),
      title: it.title,
      ...(it.pageNumber !== undefined ? { pageNumber: it.pageNumber } : {}),
      snippet: it.snippet ?? it.content.slice(0, 160),
      sourceType: it.sourceType ?? it.kind,
      ...(it.stale ? { stale: true, staleReason: it.staleReason } : {}),
    })
  }

  return {
    query,
    items,
    totalChars,
    truncated: anyTruncated,
    omittedCount,
    citations,
    groundedCitations,
    missingContext,
  }
}

export type KnowledgeCollisionPairKind =
  | 'ACADEMIC_DSA'
  | 'ACADEMIC_PROJECT'
  | 'DSA_SKILL'
  | 'DSA_MISTAKE_SKILL'
  | 'PROJECT_SKILL'
  | 'SKILL_JOB'
  | 'ADR_INTERVIEW'
  | 'MISTAKE_INTERVIEW'
  | 'OPPORTUNITY_PROJECT'

export type CollisionDecisionStatus = 'SUGGESTED' | 'ACCEPTED' | 'DISMISSED'

export interface KnowledgeCollisionRef {
  readonly kind: KnowledgeEntityKind
  readonly id: string
  readonly title: string
}

export interface KnowledgeCollision {
  readonly id: string
  readonly pairKind: KnowledgeCollisionPairKind
  readonly leftRef: KnowledgeCollisionRef
  readonly rightRef: KnowledgeCollisionRef
  readonly relationship: KnowledgeRelationType
  readonly rationale: string
  readonly provenance: KnowledgeEdgeProvenance
  readonly sharedTokens: readonly string[]
  readonly status: CollisionDecisionStatus
}

export interface DiscoverKnowledgeCollisionsInput {
  readonly academicConcepts?: readonly { id: string; title: string; domain?: string }[]
  readonly dsaTopics?: readonly { id: string; title: string; linkedSkillIds?: readonly string[] }[]
  readonly projects?: readonly { id: string; title: string; domain?: string; skillIds?: readonly string[] }[]
  readonly adrs?: readonly { id: string; projectId: string; title: string; tradeOffs?: string }[]
  readonly skills?: readonly { id: string; name: string; domain?: string }[]
  readonly jobs?: readonly { id: string; title: string; requiredSkillIds?: readonly string[]; domain?: string }[]
  readonly opportunities?: readonly { id: string; title: string; matchedSkillIds?: readonly string[]; domain?: string }[]
  readonly interviews?: readonly { id: string; title: string; topic?: string; skillIds?: readonly string[] }[]
  readonly mistakes?: readonly { id: string; category: string; description: string; conceptId?: string; domain?: string }[]
  readonly decisions?: Readonly<Record<string, 'ACCEPTED' | 'DISMISSED'>>
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'into',
  'using',
  'system',
  'design',
  'data',
  'app',
  'web',
])

function significantTokens(text: string): string[] {
  return normalizeTokens(text).filter((t) => t.length >= 3 && !STOP_WORDS.has(t))
}

function findSharedTokens(a: string, b: string): string[] {
  const aTokens = new Set(significantTokens(a))
  const shared: string[] = []
  for (const token of significantTokens(b)) {
    if (aTokens.has(token) && !shared.includes(token)) {
      shared.push(token)
    }
  }
  return shared
}

/**
 * Discovers cross-workspace knowledge collisions (Section 12) with explicit provenance
 * and accept/dismiss state support.
 */
export function discoverKnowledgeCollisions(
  input: DiscoverKnowledgeCollisionsInput
): readonly KnowledgeCollision[] {
  const collisions: KnowledgeCollision[] = []
  const decisions = input.decisions ?? {}

  const addCollision = (
    pairKind: KnowledgeCollisionPairKind,
    leftRef: KnowledgeCollisionRef,
    rightRef: KnowledgeCollisionRef,
    relationship: KnowledgeRelationType,
    rationale: string,
    provenance: KnowledgeEdgeProvenance,
    sharedTokens: readonly string[]
  ) => {
    const id = `collision_${pairKind.toLowerCase()}_${leftRef.id}_${rightRef.id}`
    const status: CollisionDecisionStatus = decisions[id] ?? 'SUGGESTED'
    collisions.push({
      id,
      pairKind,
      leftRef,
      rightRef,
      relationship,
      rationale,
      provenance,
      sharedTokens,
      status,
    })
  }

  // 1. Academic <-> DSA
  for (const concept of input.academicConcepts ?? []) {
    for (const dsa of input.dsaTopics ?? []) {
      const shared = findSharedTokens(concept.title, dsa.title)
      if (shared.length > 0) {
        addCollision(
          'ACADEMIC_DSA',
          { kind: 'CONCEPT', id: concept.id, title: concept.title },
          { kind: 'DSA_TOPIC', id: dsa.id, title: dsa.title },
          'PREREQUISITE_OF',
          `Academic concept "${concept.title}" overlaps with DSA topic "${dsa.title}" (${shared.join(', ')}).`,
          'INFERRED_SUGGESTION',
          shared
        )
      }
    }
  }

  // 2. Academic <-> Project
  for (const concept of input.academicConcepts ?? []) {
    for (const project of input.projects ?? []) {
      const shared = findSharedTokens(concept.title, `${project.title} ${project.domain ?? ''}`)
      if (shared.length > 0) {
        addCollision(
          'ACADEMIC_PROJECT',
          { kind: 'CONCEPT', id: concept.id, title: concept.title },
          { kind: 'PROJECT', id: project.id, title: project.title },
          'APPLIED_IN_PROJECT',
          `Course concept "${concept.title}" can be applied in project "${project.title}".`,
          'INFERRED_SUGGESTION',
          shared
        )
      }
    }
  }

  // 3. DSA Topic <-> Skill (explicit linkedSkillIds or shared tokens)
  for (const dsa of input.dsaTopics ?? []) {
    for (const skill of input.skills ?? []) {
      const explicitLink = dsa.linkedSkillIds?.includes(skill.id) ?? false
      const shared = findSharedTokens(dsa.title, skill.name)
      if (explicitLink || shared.length > 0) {
        addCollision(
          'DSA_SKILL',
          { kind: 'DSA_TOPIC', id: dsa.id, title: dsa.title },
          { kind: 'SKILL', id: skill.id, title: skill.name },
          'SUPPORTS_SKILL',
          explicitLink
            ? `DSA topic "${dsa.title}" explicitly supports skill "${skill.name}".`
            : `DSA topic "${dsa.title}" aligns with skill "${skill.name}" (${shared.join(', ')}).`,
          explicitLink ? 'VERIFIED_REFERENCE' : 'INFERRED_SUGGESTION',
          shared
        )
      }
    }
  }

  // 4. DSA Mistake <-> Skill
  for (const mistake of input.mistakes ?? []) {
    for (const skill of input.skills ?? []) {
      const explicitLink = mistake.conceptId === skill.id
      const shared = findSharedTokens(`${mistake.category} ${mistake.description}`, skill.name)
      if (explicitLink || shared.length > 0) {
        addCollision(
          'DSA_MISTAKE_SKILL',
          { kind: 'MISTAKE', id: mistake.id, title: mistake.category },
          { kind: 'SKILL', id: skill.id, title: skill.name },
          'REVEALS_MISTAKE',
          explicitLink
            ? `Recorded mistake "${mistake.category}" directly references skill "${skill.name}".`
            : `Mistake "${mistake.category}" relates to skill "${skill.name}" (${shared.join(', ')}).`,
          explicitLink ? 'VERIFIED_REFERENCE' : 'INFERRED_SUGGESTION',
          shared
        )
      }
    }
  }

  // 4. Project <-> Skill
  for (const project of input.projects ?? []) {
    for (const skill of input.skills ?? []) {
      const explicitLink = project.skillIds?.includes(skill.id) ?? false
      const shared = findSharedTokens(`${project.title} ${project.domain ?? ''}`, skill.name)
      if (explicitLink || shared.length > 0) {
        addCollision(
          'PROJECT_SKILL',
          { kind: 'PROJECT', id: project.id, title: project.title },
          { kind: 'SKILL', id: skill.id, title: skill.name },
          'SUPPORTS_SKILL',
          explicitLink
            ? `Project "${project.title}" explicitly exercises skill "${skill.name}".`
            : `Project "${project.title}" aligns with skill "${skill.name}" (${shared.join(', ')}).`,
          explicitLink ? 'VERIFIED_REFERENCE' : 'INFERRED_SUGGESTION',
          shared
        )
      }
    }
  }

  // 5. Skill <-> Job
  for (const skill of input.skills ?? []) {
    for (const job of input.jobs ?? []) {
      const explicitLink = job.requiredSkillIds?.includes(skill.id) ?? false
      const shared = findSharedTokens(skill.name, `${job.title} ${job.domain ?? ''}`)
      if (explicitLink || shared.length > 0) {
        addCollision(
          'SKILL_JOB',
          { kind: 'SKILL', id: skill.id, title: skill.name },
          { kind: 'CAREER_GOAL', id: job.id, title: job.title },
          'ALIGNS_WITH_GOAL',
          explicitLink
            ? `Skill "${skill.name}" is explicitly required for target role "${job.title}".`
            : `Skill "${skill.name}" overlaps with role "${job.title}" (${shared.join(', ')}).`,
          explicitLink ? 'VERIFIED_REFERENCE' : 'INFERRED_SUGGESTION',
          shared
        )
      }
    }
  }

  // 6. ADR <-> Interview
  for (const adr of input.adrs ?? []) {
    for (const interview of input.interviews ?? []) {
      const shared = findSharedTokens(
        `${adr.title} ${adr.tradeOffs ?? ''}`,
        `${interview.title} ${interview.topic ?? ''}`
      )
      if (shared.length > 0) {
        addCollision(
          'ADR_INTERVIEW',
          { kind: 'ADR', id: adr.id, title: adr.title },
          { kind: 'INTERVIEW_PREP', id: interview.id, title: interview.title },
          'VERIFIED_IN_INTERVIEW',
          `ADR "${adr.title}" provides concrete trade-off evidence for interview prep "${interview.title}".`,
          'INFERRED_SUGGESTION',
          shared
        )
      }
    }
  }

  // 7. Mistake <-> Interview
  for (const mistake of input.mistakes ?? []) {
    for (const interview of input.interviews ?? []) {
      const shared = findSharedTokens(
        `${mistake.category} ${mistake.description}`,
        `${interview.title} ${interview.topic ?? ''}`
      )
      if (shared.length > 0) {
        addCollision(
          'MISTAKE_INTERVIEW',
          { kind: 'MISTAKE', id: mistake.id, title: mistake.category },
          { kind: 'INTERVIEW_PREP', id: interview.id, title: interview.title },
          'REVEALS_MISTAKE',
          `Unresolved mistake "${mistake.category}" should be drilled before "${interview.title}".`,
          'INFERRED_SUGGESTION',
          shared
        )
      }
    }
  }

  // 8. Opportunity <-> Project
  for (const opp of input.opportunities ?? []) {
    for (const project of input.projects ?? []) {
      const sharedSkill = (opp.matchedSkillIds ?? []).some((id) =>
        project.skillIds?.includes(id)
      )
      const shared = findSharedTokens(
        `${opp.title} ${opp.domain ?? ''}`,
        `${project.title} ${project.domain ?? ''}`
      )
      if (sharedSkill || shared.length > 0) {
        addCollision(
          'OPPORTUNITY_PROJECT',
          { kind: 'OPPORTUNITY', id: opp.id, title: opp.title },
          { kind: 'PROJECT', id: project.id, title: project.title },
          'REQUIRED_BY_OPPORTUNITY',
          sharedSkill
            ? `Project "${project.title}" shares verified skill requirements with "${opp.title}".`
            : `Project "${project.title}" aligns with opportunity "${opp.title}" (${shared.join(', ')}).`,
          sharedSkill ? 'VERIFIED_REFERENCE' : 'INFERRED_SUGGESTION',
          shared
        )
      }
    }
  }

  return collisions
}

export function applyCollisionDecision(
  collisions: readonly KnowledgeCollision[],
  collisionId: string,
  decision: 'ACCEPTED' | 'DISMISSED'
): readonly KnowledgeCollision[] {
  return collisions.map((c) => (c.id === collisionId ? { ...c, status: decision } : c))
}
