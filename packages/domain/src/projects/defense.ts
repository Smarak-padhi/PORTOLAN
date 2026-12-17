/**
 * Portolan Project Studio — Project Defense & Engineering Portfolio (Slice F)
 *
 * Generates grounded defense questions across 10 engineering topics,
 * evaluates student responses on 6 rubric dimensions deterministically,
 * tracks provenance honestly, and builds inspectable/exportable portfolio records.
 */

import type {
  ArchitectureDecisionRecord,
  DefenseAssessment,
  DefenseQuestion,
  DefenseTopic,
  ProjectDifficulty,
  ProjectPortfolioRecord,
  StudioProjectRecord,
  RepoIndexSummary,
} from './types.js'

const DIFFICULTY_ORDER: readonly ProjectDifficulty[] = [
  'BEGINNER',
  'INTERMEDIATE',
  'ADVANCED',
  'RESEARCH',
]

export function generateDefenseQuestions(params: {
  project: StudioProjectRecord
  adrs: readonly ArchitectureDecisionRecord[]
  repo?: RepoIndexSummary | null
  difficulty?: ProjectDifficulty
}): DefenseQuestion[] {
  const { project, adrs, repo } = params
  const targetDiff = params.difficulty ?? project.difficulty
  const primaryAdr = adrs[0]
  const entryFile = repo?.entryPoints[0]?.filePath ?? 'main module'
  const testCount = repo?.tests.length ?? 0

  const allQuestions: DefenseQuestion[] = [
    {
      id: `${project.id}-def-problem`,
      topic: 'PROBLEM_SELECTION',
      difficulty: 'BEGINNER',
      prompt: `For "${project.title}", who is the primary user and what concrete failure of existing approaches does your design solve?`,
      rubricFocus: ['Problem clarity', 'User constraints', 'Non-trivial motivation'],
      groundedIn: [project.problemSummary],
    },
    {
      id: `${project.id}-def-adr`,
      topic: 'ADRS',
      difficulty: 'INTERMEDIATE',
      prompt: primaryAdr
        ? `In ADR "${primaryAdr.title}", you chose "${primaryAdr.chosenApproach}". What alternative did you reject and under what constraint change would you switch?`
        : `Which architectural decision in "${project.title}" carries the highest reversal cost, and what alternative did you reject?`,
      rubricFocus: ['Rejected alternatives', 'Constraint sensitivity', 'Reversal cost'],
      groundedIn: primaryAdr ? [primaryAdr.chosenApproach, ...primaryAdr.constraints] : [project.title],
    },
    {
      id: `${project.id}-def-algo`,
      topic: 'ALGORITHMS',
      difficulty: 'INTERMEDIATE',
      prompt: `Explain the time and memory complexity of your core data structure or algorithm in "${project.title}". Where does it degrade on adversarial or worst-case inputs?`,
      rubricFocus: ['Complexity bounds', 'Worst-case input', 'Data structure choice'],
      groundedIn: project.learningPrerequisites.map((p) => p.conceptTitle).slice(0, 3),
    },
    {
      id: `${project.id}-def-tradeoffs`,
      topic: 'TRADEOFFS',
      difficulty: 'INTERMEDIATE',
      prompt: `What explicit trade-off did you accept in "${project.variation}" scope (e.g., simplicity vs throughput, offline vs sync), and how did you bound its downside?`,
      rubricFocus: ['Trade-off articulation', 'Downside mitigation'],
      groundedIn: [project.variation, ...(primaryAdr?.tradeoffs ?? [])],
    },
    {
      id: `${project.id}-def-db`,
      topic: 'DB_DESIGN',
      difficulty: 'INTERMEDIATE',
      prompt: `Walk through how "${project.title}" models and persists state. How do you prevent partial writes, duplicate records, or schema drift on restart?`,
      rubricFocus: ['Persistence invariants', 'Atomicity / idempotency', 'Migration safety'],
      groundedIn: repo?.manifests.map((m) => m.filePath) ?? [project.testingStrategy],
    },
    {
      id: `${project.id}-def-security`,
      topic: 'SECURITY',
      difficulty: 'ADVANCED',
      prompt: `Identify the highest-risk trust boundary in "${project.title}" (e.g., untrusted input, filesystem paths, credentials, or external egress) and how your implementation fails closed.`,
      rubricFocus: ['Trust boundary', 'Fail-closed behavior', 'Input/path validation'],
      groundedIn: repo ? [`Skipped ${repo.stats.filesSkippedSecret} secret files`, entryFile] : [project.title],
    },
    {
      id: `${project.id}-def-failure`,
      topic: 'FAILURE_SCENARIOS',
      difficulty: 'ADVANCED',
      prompt: `Suppose "${entryFile}" encounters a sudden crash, malformed input, or dependency timeout mid-operation. What state is left behind and how does recovery work?`,
      rubricFocus: ['Failure mode', 'Recovery path', 'Observability'],
      groundedIn: [entryFile, ...project.risks.map((r) => r.description).slice(0, 2)],
    },
    {
      id: `${project.id}-def-testing`,
      topic: 'TESTING',
      difficulty: 'BEGINNER',
      prompt: `Beyond happy-path checks, what boundary or negative tests prove "${project.title}" works? (${testCount} test file(s) currently indexed.)`,
      rubricFocus: ['Boundary cases', 'Negative tests', 'Verification evidence'],
      groundedIn: [project.testingStrategy],
    },
    {
      id: `${project.id}-def-scalability`,
      topic: 'SCALABILITY',
      difficulty: 'ADVANCED',
      prompt: `If input volume or concurrency in "${project.title}" grows 20x, which component bottlenecks first and what measurement would confirm it before refactoring?`,
      rubricFocus: ['Bottleneck identification', 'Measurement before optimization'],
      groundedIn: [project.title],
    },
    {
      id: `${project.id}-def-improvements`,
      topic: 'IMPROVEMENTS',
      difficulty: 'RESEARCH',
      prompt: `Looking at your open technical debt and retrospective, what is the single highest-leverage architectural improvement you would make next, and why?`,
      rubricFocus: ['Self-critique', 'Prioritization', 'Architectural judgment'],
      groundedIn: project.techDebt.map((t) => t.title).slice(0, 3),
    },
  ]

  const targetRank = DIFFICULTY_ORDER.indexOf(targetDiff)
  return allQuestions.sort((a, b) => {
    const da = Math.abs(DIFFICULTY_ORDER.indexOf(a.difficulty) - targetRank)
    const db = Math.abs(DIFFICULTY_ORDER.indexOf(b.difficulty) - targetRank)
    return da - db
  })
}

