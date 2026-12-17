import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  buildReverseRoadmap,
  createDefaultHackathonWorkspace,
  type LearnerOpportunityProfile,
  type RadarFeedEnvelope,
  type RadarSourceConfig,
} from '@portolan/domain'
import { LibraryStorage } from '../../library/libraryStorage.js'
import { SqliteRadarStorage } from '../radarStorage.js'
import {
  buildManualOpportunity,
  exportRadarFeedEnvelope,
  parseAshbyJobsResponse,
  parseCodeforcesContestsResponse,
  parseGreenhouseJobsResponse,
  parseLeverPostingsResponse,
  parseRadarFeedEnvelope,
  parseRssOrAtomFeed,
  RadarIngestionManager,
} from '../sourceAdapters.js'
import {
  isPublicIpAddress,
  safeFetchPublicUrl,
  SsrfBlockedError,
  validatePublicUrl,
  type DnsLookupFn,
} from '../urlSecurity.js'

const tempDirs: string[] = []
const openStorages: LibraryStorage[] = []

function createTempRadarStorage(): SqliteRadarStorage {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-radar-test-'))
  tempDirs.push(dir)
  const lib = new LibraryStorage(dir)
  openStorages.push(lib)
  return new SqliteRadarStorage(lib.getDatabase())
}

afterEach(() => {
  while (openStorages.length > 0) {
    try {
      openStorages.pop()?.close()
    } catch {}
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    try {
      fs.rmSync(dir, { recursive: true, force: true })
    } catch {}
  }
})

const publicDns: DnsLookupFn = async () => [{ address: '93.184.216.34', family: 4 }]

describe('Phase 5 Radar Desktop — SSRF & Network Containment', () => {
  it('blocks private, loopback, link-local, CGNAT, IPv6 local, embedded creds, and non-80/443 ports', async () => {
    expect(isPublicIpAddress('93.184.216.34')).toBe(true)
    expect(isPublicIpAddress('127.0.0.1')).toBe(false)
    expect(isPublicIpAddress('10.0.0.5')).toBe(false)
    expect(isPublicIpAddress('169.254.169.254')).toBe(false)
    expect(isPublicIpAddress('100.64.0.1')).toBe(false)
    expect(isPublicIpAddress('::1')).toBe(false)
    expect(isPublicIpAddress('fe80::1')).toBe(false)

    await expect(validatePublicUrl('http://localhost:8080/feed', publicDns)).rejects.toThrow(
      SsrfBlockedError
    )
    await expect(validatePublicUrl('https://metadata.google.internal/computeMetadata', publicDns)).rejects.toThrow(
      SsrfBlockedError
    )
    await expect(validatePublicUrl('https://user:pass@example.com/feed', publicDns)).rejects.toThrow(
      SsrfBlockedError
    )
    await expect(validatePublicUrl('https://example.com:8443/feed', publicDns)).rejects.toThrow(
      SsrfBlockedError
    )
    await expect(validatePublicUrl('file:///etc/passwd', publicDns)).rejects.toThrow(SsrfBlockedError)
  })

  it('blocks DNS rebinding to private IPs and unsafe redirect hops', async () => {
    const privateDns: DnsLookupFn = async () => [{ address: '192.168.1.10', family: 4 }]
    await expect(validatePublicUrl('https://rebind.example.com/feed', privateDns)).rejects.toThrow(
      SsrfBlockedError
    )

    const mockFetch: typeof fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { location: 'http://169.254.169.254/latest/meta-data/' },
      })

    await expect(
      safeFetchPublicUrl('https://example.com/start', {
        fetchFn: mockFetch,
        dnsLookup: publicDns,
      })
    ).rejects.toThrow(SsrfBlockedError)
  })

  it('enforces response byte limits', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response('x'.repeat(2048), { status: 200 })

    await expect(
      safeFetchPublicUrl('https://example.com/huge', {
        fetchFn: mockFetch,
        dnsLookup: publicDns,
        maxBytes: 512,
        maxRetries: 0,
      })
    ).rejects.toThrow(/RESPONSE_TOO_LARGE/)
  })
})

