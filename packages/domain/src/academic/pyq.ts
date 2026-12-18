/**
 * Portolan Phase 11E — PYQ (Previous-Year Question Paper) Intelligence
 *
 * Pure TypeScript, zero Electron/Node/SQLite/AI-SDK dependencies.
 * Extracts questions, subquestions, marks, syllabus-unit mappings,
 * duplicate/variation pairs, non-predictive topic frequency, and practice prompts.
 */

import type { UniversitySyllabus } from './syllabus.js'

export interface PyqQuestion {
  readonly id: string
  readonly paperId: string
  readonly number: string
  readonly parentNumber?: string
  readonly text: string
  readonly marks: number | null
  readonly unitNumber: number | null
  readonly unitTitle?: string
  readonly topicKeywords: readonly string[]
  readonly isVariationOfId?: string
  readonly variationSimilarity?: number
  readonly sourceRef: string
  readonly userCorrected: boolean
}

export interface PyqPaper {
  readonly id: string
  readonly title: string
  readonly courseCode: string
  readonly examYear?: string
  readonly semester?: string
  readonly sourceRef: string
  readonly importedAt: string
  readonly questions: readonly PyqQuestion[]
}

export interface PyqTopicFrequency {
  readonly unitNumber: number | null
  readonly unitTitle: string
  readonly topic: string
  readonly occurrenceCount: number
  readonly totalMarks: number
  readonly paperCount: number
  readonly nonPredictiveNotice: string
}

export interface PyqPracticePrompt {
  readonly id: string
  readonly questionId: string
  readonly kind: 'TOPIC_PRACTICE' | 'FORMULA_DERIVATION' | 'FLASHCARD'
  readonly prompt: string
  readonly answerHint: string
  readonly marks: number | null
  readonly unitNumber: number | null
  readonly sourceRef: string
}

export const PYQ_NON_PREDICTIVE_NOTICE =
  'Historical paper frequency reflects past coverage only and is not a guaranteed exam prediction.'

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'what', 'which',
  'explain', 'define', 'write', 'short', 'note', 'notes', 'discuss', 'compare',
  'using', 'give', 'example', 'examples', 'marks', 'mark', 'unit', 'question',
  'derive', 'show', 'prove', 'state', 'list', 'describe', 'how', 'why', 'are',
])

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
}

function jaccardSimilarity(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 || b.length === 0) return 0
  const setA = new Set(a)
  const setB = new Set(b)
  let inter = 0
  for (const w of setA) {
    if (setB.has(w)) inter++
  }
  const union = setA.size + setB.size - inter
  return union === 0 ? 0 : inter / union
}

function extractMarks(line: string): { marks: number | null; cleaned: string } {
  const patterns = [
    /\[\s*(\d{1,3})\s*(?:marks?|m)?\s*\]\s*$/i,
    /\(\s*(\d{1,3})\s*(?:marks?|m)\s*\)\s*$/i,
    /\b(\d{1,2})\s*marks?\s*$/i,
  ]
  for (const re of patterns) {
    const m = line.match(re)
    if (m) {
      const val = Number(m[1])
      if (Number.isFinite(val) && val > 0 && val <= 100) {
        return { marks: val, cleaned: line.slice(0, m.index).trim() }
      }
    }
  }
  return { marks: null, cleaned: line.trim() }
}

function mapQuestionToSyllabusUnit(
  tokens: readonly string[],
  syllabus?: UniversitySyllabus | null
): { unitNumber: number | null; unitTitle?: string } {
  if (!syllabus || !syllabus.units || syllabus.units.length === 0 || tokens.length === 0) {
    return { unitNumber: null }
  }
  let bestScore = 0
  let bestUnit: { unitNumber: number | null; unitTitle?: string } = { unitNumber: null }
  for (const unit of syllabus.units) {
    const unitTokens = tokenize(`${unit.title} ${unit.topics.map((t) => t.title).join(' ')}`)
    const unitSet = new Set(unitTokens)
    let overlap = 0
    for (const tok of tokens) {
      if (unitSet.has(tok)) overlap++
    }
    if (overlap > bestScore) {
      bestScore = overlap
      bestUnit = { unitNumber: unit.unitNumber ?? null, unitTitle: unit.title }
    }
  }
  return bestScore > 0 ? bestUnit : { unitNumber: null }
}