function countKeywordHits(text: string, patterns: readonly RegExp[]): number {
  return patterns.reduce((count, rx) => count + (rx.test(text) ? 1 : 0), 0)
}

export function assessDefenseResponse(params: {
  id: string
  projectId: string
  question: DefenseQuestion
  responseText: string
  provenance: StudioProjectRecord['provenance']
  nowIso?: string
}): DefenseAssessment {
  const text = params.responseText.trim()
  const wordCount = text ? text.split(/\s+/).length : 0

  const conceptualHits = countKeywordHits(text, [
    /\b(invariant|complexity|bound|state|schema|boundary|protocol|determinis)/i,
    /\b(graph|index|buffer|queue|hash|tree|lock|atomic|idempoten)/i,
  ])
  const reasoningHits = countKeywordHits(text, [
    /\b(because|therefore|since|so that|in order to|consequently|given that)\b/i,
    /\b(if|when|otherwise|instead)\b/i,
  ])
  const tradeoffHits = countKeywordHits(text, [
    /\b(trade-?off|versus|vs\.?|cost|latency|memory|simplicity|downside|limitation|alternative)\b/i,
  ])
  const implHits = countKeywordHits(text, [
    /\b(file|module|function|table|test|assert|validate|catch|retry|rollback|sqlite|index)\b/i,
  ])
  const weaknessHits = countKeywordHits(text, [
    /\b(risk|weakness|fail|break|bottleneck|edge case|missing|limitation|debt)\b/i,
  ])

  const lengthBonus = wordCount >= 35 ? 1.5 : wordCount >= 18 ? 1.0 : wordCount >= 8 ? 0.5 : 0
  const clamp = (n: number) => Math.max(1, Math.min(5, Math.round(n * 10) / 10))

  const conceptualScore = wordCount === 0 ? 1 : clamp(1.5 + conceptualHits * 1.2 + lengthBonus * 0.6)
  const reasoningScore = wordCount === 0 ? 1 : clamp(1.5 + reasoningHits * 1.2 + lengthBonus * 0.6)
  const tradeoffScore = wordCount === 0 ? 1 : clamp(1.2 + tradeoffHits * 1.6 + lengthBonus * 0.4)
  const implementationScore = wordCount === 0 ? 1 : clamp(1.3 + implHits * 1.3 + lengthBonus * 0.5)
  const independentJudgmentScore =
    wordCount === 0
      ? 1
      : clamp(
          1.4 +
            (weaknessHits > 0 ? 1.2 : 0) +
            (tradeoffHits > 0 ? 1.0 : 0) +
            (params.provenance === 'INDEPENDENT' ? 0.8 : params.provenance === 'MENTORED' ? 0.5 : 0.2)
        )

  const avg =
    (conceptualScore + reasoningScore + tradeoffScore + implementationScore + independentJudgmentScore) / 5

  const overallVerdict: DefenseAssessment['overallVerdict'] =
    avg >= 3.8 ? 'STRONG' : avg >= 2.6 ? 'DEVELOPING' : 'NEEDS_DEPTH'

  const weaknesses: string[] = []
  if (tradeoffHits === 0) weaknesses.push('Explicit trade-off or rejected alternative missing.')
  if (reasoningHits === 0) weaknesses.push('Causal "because/therefore" justification is thin.')
  if (weaknessHits === 0) weaknesses.push('Failure mode or limitation not identified.')
  if (wordCount < 15) weaknesses.push('Explanation is too brief to demonstrate deep ownership.')

  const weaknessIdentified =
    weaknesses[0] ?? 'Solid coverage; probe deeper on quantitative bounds or adversarial edge cases.'

  const feedback =
    overallVerdict === 'STRONG'
      ? 'Clear engineering reasoning with explicit trade-offs and grounded implementation detail.'
      : overallVerdict === 'DEVELOPING'
      ? `Good direction, but strengthen: ${weaknessIdentified}`
      : `Needs deeper defense: ${weaknessIdentified}`

  return {
    id: params.id,
    projectId: params.projectId,
    questionId: params.question.id,
    topic: params.question.topic,
    difficulty: params.question.difficulty,
    responseText: text,
    conceptualScore,
    reasoningScore,
    tradeoffScore,
    implementationScore,
    independentJudgmentScore,
    weaknessIdentified,
    overallVerdict,
    feedback,
    provenance: params.provenance,
    assessedAt: params.nowIso ?? new Date().toISOString(),
  }
}

