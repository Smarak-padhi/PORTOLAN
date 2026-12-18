/**
 * Portolan Academic — University & Syllabus Intelligence
 *
 * Pure TypeScript domain models and deterministic parser/linker/sequence builder.
 * Strictly zero Electron, Node.js, SQLite, or AI-SDK dependencies.
 *
 * Invariants:
 * - Explicitly separates VERIFIED_SYLLABUS, EXTRACTED_SUGGESTION, and USER_CORRECTION.
 * - Never invents missing units, topics, or exams when absent from rawText.
 * - Study sequence construction never promotes LearningEvidenceLevel on passive/guided stages.
 */

import type { LearningEvidenceLevel } from '../companion/types.js'
import { DSA_CURRICULUM_TOPICS } from '../dsa/curriculum.js'
import { STARTER_PROJECT_CATALOGUE } from '../projects/catalogue.js'

export type SyllabusProvenance =
  | 'VERIFIED_SYLLABUS'
  | 'EXTRACTED_SUGGESTION'
  | 'USER_CORRECTION'

export type SyllabusSourceFormat = 'MARKDOWN' | 'TEXT' | 'PDF_TEXT'

export type SyllabusAssessmentKind =
  | 'EXAM'
  | 'MIDTERM'
  | 'FINAL'
  | 'LAB'
  | 'ASSIGNMENT'
  | 'PROJECT'
  | 'QUIZ'
  | 'OTHER'

export interface SyllabusTopic {
  readonly id: string
  readonly unitId: string
  readonly title: string
  readonly provenance: SyllabusProvenance
  readonly keywords: readonly string[]
  readonly linkedDsaTopicIds?: readonly string[]
  readonly linkedProjectIds?: readonly string[]
  readonly linkedCareerTopics?: readonly string[]
}

export interface SyllabusUnit {
  readonly id: string
  readonly unitNumber?: number
  readonly title: string
  readonly hours?: number
  readonly topics: readonly SyllabusTopic[]
  readonly provenance: SyllabusProvenance
}

export interface SyllabusAssessmentComponent {
  readonly id: string
  readonly name: string
  readonly weightPercent?: number
  readonly kind: SyllabusAssessmentKind
  readonly dateIso?: string
  readonly provenance: SyllabusProvenance
}

export interface UniversitySyllabus {
  readonly id: string
  readonly courseCode?: string
  readonly courseTitle: string
  readonly university?: string
  readonly programme?: string
  readonly semester?: string
  readonly sourceFormat: SyllabusSourceFormat
  readonly provenance: SyllabusProvenance
  readonly units: readonly SyllabusUnit[]
  readonly assessments: readonly SyllabusAssessmentComponent[]
  readonly rawExcerpts: readonly string[]
  readonly parsedAt: string
}

export interface SyllabusImportPreview {
  readonly syllabus: UniversitySyllabus
  readonly unitCount: number
  readonly topicCount: number
  readonly assessmentCount: number
  readonly verifiedCount: number
  readonly extractedSuggestionCount: number
  readonly userCorrectionCount: number
  readonly missingSections: readonly ('UNITS' | 'ASSESSMENTS' | 'COURSE_CODE')[]
  readonly warnings: readonly string[]
  readonly requiresUserConfirmation: boolean
}

export interface ParseSyllabusMetadata {
  readonly id?: string
  readonly courseCode?: string
  readonly courseTitle?: string
  readonly university?: string
  readonly programme?: string
  readonly semester?: string
  readonly sourceFormat?: SyllabusSourceFormat
  readonly verifiedByUser?: boolean
  readonly parsedAt?: string
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'item'
}

function extractKeywords(text: string): readonly string[] {
  const stopWords = new Set([
    'and',
    'the',
    'for',
    'with',
    'into',
    'from',
    'using',
    'introduction',
    'basics',
    'overview',
    'unit',
    'module',
    'chapter',
    'week',
    'of',
    'in',
    'to',
    'on',
    'a',
    'an',
  ])
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stopWords.has(t))
  return Array.from(new Set(tokens))
}

function detectAssessmentKind(label: string): SyllabusAssessmentKind {
  const lower = label.toLowerCase()
  if (lower.includes('midterm') || lower.includes('mid-sem') || lower.includes('mid sem')) return 'MIDTERM'
  if (lower.includes('final') || lower.includes('end-sem') || lower.includes('end sem')) return 'FINAL'
  if (lower.includes('quiz')) return 'QUIZ'
  if (lower.includes('lab') || lower.includes('practical')) return 'LAB'
  if (lower.includes('project')) return 'PROJECT'
  if (lower.includes('assignment') || lower.includes('homework') || lower.includes('hw')) return 'ASSIGNMENT'
  if (lower.includes('exam') || lower.includes('test')) return 'EXAM'
  return 'OTHER'
}

