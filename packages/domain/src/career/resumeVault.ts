/**
 * Portolan Career Domain — Resume Vault, Provenance, Import/Export & Truthful Tailoring
 *
 * Enforces strict claim provenance:
 * - AI-assisted work NEVER auto-promotes to VERIFIED_PROJECT or DEMONSTRATED_SKILL.
 * - Untrusted resume imports always produce an explicit ResumeImportPreview
 *   requiring student confirmation before entering the master profile.
 * - Job alignment and tailoring diffs never invent skills, metrics, or employers,
 *   and never emit fake ATS pass probabilities.
 */

import type { AssistanceLevel, LearningEvidenceLevel } from '../companion/types.js'
import type { ProjectPortfolioRecord } from '../projects/types.js'
import type {
  CareerEvidence,
  ClaimProvenance,
  JobAlignment,
  JobAlignmentGap,
  JobAlignmentStrength,
  JobAlignmentUnverifiedMatch,
  ResumeClaim,
  ResumeDocument,
  ResumeImportFormat,
  ResumeImportPreview,
  ResumeSectionKind,
  ResumeTemplateId,
} from './types.js'

const INDEPENDENT_EVIDENCE_LEVELS: ReadonlySet<LearningEvidenceLevel> = new Set([
  'INDEPENDENTLY_DEMONSTRATED',
  'EXPLAINED',
  'RETAINED',
  'APPLIED_UNFAMILIAR',
])

// ── Claim Provenance & Revision History ─────────────────────────────────────

export interface CreateResumeClaimInput {
  readonly id: string
  readonly section: ResumeSectionKind
  readonly statement: string
  readonly provenance: ClaimProvenance
  readonly evidenceLevel?: LearningEvidenceLevel
  readonly assistanceLevel?: AssistanceLevel
  readonly sourceRef?: string
  readonly verifiedByStudent?: boolean
  readonly nowIso?: string
}

