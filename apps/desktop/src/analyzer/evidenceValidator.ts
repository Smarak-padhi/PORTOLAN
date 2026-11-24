/**
 * REBASE-IMPLEMENTATION-002: Assignment Breaker Engine & Grounded Analysis
 * Evidence & Grounding Validator
 *
 * Deterministically verifies cited page numbers, document IDs, and source excerpts
 * against the real document text extracted from the PDF.
 */

import type { PageContext } from './retrieval.js'
import type {
  AssignmentAnalysis,
  EvidenceItem,
  EvidenceClassification,
  EvidenceValidationSummary,
  DeliverableItem,
  RequirementItem,
  ConstraintItem,
  ConceptItem,
  PrerequisiteItem,
  MilestoneItem,
  AmbiguityItem,
  SubmissionDeadlineInfo,
} from './types.js'
import type { AssignmentAnalysisRawOutput } from './schema.js'

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

export type RawEvidenceInput = {
  documentId?: string
  pageNumber?: number
  excerpt?: string
  classification?: EvidenceClassification
  verified?: boolean
}

/**
 * Validates a single evidence item against the actual pages of the document.
 * If the excerpt is found on the claimed page, it is marked verified.
 * If found on a different page, the page number is corrected.
 * If not found anywhere in the document, it is marked unverified.
 */
export function validateEvidenceItem(
  item: RawEvidenceInput,
  expectedDocId: string,
  pages: readonly PageContext[],
  summary: { verified: number; unverified: number; corrected: number }
): EvidenceItem {
  const rawExcerpt = item.excerpt || ''
  const normExcerpt = normalizeText(rawExcerpt)
  const pageNum =
    typeof item.pageNumber === 'number' && Number.isInteger(item.pageNumber) && item.pageNumber >= 1
      ? item.pageNumber
      : 1
  const classification = item.classification || 'inferred'

  if (!normExcerpt || normExcerpt.length < 3) {
    summary.unverified++
    return {
      documentId: expectedDocId,
      pageNumber: pageNum,
      excerpt: rawExcerpt,
      classification: classification === 'explicit' ? 'inferred' : classification,
      verified: false,
    }
  }

  // 1. Check if the excerpt exists on the claimed page
  const claimedPage = pages.find((p) => p.pageNumber === pageNum)
  if (claimedPage) {
    const pageNorm = normalizeText(claimedPage.text)
    if (pageNorm.includes(normExcerpt)) {
      summary.verified++
      return {
        documentId: expectedDocId,
        pageNumber: pageNum,
        excerpt: rawExcerpt,
        classification,
        verified: true,
      }
    }
  }

  // 2. Search other pages to see if the pageNumber was slightly off
  for (const page of pages) {
    if (page.pageNumber === pageNum) continue
    const pageNorm = normalizeText(page.text)
    if (pageNorm.includes(normExcerpt)) {
      summary.verified++
      summary.corrected++
      return {
        documentId: expectedDocId,
        pageNumber: page.pageNumber, // Corrected to actual page
        excerpt: rawExcerpt,
        classification,
        verified: true,
      }
    }
  }

  // 3. Excerpt not found in the document
  summary.unverified++
  return {
    documentId: expectedDocId,
    pageNumber: pageNum,
    excerpt: rawExcerpt,
    classification: classification === 'explicit' ? 'inferred' : classification,
    verified: false,
  }
}

function deduplicateIds<T extends { id?: string }>(
  items: readonly T[] | undefined | null,
  prefix: string
): Array<T & { id: string }> {
  if (!items || !Array.isArray(items)) return []
  const seen = new Set<string>()
  const result: Array<T & { id: string }> = []
  let counter = 1

  for (const item of items) {
    let id = typeof item.id === 'string' ? item.id.trim() : ''
    if (!id || seen.has(id)) {
      id = `${prefix}-${counter}`
      while (seen.has(id)) {
        counter++
        id = `${prefix}-${counter}`
      }
    }
    seen.add(id)
    result.push({ ...item, id })
    counter++
  }
  return result
}

/**
 * Validates, grounds, and calibrates an entire raw AssignmentAnalysis against
 * the true text of the ingested document.
 */