describe('Phase 5 Radar Desktop — Source Adapters & Ingestion Manager', () => {
  const now = '2026-06-01T12:00:00.000Z'

  it('parses HACKATHON RADAR v1.0 envelope and round-trips v2.0 export', () => {
    const v1: RadarFeedEnvelope = {
      schemaVersion: '1.0',
      generatedAt: now,
      sourceSystem: 'HACKATHON_RADAR',
      opportunities: [
        {
          id: 'hr_1',
          title: 'Campus Hack 2026',
          organizer: 'ACM Chapter',
          kind: 'HACKATHON',
          summary: '48h build sprint',
          url: 'https://acm.example.edu/hack2026',
          deadlineIso: '2026-09-01T23:59:00Z',
          tags: ['systems'],
          eligibility: {
            locations: ['Global'],
            remoteAllowed: true,
            studentEligible: true,
            requiredSkills: ['TypeScript'],
          },
          provenance: {
            sourceName: 'HACKATHON RADAR',
            sourceUrl: 'https://acm.example.edu/hack2026',
            fetchedAt: now,
          },
        },
      ],
    }

    const parsed = parseRadarFeedEnvelope(JSON.stringify(v1), 'hr', now)
    expect(parsed).toHaveLength(1)
    expect(parsed[0]!.sourceFacts.title).toBe('Campus Hack 2026')

    const exported = exportRadarFeedEnvelope(parsed, now)
    expect(exported.schemaVersion).toBe('2.0')
    expect(exported.opportunities).toHaveLength(1)
    expect(exported.normalizedOpportunities).toHaveLength(1)
  })

  it('parses Greenhouse, Lever, Ashby, Codeforces, and RSS/Atom feeds', () => {
    const baseSrc: RadarSourceConfig = {
      id: 'src_1',
      name: 'Acme',
      kind: 'GREENHOUSE_ATS',
      url: 'https://boards-api.greenhouse.io/v1/boards/acme/jobs',
      enabled: true,
      rateLimitMs: 1000,
      createdAt: now,
      updatedAt: now,
    }

    const gh = parseGreenhouseJobsResponse(
      JSON.stringify({
        jobs: [
          {
            id: 101,
            title: 'Software Engineering Intern',
            absolute_url: 'https://boards.greenhouse.io/acme/jobs/101',
            location: { name: 'Remote - US' },
            content: '<p>Build distributed systems.</p>',
            departments: [{ name: 'Platform' }],
          },
        ],
      }),
      baseSrc,
      now
    )
    expect(gh[0]!.sourceFacts.kind).toBe('INTERNSHIP')
    expect(gh[0]!.sourceFacts.isRemote).toBe(true)

    const lever = parseLeverPostingsResponse(
      JSON.stringify([
        {
          id: 'lev_1',
          text: 'New Grad Backend Engineer',
          hostedUrl: 'https://jobs.lever.co/acme/lev_1',
          descriptionPlain: 'Go and Postgres.',
          categories: { location: 'London', team: 'Core' },
        },
      ]),
      { ...baseSrc, kind: 'LEVER_ATS' },
      now
    )
    expect(lever[0]!.sourceFacts.kind).toBe('GRADUATE_JOB')

    const ashby = parseAshbyJobsResponse(
      JSON.stringify({
        jobs: [
          {
            id: 'ash_1',
            title: 'ML Research Intern',
            jobUrl: 'https://jobs.ashbyhq.com/acme/ash_1',
            isRemote: true,
            department: 'Research',
          },
        ],
      }),
      { ...baseSrc, kind: 'ASHBY_ATS' },
      now
    )
    expect(ashby[0]!.sourceFacts.kind).toBe('RESEARCH_INTERNSHIP')

    const cf = parseCodeforcesContestsResponse(
      JSON.stringify({
        status: 'OK',
        result: [
          {
            id: 2100,
            name: 'Codeforces Round 999 (Div. 2)',
            type: 'CF',
            phase: 'BEFORE',
            durationSeconds: 7200,
            startTimeSeconds: 1790000000,
          },
        ],
      }),
      { ...baseSrc, name: 'Codeforces', kind: 'CODEFORCES_CONTEST' },
      now
    )
    expect(cf[0]!.sourceFacts.kind).toBe('TECHNICAL_COMPETITION')
    expect(cf[0]!.sourceFacts.canonicalUrl).toBe('https://codeforces.com/contest/2100')

    const rss = parseRssOrAtomFeed(
      `<rss><channel><item><title>Summer Hackathon 2026</title><link>https://example.org/h</link><description>Build &amp; ship.</description></item></channel></rss>`,
      { ...baseSrc, kind: 'RSS_ATOM_FEED' },
      now
    )
    expect(rss[0]!.sourceFacts.title).toBe('Summer Hackathon 2026')
    expect(rss[0]!.sourceFacts.summary).toBe('Build & ship.')
  })

  it('supports ETag 304, rate limits, source-level failure isolation, stale cache, disable toggle, and AbortSignal', async () => {
    const storage = createTempRadarStorage()
    storage.saveSource({
      id: 'src_ok',
      name: 'Good Source',
      kind: 'CODEFORCES_CONTEST',
      url: 'https://codeforces.com/api/contest.list',
      enabled: true,
      rateLimitMs: 60_000,
      createdAt: now,
      updatedAt: now,
    })
    storage.saveSource({
      id: 'src_fail',
      name: 'Failing Source',
      kind: 'GREENHOUSE_ATS',
      url: 'https://boards-api.greenhouse.io/v1/boards/broken/jobs',
      enabled: true,
      rateLimitMs: 60_000,
      createdAt: now,
      updatedAt: now,
    })

    // Seed a cached opportunity for src_fail so we can verify stale marking on error
    const cached = buildManualOpportunity({
      title: 'Cached Internship',
      organizer: 'Broken Corp',
      kind: 'INTERNSHIP',
      url: 'https://broken.example.com/intern',
      summary: 'Cached',
    })
    storage.saveOpportunity({
      ...cached,
      provenance: { ...cached.provenance, primarySourceId: 'src_fail' },
    })

    let callCount = 0
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input)
      callCount++
      if (url.includes('codeforces.com')) {
        const headers = new Headers(init?.headers)
        if (headers.get('If-None-Match') === '"v1"') {
          return new Response(null, { status: 304, headers: { etag: '"v1"' } })
        }
        return new Response(
          JSON.stringify({
            status: 'OK',
            result: [
              {
                id: 3001,
                name: 'Codeforces Global Round 30',
                type: 'CF',
                phase: 'BEFORE',
                durationSeconds: 7200,
                startTimeSeconds: 1790000000,
              },
            ],
          }),
          { status: 200, headers: { etag: '"v1"' } }
        )
      }
      return new Response('Upstream down', { status: 503 })
    }

    const manager = new RadarIngestionManager({
      storage,
      fetchFn: mockFetch,
      dnsLookup: publicDns,
    })

    const results = await manager.syncAllEnabledSources({ nowIso: now })
    const okRes = results.find((r) => r.sourceId === 'src_ok')!
    const failRes = results.find((r) => r.sourceId === 'src_fail')!

    expect(okRes.status).toBe('SYNCED')
    expect(okRes.addedCount).toBe(1)
    expect(failRes.status).toBe('ERROR')

    // Cached opportunity from failing source is preserved and marked stale
    const staleCached = storage.getOpportunity(cached.id)!
    expect(staleCached.freshness.isStale).toBe(true)

    // Rate limit blocks immediate re-sync unless forced
    const rateLimited = await manager.syncSource('src_ok', {
      nowIso: '2026-06-01T12:00:10.000Z',
    })
    expect(rateLimited.status).toBe('RATE_LIMITED')

    // Forced sync sends If-None-Match and receives 304 Not Modified
    const notModified = await manager.syncSource('src_ok', {
      forceIgnoreRateLimit: true,
      nowIso: '2026-06-01T12:02:00.000Z',
    })
    expect(notModified.status).toBe('NOT_MODIFIED')
    expect(callCount).toBeGreaterThan(0)

    // Disable toggle skips sync
    storage.setSourceEnabled('src_ok', false)
    const disabled = await manager.syncSource('src_ok', { forceIgnoreRateLimit: true })
    expect(disabled.status).toBe('SKIPPED_DISABLED')

    // AbortSignal cancellation
    storage.setSourceEnabled('src_ok', true)
    const ac = new AbortController()
    ac.abort()
    const aborted = await manager.syncSource('src_ok', {
      signal: ac.signal,
      forceIgnoreRateLimit: true,
    })
    expect(aborted.status).toBe('ERROR')
    expect(aborted.errorMessage).toContain('ABORTED')
  })
})

