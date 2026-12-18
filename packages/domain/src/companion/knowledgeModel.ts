/**
 * Portolan Companion Knowledge Graph & Engineering Knowledge State Model
 *
 * Pure, zero-dependency domain model (Section 6 & Section 7).
 */

import {
  computeVerifiedEvidenceLevel,
  detectCrutchVelocity,
  type ConceptNode,
  type DemonstratedAbility,
  type EvidenceOverrideRecord,
  type LearningEvidenceLevel,
  type MistakeRecord,
  type SkillRecord,
} from './types.js'

export const KNOWLEDGE_ENTITY_KINDS = [
  'LEARNER_PROFILE',
  'COURSE',
  'DOCUMENT',
  'CONCEPT',
  'FLASHCARD',
  'STUDY_SESSION',
  'ASSESSMENT',
  'SKILL',
  'EVIDENCE',
  'MISTAKE',
  'DSA_TOPIC',
  'DSA_PROBLEM',
  'PROJECT',
  'ADR',
  'WALKTHROUGH',
  'OPPORTUNITY',
  'CAREER_GOAL',
  'ROADMAP_MILESTONE',
  'RESUME_VERSION',
  'INTERVIEW_PREP',
  'PERSONAL_MEMORY',
] as const

export type KnowledgeEntityKind = (typeof KNOWLEDGE_ENTITY_KINDS)[number]

export const KNOWLEDGE_RELATION_TYPES = [
  'PREREQUISITE_OF',
  'SUPPORTS_SKILL',
  'EVIDENCED_BY',
  'REVEALS_MISTAKE',
  'APPLIED_IN_PROJECT',
  'JUSTIFIED_BY_ADR',
  'REQUIRED_BY_OPPORTUNITY',
  'ALIGNS_WITH_GOAL',
  'VERIFIED_IN_INTERVIEW',
  'RECALLED_BY_MEMORY',
] as const

export type KnowledgeRelationType = (typeof KNOWLEDGE_RELATION_TYPES)[number]

export type KnowledgeEdgeProvenance =
  | 'VERIFIED_REFERENCE'
  | 'USER_CREATED'
  | 'INFERRED_SUGGESTION'

export interface KnowledgeNode {
  readonly id: string
  readonly kind: KnowledgeEntityKind
  readonly label: string
  readonly summary?: string
  readonly sourceRef?: string
  readonly domain?: string
  readonly updatedAt?: string
  readonly metadata?: Readonly<Record<string, string | number | boolean>>
}

export interface KnowledgeEdge {
  readonly id: string
  readonly sourceId: string
  readonly targetId: string
  readonly relation: KnowledgeRelationType
  readonly provenance: KnowledgeEdgeProvenance
  readonly confidence?: number
  readonly rationale?: string
  readonly createdAt?: string
}

export interface KnowledgeGraphProjection {
  readonly nodes: readonly KnowledgeNode[]
  readonly edges: readonly KnowledgeEdge[]
  readonly depthApplied: number
  readonly truncated: boolean
  readonly totalAvailableNodes: number
}

export interface KnowledgeTraversalNeighbor {
  readonly node: KnowledgeNode
  readonly depth: number
  readonly viaEdgeId: string
  readonly viaRelation: KnowledgeRelationType
  readonly provenance: KnowledgeEdgeProvenance
}

export interface KnowledgeTraversalResult {
  readonly startNodeId: string
  readonly root: KnowledgeNode | null
  readonly maxDepthApplied: number
  readonly neighbors: readonly KnowledgeTraversalNeighbor[]
  readonly edges: readonly KnowledgeEdge[]
  readonly truncated: boolean
}

const MAX_GRAPH_DEPTH = 3
const DEFAULT_GRAPH_DEPTH = 2
const MAX_GRAPH_NODES = 200
const DEFAULT_GRAPH_NODES = 50

function clampDepth(depth?: number): number {
  if (depth === undefined || !Number.isFinite(depth)) return DEFAULT_GRAPH_DEPTH
  return Math.max(1, Math.min(MAX_GRAPH_DEPTH, Math.floor(depth)))
}

function clampMaxNodes(maxNodes?: number, fallback = DEFAULT_GRAPH_NODES): number {
  if (maxNodes === undefined || !Number.isFinite(maxNodes)) return fallback
  return Math.max(1, Math.min(MAX_GRAPH_NODES, Math.floor(maxNodes)))
}

