/**
 * Portolan Opportunity Radar — Modular Source Adapters & Ingestion Manager
 *
 * Supports:
 * 1. HACKATHON RADAR v1.0 / Portolan v2.0 RadarFeedEnvelope JSON import & export
 * 2. Official public ATS APIs: Greenhouse, Lever, Ashby
 * 3. Official Codeforces contest.list public API
 * 4. Permitted public RSS/Atom/JSON feeds & manual user import
 *
 * Enforces SSRF guards, per-source rate limits, ETag/Last-Modified conditional requests,
 * exponential backoff, AbortSignal cancellation, source-level failure isolation,
 * offline last-known-good caching, and stale-data indicators.
 */

import {
  canonicalizeUrl,
  computeDeterministicHash,
  computeIdentityKey,
  deduplicateAndMergeOpportunities,
  mapLegacyKindToOpportunityKind,
  normalizeFromLegacyRadarOpportunity,
  toLegacyRadarOpportunity,
  withEvaluatedUncertainty,
  type Opportunity,
  type OpportunityKind,
  type RadarFeedEnvelope,
  type RadarOpportunityKind,
  type RadarSourceConfig,
  type RadarSourceHealth,
} from '@portolan/domain'
import type { SqliteRadarStorage } from './radarStorage.js'
import { safeFetchPublicUrl, SsrfBlockedError, type DnsLookupFn } from './urlSecurity.js'

function isHttpOrHttpsUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl.trim())
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

const VALID_OPPORTUNITY_KINDS = new Set<OpportunityKind>([
  'HACKATHON',
  'INTERNSHIP',
  'GRADUATE_JOB',
  'RESEARCH_INTERNSHIP',
  'FELLOWSHIP',
  'SCHOLARSHIP',
  'OPEN_SOURCE_PROGRAM',
  'TECHNICAL_COMPETITION',
  'WORKSHOP',
  'CONFERENCE',
  'MENTORSHIP_PROGRAM',
])

const LEGACY_KINDS = new Set<RadarOpportunityKind>([
  'HACKATHON',
  'CONTEST',
  'INTERNSHIP',
  'JOB',
  'RESEARCH',
  'OPEN_SOURCE',
  'SCHOLARSHIP',
])

function normalizeOpportunityKind(rawKind: unknown, fallback: OpportunityKind): OpportunityKind {
  if (typeof rawKind !== 'string') return fallback
  const upper = rawKind.trim().toUpperCase()
  if (VALID_OPPORTUNITY_KINDS.has(upper as OpportunityKind)) {
    return upper as OpportunityKind
  }
  if (LEGACY_KINDS.has(upper as RadarOpportunityKind)) {
    return mapLegacyKindToOpportunityKind(upper as RadarOpportunityKind)
  }
  return fallback
}

const MAX_XML_BYTES = 2 * 1024 * 1024
const MAX_XML_NODES = 10_000

function decodeXmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (match, entity: string) => {
    const lower = entity.toLowerCase()
    switch (lower) {
      case 'amp':
        return '&'
      case 'lt':
        return '<'
      case 'gt':
        return '>'
      case 'quot':
        return '"'
      case 'apos':
        return "'"
      case 'nbsp':
        return ' '
      default: {
        if (lower.startsWith('#x')) {
          const code = Number.parseInt(lower.slice(2), 16)
          if (Number.isInteger(code) && code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)) {
            return String.fromCodePoint(code)
          }
          return ''
        }
        if (lower.startsWith('#')) {
          const code = Number.parseInt(lower.slice(1), 10)
          if (Number.isInteger(code) && code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)) {
            return String.fromCodePoint(code)
          }
          return ''
        }
        return match
      }
    }
  })
}