export function parsePyqPaperText(
  rawText: string,
  meta: {
    readonly id?: string
    readonly title: string
    readonly courseCode: string
    readonly examYear?: string
    readonly semester?: string
    readonly sourceRef: string
    readonly syllabus?: UniversitySyllabus | null
    readonly existingQuestions?: readonly PyqQuestion[]
  }
): PyqPaper {
  const paperId = meta.id ?? `pyq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)

  const parsed: PyqQuestion[] = []
  let currentParent = ''
  const existing = meta.existingQuestions ?? []

  for (const line of lines) {
    const subMatch = line.match(/^(?:\(([a-z])\)|([a-z])\))\s+(.+)$/i)
    const qMatch = line.match(/^(?:Q(?:uestion)?\s*)?(\d+(?:\.[a-z0-9]+)?)[.):]\s+(.+)$/i)
    let number = ''
    let parentNumber: string | undefined
    let body = ''

    if (subMatch) {
      const subLabel = (subMatch[1] || subMatch[2] || 'a').toLowerCase()
      parentNumber = currentParent || '1'
      number = `${parentNumber}${subLabel}`
      body = (subMatch[3] ?? '').trim()
    } else if (qMatch) {
      number = qMatch[1] ?? String(parsed.length + 1)
      currentParent = number.split('.')[0] ?? number
      if (number.includes('.')) parentNumber = currentParent
      body = (qMatch[2] ?? '').trim()
    } else if (parsed.length > 0) {
      const prev = parsed[parsed.length - 1]
      if (prev) {
        const merged = `${prev.text} ${line}`.trim()
        const { marks, cleaned } = extractMarks(merged)
        const tokens = tokenize(cleaned)
        const mapped = mapQuestionToSyllabusUnit(tokens, meta.syllabus)
        const nextUnitTitle = mapped.unitTitle ?? prev.unitTitle
        parsed[parsed.length - 1] = {
          ...prev,
          text: cleaned,
          marks: marks ?? prev.marks,
          unitNumber: mapped.unitNumber ?? prev.unitNumber,
          ...(nextUnitTitle !== undefined ? { unitTitle: nextUnitTitle } : {}),
          topicKeywords: tokens.slice(0, 6),
        }
      }
      continue
    } else {
      number = String(parsed.length + 1)
      currentParent = number
      body = line
    }

    const { marks, cleaned } = extractMarks(body)
    if (!cleaned) continue
    const tokens = tokenize(cleaned)
    const mapped = mapQuestionToSyllabusUnit(tokens, meta.syllabus)

    let bestVarId: string | undefined
    let bestVarSim = 0
    for (const candidate of [...existing, ...parsed]) {
      const sim = jaccardSimilarity(tokens, candidate.topicKeywords)
      if (sim >= 0.55 && sim > bestVarSim) {
        bestVarSim = sim
        bestVarId = candidate.id
      }
    }

    parsed.push({
      id: `${paperId}_q_${parsed.length + 1}`,
      paperId,
      number,
      ...(parentNumber ? { parentNumber } : {}),
      text: cleaned,
      marks,
      unitNumber: mapped.unitNumber,
      ...(mapped.unitTitle ? { unitTitle: mapped.unitTitle } : {}),
      topicKeywords: tokens.slice(0, 6),
      ...(bestVarId
        ? {
            isVariationOfId: bestVarId,
            variationSimilarity: Number(bestVarSim.toFixed(2)),
          }
        : {}),
      sourceRef: `${meta.sourceRef}#Q${number}`,
      userCorrected: false,
    })
  }

  return {
    id: paperId,
    title: meta.title.trim() || 'Imported PYQ Paper',
    courseCode: meta.courseCode.trim() || 'GENERAL',
    ...(meta.examYear ? { examYear: meta.examYear.trim() } : {}),
    ...(meta.semester ? { semester: meta.semester.trim() } : {}),
    sourceRef: meta.sourceRef,
    importedAt: new Date().toISOString(),
    questions: parsed,
  }
}