/**
 * Builds a bounded knowledge graph projection (max depth 3, bounded node count).
 * Drops dangling edges and optionally excludes inferred suggestions.
 */
export function buildKnowledgeGraphProjection(params: {
  readonly nodes: readonly KnowledgeNode[]
  readonly edges: readonly KnowledgeEdge[]
  readonly focusNodeId?: string
  readonly maxDepth?: number
  readonly maxNodes?: number
  readonly includeInferred?: boolean
}): KnowledgeGraphProjection {
  const depthApplied = clampDepth(params.maxDepth)
  const maxNodes = clampMaxNodes(params.maxNodes, DEFAULT_GRAPH_NODES)
  const includeInferred = params.includeInferred ?? true

  const nodeMap = new Map<string, KnowledgeNode>()
  for (const node of params.nodes) {
    if (!nodeMap.has(node.id)) {
      nodeMap.set(node.id, node)
    }
  }

  const validEdges = params.edges.filter(
    (edge) =>
      nodeMap.has(edge.sourceId) &&
      nodeMap.has(edge.targetId) &&
      (includeInferred || edge.provenance !== 'INFERRED_SUGGESTION')
  )

  if (params.focusNodeId !== undefined) {
    const traversal = traverseKnowledgeNeighbors({
      nodes: Array.from(nodeMap.values()),
      edges: validEdges,
      startNodeId: params.focusNodeId,
      maxDepth: depthApplied,
      maxNodes,
    })

    const collectedNodes = traversal.root
      ? [traversal.root, ...traversal.neighbors.map((n) => n.node)]
      : []

    return {
      nodes: collectedNodes,
      edges: traversal.edges,
      depthApplied: traversal.maxDepthApplied,
      truncated: traversal.truncated,
      totalAvailableNodes: nodeMap.size,
    }
  }

  const allNodes = Array.from(nodeMap.values())
  const truncated = allNodes.length > maxNodes
  const selectedNodes = allNodes.slice(0, maxNodes)
  const selectedIds = new Set(selectedNodes.map((n) => n.id))
  const selectedEdges = validEdges.filter(
    (e) => selectedIds.has(e.sourceId) && selectedIds.has(e.targetId)
  )

  return {
    nodes: selectedNodes,
    edges: selectedEdges,
    depthApplied,
    truncated,
    totalAvailableNodes: nodeMap.size,
  }
}

/**
 * Traverses neighbors of a starting node via BFS with a hard depth cap of 3 and bounded node count.
 */
export function traverseKnowledgeNeighbors(params: {
  readonly nodes: readonly KnowledgeNode[]
  readonly edges: readonly KnowledgeEdge[]
  readonly startNodeId: string
  readonly maxDepth?: number
  readonly maxNodes?: number
  readonly relationFilter?: readonly KnowledgeRelationType[]
  readonly provenanceFilter?: readonly KnowledgeEdgeProvenance[]
}): KnowledgeTraversalResult {
  const maxDepthApplied = clampDepth(params.maxDepth)
  const maxNodes = clampMaxNodes(params.maxNodes, 30)

  const nodeMap = new Map<string, KnowledgeNode>()
  for (const node of params.nodes) {
    if (!nodeMap.has(node.id)) {
      nodeMap.set(node.id, node)
    }
  }

  const root = nodeMap.get(params.startNodeId) ?? null
  if (!root) {
    return {
      startNodeId: params.startNodeId,
      root: null,
      maxDepthApplied,
      neighbors: [],
      edges: [],
      truncated: false,
    }
  }

  const relationSet = params.relationFilter ? new Set(params.relationFilter) : null
  const provenanceSet = params.provenanceFilter ? new Set(params.provenanceFilter) : null

  const filteredEdges = params.edges.filter((edge) => {
    if (!nodeMap.has(edge.sourceId) || !nodeMap.has(edge.targetId)) return false
    if (relationSet && !relationSet.has(edge.relation)) return false
    if (provenanceSet && !provenanceSet.has(edge.provenance)) return false
    return true
  })

  const adjacency = new Map<string, { neighborId: string; edge: KnowledgeEdge }[]>()
  for (const edge of filteredEdges) {
    const forward = adjacency.get(edge.sourceId) ?? []
    forward.push({ neighborId: edge.targetId, edge })
    adjacency.set(edge.sourceId, forward)

    if (edge.targetId !== edge.sourceId) {
      const backward = adjacency.get(edge.targetId) ?? []
      backward.push({ neighborId: edge.sourceId, edge })
      adjacency.set(edge.targetId, backward)
    }
  }

  const visited = new Set<string>([root.id])
  const queue: { id: string; depth: number }[] = [{ id: root.id, depth: 0 }]
  const neighbors: KnowledgeTraversalNeighbor[] = []
  let truncated = false

  while (queue.length > 0) {
    const current = queue.shift()!
    if (current.depth >= maxDepthApplied) continue

    const links = adjacency.get(current.id) ?? []
    for (const link of links) {
      if (visited.has(link.neighborId)) continue
      if (visited.size >= maxNodes) {
        truncated = true
        break
      }

      const neighborNode = nodeMap.get(link.neighborId)
      if (!neighborNode) continue

      visited.add(link.neighborId)
      const nextDepth = current.depth + 1
      neighbors.push({
        node: neighborNode,
        depth: nextDepth,
        viaEdgeId: link.edge.id,
        viaRelation: link.edge.relation,
        provenance: link.edge.provenance,
      })
      queue.push({ id: link.neighborId, depth: nextDepth })
    }

    if (truncated) break
  }

  const inducedEdges = filteredEdges.filter(
    (edge) => visited.has(edge.sourceId) && visited.has(edge.targetId)
  )

  return {
    startNodeId: params.startNodeId,
    root,
    maxDepthApplied,
    neighbors,
    edges: inducedEdges,
    truncated,
  }
}