function stripHtml(html: string): string {
  return decodeXmlEntities(
    html
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim()
}

function inferKindFromTitle(title: string, fallback: OpportunityKind): OpportunityKind {
  const t = title.toLowerCase()
  if (/\bresearch\b/.test(t) && /\bintern(ship)?\b/.test(t)) return 'RESEARCH_INTERNSHIP'
  if (/\bintern(ship)?\b/.test(t)) return 'INTERNSHIP'
  if (/\bresearch\b/.test(t)) return 'RESEARCH_INTERNSHIP'
  if (/\bfellow(ship)?\b/.test(t)) return 'FELLOWSHIP'
  if (/\bscholarship\b/.test(t)) return 'SCHOLARSHIP'
  if (/\bhackathon\b/.test(t)) return 'HACKATHON'
  if (/\b(new grad|graduate|junior|entry[- ]level|engineer)\b/.test(t)) return 'GRADUATE_JOB'
  return fallback
}

function buildNormalizedOpportunity(params: {
  idSeed: string
  title: string
  organizer: string
  kind: OpportunityKind
  summary: string
  url: string
  deadlineIso?: string
  startIso?: string
  locationText?: string
  locations?: readonly string[]
  isRemote?: boolean
  compensationOrPrize?: string
  tags?: readonly string[]
  requiredSkills?: readonly string[]
  externalId?: string
  sourceId: string
  sourceName: string
  sourceUrl: string
  nowIso: string
}): Opportunity {
  const canonicalUrl = canonicalizeUrl(params.url)
  const identityKey = computeIdentityKey(params.title, params.startIso || params.deadlineIso)
  const contentHash = computeDeterministicHash(
    JSON.stringify({
      title: params.title,
      organizer: params.organizer,
      deadlineIso: params.deadlineIso ?? '',
      url: canonicalUrl,
      summary: params.summary.slice(0, 400),
    })
  )

  return withEvaluatedUncertainty(
    {
      id: `opp_${computeDeterministicHash(`${params.sourceId}:${params.idSeed}:${identityKey}`)}`,
      sourceFacts: {
        title: params.title.trim(),
        organizer: params.organizer.trim() || 'Unknown Organizer',
        kind: params.kind,
        summary: params.summary.trim().slice(0, 1500),
        canonicalUrl,
        officialSourceUrl: canonicalUrl || undefined,
        deadlineIso: params.deadlineIso,
        startIso: params.startIso,
        locationText: params.locationText,
        isRemote: Boolean(params.isRemote),
        compensationOrPrize: params.compensationOrPrize,
        tags: params.tags ? [...params.tags] : [],
        eligibility: {
          locations: params.locations ? [...params.locations] : params.locationText ? [params.locationText] : [],
          remoteAllowed: Boolean(params.isRemote),
          studentEligible:
            params.kind === 'INTERNSHIP' ||
            params.kind === 'HACKATHON' ||
            params.kind === 'SCHOLARSHIP' ||
            params.kind === 'TECHNICAL_COMPETITION'
              ? true
              : undefined,
          requiredSkills: params.requiredSkills ? [...params.requiredSkills] : [],
        },
      },
      inferredAttributes: {
        inferredSkills: params.requiredSkills ? [...params.requiredSkills] : [],
        inferredDomains: params.tags ? [...params.tags.slice(0, 4)] : [],
        difficultyEstimate: 'UNKNOWN',
        confidenceScore: 0.75,
        inferenceNotes: [`Ingested from ${params.sourceName}.`],
      },
      userProvidedInfo: {
        userNotes: '',
        customTags: [],
      },
      provenance: {
        identityKey,
        primarySourceId: params.sourceId,
        primarySourceName: params.sourceName,
        sourceReferences: [
          {
            sourceId: params.sourceId,
            sourceName: params.sourceName,
            sourceUrl: params.sourceUrl,
            externalId: params.externalId,
            fetchedAt: params.nowIso,
            contentHash,
            observedDeadlineIso: params.deadlineIso,
          },
        ],
        firstSeenAt: params.nowIso,
        fetchedAt: params.nowIso,
        updatedAt: params.nowIso,
        contentHash,
      },
      freshness: {
        lastCheckedAt: params.nowIso,
        lastChangedAt: params.nowIso,
        isStale: false,
        status: 'ACTIVE',
      },
      uncertainty: {
        missingFields: [],
        conflictingFields: [],
        trustWarnings: [],
      },
    },
    params.nowIso
  )
}

// ── 1. RadarFeedEnvelope Import & Export ──────────────────────────────────────

export function parseRadarFeedEnvelope(
  jsonText: string,
  sourceId = 'hackathon_radar_envelope',
  nowIso = new Date().toISOString()
): Opportunity[] {
  const parsed = JSON.parse(jsonText) as Partial<RadarFeedEnvelope>
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('INVALID_ENVELOPE: Expected JSON object')
  }
  if (parsed.schemaVersion !== '1.0' && parsed.schemaVersion !== '2.0') {
    throw new Error(`UNSUPPORTED_ENVELOPE_VERSION: ${String(parsed.schemaVersion)}`)
  }
  if (Array.isArray(parsed.normalizedOpportunities) && parsed.normalizedOpportunities.length > 0) {
    return parsed.normalizedOpportunities.map((o) => withEvaluatedUncertainty(o, nowIso))
  }
  if (!Array.isArray(parsed.opportunities)) {
    throw new Error('INVALID_ENVELOPE: opportunities array is required')
  }
  return parsed.opportunities.map((legacy) =>
    normalizeFromLegacyRadarOpportunity(legacy, sourceId, nowIso)
  )
}