describe('Phase 5 Radar Desktop — Profile Isolation, Applications, Workspaces & Roadmaps', () => {
  it('isolates Radar data across separate user profiles', () => {
    const storeA = createTempRadarStorage()
    const storeB = createTempRadarStorage()

    const oppA = buildManualOpportunity({
      title: 'Profile A Secret Opportunity',
      organizer: 'Org A',
      kind: 'HACKATHON',
      url: 'https://a.example.org',
      summary: 'A',
    })
    storeA.saveOpportunity(oppA)

    expect(storeA.listOpportunities()).toHaveLength(1)
    expect(storeB.listOpportunities()).toHaveLength(0)
  })

  it('persists application lifecycle, hackathon workspace, and adjustable reverse roadmaps', () => {
    const store = createTempRadarStorage()
    const opp = buildManualOpportunity({
      title: 'Systems Hackathon 2026',
      organizer: 'SysOrg',
      kind: 'HACKATHON',
      url: 'https://sys.example.org',
      summary: 'Build systems',
    })
    store.saveOpportunity(opp)

    store.saveApplication({
      opportunityId: opp.id,
      status: 'PREPARING',
      statusHistory: [{ from: null, to: 'PREPARING', changedAt: '2026-06-01T12:00:00Z', confirmedByUser: true }],
      checklist: [],
      confirmedByUser: false,
      notes: 'Drafting architecture',
      updatedAt: '2026-06-01T12:00:00Z',
    })
    expect(store.getApplication(opp.id)?.status).toBe('PREPARING')

    const ws = createDefaultHackathonWorkspace(opp)
    store.saveHackathonWorkspace(ws)
    expect(store.getHackathonWorkspace(opp.id)?.registrationChecklist.length).toBeGreaterThan(0)

    const profile: LearnerOpportunityProfile = {
      preferredLocations: [],
      interests: ['systems'],
      selfReportedSkills: [],
      weeklyAvailableHours: 6,
      evidenceSummaries: [],
      solvedDsaTopics: [],
      solvedDsaCount: 0,
      projects: [],
    }
    const roadmap = buildReverseRoadmap({
      opportunity: opp,
      targetTitle: opp.sourceFacts.title,
      targetKind: opp.sourceFacts.kind,
      requiredSkills: ['Rust'],
      profile,
    })
    store.saveRoadmap(roadmap)
    expect(store.listRoadmaps()).toHaveLength(1)
  })

  it('blocks IPv6 IPv4-mapped, NAT64, documentation IPv6 SSRF bypasses and unsafe URLs', async () => {
    const publicDns = async () => [{ address: '93.184.216.34', family: 4 }]
    await expect(validatePublicUrl('http://[::ffff:127.0.0.1]/', publicDns)).rejects.toThrow(SsrfBlockedError)
    await expect(validatePublicUrl('http://[::ffff:169.254.169.254]/latest/meta-data/', publicDns)).rejects.toThrow(
      SsrfBlockedError
    )
    await expect(validatePublicUrl('http://[::ffff:10.0.0.1]/', publicDns)).rejects.toThrow(SsrfBlockedError)
    await expect(validatePublicUrl('http://[64:ff9b::127.0.0.1]/', publicDns)).rejects.toThrow(SsrfBlockedError)
    await expect(validatePublicUrl('http://[2001:db8::1]/', publicDns)).rejects.toThrow(SsrfBlockedError)
    await expect(
      validatePublicUrl('https://evil.example.org/feed', async () => [{ address: '::ffff:7f00:1', family: 6 }])
    ).rejects.toThrow(SsrfBlockedError)

    expect(() =>
      buildManualOpportunity({
        title: 'XSS Attempt',
        organizer: 'Attacker',
        kind: 'HACKATHON',
        url: 'javascript:alert(1)',
        summary: 'Bad URL',
      })
    ).toThrow(/INVALID_URL/)

    const rssOpps = parseRssOrAtomFeed(
      `<rss><channel>
        <item><title>Bad Item</title><link>javascript:alert(1)</link></item>
        <item><title>Good Hackathon</title><link>https://example.org/hack</link></item>
      </channel></rss>`,
      {
        id: 'src_rss',
        name: 'Feed',
        kind: 'RSS_ATOM_FEED',
        url: 'https://example.org/feed.xml',
        enabled: true,
        rateLimitMs: 1000,
        createdAt: '2026-06-01T00:00:00Z',
        updatedAt: '2026-06-01T00:00:00Z',
      }
    )
    expect(rssOpps).toHaveLength(1)
    expect(rssOpps[0]!.sourceFacts.title).toBe('Good Hackathon')
  })

  it('rejects XXE/DOCTYPE/ENTITY, enforces XML node and size limits, decodes CDATA/entities, and prefers Atom rel="alternate"', () => {
    const feedSrc: RadarSourceConfig = {
      id: 'src_xml_sec',
      name: 'XML Security Feed',
      kind: 'RSS_ATOM_FEED',
      url: 'https://example.org/atom.xml',
      enabled: true,
      rateLimitMs: 1000,
      createdAt: '2026-06-01T00:00:00Z',
      updatedAt: '2026-06-01T00:00:00Z',
    }

    // 1. XXE / <!DOCTYPE> / <!ENTITY> rejection
    const xxePayload = `<?xml version="1.0"?>
      <!DOCTYPE rss [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>
      <rss><channel><item><title>&xxe;</title><link>https://example.org/1</link></item></channel></rss>`
    expect(() => parseRssOrAtomFeed(xxePayload, feedSrc)).toThrow(/UNSAFE_XML/)

    const billionLaughs = `<?xml version="1.0"?>
      <!DOCTYPE lolz [
        <!ENTITY lol "lol">
        <!ENTITY lol2 "&lol;&lol;&lol;&lol;">
      ]>
      <rss><channel><item><title>&lol2;</title><link>https://example.org/2</link></item></channel></rss>`
    expect(() => parseRssOrAtomFeed(billionLaughs, feedSrc)).toThrow(/UNSAFE_XML/)

    const paddedDoctype = `<?xml version="1.0"?>
      <!${' '.repeat(40)}DOCTYPE rss [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>
      <rss><channel><item><title>&xxe;</title><link>https://example.org/3</link></item></channel></rss>`
    expect(() => parseRssOrAtomFeed(paddedDoctype, feedSrc)).toThrow(/UNSAFE_XML/)

    // 2. Bounded XML node limit (> 10,000 nodes)
    const manyNodes = `<rss><channel>${'<item/>'.repeat(10_005)}</channel></rss>`
    expect(() => parseRssOrAtomFeed(manyNodes, feedSrc)).toThrow(/XML_NODE_LIMIT_EXCEEDED/)

    // 3. Bounded XML size limit (> 2 MB)
    const hugeXml = `<rss><channel><item><title>Big</title><link>https://example.org/big</link><description>${'a'.repeat(2 * 1024 * 1024 + 100)}</description></item></channel></rss>`
    expect(() => parseRssOrAtomFeed(hugeXml, feedSrc)).toThrow(/XML_TOO_LARGE/)

    // 4. Atom rel="alternate" preference, non-http(s) rejection, CDATA, numeric entities, and namespaced tags
    const atomFeed = `<?xml version="1.0" encoding="UTF-8"?>
      <feed xmlns="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
        <entry>
          <title>AI &amp; Systems &#39;26 &#x2014; &apos;Go&apos; &quot;Now&quot; &#65;</title>
          <link rel="self" href="https://example.org/self-link" />
          <link rel="enclosure" href="https://example.org/enclosure.zip" />
          <link rel="alternate" href="https://example.org/preferred-alternate" />
          <summary><![CDATA[<p>Build <strong>distributed</strong> systems &amp; tools.</p>]]></summary>
          <dc:date>2026-08-15T10:00:00Z</dc:date>
        </entry>
        <entry>
          <title>Unsafe Alternate Link</title>
          <link rel="alternate" href="javascript:alert(1)" />
          <summary>Should be skipped because alternate is unsafe</summary>
        </entry>
      </feed>`
    const parsedAtom = parseRssOrAtomFeed(atomFeed, feedSrc)
    expect(parsedAtom).toHaveLength(1)
    expect(parsedAtom[0]!.sourceFacts.title).toBe(`AI & Systems '26 — 'Go' "Now" A`)
    expect(parsedAtom[0]!.sourceFacts.canonicalUrl).toBe('https://example.org/preferred-alternate')
    expect(parsedAtom[0]!.sourceFacts.summary).toBe('Build distributed systems & tools.')
    expect(parsedAtom[0]!.sourceFacts.startIso).toBe('2026-08-15T10:00:00.000Z')
  })

  it('maps Greenhouse application_deadline and Ashby publishedAt', () => {
    const now = '2026-06-01T12:00:00.000Z'
    const ghSrc: RadarSourceConfig = {
      id: 'src_gh',
      name: 'Datadog',
      kind: 'GREENHOUSE_ATS',
      url: 'https://boards-api.greenhouse.io/v1/boards/datadog/jobs?content=true',
      enabled: true,
      rateLimitMs: 1000,
      createdAt: now,
      updatedAt: now,
    }
    const gh = parseGreenhouseJobsResponse(
      JSON.stringify({
        jobs: [
          {
            id: 555,
            title: 'Systems Engineering Intern',
            absolute_url: 'https://boards.greenhouse.io/datadog/jobs/555',
            application_deadline: '2026-10-31T23:59:00Z',
            location: { name: 'New York' },
          },
        ],
      }),
      ghSrc,
      now
    )
    expect(gh[0]!.sourceFacts.deadlineIso).toBe('2026-10-31T23:59:00.000Z')

    const ashby = parseAshbyJobsResponse(
      JSON.stringify({
        jobs: [
          {
            id: 'ash_99',
            title: 'Platform Engineer Intern',
            jobUrl: 'https://jobs.ashbyhq.com/acme/ash_99',
            publishedAt: '2026-05-20T09:30:00Z',
          },
        ],
      }),
      { ...ghSrc, id: 'src_ash', kind: 'ASHBY_ATS' },
      now
    )
    expect(ashby[0]!.sourceFacts.startIso).toBe('2026-05-20T09:30:00.000Z')
  })

  it('allows 8 MB ATS responses while keeping 2 MB default limit for RSS/JSON feeds', async () => {
    const now = '2026-06-01T12:00:00.000Z'
    const storage = createTempRadarStorage()
    storage.saveSource({
      id: 'src_ats_big',
      name: 'Big Greenhouse Board',
      kind: 'GREENHOUSE_ATS',
      url: 'https://boards-api.greenhouse.io/v1/boards/datadog/jobs?content=true',
      enabled: true,
      rateLimitMs: 1000,
      createdAt: now,
      updatedAt: now,
    })
    storage.saveSource({
      id: 'src_rss_big',
      name: 'Big RSS Feed',
      kind: 'RSS_ATOM_FEED',
      url: 'https://example.org/huge-feed.xml',
      enabled: true,
      rateLimitMs: 1000,
      createdAt: now,
      updatedAt: now,
    })

    // ~3 MB Greenhouse JSON payload (exceeds 2 MB default, fits within 8 MB ATS limit)
    const threeMbSummary = 'x'.repeat(3 * 1024 * 1024)
    const bigGhPayload = JSON.stringify({
      jobs: [
        {
          id: 9001,
          title: 'Backend Engineering Intern',
          absolute_url: 'https://boards.greenhouse.io/datadog/jobs/9001',
          content: threeMbSummary,
        },
      ],
    })

    const threeMbRssPayload = `<rss><channel><item><title>Huge</title><link>https://example.org/1</link><description>${threeMbSummary}</description></item></channel></rss>`

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input)
      if (url.includes('greenhouse.io')) {
        return new Response(bigGhPayload, { status: 200 })
      }
      return new Response(threeMbRssPayload, { status: 200 })
    }

    const manager = new RadarIngestionManager({
      storage,
      fetchFn: mockFetch,
      dnsLookup: publicDns,
    })

    const atsRes = await manager.syncSource('src_ats_big', { nowIso: now })
    expect(atsRes.status).toBe('SYNCED')
    expect(atsRes.addedCount).toBe(1)

    const rssRes = await manager.syncSource('src_rss_big', { nowIso: now })
    expect(rssRes.status).toBe('ERROR')
    expect(rssRes.errorMessage).toMatch(/RESPONSE_TOO_LARGE/)
  })
})