export type PrerequisiteReadiness = 'READY' | 'PARTIAL' | 'BLOCKED' | 'UNKNOWN'
export type KnowledgeUncertainty = 'LOW' | 'MEDIUM' | 'HIGH'

export interface EngineeringKnowledgeStateItem {
  readonly skillId: string
  readonly skillName: string
  readonly domain: string
  readonly verifiedLevel: LearningEvidenceLevel
  readonly effectiveLevel: LearningEvidenceLevel
  readonly attemptCount: number
  readonly unassistedPassCount: number
  readonly assistedPassCount: number
  readonly weakObservationCount: number
  readonly failCount: number
  readonly crutchVelocityDetected: boolean
  readonly contradictoryEvidence: boolean
  readonly contradictionReasons: readonly string[]
  readonly prerequisiteReadiness: PrerequisiteReadiness
  readonly missingPrerequisites: readonly string[]
  readonly uncertainty: KnowledgeUncertainty
  readonly uncertaintyReasons: readonly string[]
  readonly lastAssessedAt: string | null
}

const EVIDENCE_RANK: Record<LearningEvidenceLevel, number> = {
  EXPOSED: 0,
  RECOGNIZED: 1,
  RECALLED: 2,
  GUIDED_SOLVED: 3,
  INDEPENDENTLY_DEMONSTRATED: 4,
  EXPLAINED: 5,
  RETAINED: 6,
  APPLIED_UNFAMILIAR: 7,
}

/**
 * Builds an honest, evidence-grounded Engineering Knowledge State for each skill.
 * Never merges weak/assisted/failed observations into mastery.
 */