export function exportRadarFeedEnvelope(
  opportunities: readonly Opportunity[],
  nowIso = new Date().toISOString()
): RadarFeedEnvelope {
  return {
    schemaVersion: '2.0',
    generatedAt: nowIso,
    sourceSystem: 'PORTOLAN_EXPORT',
    opportunities: opportunities.map(toLegacyRadarOpportunity),
    normalizedOpportunities: opportunities,
  }
}

// ── 2. Official Public ATS Adapters (Greenhouse, Lever, Ashby) ────────────────

export function parseGreenhouseJobsResponse(
  jsonText: string,
  source: RadarSourceConfig,
  nowIso = new Date().toISOString()
): Opportunity[] {
  const data = JSON.parse(jsonText) as {
    jobs?: Array<{
      id: number | string
      title?: string
      absolute_url?: string
      location?: { name?: string }
      content?: string
      updated_at?: string
      application_deadline?: string | null
      departments?: Array<{ name?: string }>
    }>
  }
  const jobs = Array.isArray(data?.jobs) ? data.jobs : []
  const max = source.maxItems ?? 50
  return jobs.slice(0, max).map((job) => {
    const title = String(job.title ?? 'Engineering Role')
    const locName = String(job.location?.name ?? '')
    const isRemote = /remote/i.test(locName)
    const tags = (job.departments ?? []).map((d) => String(d.name ?? '')).filter(Boolean)
    const deadlineIso =
      typeof job.application_deadline === 'string' &&
      job.application_deadline.trim() &&
      !Number.isNaN(Date.parse(job.application_deadline))
        ? new Date(job.application_deadline).toISOString()
        : undefined
    return buildNormalizedOpportunity({
      idSeed: String(job.id),
      title,
      organizer: source.name,
      kind: inferKindFromTitle(title, source.defaultOpportunityKind ?? 'INTERNSHIP'),
      summary: stripHtml(String(job.content ?? title)),
      url: String(job.absolute_url ?? source.url),
      deadlineIso,
      locationText: locName || undefined,
      locations: locName ? [locName] : [],
      isRemote,
      tags,
      externalId: String(job.id),
      sourceId: source.id,
      sourceName: source.name,
      sourceUrl: source.url,
      nowIso,
    })
  })
}

export function parseLeverPostingsResponse(
  jsonText: string,
  source: RadarSourceConfig,
  nowIso = new Date().toISOString()
): Opportunity[] {
  const data = JSON.parse(jsonText) as Array<{
    id: string
    text?: string
    hostedUrl?: string
    applyUrl?: string
    descriptionPlain?: string
    categories?: { location?: string; team?: string; commitment?: string }
    workplaceType?: string
  }>
  const postings = Array.isArray(data) ? data : []
  const max = source.maxItems ?? 50
  return postings.slice(0, max).map((p) => {
    const title = String(p.text ?? 'Engineering Role')
    const locName = String(p.categories?.location ?? '')
    const isRemote =
      /remote/i.test(locName) || /remote/i.test(String(p.workplaceType ?? ''))
    const tags = [p.categories?.team, p.categories?.commitment].filter((x): x is string => Boolean(x))
    return buildNormalizedOpportunity({
      idSeed: String(p.id),
      title,
      organizer: source.name,
      kind: inferKindFromTitle(title, source.defaultOpportunityKind ?? 'INTERNSHIP'),
      summary: String(p.descriptionPlain ?? title),
      url: String(p.hostedUrl ?? p.applyUrl ?? source.url),
      locationText: locName || undefined,
      locations: locName ? [locName] : [],
      isRemote,
      tags,
      externalId: String(p.id),
      sourceId: source.id,
      sourceName: source.name,
      sourceUrl: source.url,
      nowIso,
    })
  })
}