export function analyzePyqFrequency(papers: readonly PyqPaper[]): readonly PyqTopicFrequency[] {
  const buckets = new Map<
    string,
    {
      unitNumber: number | null
      unitTitle: string
      topic: string
      occurrenceCount: number
      totalMarks: number
      paperIds: Set<string>
    }
  >()

  for (const paper of papers) {
    for (const q of paper.questions) {
      const topic = q.topicKeywords[0] ?? 'general'
      const key = `${q.unitNumber ?? 'unmapped'}::${topic}`
      const cur = buckets.get(key) ?? {
        unitNumber: q.unitNumber,
        unitTitle: q.unitTitle ?? (q.unitNumber ? `Unit ${q.unitNumber}` : 'Unmapped'),
        topic,
        occurrenceCount: 0,
        totalMarks: 0,
        paperIds: new Set<string>(),
      }
      cur.occurrenceCount += 1
      cur.totalMarks += q.marks ?? 0
      cur.paperIds.add(paper.id)
      buckets.set(key, cur)
    }
  }

  return [...buckets.values()]
    .map((b) => ({
      unitNumber: b.unitNumber,
      unitTitle: b.unitTitle,
      topic: b.topic,
      occurrenceCount: b.occurrenceCount,
      totalMarks: b.totalMarks,
      paperCount: b.paperIds.size,
      nonPredictiveNotice: PYQ_NON_PREDICTIVE_NOTICE,
    }))
    .sort((a, b) => b.occurrenceCount - a.occurrenceCount || b.totalMarks - a.totalMarks)
}

export function buildPyqPracticeSet(
  questions: readonly PyqQuestion[],
  filter?: { readonly unitNumber?: number | null; readonly topic?: string }
): {
  readonly practicePrompts: readonly PyqPracticePrompt[]
  readonly flashcards: readonly { readonly front: string; readonly back: string; readonly subject: string }[]
} {
  const filtered = questions.filter((q) => {
    if (filter?.unitNumber !== undefined && filter.unitNumber !== null && q.unitNumber !== filter.unitNumber) {
      return false
    }
    if (filter?.topic) {
      const needle = filter.topic.toLowerCase()
      return q.topicKeywords.some((k) => k.includes(needle)) || q.text.toLowerCase().includes(needle)
    }
    return true
  })

  const practicePrompts: PyqPracticePrompt[] = filtered.map((q) => {
    const isFormula = /\b(derive|derivation|prove|theorem|formula|equation|complexity)\b/i.test(q.text)
    return {
      id: `prac_${q.id}`,
      questionId: q.id,
      kind: isFormula ? 'FORMULA_DERIVATION' : 'TOPIC_PRACTICE',
      prompt: q.text,
      answerHint:
        q.topicKeywords.length > 0
          ? `Key concepts: ${q.topicKeywords.join(', ')} (Source: ${q.sourceRef})`
          : `Review source ${q.sourceRef}`,
      marks: q.marks,
      unitNumber: q.unitNumber,
      sourceRef: q.sourceRef,
    }
  })

  const flashcards = filtered.slice(0, 20).map((q) => ({
    front: `[PYQ ${q.number}${q.marks ? ` · ${q.marks}M` : ''}] ${q.text}`,
    back: `Unit: ${q.unitTitle ?? (q.unitNumber ? `Unit ${q.unitNumber}` : 'General')}\nKeywords: ${q.topicKeywords.join(', ') || 'core concept'}\nSource: ${q.sourceRef}`,
    subject: q.unitTitle ?? 'PYQ Practice',
  }))

  return { practicePrompts, flashcards }
}