export function buildEngineeringKnowledgeState(params: {
  readonly skills: readonly SkillRecord[]
  readonly demonstrations: readonly DemonstratedAbility[]
  readonly concepts?: readonly ConceptNode[]
  readonly mistakes?: readonly MistakeRecord[]
  readonly overrides?: readonly EvidenceOverrideRecord[]
}): readonly EngineeringKnowledgeStateItem[] {
  const skillMap = new Map<string, SkillRecord>()
  for (const skill of params.skills) {
    skillMap.set(skill.id, skill)
  }

  for (const demo of params.demonstrations) {
    if (!skillMap.has(demo.skillId)) {
      skillMap.set(demo.skillId, {
        id: demo.skillId,
        name: demo.skillName ?? demo.skillId,
        domain: demo.domain ?? 'General',
        evidenceLevel: 'EXPOSED',
      })
    }
  }

  const demosBySkill = new Map<string, DemonstratedAbility[]>()
  for (const demo of params.demonstrations) {
    const list = demosBySkill.get(demo.skillId) ?? []
    list.push(demo)
    demosBySkill.set(demo.skillId, list)
  }

  const verifiedLevelBySkill = new Map<string, LearningEvidenceLevel>()
  for (const [skillId] of skillMap) {
    const skillDemos = demosBySkill.get(skillId) ?? []
    verifiedLevelBySkill.set(skillId, computeVerifiedEvidenceLevel(skillDemos))
  }

  const activeOverrides = new Map<string, EvidenceOverrideRecord>()
  for (const override of params.overrides ?? []) {
    if (!override.revertedAt) {
      activeOverrides.set(override.skillId, override)
    }
  }

  const conceptById = new Map<string, ConceptNode>()
  const conceptByTitle = new Map<string, ConceptNode>()
  for (const concept of params.concepts ?? []) {
    conceptById.set(concept.id, concept)
    conceptByTitle.set(concept.title.trim().toLowerCase(), concept)
  }

  const results: EngineeringKnowledgeStateItem[] = []

  for (const skill of skillMap.values()) {
    const skillDemos = demosBySkill.get(skill.id) ?? []
    const verifiedLevel = verifiedLevelBySkill.get(skill.id) ?? 'EXPOSED'
    const activeOverride = activeOverrides.get(skill.id)
    const effectiveLevel = activeOverride ? activeOverride.overriddenLevel : verifiedLevel

    const unassistedPasses = skillDemos.filter(
      (d) => d.outcome === 'PASS' && d.assistanceLevel === 0
    )
    const assistedPasses = skillDemos.filter(
      (d) => d.outcome === 'PASS' && d.assistanceLevel > 0
    )
    const fails = skillDemos.filter((d) => d.outcome === 'FAIL')
    const partials = skillDemos.filter((d) => d.outcome === 'PARTIAL')
    const weakObservationCount = assistedPasses.length + fails.length + partials.length

    const unassistedAttempts = skillDemos.filter((d) => d.assistanceLevel === 0)
    const assistedAttempts = skillDemos.filter((d) => d.assistanceLevel > 0)
    const assistedAccuracy =
      assistedAttempts.length > 0 ? assistedPasses.length / assistedAttempts.length : 0
    const delayedUnassisted = unassistedAttempts.filter(
      (d) => (d.delayDaysSinceExposure ?? 0) >= 7
    )
    const unassistedDelayedRecall =
      delayedUnassisted.length > 0
        ? delayedUnassisted.filter((d) => d.outcome === 'PASS').length / delayedUnassisted.length
        : unassistedAttempts.length > 0
        ? unassistedPasses.length / unassistedAttempts.length
        : 1

    const crutchVelocityDetected =
      assistedAttempts.length > 0 &&
      unassistedAttempts.length > 0 &&
      detectCrutchVelocity({ assistedAccuracy, unassistedDelayedRecall })

    const relatedConcept =
      conceptById.get(skill.id) ?? conceptByTitle.get(skill.name.trim().toLowerCase())

    const unresolvedMistakes = (params.mistakes ?? []).filter(
      (m) =>
        !m.resolvedUnassisted &&
        (m.conceptId === skill.id || (relatedConcept && m.conceptId === relatedConcept.id))
    )

    const contradictionReasons: string[] = []
    const unassistedFails = fails.filter((d) => d.assistanceLevel === 0)

    if (
      EVIDENCE_RANK[verifiedLevel] >= EVIDENCE_RANK.INDEPENDENTLY_DEMONSTRATED &&
      unassistedFails.length > 0
    ) {
      contradictionReasons.push(
        `Verified at ${verifiedLevel} but has ${unassistedFails.length} unassisted FAIL attempt(s).`
      )
    }

    if (crutchVelocityDetected) {
      contradictionReasons.push(
        'Crutch velocity detected: high assisted accuracy paired with weak unassisted recall.'
      )
    }

    if (unresolvedMistakes.length > 0 && EVIDENCE_RANK[verifiedLevel] >= EVIDENCE_RANK.RECALLED) {
      contradictionReasons.push(
        `${unresolvedMistakes.length} unresolved mistake(s) linked to this skill.`
      )
    }

    if (
      activeOverride &&
      EVIDENCE_RANK[activeOverride.overriddenLevel] > EVIDENCE_RANK[verifiedLevel]
    ) {
      contradictionReasons.push(
        `Manual override (${activeOverride.overriddenLevel}) exceeds verified evidence (${verifiedLevel}).`
      )
    }

    if ((skill.confidenceCalibrationGap ?? 0) >= 0.35) {
      contradictionReasons.push(
        `Confidence calibration gap (${Math.round((skill.confidenceCalibrationGap ?? 0) * 100)}%) indicates over/under-estimation.`
      )
    }

    const contradictoryEvidence = contradictionReasons.length > 0

    let prerequisiteReadiness: PrerequisiteReadiness = 'UNKNOWN'
    const missingPrerequisites: string[] = []

    if (relatedConcept) {
      if (relatedConcept.prerequisites.length === 0) {
        prerequisiteReadiness = 'READY'
      } else {
        let readyCount = 0
        for (const prereqId of relatedConcept.prerequisites) {
          const prereqLevel =
            verifiedLevelBySkill.get(prereqId) ?? skillMap.get(prereqId)?.evidenceLevel ?? 'EXPOSED'
          if (EVIDENCE_RANK[prereqLevel] >= EVIDENCE_RANK.INDEPENDENTLY_DEMONSTRATED) {
            readyCount += 1
          } else {
            const prereqTitle =
              skillMap.get(prereqId)?.name ?? conceptById.get(prereqId)?.title ?? prereqId
            missingPrerequisites.push(prereqTitle)
          }
        }
        if (readyCount === relatedConcept.prerequisites.length) {
          prerequisiteReadiness = 'READY'
        } else if (readyCount > 0) {
          prerequisiteReadiness = 'PARTIAL'
        } else {
          prerequisiteReadiness = 'BLOCKED'
        }
      }
    }

    const uncertaintyReasons: string[] = []
    if (skillDemos.length === 0) {
      uncertaintyReasons.push('No recorded assessment or practice demonstrations yet.')
    }
    if (contradictoryEvidence) {
      uncertaintyReasons.push('Contradictory evidence signals require re-verification.')
    }
    if (
      skillDemos.length > 0 &&
      unassistedPasses.length === 0 &&
      EVIDENCE_RANK[verifiedLevel] <= EVIDENCE_RANK.GUIDED_SOLVED
    ) {
      uncertaintyReasons.push('No unassisted PASS demonstration recorded.')
    }
    if (skillDemos.length === 1) {
      uncertaintyReasons.push('Single observation only; delayed retention not yet verified.')
    }
    if (
      unassistedPasses.length > 0 &&
      !unassistedPasses.some((d) => (d.delayDaysSinceExposure ?? 0) >= 7)
    ) {
      uncertaintyReasons.push('No delayed (>=7 days) unassisted retention check recorded.')
    }
    if (prerequisiteReadiness === 'BLOCKED') {
      uncertaintyReasons.push('One or more prerequisites lack independent demonstration.')
    }

    let uncertainty: KnowledgeUncertainty = 'LOW'
    if (
      skillDemos.length === 0 ||
      contradictoryEvidence ||
      unassistedPasses.length === 0
    ) {
      uncertainty = 'HIGH'
    } else if (
      skillDemos.length < 2 ||
      !unassistedPasses.some((d) => (d.delayDaysSinceExposure ?? 0) >= 7) ||
      prerequisiteReadiness === 'BLOCKED'
    ) {
      uncertainty = 'MEDIUM'
    }

    const lastAssessedAt =
      skillDemos.length > 0
        ? [...skillDemos]
            .map((d) => d.verifiedAt)
            .sort((a, b) => b.localeCompare(a))[0] ?? null
        : skill.lastDemonstratedAt ?? null

    results.push({
      skillId: skill.id,
      skillName: skill.name,
      domain: skill.domain,
      verifiedLevel,
      effectiveLevel,
      attemptCount: skillDemos.length,
      unassistedPassCount: unassistedPasses.length,
      assistedPassCount: assistedPasses.length,
      weakObservationCount,
      failCount: fails.length,
      crutchVelocityDetected,
      contradictoryEvidence,
      contradictionReasons,
      prerequisiteReadiness,
      missingPrerequisites,
      uncertainty,
      uncertaintyReasons,
      lastAssessedAt,
    })
  }

  return results
}