export function parseAshbyJobsResponse(
  jsonText: string,
  source: RadarSourceConfig,
  nowIso = new Date().toISOString()
): Opportunity[] {
  const data = JSON.parse(jsonText) as {
    jobs?: Array<{
      id: string
      title?: string
      jobUrl?: string
      applyUrl?: string
      location?: string
      isRemote?: boolean
      department?: string
      descriptionPlain?: string
      publishedAt?: string
    }>
  }
  const jobs = Array.isArray(data?.jobs) ? data.jobs : []
  const max = source.maxItems ?? 50
  return jobs.slice(0, max).map((job) => {
    const title = String(job.title ?? 'Engineering Role')
    const locName = String(job.location ?? '')
    const isRemote = Boolean(job.isRemote) || /remote/i.test(locName)
    const startIso =
      typeof job.publishedAt === 'string' &&
      job.publishedAt.trim() &&
      !Number.isNaN(Date.parse(job.publishedAt))
        ? new Date(job.publishedAt).toISOString()
        : undefined
    return buildNormalizedOpportunity({
      idSeed: String(job.id),
      title,
      organizer: source.name,
      kind: inferKindFromTitle(title, source.defaultOpportunityKind ?? 'INTERNSHIP'),
      summary: String(job.descriptionPlain ?? title),
      url: String(job.jobUrl ?? job.applyUrl ?? source.url),
      startIso,
      locationText: locName || undefined,
      locations: locName ? [locName] : [],
      isRemote,
      tags: job.department ? [job.department] : [],
      externalId: String(job.id),
      sourceId: source.id,
      sourceName: source.name,
      sourceUrl: source.url,
      nowIso,
    })
  })
}

// ── 3. Official Codeforces contest.list Adapter ───────────────────────────────

export function parseCodeforcesContestsResponse(
  jsonText: string,
  source: RadarSourceConfig,
  nowIso = new Date().toISOString()
): Opportunity[] {
  const data = JSON.parse(jsonText) as {
    status?: string
    result?: Array<{
      id: number
      name: string
      type?: string
      phase?: string
      durationSeconds?: number
      startTimeSeconds?: number
    }>
  }
  if (data?.status !== 'OK' || !Array.isArray(data.result)) {
    throw new Error('INVALID_CODEFORCES_RESPONSE')
  }
  const max = source.maxItems ?? 30
  const upcoming = data.result.filter((c) => c.phase === 'BEFORE' || c.phase === 'CODING')
  return upcoming.slice(0, max).map((c) => {
    const startIso = c.startTimeSeconds ? new Date(c.startTimeSeconds * 1000).toISOString() : undefined
    const endIso =
      c.startTimeSeconds && c.durationSeconds
        ? new Date((c.startTimeSeconds + c.durationSeconds) * 1000).toISOString()
        : undefined
    return buildNormalizedOpportunity({
      idSeed: String(c.id),
      title: c.name,
      organizer: 'Codeforces',
      kind: 'TECHNICAL_COMPETITION',
      summary: `${c.type ?? 'ICPC/CF'} rated programming contest on Codeforces (${Math.round((c.durationSeconds ?? 7200) / 60)} mins).`,
      url: `https://codeforces.com/contest/${c.id}`,
      deadlineIso: startIso,
      startIso: startIso ?? endIso,
      locations: ['Global'],
      isRemote: true,
      tags: ['competitive-programming', 'algorithms', c.type ?? 'CF'].filter(Boolean),
      requiredSkills: ['Algorithms', 'Data Structures'],
      externalId: String(c.id),
      sourceId: source.id,
      sourceName: source.name,
      sourceUrl: source.url,
      nowIso,
    })
  })
}

// ── 4. Permitted Public RSS/Atom & Manual Import ──────────────────────────────

interface XmlNode {
  readonly name: string
  readonly localName: string
  readonly attrs: Record<string, string>
  readonly children: XmlNode[]
  readonly textParts: string[]
}

function readTagEndIndex(xmlText: string, startIndex: number): number {
  let quote: '"' | "'" | null = null
  for (let i = startIndex; i < xmlText.length; i++) {
    const ch = xmlText[i]!
    if (quote) {
      if (ch === quote) quote = null
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '>') {
      return i
    }
  }
  return -1
}

function parseXmlAttributes(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  const re = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g
  let match: RegExpExecArray | null
  while ((match = re.exec(attrText)) !== null) {
    const key = match[1]!.toLowerCase()
    const rawVal = match[2] ?? match[3] ?? match[4] ?? ''
    attrs[key] = decodeXmlEntities(rawVal)
  }
  return attrs
}