const UNIT_HEADER_REGEX =
  /^(?:#{1,4}\s*)?(?:unit|module|chapter|week|part)\s+(\d+)\s*[:.\-–]?\s*(.+)$/i
const NUMBERED_HEADING_REGEX = /^(?:#{1,4}\s+)?(\d+)\.\s+([A-Z][^\n]{2,})$/
const ASSESSMENT_LINE_REGEX =
  /^(?:[-*•]\s*)?(.{2,60}?)\s*(?::|-|–|\()\s*(\d{1,3})\s*%\s*\)?(?:\s*[-–(]\s*(\d{4}-\d{2}-\d{2})\)?)?$/i
const COURSE_CODE_REGEX = /\b([A-Z]{2,5}[-\s]?\d{3,4}[A-Z]?)\b/

export function parseSyllabusDocument(
  rawText: string,
  metadata: ParseSyllabusMetadata = {}
): SyllabusImportPreview {
  const normalized = rawText.replace(/\r\n?/g, '\n').trim()
  const lines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0)

  const defaultProvenance: SyllabusProvenance = metadata.verifiedByUser
    ? 'VERIFIED_SYLLABUS'
    : 'EXTRACTED_SUGGESTION'

  let detectedCourseCode = metadata.courseCode?.trim() || undefined
  let detectedCourseTitle = metadata.courseTitle?.trim() || undefined

  const units: SyllabusUnit[] = []
  const assessments: SyllabusAssessmentComponent[] = []
  const rawExcerpts: string[] = []

  let currentUnit: {
    id: string
    unitNumber?: number
    title: string
    hours?: number
    topics: SyllabusTopic[]
  } | null = null
  let inAssessmentSection = false
  let hasExplicitUnitHeader = false

  const flushUnit = () => {
    if (!currentUnit) return
    units.push({
      id: currentUnit.id,
      ...(currentUnit.unitNumber !== undefined ? { unitNumber: currentUnit.unitNumber } : {}),
      title: currentUnit.title,
      ...(currentUnit.hours !== undefined ? { hours: currentUnit.hours } : {}),
      topics: currentUnit.topics,
      provenance: defaultProvenance,
    })
    currentUnit = null
  }

  for (const line of lines) {
    const cleanHeading = line.replace(/^#{1,6}\s*/, '').trim()

    if (!detectedCourseTitle && /^#\s+/.test(line)) {
      detectedCourseTitle = cleanHeading
    }

    if (!detectedCourseCode) {
      const codeMatch = cleanHeading.match(COURSE_CODE_REGEX)
      if (codeMatch) {
        detectedCourseCode = codeMatch[1]!.replace(/\s+/, ' ')
      }
    }

    if (/^(?:#{1,4}\s*)?(?:assessment|evaluation|grading|exams?|scheme)\b/i.test(line)) {
      flushUnit()
      inAssessmentSection = true
      rawExcerpts.push(line)
      continue
    }

    const explicitUnitMatch = line.match(UNIT_HEADER_REGEX)
    if (explicitUnitMatch) {
      hasExplicitUnitHeader = true
      inAssessmentSection = false
    }
    const unitMatch =
      explicitUnitMatch ??
      (!hasExplicitUnitHeader && !inAssessmentSection ? line.match(NUMBERED_HEADING_REGEX) : null)
    if (unitMatch && !inAssessmentSection) {
      flushUnit()
      const unitNumber = Number(unitMatch[1])
      let titlePart = (unitMatch[2] ?? '').trim()
      let hours: number | undefined
      const hoursMatch = titlePart.match(/\((\d+)\s*(?:hrs?|hours?)\)/i)
      if (hoursMatch) {
        hours = Number(hoursMatch[1])
        titlePart = titlePart.replace(hoursMatch[0], '').trim()
      }
      const unitId = `unit-${unitNumber}-${slugify(titlePart)}`
      currentUnit = {
        id: unitId,
        ...(Number.isFinite(unitNumber) ? { unitNumber } : {}),
        title: titlePart || `Unit ${unitNumber}`,
        ...(hours !== undefined ? { hours } : {}),
        topics: [],
      }
      rawExcerpts.push(line)
      continue
    }

    const assessMatch = line.match(ASSESSMENT_LINE_REGEX)
    if (
      assessMatch &&
      (inAssessmentSection ||
        /exam|midterm|final|quiz|lab|assignment|project|test/i.test(assessMatch[1]!))
    ) {
      const name = assessMatch[1]!.trim()
      const weight = Number(assessMatch[2])
      const dateIso = assessMatch[3]?.trim()
      if (weight > 0 && weight <= 100) {
        assessments.push({
          id: `assess-${assessments.length + 1}-${slugify(name)}`,
          name,
          weightPercent: weight,
          kind: detectAssessmentKind(name),
          ...(dateIso ? { dateIso } : {}),
          provenance: defaultProvenance,
        })
        rawExcerpts.push(line)
        continue
      }
    }

    if (currentUnit && !inAssessmentSection) {
      const bulletStripped = line.replace(/^[-*•]\s*/, '').trim()
      if (!bulletStripped) continue
      // Split comma/semicolon-separated topic lists on a single line
      const parts = bulletStripped
        .split(/[;,]/)
        .map((p) => p.trim())
        .filter((p) => p.length >= 2)
      for (const part of parts) {
        currentUnit.topics.push({
          id: `${currentUnit.id}-topic-${currentUnit.topics.length + 1}-${slugify(part)}`,
          unitId: currentUnit.id,
          title: part,
          provenance: defaultProvenance,
          keywords: extractKeywords(part),
        })
      }
      rawExcerpts.push(line)
    }
  }

  flushUnit()

  const missingSections: ('UNITS' | 'ASSESSMENTS' | 'COURSE_CODE')[] = []
  const warnings: string[] = []
  if (units.length === 0) {
    missingSections.push('UNITS')
    warnings.push('No syllabus units were detected in the provided text; none were invented.')
  }
  if (assessments.length === 0) {
    missingSections.push('ASSESSMENTS')
    warnings.push('No exam or assessment components were detected in the provided text; none were invented.')
  }
  if (!detectedCourseCode) {
    missingSections.push('COURSE_CODE')
  }

  const topicCount = units.reduce((acc, u) => acc + u.topics.length, 0)
  const university = metadata.university?.trim()
  const programme = metadata.programme?.trim()
  const semester = metadata.semester?.trim()
  const syllabus: UniversitySyllabus = {
    id: metadata.id ?? `syllabus-${slugify(detectedCourseCode ?? detectedCourseTitle ?? 'untitled')}`,
    ...(detectedCourseCode ? { courseCode: detectedCourseCode } : {}),
    courseTitle: detectedCourseTitle || 'Untitled Course Syllabus',
    ...(university ? { university } : {}),
    ...(programme ? { programme } : {}),
    ...(semester ? { semester } : {}),
    sourceFormat: metadata.sourceFormat ?? 'TEXT',
    provenance: defaultProvenance,
    units,
    assessments,
    rawExcerpts: rawExcerpts.slice(0, 40),
    parsedAt: metadata.parsedAt ?? new Date().toISOString(),
  }

  const counts = countProvenance(syllabus)

  return {
    syllabus,
    unitCount: units.length,
    topicCount,
    assessmentCount: assessments.length,
    ...counts,
    missingSections,
    warnings,
    requiresUserConfirmation: !metadata.verifiedByUser,
  }
}

function countProvenance(syllabus: UniversitySyllabus): {
  verifiedCount: number
  extractedSuggestionCount: number
  userCorrectionCount: number
} {
  let verifiedCount = 0
  let extractedSuggestionCount = 0
  let userCorrectionCount = 0

  const bump = (p: SyllabusProvenance) => {
    if (p === 'VERIFIED_SYLLABUS') verifiedCount += 1
    else if (p === 'EXTRACTED_SUGGESTION') extractedSuggestionCount += 1
    else userCorrectionCount += 1
  }

  for (const unit of syllabus.units) {
    bump(unit.provenance)
    for (const topic of unit.topics) {
      bump(topic.provenance)
    }
  }
  for (const assess of syllabus.assessments) {
    bump(assess.provenance)
  }
  return { verifiedCount, extractedSuggestionCount, userCorrectionCount }
}

export function applySyllabusUserCorrection(
  syllabus: UniversitySyllabus,
  correction: {
    readonly courseTitle?: string
    readonly courseCode?: string
    readonly updatedUnits?: readonly SyllabusUnit[]
    readonly updatedAssessments?: readonly SyllabusAssessmentComponent[]
  }
): UniversitySyllabus {
  const nextCourseCode = correction.courseCode ?? syllabus.courseCode
  return {
    ...syllabus,
    courseTitle: correction.courseTitle ?? syllabus.courseTitle,
    ...(nextCourseCode !== undefined ? { courseCode: nextCourseCode } : {}),
    provenance: 'USER_CORRECTION',
    units: (correction.updatedUnits ?? syllabus.units).map((u) => ({
      ...u,
      provenance: correction.updatedUnits ? 'USER_CORRECTION' : u.provenance,
      topics: u.topics.map((t) => ({
        ...t,
        provenance: correction.updatedUnits ? 'USER_CORRECTION' : t.provenance,
      })),
    })),
    assessments: (correction.updatedAssessments ?? syllabus.assessments).map((a) => ({
      ...a,
      provenance: correction.updatedAssessments ? 'USER_CORRECTION' : a.provenance,
    })),
  }
}

const CAREER_KEYWORD_MAP: ReadonlyArray<{ readonly tag: string; readonly keywords: readonly string[] }> = [
  { tag: 'OS_CONCURRENCY', keywords: ['process', 'thread', 'deadlock', 'paging', 'virtual memory', 'scheduler', 'semaphore', 'mutex'] },
  { tag: 'NETWORKING', keywords: ['tcp', 'udp', 'http', 'routing', 'socket', 'tls', 'dns', 'congestion'] },
  { tag: 'SQL_DATA_MODELING', keywords: ['sql', 'relational', 'normalization', 'b-tree', 'transaction', 'acid', 'index', 'join'] },
  { tag: 'SYSTEMS_DESIGN', keywords: ['cache', 'sharding', 'replication', 'queue', 'load balancer', 'distributed', 'consensus'] },
  { tag: 'SECURITY', keywords: ['encryption', 'hash', 'tls', 'auth', 'rbac', 'xss', 'csrf', 'vulnerability'] },
]

export function linkSyllabusTopicsToPortolan(
  syllabus: UniversitySyllabus,
  catalog?: {
    readonly dsaTopics?: readonly { readonly id: string; readonly title: string; readonly summary?: string }[]
    readonly projects?: readonly {
      readonly id: string
      readonly title: string
      readonly tags?: readonly string[]
      readonly relatedConcepts?: readonly string[]
    }[]
  }
): UniversitySyllabus {
  const dsaTopics = catalog?.dsaTopics ?? DSA_CURRICULUM_TOPICS
  const projects = catalog?.projects ?? STARTER_PROJECT_CATALOGUE

  const linkedUnits: SyllabusUnit[] = syllabus.units.map((unit) => {
    const linkedTopics: SyllabusTopic[] = unit.topics.map((topic) => {
      const hay = `${topic.title} ${topic.keywords.join(' ')}`.toLowerCase()

      const matchedDsa = dsaTopics
        .filter((dt) => {
          const dtWords = extractKeywords(`${dt.title} ${dt.summary ?? ''}`)
          return dtWords.some((w) => hay.includes(w))
        })
        .map((dt) => dt.id)

      const matchedProjects = projects
        .filter((p) => {
          const pWords = extractKeywords(
            `${p.title} ${(p.tags ?? []).join(' ')} ${(p.relatedConcepts ?? []).join(' ')}`
          )
          return pWords.some((w) => topic.keywords.includes(w))
        })
        .map((p) => p.id)

      const matchedCareer = CAREER_KEYWORD_MAP.filter((entry) =>
        entry.keywords.some((kw) => hay.includes(kw))
      ).map((entry) => entry.tag)

      return {
        ...topic,
        linkedDsaTopicIds: matchedDsa,
        linkedProjectIds: matchedProjects,
        linkedCareerTopics: matchedCareer,
      }
    })

    return {
      ...unit,
      topics: linkedTopics,
    }
  })

  return {
    ...syllabus,
    units: linkedUnits,
  }
}

export type StudySequenceStageKind =
  | 'CONCEPT_EXPLANATION'
  | 'WORKED_EXAMPLE'
  | 'GUIDED_EXERCISE'
  | 'INDEPENDENT_EXERCISE'
  | 'DELAYED_REVISION'
  | 'TRANSFER_CHALLENGE'

export interface UnitStudySequenceStep {
  readonly order: number
  readonly stage: StudySequenceStageKind
  readonly title: string
  readonly objective: string
  readonly targetEvidenceLevel: LearningEvidenceLevel
  readonly requiresUnassistedPass: boolean
  readonly promotesMasteryAutomatically: false
  readonly minDelayDays?: number
  readonly linkedTopicIds: readonly string[]
  readonly linkedDsaTopicIds: readonly string[]
  readonly linkedProjectIds: readonly string[]
}

export interface UnitStudySequence {
  readonly unitId: string
  readonly unitTitle: string
  readonly steps: readonly UnitStudySequenceStep[]
}

export function buildUnitStudySequence(params: {
  readonly unit: SyllabusUnit
  readonly availableDsaTopicIds?: readonly string[]
  readonly availableProjectIds?: readonly string[]
}): UnitStudySequence {
  const topicIds = params.unit.topics.map((t) => t.id)
  const dsaIds = Array.from(
    new Set([
      ...params.unit.topics.flatMap((t) => t.linkedDsaTopicIds ?? []),
      ...(params.availableDsaTopicIds ?? []),
    ])
  )
  const projectIds = Array.from(
    new Set([
      ...params.unit.topics.flatMap((t) => t.linkedProjectIds ?? []),
      ...(params.availableProjectIds ?? []),
    ])
  )

  const steps: UnitStudySequenceStep[] = [
    {
      order: 1,
      stage: 'CONCEPT_EXPLANATION',
      title: `Concept Explanation: ${params.unit.title}`,
      objective: 'Build mental model and core definitions from verified course material.',
      targetEvidenceLevel: 'EXPOSED',
      requiresUnassistedPass: false,
      promotesMasteryAutomatically: false,
      linkedTopicIds: topicIds,
      linkedDsaTopicIds: dsaIds,
      linkedProjectIds: [],
    },
    {
      order: 2,
      stage: 'WORKED_EXAMPLE',
      title: `Worked Example: ${params.unit.title}`,
      objective: 'Trace step-by-step reasoning and edge-case handling before attempting.',
      targetEvidenceLevel: 'RECOGNIZED',
      requiresUnassistedPass: false,
      promotesMasteryAutomatically: false,
      linkedTopicIds: topicIds,
      linkedDsaTopicIds: dsaIds,
      linkedProjectIds: [],
    },
    {
      order: 3,
      stage: 'GUIDED_EXERCISE',
      title: `Guided Exercise: ${params.unit.title}`,
      objective: 'Solve scaffolded problems with progressive hints or Parsons support.',
      targetEvidenceLevel: 'GUIDED_SOLVED',
      requiresUnassistedPass: false,
      promotesMasteryAutomatically: false,
      linkedTopicIds: topicIds,
      linkedDsaTopicIds: dsaIds,
      linkedProjectIds: [],
    },
    {
      order: 4,
      stage: 'INDEPENDENT_EXERCISE',
      title: `Independent Exercise: ${params.unit.title}`,
      objective: 'Complete unassisted verification (assistanceLevel = 0) with passing tests.',
      targetEvidenceLevel: 'INDEPENDENTLY_DEMONSTRATED',
      requiresUnassistedPass: true,
      promotesMasteryAutomatically: false,
      linkedTopicIds: topicIds,
      linkedDsaTopicIds: dsaIds,
      linkedProjectIds: [],
    },
    {
      order: 5,
      stage: 'DELAYED_REVISION',
      title: `Delayed Revision: ${params.unit.title}`,
      objective: 'Re-verify recall and problem solving unassisted after at least 7 days.',
      targetEvidenceLevel: 'RETAINED',
      requiresUnassistedPass: true,
      promotesMasteryAutomatically: false,
      minDelayDays: 7,
      linkedTopicIds: topicIds,
      linkedDsaTopicIds: dsaIds,
      linkedProjectIds: [],
    },
    {
      order: 6,
      stage: 'TRANSFER_CHALLENGE',
      title: `Transfer Challenge: ${params.unit.title}`,
      objective: 'Apply unit concepts in an unfamiliar project or cross-domain problem.',
      targetEvidenceLevel: 'APPLIED_UNFAMILIAR',
      requiresUnassistedPass: true,
      promotesMasteryAutomatically: false,
      linkedTopicIds: topicIds,
      linkedDsaTopicIds: dsaIds,
      linkedProjectIds: projectIds,
    },
  ]

  return {
    unitId: params.unit.id,
    unitTitle: params.unit.title,
    steps,
  }
}
