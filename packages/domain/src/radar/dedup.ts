import type {
  Opportunity,
  OpportunityChangeLogEntry,
  OpportunityKind,
  OpportunitySourceReference,
  RadarOpportunity,
  RadarOpportunityKind,
  TrustWarning,
} from './types.js'

const NOISE_WORDS_RE =
  /\b(hackathon|hackfest|hacks?|challenge|competition|contest|jam|sprint|buildathon|codefest|datathon|ideathon|the|a|an|of|for|by|and|edition|season|online|virtual|global|international|national)\b/gi

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'ref',
  'ref_src',
  'fbclid',
  'gclid',
  'source',
])

export function slugifyText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Deterministic zero-dependency content hash (FNV-1a 32-bit pairs) for change detection.
 */
export function computeDeterministicHash(input: string): string {
  let h1 = 0x811c9dc5
  let h2 = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i)
    h1 ^= code
    h1 = Math.imul(h1, 0x01000193)
    h2 ^= code ^ (i & 0xff)
    h2 = Math.imul(h2, 0x01000193)
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`
}

/**
 * Port of HACKATHON RADAR's `compute_identity_key`.
 * Generates a normalized cross-platform identity key retaining edition/cohort year
 * so distinct cohorts or years never merge.
 */
export function computeIdentityKey(title: string, startDateOrDeadline?: string, cohortYear?: number): string {
  const yearMatch = title.match(/\b(20\d{2})\b/)
  const extractedYear =
    yearMatch?.[1] ??
    (cohortYear ? String(cohortYear) : undefined) ??
    (startDateOrDeadline && startDateOrDeadline.length >= 4 && /^20\d{2}/.test(startDateOrDeadline)
      ? startDateOrDeadline.slice(0, 4)
      : '')

  let core = title.toLowerCase().replace(/\b(20\d{2})\b/g, ' ')
  core = core.replace(/\b\d+(st|nd|rd|th)\b/g, ' ')
  core = core.replace(NOISE_WORDS_RE, ' ')
  core = core.replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, '-')

  const base = core.length >= 4 ? core : slugifyText(title)
  const combined = extractedYear ? `${base}-${extractedYear}` : base
  return combined.replace(/^-+|-+$/g, '').slice(0, 150) || 'opportunity'
}

export function canonicalizeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim()
  if (!trimmed) return ''
  try {
    const url = new URL(trimmed)
    url.hostname = url.hostname.toLowerCase()
    url.hash = ''
    for (const key of Array.from(url.searchParams.keys())) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) {
        url.searchParams.delete(key)
      }
    }
    url.searchParams.sort()
    const pathname = url.pathname.replace(/\/+$/, '') || '/'
    url.pathname = pathname
    return url.toString()
  } catch {
    return trimmed.replace(/\/+$/, '').toLowerCase()
  }
}

export function normalizeOrgAndTitle(title: string, organizer: string): string {
  const normTitle = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  const normOrg = organizer
    .toLowerCase()
    .replace(/\b(inc|llc|ltd|corp|corporation|foundation)\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  return `${normOrg}::${normTitle}`
}

export function extractCohortYear(opp: Pick<Opportunity, 'sourceFacts'>): number | undefined {
  if (opp.sourceFacts.cohortYear) return opp.sourceFacts.cohortYear
  const titleYear = opp.sourceFacts.title.match(/\b(20\d{2})\b/)
  if (titleYear) return Number(titleYear[1])
  const dateStr = opp.sourceFacts.startIso || opp.sourceFacts.deadlineIso
  if (dateStr && /^20\d{2}/.test(dateStr)) {
    return Number(dateStr.slice(0, 4))
  }
  return undefined
}

/**
 * Ensures distinct cohorts or years never merge, even if URL or title looks similar.
 */
export function areSameOpportunityCohort(a: Opportunity, b: Opportunity): boolean {
  const yearA = extractCohortYear(a)
  const yearB = extractCohortYear(b)
  if (yearA !== undefined && yearB !== undefined && yearA !== yearB) {
    return false
  }
  if (a.sourceFacts.deadlineIso && b.sourceFacts.deadlineIso) {
    const tA = Date.parse(a.sourceFacts.deadlineIso)
    const tB = Date.parse(b.sourceFacts.deadlineIso)
    if (!Number.isNaN(tA) && !Number.isNaN(tB)) {
      const diffDays = Math.abs(tA - tB) / (1000 * 60 * 60 * 24)
      // Deadlines more than 120 days apart represent different cohorts/cycles
      if (diffDays > 120) {
        return false
      }
    }
  }
  return true
}

export function mapLegacyKindToOpportunityKind(kind: RadarOpportunityKind): OpportunityKind {
  switch (kind) {
    case 'HACKATHON':
      return 'HACKATHON'
    case 'CONTEST':
      return 'TECHNICAL_COMPETITION'
    case 'INTERNSHIP':
      return 'INTERNSHIP'
    case 'JOB':
      return 'GRADUATE_JOB'
    case 'RESEARCH':
      return 'RESEARCH_INTERNSHIP'
    case 'OPEN_SOURCE':
      return 'OPEN_SOURCE_PROGRAM'
    case 'SCHOLARSHIP':
      return 'SCHOLARSHIP'
  }
}

export function mapOpportunityKindToLegacyKind(kind: OpportunityKind): RadarOpportunityKind {
  switch (kind) {
    case 'HACKATHON':
      return 'HACKATHON'
    case 'TECHNICAL_COMPETITION':
    case 'WORKSHOP':
    case 'CONFERENCE':
      return 'CONTEST'
    case 'INTERNSHIP':
      return 'INTERNSHIP'
    case 'GRADUATE_JOB':
      return 'JOB'
    case 'RESEARCH_INTERNSHIP':
      return 'RESEARCH'
    case 'OPEN_SOURCE_PROGRAM':
    case 'MENTORSHIP_PROGRAM':
      return 'OPEN_SOURCE'
    case 'SCHOLARSHIP':
    case 'FELLOWSHIP':
      return 'SCHOLARSHIP'
  }
}

export function normalizeFromLegacyRadarOpportunity(
  legacy: RadarOpportunity,
  sourceId = 'hackathon_radar_import',
  nowIso = new Date().toISOString()
): Opportunity {
  const kind = mapLegacyKindToOpportunityKind(legacy.kind)
  const canonicalUrl = canonicalizeUrl(legacy.url)
  const identityKey = computeIdentityKey(legacy.title, legacy.startIso || legacy.deadlineIso)
  const contentHash = computeDeterministicHash(
    JSON.stringify({
      title: legacy.title,
      organizer: legacy.organizer,
      deadlineIso: legacy.deadlineIso ?? '',
      url: canonicalUrl,
      summary: legacy.summary,
    })
  )

  const base: Opportunity = {
    id: legacy.id || `opp_${computeDeterministicHash(`${identityKey}:${canonicalUrl}`)}`,
    sourceFacts: {
      title: legacy.title.trim(),
      organizer: legacy.organizer.trim() || 'Unknown Organizer',
      kind,
      summary: legacy.summary.trim(),
      canonicalUrl,
      ...(canonicalUrl ? { officialSourceUrl: canonicalUrl } : {}),
      ...(legacy.deadlineIso !== undefined ? { deadlineIso: legacy.deadlineIso } : {}),
      ...(legacy.startIso !== undefined ? { startIso: legacy.startIso } : {}),
      isRemote: legacy.eligibility.remoteAllowed,
      ...(legacy.prizeOrCompensation !== undefined
        ? { compensationOrPrize: legacy.prizeOrCompensation }
        : {}),
      tags: [...legacy.tags],
      eligibility: {
        locations: [...legacy.eligibility.locations],
        remoteAllowed: legacy.eligibility.remoteAllowed,
        studentEligible: legacy.eligibility.studentEligible,
        ...(legacy.eligibility.graduationYears
          ? { graduationYears: [...legacy.eligibility.graduationYears] }
          : {}),
        requiredSkills: [...legacy.eligibility.requiredSkills],
      },
    },
    inferredAttributes: {
      inferredSkills: [...legacy.eligibility.requiredSkills],
      inferredDomains: [...legacy.tags.slice(0, 4)],
      difficultyEstimate: 'UNKNOWN',
      confidenceScore: legacy.provenance.isSimulated ? 0.3 : 0.7,
      inferenceNotes: ['Normalized from HACKATHON RADAR v1.0 envelope.'],
    },
    userProvidedInfo: {
      userNotes: '',
      customTags: [],
    },
    provenance: {
      identityKey,
      primarySourceId: sourceId,
      primarySourceName: legacy.provenance.sourceName,
      sourceReferences: [
        {
          sourceId,
          sourceName: legacy.provenance.sourceName,
          sourceUrl: legacy.provenance.sourceUrl || canonicalUrl,
          externalId: legacy.id,
          fetchedAt: legacy.provenance.fetchedAt || nowIso,
          contentHash,
          ...(legacy.deadlineIso !== undefined ? { observedDeadlineIso: legacy.deadlineIso } : {}),
        },
      ],
      firstSeenAt: legacy.provenance.fetchedAt || nowIso,
      fetchedAt: legacy.provenance.fetchedAt || nowIso,
      updatedAt: nowIso,
      contentHash,
      ...(legacy.provenance.isSimulated !== undefined
        ? { isSimulated: legacy.provenance.isSimulated }
        : {}),
    },
    freshness: {
      lastCheckedAt: legacy.provenance.fetchedAt || nowIso,
      lastChangedAt: nowIso,
      isStale: false,
      status:
        legacy.deadlineIso && Date.parse(legacy.deadlineIso) < Date.parse(nowIso) ? 'EXPIRED' : 'ACTIVE',
    },
    uncertainty: {
      missingFields: [],
      conflictingFields: [],
      trustWarnings: [],
    },
  }

  return withEvaluatedUncertainty(base, nowIso)
}

export function toLegacyRadarOpportunity(opp: Opportunity): RadarOpportunity {
  return {
    id: opp.id,
    title: opp.sourceFacts.title,
    organizer: opp.sourceFacts.organizer,
    kind: mapOpportunityKindToLegacyKind(opp.sourceFacts.kind),
    summary: opp.sourceFacts.summary,
    url: opp.sourceFacts.officialSourceUrl || opp.sourceFacts.canonicalUrl,
    ...(opp.sourceFacts.deadlineIso !== undefined ? { deadlineIso: opp.sourceFacts.deadlineIso } : {}),
    ...(opp.sourceFacts.startIso !== undefined ? { startIso: opp.sourceFacts.startIso } : {}),
    ...(opp.sourceFacts.compensationOrPrize !== undefined
      ? { prizeOrCompensation: opp.sourceFacts.compensationOrPrize }
      : {}),
    tags: [...opp.sourceFacts.tags],
    eligibility: {
      locations: [...opp.sourceFacts.eligibility.locations],
      remoteAllowed: opp.sourceFacts.eligibility.remoteAllowed,
      studentEligible: opp.sourceFacts.eligibility.studentEligible ?? true,
      ...(opp.sourceFacts.eligibility.graduationYears
        ? { graduationYears: [...opp.sourceFacts.eligibility.graduationYears] }
        : {}),
      requiredSkills: [...opp.sourceFacts.eligibility.requiredSkills],
    },
    provenance: {
      sourceName: opp.provenance.primarySourceName,
      sourceUrl: opp.provenance.sourceReferences[0]?.sourceUrl || opp.sourceFacts.canonicalUrl,
      fetchedAt: opp.provenance.fetchedAt,
      ...(opp.provenance.isSimulated !== undefined ? { isSimulated: opp.provenance.isSimulated } : {}),
    },
  }
}

const SENSITIVE_DATA_RE = /\b(ssn|social security|aadhaar|passport number|bank account|credit card|cvv|pin)\b/i

export function evaluateTrustWarnings(opp: Opportunity, nowIso = new Date().toISOString()): {
  missingFields: string[]
  conflictingFields: string[]
  trustWarnings: TrustWarning[]
} {
  const missingFields: string[] = []
  const conflictingFields: string[] = []
  const trustWarnings: TrustWarning[] = []

  if (!opp.sourceFacts.deadlineIso) missingFields.push('deadlineIso')
  if (opp.sourceFacts.eligibility.studentEligible === undefined) missingFields.push('eligibility.studentEligible')
  if (opp.sourceFacts.eligibility.locations.length === 0 && !opp.sourceFacts.isRemote) {
    missingFields.push('eligibility.locations')
  }

  // Expired or removed listing check (respect user-provided customDeadlineIso if present)
  const effectiveDeadline = opp.userProvidedInfo.customDeadlineIso || opp.sourceFacts.deadlineIso
  if (opp.freshness.status === 'REMOVED') {
    trustWarnings.push({
      code: 'REMOVED_LISTING',
      severity: 'CRITICAL',
      message: 'Listing was reported removed or unavailable at the upstream source.',
    })
  } else if (
    opp.freshness.status === 'EXPIRED' ||
    (effectiveDeadline &&
      !Number.isNaN(Date.parse(effectiveDeadline)) &&
      Date.parse(effectiveDeadline) < Date.parse(nowIso))
  ) {
    trustWarnings.push({
      code: 'EXPIRED_LISTING',
      severity: 'WARNING',
      message: `Deadline (${effectiveDeadline ?? 'past'}) has passed.`,
      field: 'deadlineIso',
    })
  }

  // Conflicting deadlines across multiple source references
  const distinctDeadlines = new Set(
    opp.provenance.sourceReferences
      .map((r) => r.observedDeadlineIso?.slice(0, 10))
      .filter((d): d is string => Boolean(d))
  )
  if (distinctDeadlines.size > 1) {
    conflictingFields.push('deadlineIso')
    trustWarnings.push({
      code: 'CONFLICTING_DEADLINE',
      severity: 'WARNING',
      message: `Multiple sources report different deadlines (${Array.from(distinctDeadlines).join(' vs ')}). Verify on official page.`,
      field: 'deadlineIso',
    })
  }

  // Missing official source link
  const officialUrl = opp.sourceFacts.officialSourceUrl || opp.sourceFacts.canonicalUrl
  if (!officialUrl || !/^https?:\/\//i.test(officialUrl)) {
    missingFields.push('officialSourceUrl')
    trustWarnings.push({
      code: 'MISSING_OFFICIAL_SOURCE_LINK',
      severity: 'WARNING',
      message: 'No verified http/https official source link is attached.',
      field: 'officialSourceUrl',
    })
  }

  // Unverified organization
  const org = opp.sourceFacts.organizer.trim().toLowerCase()
  if (!org || org === 'unknown' || org === 'unknown organizer' || org === 'n/a') {
    trustWarnings.push({
      code: 'UNVERIFIED_ORGANIZATION',
      severity: 'WARNING',
      message: 'Organizer name is missing or unverified.',
      field: 'organizer',
    })
  }

  // Suspicious fee request
  if (
    opp.sourceFacts.feeRequired ||
    /\b(registration fee|application fee|pay to apply|deposit required)\b/i.test(
      `${opp.sourceFacts.summary} ${opp.sourceFacts.feeAmountText ?? ''}`
    )
  ) {
    trustWarnings.push({
      code: 'SUSPICIOUS_FEE_REQUEST',
      severity: 'CRITICAL',
      message: 'Listing mentions an application/registration fee. Legitimate internships and most hackathons do not charge applicants.',
      field: 'feeRequired',
    })
  }

  // Sensitive personal data request
  const combinedText = `${opp.sourceFacts.summary} ${(opp.sourceFacts.personalDataRequested ?? []).join(' ')}`
  if (
    (opp.sourceFacts.personalDataRequested && opp.sourceFacts.personalDataRequested.length > 0) ||
    SENSITIVE_DATA_RE.test(combinedText)
  ) {
    trustWarnings.push({
      code: 'SENSITIVE_PERSONAL_DATA_REQUEST',
      severity: 'CRITICAL',
      message: 'Listing references sensitive personal/financial data (e.g. SSN, passport, bank details). Verify legitimacy before submitting.',
      field: 'personalDataRequested',
    })
  }

  // Stale cache indicator
  if (opp.freshness.isStale) {
    trustWarnings.push({
      code: 'STALE_CACHE_DATA',
      severity: 'INFO',
      message: opp.freshness.staleReason || 'Showing cached opportunity data; live sync has not succeeded recently.',
    })
  }

  if (missingFields.length > 0) {
    trustWarnings.push({
      code: 'INCOMPLETE_ELIGIBILITY_FACTS',
      severity: 'INFO',
      message: `Missing source facts: ${missingFields.join(', ')}.`,
    })
  }

  return { missingFields, conflictingFields, trustWarnings }
}

export function withEvaluatedUncertainty(opp: Opportunity, nowIso = new Date().toISOString()): Opportunity {
  const effectiveDeadline = opp.userProvidedInfo.customDeadlineIso || opp.sourceFacts.deadlineIso
  const isPastDeadline =
    effectiveDeadline !== undefined &&
    !Number.isNaN(Date.parse(effectiveDeadline)) &&
    Date.parse(effectiveDeadline) < Date.parse(nowIso)

  const updatedOpp: Opportunity = {
    ...opp,
    freshness: {
      ...opp.freshness,
      status:
        opp.freshness.status === 'REMOVED'
          ? 'REMOVED'
          : isPastDeadline
          ? 'EXPIRED'
          : opp.freshness.status === 'EXPIRED' && opp.userProvidedInfo.customDeadlineIso
          ? 'ACTIVE'
          : opp.freshness.status,
    },
  }

  return {
    ...updatedOpp,
    uncertainty: evaluateTrustWarnings(updatedOpp, nowIso),
  }
}

function mergeSourceReferences(
  existingRefs: readonly OpportunitySourceReference[],
  incomingRefs: readonly OpportunitySourceReference[]
): OpportunitySourceReference[] {
  const map = new Map<string, OpportunitySourceReference>()
  for (const ref of existingRefs) {
    map.set(`${ref.sourceId}::${canonicalizeUrl(ref.sourceUrl)}`, ref)
  }
  for (const ref of incomingRefs) {
    map.set(`${ref.sourceId}::${canonicalizeUrl(ref.sourceUrl)}`, ref)
  }
  return Array.from(map.values())
}

export interface DeduplicationMergeResult {
  readonly opportunities: readonly Opportunity[]
  readonly changeLog: readonly OpportunityChangeLogEntry[]
  readonly mergedCount: number
  readonly addedCount: number
}

/**
 * Deduplicates and merges incoming opportunities into existing ones.
 * - Matches by canonical URL, identityKey, or normalized org+title
 * - Never merges distinct cohorts/years (`areSameOpportunityCohort`)
 * - Preserves multiple source references and userProvidedInfo
 * - Emits material change audit log entries
 */
export function deduplicateAndMergeOpportunities(
  existing: readonly Opportunity[],
  incoming: readonly Opportunity[],
  nowIso = new Date().toISOString()
): DeduplicationMergeResult {
  const result = existing.map((o) => ({ ...o }))
  const changeLog: OpportunityChangeLogEntry[] = []
  let mergedCount = 0
  let addedCount = 0

  const urlToIdx = new Map<string, number[]>()
  const identityToIdx = new Map<string, number[]>()
  const orgTitleToIdx = new Map<string, number[]>()

  const pushIndex = (map: Map<string, number[]>, key: string, idx: number) => {
    if (!key) return
    const list = map.get(key)
    if (list) list.push(idx)
    else map.set(key, [idx])
  }

  const indexOpportunity = (opp: Opportunity, idx: number) => {
    pushIndex(urlToIdx, canonicalizeUrl(opp.sourceFacts.canonicalUrl), idx)
    pushIndex(identityToIdx, opp.provenance.identityKey, idx)
    pushIndex(orgTitleToIdx, normalizeOrgAndTitle(opp.sourceFacts.title, opp.sourceFacts.organizer), idx)
  }

  for (let i = 0; i < result.length; i++) {
    indexOpportunity(result[i]!, i)
  }

  for (const incRaw of incoming) {
    const inc = withEvaluatedUncertainty(incRaw, nowIso)
    const incUrl = canonicalizeUrl(inc.sourceFacts.canonicalUrl)
    const incOrgTitle = normalizeOrgAndTitle(inc.sourceFacts.title, inc.sourceFacts.organizer)

    let matchIdx = -1
    const findCohortMatch = (candidates: number[] | undefined): number => {
      if (!candidates) return -1
      for (const idx of candidates) {
        if (areSameOpportunityCohort(result[idx]!, inc)) return idx
      }
      return -1
    }

    if (incUrl) matchIdx = findCohortMatch(urlToIdx.get(incUrl))
    if (matchIdx === -1) matchIdx = findCohortMatch(identityToIdx.get(inc.provenance.identityKey))
    if (matchIdx === -1) matchIdx = findCohortMatch(orgTitleToIdx.get(incOrgTitle))

    if (matchIdx === -1) {
      const newIdx = result.length
      result.push(inc)
      indexOpportunity(inc, newIdx)
      addedCount++
      continue
    }

    const ex = result[matchIdx]!
    mergedCount++

    const recordChange = (field: string, prevVal: string | undefined, nextVal: string | undefined) => {
      const p = prevVal ?? ''
      const n = nextVal ?? ''
      if (p !== n && n !== '') {
        changeLog.push({
          id: `chg_${computeDeterministicHash(`${ex.id}:${field}:${nowIso}:${n}`)}`,
          opportunityId: ex.id,
          field,
          previousValue: p,
          newValue: n,
          sourceId: inc.provenance.primarySourceId,
          detectedAt: nowIso,
        })
      }
    }

    recordChange('deadlineIso', ex.sourceFacts.deadlineIso, inc.sourceFacts.deadlineIso)
    recordChange('canonicalUrl', ex.sourceFacts.canonicalUrl, inc.sourceFacts.canonicalUrl)
    recordChange('compensationOrPrize', ex.sourceFacts.compensationOrPrize, inc.sourceFacts.compensationOrPrize)
    recordChange('status', ex.freshness.status, inc.freshness.status)

    const mergedRefs = mergeSourceReferences(
      ex.provenance.sourceReferences,
      inc.provenance.sourceReferences
    )

    const merged: Opportunity = withEvaluatedUncertainty(
      {
        ...ex,
        sourceFacts: {
          ...ex.sourceFacts,
          summary:
            inc.sourceFacts.summary.length > ex.sourceFacts.summary.length
              ? inc.sourceFacts.summary
              : ex.sourceFacts.summary,
          ...(inc.sourceFacts.deadlineIso || ex.sourceFacts.deadlineIso
            ? { deadlineIso: inc.sourceFacts.deadlineIso || ex.sourceFacts.deadlineIso }
            : {}),
          ...(inc.sourceFacts.deadlineTimezone || ex.sourceFacts.deadlineTimezone
            ? { deadlineTimezone: inc.sourceFacts.deadlineTimezone || ex.sourceFacts.deadlineTimezone }
            : {}),
          ...(ex.sourceFacts.officialSourceUrl || inc.sourceFacts.officialSourceUrl
            ? { officialSourceUrl: ex.sourceFacts.officialSourceUrl || inc.sourceFacts.officialSourceUrl }
            : {}),
          ...(inc.sourceFacts.compensationOrPrize || ex.sourceFacts.compensationOrPrize
            ? {
                compensationOrPrize:
                  inc.sourceFacts.compensationOrPrize || ex.sourceFacts.compensationOrPrize,
              }
            : {}),
          tags: Array.from(new Set([...ex.sourceFacts.tags, ...inc.sourceFacts.tags])),
          eligibility: {
            ...ex.sourceFacts.eligibility,
            locations: Array.from(
              new Set([...ex.sourceFacts.eligibility.locations, ...inc.sourceFacts.eligibility.locations])
            ),
            requiredSkills: Array.from(
              new Set([
                ...ex.sourceFacts.eligibility.requiredSkills,
                ...inc.sourceFacts.eligibility.requiredSkills,
              ])
            ),
            remoteAllowed: ex.sourceFacts.eligibility.remoteAllowed || inc.sourceFacts.eligibility.remoteAllowed,
            ...(
              (ex.sourceFacts.eligibility.studentEligible ?? inc.sourceFacts.eligibility.studentEligible) !==
              undefined
                ? {
                    studentEligible:
                      ex.sourceFacts.eligibility.studentEligible ?? inc.sourceFacts.eligibility.studentEligible,
                  }
                : {}
            ),
          },
        },
        inferredAttributes: {
          ...ex.inferredAttributes,
          inferredSkills: Array.from(
            new Set([...ex.inferredAttributes.inferredSkills, ...inc.inferredAttributes.inferredSkills])
          ),
          inferredDomains: Array.from(
            new Set([...ex.inferredAttributes.inferredDomains, ...inc.inferredAttributes.inferredDomains])
          ),
        },
        // Always preserve user-provided annotations & manual overrides
        userProvidedInfo: ex.userProvidedInfo,
        provenance: {
          ...ex.provenance,
          sourceReferences: mergedRefs,
          fetchedAt: inc.provenance.fetchedAt,
          updatedAt: nowIso,
          contentHash: inc.provenance.contentHash,
        },
        freshness: {
          lastCheckedAt: nowIso,
          lastChangedAt: changeLog.some((c) => c.opportunityId === ex.id) ? nowIso : ex.freshness.lastChangedAt,
          isStale: false,
          status: inc.freshness.status,
        },
      },
      nowIso
    )

    result[matchIdx] = merged
  }

  return {
    opportunities: result,
    changeLog,
    mergedCount,
    addedCount,
  }
}