function parseBoundedXml(xmlText: string): XmlNode {
  if (Buffer.byteLength(xmlText, 'utf8') > MAX_XML_BYTES) {
    throw new Error(`XML_TOO_LARGE: Feed exceeds ${MAX_XML_BYTES} bytes limit`)
  }

  const root: XmlNode = {
    name: '#root',
    localName: '#root',
    attrs: {},
    children: [],
    textParts: [],
  }
  const stack: XmlNode[] = [root]
  let nodeCount = 0
  let pos = 0
  const len = xmlText.length

  while (pos < len) {
    const lt = xmlText.indexOf('<', pos)
    const current = stack[stack.length - 1]!
    if (lt === -1) {
      if (pos < len) {
        current.textParts.push(decodeXmlEntities(xmlText.slice(pos)))
      }
      break
    }

    if (lt > pos) {
      current.textParts.push(decodeXmlEntities(xmlText.slice(pos, lt)))
    }

    pos = lt
    if (xmlText.startsWith('<![CDATA[', pos)) {
      const end = xmlText.indexOf(']]>', pos + 9)
      if (end === -1) {
        current.textParts.push(xmlText.slice(pos + 9))
        break
      }
      current.textParts.push(xmlText.slice(pos + 9, end))
      pos = end + 3
      continue
    }

    if (xmlText.startsWith('<!--', pos)) {
      const end = xmlText.indexOf('-->', pos + 4)
      pos = end === -1 ? len : end + 3
      continue
    }

    if (xmlText.startsWith('<!', pos)) {
      let declStart = pos + 2
      while (declStart < len && /\s/.test(xmlText[declStart]!)) {
        declStart++
      }
      const head = xmlText.slice(declStart, declStart + 16)
      if (/^(DOCTYPE|ENTITY)\b/i.test(head)) {
        throw new Error('UNSAFE_XML: DOCTYPE and ENTITY declarations are forbidden')
      }
      const end = xmlText.indexOf('>', pos + 2)
      pos = end === -1 ? len : end + 1
      continue
    }

    if (xmlText.startsWith('<?', pos)) {
      const end = xmlText.indexOf('?>', pos + 2)
      pos = end === -1 ? len : end + 2
      continue
    }

    if (xmlText.startsWith('</', pos)) {
      const gt = xmlText.indexOf('>', pos + 2)
      if (gt === -1) break
      const closingName = xmlText.slice(pos + 2, gt).trim().toLowerCase()
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i]!.name.toLowerCase() === closingName) {
          stack.length = i
          break
        }
      }
      pos = gt + 1
      continue
    }

    const gt = readTagEndIndex(xmlText, pos + 1)
    if (gt === -1) break

    let tagBody = xmlText.slice(pos + 1, gt).trim()
    if (!tagBody || !/^[a-zA-Z_:]/.test(tagBody)) {
      current.textParts.push('<')
      pos += 1
      continue
    }

    const selfClosing = tagBody.endsWith('/')
    if (selfClosing) {
      tagBody = tagBody.slice(0, -1).trimEnd()
    }

    const spaceIdx = tagBody.search(/\s/)
    const name = spaceIdx === -1 ? tagBody : tagBody.slice(0, spaceIdx)
    const attrText = spaceIdx === -1 ? '' : tagBody.slice(spaceIdx + 1)
    const colonIdx = name.indexOf(':')
    const localName = colonIdx === -1 ? name : name.slice(colonIdx + 1)

    nodeCount++
    if (nodeCount > MAX_XML_NODES) {
      throw new Error(`XML_NODE_LIMIT_EXCEEDED: Feed exceeds ${MAX_XML_NODES} XML nodes`)
    }

    const node: XmlNode = {
      name,
      localName,
      attrs: attrText ? parseXmlAttributes(attrText) : {},
      children: [],
      textParts: [],
    }
    current.children.push(node)
    if (!selfClosing) {
      stack.push(node)
    }
    pos = gt + 1
  }

  return root
}

function collectNodesByLocalName(root: XmlNode, targetLocalNames: ReadonlySet<string>): XmlNode[] {
  const out: XmlNode[] = []
  const queue: XmlNode[] = [...root.children]
  let head = 0
  while (head < queue.length) {
    const node = queue[head++]!
    if (targetLocalNames.has(node.localName.toLowerCase())) {
      out.push(node)
    } else {
      for (const child of node.children) {
        queue.push(child)
      }
    }
  }
  return out
}