export function createResumeClaim(input: CreateResumeClaimInput): ResumeClaim {
  const nowIso = input.nowIso ?? new Date().toISOString()
  // Untrusted and AI-assisted claims are never auto-verified
  const isVerified =
    input.provenance === 'UNVERIFIED_CLAIM' || input.provenance === 'AI_ASSISTED'
      ? false
      : (input.verifiedByStudent ?? (input.provenance === 'VERIFIED_PROJECT' || input.provenance === 'DEMONSTRATED_SKILL'))

  return {
    id: input.id,
    section: input.section,
    statement: input.statement.trim(),
    provenance: input.provenance,
    ...(input.evidenceLevel !== undefined ? { evidenceLevel: input.evidenceLevel } : {}),
    ...(input.assistanceLevel !== undefined ? { assistanceLevel: input.assistanceLevel } : {}),
    ...(input.sourceRef !== undefined ? { sourceRef: input.sourceRef } : {}),
    verifiedByStudent: isVerified,
    ...(isVerified ? { confirmedAt: nowIso } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
    revisionHistory: [],
  }
}

export function confirmResumeClaim(
  claim: ResumeClaim,
  nowIso = new Date().toISOString(),
): ResumeClaim {
  // AI_ASSISTED claims can be acknowledged by the student, but NEVER promoted
  // to VERIFIED_PROJECT or DEMONSTRATED_SKILL without independent verification.
  const nextProvenance: ClaimProvenance =
    claim.provenance === 'UNVERIFIED_CLAIM' ? 'STUDENT_PROVIDED' : claim.provenance

  const historyEntry =
    nextProvenance !== claim.provenance
      ? [
          ...claim.revisionHistory,
          {
            revisedAt: nowIso,
            previousStatement: claim.statement,
            previousProvenance: claim.provenance,
            reason: 'Confirmed by student during review',
          },
        ]
      : claim.revisionHistory

  return {
    ...claim,
    provenance: nextProvenance,
    verifiedByStudent: true,
    confirmedAt: nowIso,
    updatedAt: nowIso,
    revisionHistory: historyEntry,
  }
}

export function reviseResumeClaim(
  claim: ResumeClaim,
  newStatement: string,
  reason: string,
  nowIso = new Date().toISOString(),
): ResumeClaim {
  const trimmed = newStatement.trim()
  if (!trimmed || trimmed === claim.statement) {
    return claim
  }

  return {
    ...claim,
    statement: trimmed,
    updatedAt: nowIso,
    revisionHistory: [
      ...claim.revisionHistory,
      {
        revisedAt: nowIso,
        previousStatement: claim.statement,
        previousProvenance: claim.provenance,
        reason,
      },
    ],
  }
}

export interface PromoteVerifiedRecordsInput {
  readonly portfolioProjects?: readonly ProjectPortfolioRecord[]
  readonly evidences?: readonly CareerEvidence[]
  readonly nowIso?: string
}

export interface PromoteVerifiedRecordsResult {
  readonly promotedClaims: readonly ResumeClaim[]
  readonly heldBackAiClaims: readonly ResumeClaim[]
}

/**
 * Promotes verified projects and unassisted independent skill evidence into
 * ResumeClaim records. AI-assisted or code-gen-assisted records are NEVER
 * auto-promoted to VERIFIED_PROJECT or DEMONSTRATED_SKILL.
 */
export function promoteVerifiedRecordsToClaims(
  input: PromoteVerifiedRecordsInput,
): PromoteVerifiedRecordsResult {
  const nowIso = input.nowIso ?? new Date().toISOString()
  const promotedClaims: ResumeClaim[] = []
  const heldBackAiClaims: ResumeClaim[] = []

  for (const project of input.portfolioProjects ?? []) {
    const decisionSnippet =
      project.keyDecisions.length > 0 ? ` Key decisions: ${project.keyDecisions.slice(0, 2).join('; ')}.` : ''
    const statement = `${project.title}: ${project.problemSummary} (${project.verifiedMilestonesCompleted}/${project.totalMilestones} verified milestones).${decisionSnippet}`

    if (project.provenance === 'CODE_GEN_ASSISTED') {
      heldBackAiClaims.push(
        createResumeClaim({
          id: `claim-proj-ai-${project.projectId}`,
          section: 'PROJECT',
          statement,
          provenance: 'AI_ASSISTED',
          sourceRef: `project:${project.projectId}`,
          verifiedByStudent: false,
          nowIso,
        }),
      )
      continue
    }

    if (project.verifiedMilestonesCompleted > 0) {
      promotedClaims.push(
        createResumeClaim({
          id: `claim-proj-${project.projectId}`,
          section: 'PROJECT',
          statement,
          provenance: 'VERIFIED_PROJECT',
          evidenceLevel: project.defenseSessionsCompleted > 0 ? 'EXPLAINED' : 'INDEPENDENTLY_DEMONSTRATED',
          assistanceLevel: 0,
          sourceRef: `project:${project.projectId}`,
          verifiedByStudent: true,
          nowIso,
        }),
      )
    }
  }

  for (const ev of input.evidences ?? []) {
    const statement = `${ev.title}: ${ev.summary}`
    if (ev.isAiAssisted || ev.assistanceLevel > 0) {
      heldBackAiClaims.push(
        createResumeClaim({
          id: `claim-ev-ai-${ev.id}`,
          section: ev.kind === 'PROJECT' ? 'PROJECT' : 'SKILL',
          statement,
          provenance: 'AI_ASSISTED',
          evidenceLevel: ev.evidenceLevel,
          assistanceLevel: ev.assistanceLevel,
          sourceRef: ev.sourceRef,
          verifiedByStudent: false,
          nowIso,
        }),
      )
      continue
    }

    if (INDEPENDENT_EVIDENCE_LEVELS.has(ev.evidenceLevel)) {
      promotedClaims.push(
        createResumeClaim({
          id: `claim-ev-${ev.id}`,
          section: ev.kind === 'PROJECT' ? 'PROJECT' : 'SKILL',
          statement,
          provenance: 'DEMONSTRATED_SKILL',
          evidenceLevel: ev.evidenceLevel,
          assistanceLevel: 0,
          sourceRef: ev.sourceRef,
          verifiedByStudent: true,
          nowIso,
        }),
      )
    }
  }

  return { promotedClaims, heldBackAiClaims }
}

// ── Untrusted Resume Import Preview ─────────────────────────────────────────

function detectFormat(rawText: string, hint?: ResumeImportFormat): ResumeImportFormat {
  if (hint) return hint
  const trimmed = rawText.trim()
  if (trimmed.startsWith('{')) return 'JSON_RESUME'
  if (/^#{1,3}\s+/m.test(trimmed) || /^[-*]\s+/m.test(trimmed)) return 'MARKDOWN'
  return 'PLAIN_TEXT'
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined
}

/**
 * Parses an untrusted external resume (JSON Resume, Markdown, or plain text)
 * into an explicit preview with UNVERIFIED_CLAIM provenance.
 */
export function parseUntrustedResumePreview(
  rawText: string,
  formatHint?: ResumeImportFormat,
  nowIso = new Date().toISOString(),
): ResumeImportPreview {
  const format = detectFormat(rawText, formatHint)
  const warnings: string[] = [
    'Imported content is unverified until you explicitly confirm each claim.',
  ]
  const extractedSkills: string[] = []
  const extractedEducation: string[] = []
  const extractedClaims: ResumeClaim[] = []
  let extractedName: string | undefined
  let extractedHeadline: string | undefined

  if (format === 'JSON_RESUME') {
    try {
      const parsed = JSON.parse(rawText) as Record<string, unknown>
      const basicsRaw = parsed['basics']
      const basics = (basicsRaw && typeof basicsRaw === 'object' ? basicsRaw : {}) as Record<
        string,
        unknown
      >
      extractedName = asString(basics['name'])
      extractedHeadline = asString(basics['label'])
      const summary = asString(basics['summary'])
      if (summary) {
        extractedClaims.push(
          createResumeClaim({
            id: `import-summary-1`,
            section: 'SUMMARY',
            statement: summary,
            provenance: 'UNVERIFIED_CLAIM',
            nowIso,
          }),
        )
      }

      const skillsRaw = parsed['skills']
      if (Array.isArray(skillsRaw)) {
        for (const [idx, item] of skillsRaw.entries()) {
          if (item && typeof item === 'object') {
            const obj = item as Record<string, unknown>
            const name = asString(obj['name'])
            const kwRaw = obj['keywords']
            const keywords = Array.isArray(kwRaw)
              ? kwRaw.map(asString).filter((x): x is string => Boolean(x))
              : []
            if (name) extractedSkills.push(name)
            for (const kw of keywords) extractedSkills.push(kw)
            const line = [name, keywords.join(', ')].filter(Boolean).join(': ')
            if (line) {
              extractedClaims.push(
                createResumeClaim({
                  id: `import-skill-${idx + 1}`,
                  section: 'SKILL',
                  statement: line,
                  provenance: 'UNVERIFIED_CLAIM',
                  nowIso,
                }),
              )
            }
          }
        }
      }

      const workRaw = parsed['work']
      if (Array.isArray(workRaw)) {
        for (const [idx, item] of workRaw.entries()) {
          if (item && typeof item === 'object') {
            const obj = item as Record<string, unknown>
            const company = asString(obj['name']) ?? asString(obj['company']) ?? 'Organization'
            const position = asString(obj['position']) ?? 'Role'
            const summaryText = asString(obj['summary']) ?? ''
            const hlRaw = obj['highlights']
            const highlights = Array.isArray(hlRaw)
              ? hlRaw.map(asString).filter((x): x is string => Boolean(x))
              : []
            const statement = [`${position} at ${company}`, summaryText, ...highlights].filter(Boolean).join(' — ')
            extractedClaims.push(
              createResumeClaim({
                id: `import-work-${idx + 1}`,
                section: 'EXPERIENCE',
                statement,
                provenance: 'UNVERIFIED_CLAIM',
                nowIso,
              }),
            )
          }
        }
      }

      const projectsRaw = parsed['projects']
      if (Array.isArray(projectsRaw)) {
        for (const [idx, item] of projectsRaw.entries()) {
          if (item && typeof item === 'object') {
            const obj = item as Record<string, unknown>
            const name = asString(obj['name']) ?? 'Project'
            const desc = asString(obj['description']) ?? ''
            const hlRaw = obj['highlights']
            const highlights = Array.isArray(hlRaw)
              ? hlRaw.map(asString).filter((x): x is string => Boolean(x))
              : []
            const statement = [`${name}`, desc, ...highlights].filter(Boolean).join(' — ')
            extractedClaims.push(
              createResumeClaim({
                id: `import-proj-${idx + 1}`,
                section: 'PROJECT',
                statement,
                provenance: 'UNVERIFIED_CLAIM',
                nowIso,
              }),
            )
          }
        }
      }

      const educationRaw = parsed['education']
      if (Array.isArray(educationRaw)) {
        for (const item of educationRaw) {
          if (item && typeof item === 'object') {
            const obj = item as Record<string, unknown>
            const inst = asString(obj['institution'])
            const area = asString(obj['area'])
            const studyType = asString(obj['studyType'])
            const line = [studyType, area, inst].filter(Boolean).join(' — ')
            if (line) extractedEducation.push(line)
          }
        }
      }

      return {
        sourceFormat: 'JSON_RESUME',
        ...(extractedName !== undefined ? { extractedName } : {}),
        ...(extractedHeadline !== undefined ? { extractedHeadline } : {}),
        extractedSkills: Array.from(new Set(extractedSkills)),
        extractedEducation,
        extractedClaims,
        warnings,
        requiresExplicitConfirmation: true,
      }
    } catch {
      warnings.push('Input looked like JSON but failed to parse; fell back to plain-text line extraction.')
    }
  }

  // Markdown / Plain-text extraction
  if (rawText.trim().length === 0) {
    warnings.push('Input resume text was empty.')
  }
  const lines = rawText.split(/\r?\n/).map((l) => l.trim())
  let currentSection: ResumeSectionKind = 'EXPERIENCE'
  let claimCounter = 0

  for (const line of lines) {
    if (!line) continue

    const headingMatch = line.match(/^#{1,3}\s+(.+)$/)
    const isBullet = /^[-*•]\s+/.test(line)
    const rawHeading = headingMatch ? headingMatch[1]!.trim() : line
    const lower = rawHeading.toLowerCase()

    if (!extractedName && headingMatch && line.startsWith('# ')) {
      extractedName = rawHeading
      continue
    }

    const isPlainSectionHeader =
      !isBullet &&
      /^(technical\s+)?(skills?|projects?|education|summary|objective|experience|work(\s+experience)?|achievements?)\s*:?$/i.test(
        rawHeading,
      )

    if (headingMatch || isPlainSectionHeader) {
      if (lower.includes('skill')) {
        currentSection = 'SKILL'
        continue
      } else if (lower.includes('project')) {
        currentSection = 'PROJECT'
        continue
      } else if (lower.includes('education')) {
        currentSection = 'EDUCATION'
        continue
      } else if (lower.includes('summary') || lower.includes('objective')) {
        currentSection = 'SUMMARY'
        continue
      } else if (lower.includes('achievement')) {
        currentSection = 'ACHIEVEMENT'
        continue
      } else if (lower.includes('experience') || lower.includes('work')) {
        currentSection = 'EXPERIENCE'
        continue
      }
    }

    const cleaned = line.replace(/^[-*•]\s+/, '').trim()
    if (!cleaned) continue

    if (currentSection === 'EDUCATION') {
      extractedEducation.push(cleaned)
      continue
    }

    if (currentSection === 'SKILL') {
      const tokens = cleaned
        .replace(/^skills:\s*/i, '')
        .split(/[,;|]/)
        .map((s) => s.trim())
        .filter(Boolean)
      extractedSkills.push(...tokens)
    }

    claimCounter += 1
    extractedClaims.push(
      createResumeClaim({
        id: `import-line-${claimCounter}`,
        section: currentSection,
        statement: cleaned,
        provenance: 'UNVERIFIED_CLAIM',
        nowIso,
      }),
    )
  }

  return {
    sourceFormat: format === 'JSON_RESUME' ? 'PLAIN_TEXT' : format,
    ...(extractedName !== undefined ? { extractedName } : {}),
    ...(extractedHeadline !== undefined ? { extractedHeadline } : {}),
    extractedSkills: Array.from(new Set(extractedSkills)),
    extractedEducation,
    extractedClaims,
    warnings,
    requiresExplicitConfirmation: true,
  }
}

// ── JSON Resume Export & Deterministic HTML Rendering ───────────────────────

export interface JsonResumeExport {
  readonly $schema: string
  readonly basics: {
    readonly name: string
    readonly label?: string
    readonly email?: string
    readonly summary?: string
    readonly location?: { readonly address: string }
    readonly profiles: readonly { readonly network: string; readonly url: string }[]
  }
  readonly education: readonly {
    readonly institution: string
    readonly studyType: string
    readonly startDate: string
    readonly courses: readonly string[]
  }[]
  readonly work: readonly {
    readonly name: string
    readonly position: string
    readonly summary: string
  }[]
  readonly projects: readonly {
    readonly name: string
    readonly description: string
    readonly url?: string
  }[]
  readonly skills: readonly {
    readonly name: string
    readonly level?: string
  }[]
  readonly meta: {
    readonly generator: 'Portolan Career Vault'
    readonly exportedAt: string
    readonly provenanceCounts: Readonly<Record<ClaimProvenance, number>>
  }
}

export function exportToJsonResume(
  doc: ResumeDocument,
  options: { readonly includeUnverified?: boolean; readonly nowIso?: string } = {},
): JsonResumeExport {
  const includeUnverified = options.includeUnverified ?? false
  const eligibleClaims = doc.claims.filter(
    (c) => includeUnverified || (c.verifiedByStudent && c.provenance !== 'UNVERIFIED_CLAIM'),
  )

  const summaryClaims = eligibleClaims.filter((c) => c.section === 'SUMMARY')
  const workClaims = eligibleClaims.filter((c) => c.section === 'EXPERIENCE')
  const projectClaims = eligibleClaims.filter((c) => c.section === 'PROJECT')
  const skillClaims = eligibleClaims.filter((c) => c.section === 'SKILL')

  const provenanceCounts: Record<ClaimProvenance, number> = {
    VERIFIED_PROJECT: 0,
    DEMONSTRATED_SKILL: 0,
    STUDENT_PROVIDED: 0,
    AI_ASSISTED: 0,
    UNVERIFIED_CLAIM: 0,
  }
  for (const c of eligibleClaims) {
    provenanceCounts[c.provenance] += 1
  }

  const summaryText = summaryClaims.map((c) => c.statement).join(' ')
  return {
    $schema: 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json',
    basics: {
      name: doc.ownerName,
      ...(doc.headline !== undefined ? { label: doc.headline } : {}),
      ...(doc.contact.email !== undefined ? { email: doc.contact.email } : {}),
      ...(summaryText ? { summary: summaryText } : {}),
      ...(doc.contact.location !== undefined ? { location: { address: doc.contact.location } } : {}),
      profiles: doc.contact.links.map((l) => ({ network: l.label, url: l.url })),
    },
    education: doc.education.map((e) => ({
      institution: e.institution,
      studyType: e.degree,
      startDate: e.period,
      courses: e.highlights,
    })),
    work: workClaims.map((c) => ({
      name: 'Experience',
      position: c.provenance,
      summary: c.statement,
    })),
    projects: projectClaims.map((c) => {
      const [namePart, ...rest] = c.statement.split(':')
      return {
        name: rest.length > 0 ? namePart!.trim() : 'Engineering Project',
        description: rest.length > 0 ? rest.join(':').trim() : c.statement,
      }
    }),
    skills: skillClaims.map((c) => ({
      name: c.statement,
      ...(c.evidenceLevel !== undefined ? { level: c.evidenceLevel } : {}),
    })),
    meta: {
      generator: 'Portolan Career Vault',
      exportedAt: options.nowIso ?? doc.updatedAt,
      provenanceCounts,
    },
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Renders a deterministic, accessible, selectable-text HTML resume using one
 * of two clean engineering templates: `classic-technical` or `compact-engineering`.
 */
export function renderResumeHtml(
  doc: ResumeDocument,
  templateId: ResumeTemplateId = 'classic-technical',
  options: { readonly includeUnverified?: boolean } = {},
): string {
  const includeUnverified = options.includeUnverified ?? false
  const claims = doc.claims.filter(
    (c) => includeUnverified || (c.verifiedByStudent && c.provenance !== 'UNVERIFIED_CLAIM'),
  )

  const bySection = (section: ResumeSectionKind) =>
    claims.filter((c) => c.section === section)

  const isCompact = templateId === 'compact-engineering'
  const fontSize = isCompact ? '13px' : '14.5px'
  const maxWidth = isCompact ? '780px' : '820px'
  const sectionGap = isCompact ? '14px' : '20px'

  const contactBits = [
    doc.contact.email ? escapeHtml(doc.contact.email) : '',
    doc.contact.location ? escapeHtml(doc.contact.location) : '',
    ...doc.contact.links.map((l) => `${escapeHtml(l.label)}: ${escapeHtml(l.url)}`),
  ].filter(Boolean)

  const renderListSection = (title: string, items: readonly ResumeClaim[]) => {
    if (items.length === 0) return ''
    const lis = items
      .map(
        (c) =>
          `<li><span>${escapeHtml(c.statement)}</span></li>`,
      )
      .join('\n')
    return `<section aria-label="${escapeHtml(title)}">
  <h2>${escapeHtml(title)}</h2>
  <ul>${lis}</ul>
</section>`
  }

  const educationHtml =
    doc.education.length > 0
      ? `<section aria-label="Education">
  <h2>Education</h2>
  ${doc.education
    .map(
      (e) => `<div class="edu-item">
    <strong>${escapeHtml(e.degree)}</strong> — ${escapeHtml(e.institution)} <span>(${escapeHtml(e.period)})</span>
    ${e.highlights.length > 0 ? `<p>${escapeHtml(e.highlights.join(' · '))}</p>` : ''}
  </div>`,
    )
    .join('\n')}
</section>`
      : ''

  const summaryItems = bySection('SUMMARY')
  const summaryHtml =
    summaryItems.length > 0
      ? `<section aria-label="Summary"><h2>Summary</h2><p>${summaryItems.map((c) => escapeHtml(c.statement)).join(' ')}</p></section>`
      : ''

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(doc.ownerName)} — Resume (${escapeHtml(templateId)})</title>
<style>
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #111827;
    background: #ffffff;
    font-size: ${fontSize};
    line-height: 1.5;
    margin: 0 auto;
    padding: 28px 32px;
    max-width: ${maxWidth};
  }
  header { border-bottom: 2px solid #1f2937; padding-bottom: 10px; margin-bottom: ${sectionGap}; }
  h1 { margin: 0 0 4px 0; font-size: 1.6em; color: #0f172a; }
  .headline { margin: 0 0 6px 0; color: #334155; font-weight: 500; }
  .contact { font-size: 0.9em; color: #374151; }
  section { margin-bottom: ${sectionGap}; }
  h2 { font-size: 1.05em; text-transform: uppercase; letter-spacing: 0.04em; color: #0f172a; border-bottom: 1px solid #cbd5e1; padding-bottom: 3px; margin: 0 0 8px 0; }
  ul { margin: 0; padding-left: 18px; }
  li { margin-bottom: 5px; }
  .edu-item p { margin: 3px 0 0 0; color: #374151; }
</style>
</head>
<body data-template="${escapeHtml(templateId)}">
<header>
  <h1>${escapeHtml(doc.ownerName)}</h1>
  ${doc.headline ? `<p class="headline">${escapeHtml(doc.headline)}</p>` : ''}
  ${contactBits.length > 0 ? `<div class="contact">${contactBits.join(' | ')}</div>` : ''}
</header>
${summaryHtml}
${renderListSection('Skills', bySection('SKILL'))}
${renderListSection('Projects', bySection('PROJECT'))}
${renderListSection('Experience', bySection('EXPERIENCE'))}
${renderListSection('Achievements', bySection('ACHIEVEMENT'))}
${educationHtml}
</body>
</html>`
}

// ── Truthful Job Alignment & Tailoring Diff ─────────────────────────────────

function normalizeRequirementLines(jdText: string): readonly string[] {
  const rawLines = jdText
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((l) => l.length >= 4)

  const unique: string[] = []
  const seen = new Set<string>()
  for (const line of rawLines) {
    const key = line.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      unique.push(line)
    }
  }
  return unique
}

function tokenizeKeywords(text: string): readonly string[] {
  const stopWords = new Set([
    'with', 'and', 'the', 'for', 'that', 'this', 'from', 'into', 'have', 'using',
    'experience', 'knowledge', 'strong', 'ability', 'skills', 'build', 'building',
    'years', 'plus', 'preferred', 'required', 'nice', 'work', 'team',
  ])
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !stopWords.has(t))
}

function tokenMatchesClaim(
  claimTokens: ReadonlySet<string>,
  claimLower: string,
  reqToken: string,
): boolean {
  if (claimTokens.has(reqToken)) return true
  if (reqToken.length <= 3) return false
  const singular = reqToken.endsWith('s') ? reqToken.slice(0, -1) : reqToken
  if (claimTokens.has(singular)) return true
  return reqToken.length >= 4 && (claimLower.includes(reqToken) || (singular.length >= 4 && claimLower.includes(singular)))
}

export interface AnalyzeJobAlignmentOptions {
  readonly opportunityId?: string
  readonly roleTitle: string
  readonly companyName?: string
}

/**
 * Normalizes a job description and performs honest alignment against verified
 * ResumeDocument claims. Never invents skills, metrics, or fake ATS scores.
 */
export function analyzeJobAlignment(
  jobDescriptionText: string,
  doc: ResumeDocument,
  options: AnalyzeJobAlignmentOptions,
): JobAlignment {
  const requirements = normalizeRequirementLines(jobDescriptionText)
  const matchedStrengths: JobAlignmentStrength[] = []
  const genuineGaps: JobAlignmentGap[] = []
  const unverifiedMatches: JobAlignmentUnverifiedMatch[] = []

  const claimTokens = doc.claims.map((c) => ({
    claim: c,
    lower: c.statement.toLowerCase(),
    tokens: new Set(tokenizeKeywords(c.statement)),
  }))

  for (const req of requirements) {
    const reqTokens = tokenizeKeywords(req)
    const isNiceToHave = /\b(preferred|nice to have|bonus|optional|plus)\b/i.test(req)

    const verifiedHits: ResumeClaim[] = []
    const unverifiedHits: ResumeClaim[] = []

    for (const entry of claimTokens) {
      const overlap = reqTokens.filter((t) => tokenMatchesClaim(entry.tokens, entry.lower, t))
      const threshold = reqTokens.length <= 2 ? 1 : Math.min(2, reqTokens.length)
      if (overlap.length >= threshold) {
        if (
          entry.claim.verifiedByStudent &&
          entry.claim.provenance !== 'UNVERIFIED_CLAIM' &&
          entry.claim.provenance !== 'AI_ASSISTED'
        ) {
          verifiedHits.push(entry.claim)
        } else {
          unverifiedHits.push(entry.claim)
        }
      }
    }

    if (verifiedHits.length > 0) {
      const primary = verifiedHits[0]!
      matchedStrengths.push({
        requirement: req,
        matchedClaimIds: verifiedHits.map((c) => c.id),
        evidenceSummary: primary.statement,
        provenance: primary.provenance,
      })
    } else if (unverifiedHits.length > 0) {
      const hit = unverifiedHits[0]!
      unverifiedMatches.push({
        requirement: req,
        claimId: hit.id,
        warning: `Matched only an unverified or AI-assisted claim (${hit.provenance}); confirm or independently verify before relying on this.`,
      })
      genuineGaps.push({
        requirement: req,
        severity: isNiceToHave ? 'NICE_TO_HAVE' : 'CORE',
        suggestedAction: `Independently demonstrate or verify "${req}" rather than relying on unverified/AI-assisted text.`,
      })
    } else {
      genuineGaps.push({
        requirement: req,
        severity: isNiceToHave ? 'NICE_TO_HAVE' : 'CORE',
        suggestedAction: `No current verified evidence for "${req}". Build a small artifact or practice this skill before applying.`,
      })
    }
  }

  const honestSummary =
    requirements.length === 0
      ? 'No structured requirements were detected in the job description text.'
      : `Matched ${matchedStrengths.length} of ${requirements.length} normalized requirements with verified/confirmed claims; ${genuineGaps.length} requirement(s) remain genuine gaps or require independent verification.`

  return {
    ...(options.opportunityId !== undefined ? { opportunityId: options.opportunityId } : {}),
    roleTitle: options.roleTitle,
    ...(options.companyName !== undefined ? { companyName: options.companyName } : {}),
    normalizedRequirements: requirements,
    matchedStrengths,
    genuineGaps,
    unverifiedMatches,
    honestSummary,
  }
}

export interface TailoringDiffEntry {
  readonly claimId: string
  readonly section: ResumeSectionKind
  readonly action: 'HIGHLIGHT' | 'KEEP' | 'GAP_NOTE'
  readonly currentStatement: string
  readonly suggestedFraming: string
  readonly provenance: ClaimProvenance
  readonly rationale: string
}

export interface TruthfulTailoringDiff {
  readonly roleTitle: string
  readonly entries: readonly TailoringDiffEntry[]
  readonly untruthfulFabricationBlocked: true
}

/**
 * Produces an inspectable tailoring diff that highlights relevant verified
 * claims and surfaces genuine gaps without ever fabricating skills, metrics,
 * or employers.
 */
export function buildTruthfulTailoringDiff(
  alignment: JobAlignment,
  doc: ResumeDocument,
): TruthfulTailoringDiff {
  const highlightedIds = new Set<string>()
  const entries: TailoringDiffEntry[] = []

  for (const strength of alignment.matchedStrengths) {
    for (const claimId of strength.matchedClaimIds) {
      if (highlightedIds.has(claimId)) continue
      const claim = doc.claims.find((c) => c.id === claimId)
      if (!claim) continue
      highlightedIds.add(claimId)
      entries.push({
        claimId: claim.id,
        section: claim.section,
        action: 'HIGHLIGHT',
        currentStatement: claim.statement,
        suggestedFraming: claim.statement, // Preserve exact truthful facts; reorder/prioritize instead of inventing metrics
        provenance: claim.provenance,
        rationale: `Directly supports JD requirement: "${strength.requirement}".`,
      })
    }
  }

  for (const claim of doc.claims) {
    if (highlightedIds.has(claim.id)) continue
    if (!claim.verifiedByStudent || claim.provenance === 'UNVERIFIED_CLAIM') continue
    entries.push({
      claimId: claim.id,
      section: claim.section,
      action: 'KEEP',
      currentStatement: claim.statement,
      suggestedFraming: claim.statement,
      provenance: claim.provenance,
      rationale: 'Verified background claim; keep for general engineering context.',
    })
  }

  for (const [idx, gap] of alignment.genuineGaps.entries()) {
    entries.push({
      claimId: `gap-${idx + 1}`,
      section: 'SKILL',
      action: 'GAP_NOTE',
      currentStatement: '',
      suggestedFraming: `MISSING EVIDENCE (${gap.severity}): ${gap.requirement} — ${gap.suggestedAction}`,
      provenance: 'UNVERIFIED_CLAIM',
      rationale: 'Surface gap honestly for preparation; never fabricate this skill on the resume.',
    })
  }

  return {
    roleTitle: alignment.roleTitle,
    entries,
    untruthfulFabricationBlocked: true,
  }
}