export function groundAndValidateAnalysis(
  raw: AssignmentAnalysisRawOutput,
  expectedDocId: string,
  expectedCourseId: string,
  pages: readonly PageContext[]
): AssignmentAnalysis {
  const summaryCounters = { verified: 0, unverified: 0, corrected: 0 }

  const validateEvidenceList = (list?: readonly RawEvidenceInput[] | null): EvidenceItem[] => {
    if (!list || !Array.isArray(list)) return []
    return list.map((ev) =>
      validateEvidenceItem(ev, expectedDocId, pages, summaryCounters)
    )
  }

  // 1. Deliverables
  const deliverables: DeliverableItem[] = deduplicateIds(raw.deliverables, 'DELIV').map((d) => {
    const validatedEvidence = validateEvidenceList(d.evidence)
    const hasVerifiedExplicit = validatedEvidence.some((e) => e.verified && e.classification === 'explicit')
    return {
      id: d.id,
      title: d.title.trim(),
      description: d.description.trim(),
      submissionFormat: d.submissionFormat?.trim() || null,
      classification: hasVerifiedExplicit ? 'explicit' : 'inferred',
      evidence: validatedEvidence,
    }
  })

  // 2. Requirements
  const requirements: RequirementItem[] = deduplicateIds(raw.requirements, 'REQ').map((r) => {
    const validatedEvidence = validateEvidenceList(r.evidence)
    const hasVerifiedExplicit = validatedEvidence.some((e) => e.verified && e.classification === 'explicit')
    return {
      id: r.id,
      statement: r.statement.trim(),
      category: r.category,
      importance: r.importance || null,
      classification: hasVerifiedExplicit ? 'explicit' : 'inferred',
      evidence: validatedEvidence,
    }
  })

  // 3. Constraints
  const constraints: ConstraintItem[] = deduplicateIds(raw.constraints, 'CONST').map((c) => {
    const validatedEvidence = validateEvidenceList(c.evidence)
    const hasVerifiedExplicit = validatedEvidence.some((e) => e.verified && e.classification === 'explicit')
    return {
      id: c.id,
      type: c.type,
      description: c.description.trim(),
      classification: hasVerifiedExplicit ? 'explicit' : 'inferred',
      evidence: validatedEvidence,
    }
  })

  // 4. Concepts to Learn
  const conceptsToLearn: ConceptItem[] = deduplicateIds(raw.conceptsToLearn, 'CONC').map((c) => ({
    id: c.id,
    name: c.name.trim(),
    whyItMatters: c.whyItMatters.trim(),
    prerequisiteConcepts: c.prerequisiteConcepts.map((p) => p.trim()).filter((p) => p.length > 0),
    evidence: validateEvidenceList(c.evidence),
  }))

  // 5. Prerequisites
  const prerequisites: PrerequisiteItem[] = deduplicateIds(raw.prerequisites, 'PREREQ').map((p) => {
    const validatedEvidence = validateEvidenceList(p.evidence)
    const hasVerifiedExplicit = validatedEvidence.some((e) => e.verified && e.classification === 'explicit')
    return {
      id: p.id,
      topic: p.topic.trim(),
      description: p.description.trim(),
      classification: hasVerifiedExplicit ? 'explicit' : 'inferred',
      evidence: validatedEvidence,
    }
  })

  // 6. Suggested Milestones (CRITICAL INVARIANT: always 'suggested')
  const suggestedMilestones: MilestoneItem[] = deduplicateIds(raw.suggestedMilestones, 'MILE').map((m) => ({
    id: m.id,
    title: m.title.trim(),
    goal: m.goal.trim(),
    description: m.description.trim(),
    completionCriteria: m.completionCriteria.map((c) => c.trim()).filter((c) => c.length > 0),
    relatedDeliverableIds: m.relatedDeliverableIds || [],
    relatedRequirementIds: m.relatedRequirementIds || [],
    classification: 'suggested' as const,
    evidence: validateEvidenceList(m.evidence),
  }))

  // 7. Ambiguities & Questions
  const ambiguities: AmbiguityItem[] = deduplicateIds(raw.ambiguities, 'AMBIG').map((a) => ({
    id: a.id,
    description: a.description.trim(),
    impact: a.impact.trim(),
    suggestedQuestionForInstructor: a.suggestedQuestionForInstructor.trim(),
    evidence: validateEvidenceList(a.evidence),
  }))

  // 8. Submission Deadline
  let submissionDeadline: SubmissionDeadlineInfo | null = null
  const rawDl = raw.overview.submissionDeadline
  if (rawDl && typeof rawDl === 'object' && typeof rawDl.value === 'string' && rawDl.value.trim()) {
    let validatedEv: EvidenceItem | null = null
    if (rawDl.evidence) {
      validatedEv = validateEvidenceItem(
        rawDl.evidence,
        expectedDocId,
        pages,
        summaryCounters
      )
    }
    submissionDeadline = {
      explicit: Boolean(validatedEv?.verified && validatedEv?.classification === 'explicit'),
      value: rawDl.value.trim(),
      evidence: validatedEv,
    }
  }

  // 9. Calibrated Confidence Calculation
  const totalCitations = summaryCounters.verified + summaryCounters.unverified
  const verifiedCitationRatio = totalCitations > 0 ? summaryCounters.verified / totalCitations : 0.5
  const hasDeliverables = deliverables.length > 0 ? 1.0 : 0.0
  const hasRequirements = requirements.length >= 2 ? 1.0 : requirements.length === 1 ? 0.5 : 0.0
  const hasOverview = raw.overview.summary.length >= 20 ? 1.0 : 0.5

  const rawScore =
    0.4 * verifiedCitationRatio +
    0.25 * hasDeliverables +
    0.25 * hasRequirements +
    0.1 * hasOverview

  const confidenceScore = Math.min(Math.max(Math.round(rawScore * 100) / 100, 0.0), 1.0)

  const validationSummary: EvidenceValidationSummary = {
    totalCitations,
    verifiedCitations: summaryCounters.verified,
    unverifiedCitations: summaryCounters.unverified,
    correctedPageCitations: summaryCounters.corrected,
  }

  const confidenceRationale =
    `Calibrated score (${Math.round(confidenceScore * 100)}%): ` +
    `${summaryCounters.verified}/${totalCitations} citations verified against source text, ` +
    `${deliverables.length} deliverables extracted, ` +
    `${requirements.length} requirements grounded, ` +
    `${suggestedMilestones.length} milestones suggested.`

  return {
    version: '1.0.0',
    documentId: expectedDocId,
    courseId: expectedCourseId,
    overview: {
      assignmentTitle: raw.overview.assignmentTitle.trim(),
      summary: raw.overview.summary.trim(),
      assignmentType: raw.overview.assignmentType?.trim() || null,
      courseId: expectedCourseId,
      courseCode: raw.overview.courseCode?.trim() || null,
      confidenceScore,
      confidenceRationale,
      submissionDeadline,
    },
    deliverables,
    requirements,
    constraints,
    conceptsToLearn,
    prerequisites,
    suggestedMilestones,
    ambiguities,
    metadata: {
      analyzedAt: raw.metadata.analyzedAt || new Date().toISOString(),
      modelUsed: raw.metadata.modelUsed || 'local-ai',
      totalSourcePages: pages.length,
      validationSummary,
    },
  }
}