function getNodeText(node: XmlNode): string {
  const parts: string[] = [...node.textParts]
  for (const child of node.children) {
    parts.push(getNodeText(child))
  }
  return parts.join('').trim()
}

function findFirstChildText(parent: XmlNode, localNames: readonly string[]): string {
  for (const wanted of localNames) {
    const child = parent.children.find((c) => c.localName.toLowerCase() === wanted)
    if (child) {
      const text = getNodeText(child)
      if (text) return text
    }
  }
  return ''
}

function selectBestFeedLink(parent: XmlNode): string {
  const linkNodes = parent.children.filter((c) => c.localName.toLowerCase() === 'link')

  for (const node of linkNodes) {
    const relTokens = (node.attrs.rel ?? '')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
    const href = node.attrs.href?.trim() ?? ''
    if (relTokens.includes('alternate') && href && isHttpOrHttpsUrl(href)) {
      return href
    }
  }

  for (const node of linkNodes) {
    const rel = node.attrs.rel?.trim() ?? ''
    const href = node.attrs.href?.trim() ?? ''
    if (!rel && href && isHttpOrHttpsUrl(href)) {
      return href
    }
  }

  for (const node of linkNodes) {
    const text = getNodeText(node)
    if (text && isHttpOrHttpsUrl(text)) {
      return text
    }
  }

  for (const node of linkNodes) {
    const rel = (node.attrs.rel ?? '').toLowerCase()
    const href = node.attrs.href?.trim() ?? ''
    if (rel !== 'self' && href && isHttpOrHttpsUrl(href)) {
      return href
    }
  }

  return ''
}

export function parseRssOrAtomFeed(
  xmlText: string,
  source: RadarSourceConfig,
  nowIso = new Date().toISOString()
): Opportunity[] {
  const root = parseBoundedXml(xmlText)
  const itemNodes = collectNodesByLocalName(root, new Set(['item']))
  const entryNodes = itemNodes.length > 0 ? itemNodes : collectNodesByLocalName(root, new Set(['entry']))

  const max = source.maxItems ?? 40
  const results: Opportunity[] = []
  for (const node of entryNodes.slice(0, max)) {
    const title = findFirstChildText(node, ['title']).replace(/\s+/g, ' ').trim()
    const link = selectBestFeedLink(node)
    if (!title || !link || !isHttpOrHttpsUrl(link)) continue

    const rawSummary = findFirstChildText(node, ['description', 'summary', 'content', 'encoded'])
    const summary = (rawSummary ? stripHtml(rawSummary) : '') || title
    const pubDate = findFirstChildText(node, ['pubdate', 'updated', 'published', 'date'])
    const startIso = pubDate && !Number.isNaN(Date.parse(pubDate)) ? new Date(pubDate).toISOString() : undefined

    results.push(
      buildNormalizedOpportunity({
        idSeed: link,
        title,
        organizer: source.name,
        kind: inferKindFromTitle(title, source.defaultOpportunityKind ?? 'HACKATHON'),
        summary,
        url: link,
        startIso,
        locations: ['Global'],
        isRemote: /remote|online|virtual/i.test(`${title} ${summary}`),
        tags: ['feed'],
        externalId: link,
        sourceId: source.id,
        sourceName: source.name,
        sourceUrl: source.url,
        nowIso,
      })
    )
  }
  return results
}

export interface ManualOpportunityInput {
  readonly title: string
  readonly organizer: string
  readonly kind: OpportunityKind
  readonly url: string
  readonly summary: string
  readonly deadlineIso?: string
  readonly deadlineTimezone?: string
  readonly locationText?: string
  readonly isRemote?: boolean
  readonly compensationOrPrize?: string
  readonly requiredSkills?: readonly string[]
  readonly tags?: readonly string[]
}

export function buildManualOpportunity(
  input: ManualOpportunityInput,
  nowIso = new Date().toISOString()
): Opportunity {
  if (!isHttpOrHttpsUrl(input.url)) {
    throw new Error('INVALID_URL: Manual opportunity URL must be a valid http/https URL')
  }
  const opp = buildNormalizedOpportunity({
    idSeed: `${input.title}:${input.organizer}:${nowIso}`,
    title: input.title,
    organizer: input.organizer,
    kind: input.kind,
    summary: input.summary,
    url: input.url,
    deadlineIso: input.deadlineIso,
    locationText: input.locationText,
    locations: input.locationText ? [input.locationText] : [],
    isRemote: input.isRemote ?? true,
    compensationOrPrize: input.compensationOrPrize,
    tags: input.tags,
    requiredSkills: input.requiredSkills,
    sourceId: 'manual_user_import',
    sourceName: 'Manual User Import',
    sourceUrl: input.url,
    nowIso,
  })
  return {
    ...opp,
    sourceFacts: {
      ...opp.sourceFacts,
      deadlineTimezone: input.deadlineTimezone,
    },
  }
}