export function buildPortfolioRecord(params: {
  project: StudioProjectRecord
  adrs: readonly ArchitectureDecisionRecord[]
  assessments: readonly DefenseAssessment[]
  editableNotes?: string
  nowIso?: string
}): ProjectPortfolioRecord {
  const { project, adrs, assessments } = params
  const verifiedMilestones = project.milestones.filter(
    (m) => m.status === 'DONE' && !m.aiAssistedOnly && Boolean(m.completedManuallyAt)
  )

  const avgScore =
    assessments.length > 0
      ? Math.round(
          (assessments.reduce(
            (sum, a) =>
              sum +
              (a.conceptualScore +
                a.reasoningScore +
                a.tradeoffScore +
                a.implementationScore +
                a.independentJudgmentScore) /
                5,
            0
          ) /
            assessments.length) *
            100
        ) / 100
      : null

  return {
    projectId: project.id,
    title: project.title,
    discipline: project.discipline,
    difficulty: project.difficulty,
    provenance: project.provenance,
    problemSummary: project.problemSummary,
    verifiedMilestonesCompleted: verifiedMilestones.length,
    totalMilestones: project.milestones.length,
    adrCount: adrs.length,
    defenseSessionsCompleted: assessments.length,
    averageDefenseScore: avgScore,
    keyDecisions: adrs.map((a) => `${a.title}: ${a.chosenApproach}`),
    verifiedEvidenceRefs: verifiedMilestones
      .map((m) => m.evidenceRef)
      .filter((r): r is string => Boolean(r)),
    editableNotes: params.editableNotes ?? project.retrospective?.architecturalLessons ?? '',
    exportedAt: params.nowIso ?? new Date().toISOString(),
  }
}