// ── Ingestion Manager ─────────────────────────────────────────────────────────

export interface SyncSourceResult {
  readonly sourceId: string
  readonly status: 'SYNCED' | 'NOT_MODIFIED' | 'SKIPPED_DISABLED' | 'RATE_LIMITED' | 'ERROR'
  readonly addedCount: number
  readonly mergedCount: number
  readonly errorMessage?: string
  readonly health: RadarSourceHealth
}

export interface RadarIngestionDeps {
  readonly storage: SqliteRadarStorage
  readonly fetchFn?: typeof fetch
  readonly dnsLookup?: DnsLookupFn
}

export class RadarIngestionManager {
  private readonly storage: SqliteRadarStorage
  private readonly fetchFn?: typeof fetch
  private readonly dnsLookup?: DnsLookupFn

  constructor(deps: RadarIngestionDeps) {
    this.storage = deps.storage
    this.fetchFn = deps.fetchFn
    this.dnsLookup = deps.dnsLookup
  }

  public async syncSource(
    sourceId: string,
    options: { signal?: AbortSignal; forceIgnoreRateLimit?: boolean; nowIso?: string } = {}
  ): Promise<SyncSourceResult> {
    const nowIso = options.nowIso ?? new Date().toISOString()
    const entry = this.storage.getSource(sourceId)
    if (!entry) {
      throw new Error(`SOURCE_NOT_FOUND: ${sourceId}`)
    }
    const { config, health } = entry

    if (!config.enabled) {
      return {
        sourceId,
        status: 'SKIPPED_DISABLED',
        addedCount: 0,
        mergedCount: 0,
        health,
      }
    }

    if (!options.forceIgnoreRateLimit && health.lastAttemptAt) {
      const elapsedMs = Date.parse(nowIso) - Date.parse(health.lastAttemptAt)
      if (!Number.isNaN(elapsedMs) && elapsedMs < config.rateLimitMs) {
        const nextAllowed = new Date(Date.parse(health.lastAttemptAt) + config.rateLimitMs).toISOString()
        const rlHealth: RadarSourceHealth = {
          ...health,
          operationalState: 'RATE_LIMITED',
          nextAllowedSyncAt: nextAllowed,
        }
        this.storage.updateSourceHealth(rlHealth)
        return {
          sourceId,
          status: 'RATE_LIMITED',
          addedCount: 0,
          mergedCount: 0,
          health: rlHealth,
        }
      }
    }

    const headers: Record<string, string> = {}
    if (health.etag) headers['If-None-Match'] = health.etag
    if (health.lastModified) headers['If-Modified-Since'] = health.lastModified

    const isAtsSource =
      config.kind === 'GREENHOUSE_ATS' ||
      config.kind === 'LEVER_ATS' ||
      config.kind === 'ASHBY_ATS'
    const maxBytes = isAtsSource ? 8 * 1024 * 1024 : 2 * 1024 * 1024

    try {
      const resp = await safeFetchPublicUrl(config.url, {
        headers,
        maxBytes,
        signal: options.signal,
        fetchFn: this.fetchFn,
        dnsLookup: this.dnsLookup,
      })

      if (resp.notModified) {
        const nextHealth: RadarSourceHealth = {
          ...health,
          operationalState: 'ACTIVE_VERIFIED',
          lastAttemptAt: nowIso,
          lastSuccessAt: nowIso,
          lastError: undefined,
          consecutiveFailures: 0,
          etag: resp.etag ?? health.etag,
          lastModified: resp.lastModified ?? health.lastModified,
        }
        this.storage.updateSourceHealth(nextHealth)
        return {
          sourceId,
          status: 'NOT_MODIFIED',
          addedCount: 0,
          mergedCount: 0,
          health: nextHealth,
        }
      }

      const incoming = this.parsePayloadForSource(config, resp.body, nowIso)
      const existing = this.storage.listOpportunities()
      const merged = deduplicateAndMergeOpportunities(existing, incoming, nowIso)
      this.storage.saveOpportunitiesWithChangeLog(merged.opportunities, merged.changeLog)

      const nextHealth: RadarSourceHealth = {
        ...health,
        operationalState: 'ACTIVE_VERIFIED',
        lastAttemptAt: nowIso,
        lastSuccessAt: nowIso,
        lastError: undefined,
        consecutiveFailures: 0,
        etag: resp.etag ?? health.etag,
        lastModified: resp.lastModified ?? health.lastModified,
        cachedCount: incoming.length,
      }
      this.storage.updateSourceHealth(nextHealth)

      return {
        sourceId,
        status: 'SYNCED',
        addedCount: merged.addedCount,
        mergedCount: merged.mergedCount,
        health: nextHealth,
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      const isSsrf = err instanceof SsrfBlockedError
      const nextHealth: RadarSourceHealth = {
        ...health,
        operationalState: isSsrf ? 'BLOCKED_SSRF' : 'TEMPORARILY_UNAVAILABLE',
        lastAttemptAt: nowIso,
        lastError: msg,
        consecutiveFailures: health.consecutiveFailures + 1,
      }
      this.storage.updateSourceHealth(nextHealth)
      this.storage.markSourceOpportunitiesStale(
        sourceId,
        `Last sync failed (${msg}); showing last-known-good cached data.`
      )
      return {
        sourceId,
        status: 'ERROR',
        addedCount: 0,
        mergedCount: 0,
        errorMessage: msg,
        health: nextHealth,
      }
    }
  }

  public async syncAllEnabledSources(
    options: { signal?: AbortSignal; forceIgnoreRateLimit?: boolean; nowIso?: string } = {}
  ): Promise<SyncSourceResult[]> {
    const sources = this.storage.listSources()
    const results: SyncSourceResult[] = []
    for (const { config } of sources) {
      if (options.signal?.aborted) break
      if (!config.enabled) {
        results.push(await this.syncSource(config.id, options))
        continue
      }
      // Source-level failure isolation: syncSource catches all errors and returns status: 'ERROR'
      const res = await this.syncSource(config.id, options)
      results.push(res)
    }
    return results
  }

  private parsePayloadForSource(
    source: RadarSourceConfig,
    body: string,
    nowIso: string
  ): Opportunity[] {
    switch (source.kind) {
      case 'HACKATHON_RADAR_ENVELOPE':
        return parseRadarFeedEnvelope(body, source.id, nowIso)
      case 'GREENHOUSE_ATS':
        return parseGreenhouseJobsResponse(body, source, nowIso)
      case 'LEVER_ATS':
        return parseLeverPostingsResponse(body, source, nowIso)
      case 'ASHBY_ATS':
        return parseAshbyJobsResponse(body, source, nowIso)
      case 'CODEFORCES_CONTEST':
        return parseCodeforcesContestsResponse(body, source, nowIso)
      case 'RSS_ATOM_FEED':
        return parseRssOrAtomFeed(body, source, nowIso)
      case 'JSON_FEED': {
        const parsed = JSON.parse(body)
        if (parsed && typeof parsed === 'object' && 'schemaVersion' in parsed) {
          return parseRadarFeedEnvelope(body, source.id, nowIso)
        }
        if (Array.isArray(parsed)) {
          return parsed.map((item: any) =>
            buildNormalizedOpportunity({
              idSeed: String(item.id ?? item.url ?? item.title),
              title: String(item.title ?? 'Untitled Opportunity'),
              organizer: String(item.organizer ?? source.name),
              kind: normalizeOpportunityKind(item.kind, source.defaultOpportunityKind ?? 'HACKATHON'),
              summary: String(item.summary ?? item.description ?? ''),
              url: isHttpOrHttpsUrl(String(item.url ?? '')) ? String(item.url) : source.url,
              deadlineIso: item.deadlineIso,
              startIso: item.startIso,
              isRemote: Boolean(item.isRemote ?? true),
              tags: Array.isArray(item.tags) ? item.tags : [],
              requiredSkills: Array.isArray(item.requiredSkills) ? item.requiredSkills : [],
              sourceId: source.id,
              sourceName: source.name,
              sourceUrl: source.url,
              nowIso,
            })
          )
        }
        throw new Error('UNSUPPORTED_JSON_FEED_FORMAT')
      }
      case 'MANUAL_IMPORT':
        return parseRadarFeedEnvelope(body, source.id, nowIso)
      default:
        throw new Error(`UNSUPPORTED_SOURCE_KIND: ${String((source as { kind?: unknown }).kind)}`)
    }
  }
}
