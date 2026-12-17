import { describe, expect, it, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { registerRadarIpcHandlers } from '../../main/ipc/radarIpc.js'
import { SqliteRadarStorage } from '../radarStorage.js'
import { SqliteEvidenceStorage } from '../../companion/evidenceStorage.js'
import { RadarWorkspace } from '../../renderer/components/radar/RadarWorkspace.js'
import { SLATE_TOKENS } from '../../renderer/components/studio/telemetryCodexTokens.js'

const tempDirs: string[] = []

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    try {
      rmSync(dir, { recursive: true, force: true })
    } catch {}
  }
})

function setupRadarIpc(senderValid = true) {
  const dir = mkdtempSync(join(tmpdir(), 'portolan-radar-ipc-'))
  tempDirs.push(dir)
  const db = new DatabaseSync(join(dir, 'radar.db'))
  const radarStore = new SqliteRadarStorage(db)
  const evidenceStore = new SqliteEvidenceStorage(db)

  const handlers = new Map<string, (event: any, ...args: any[]) => Promise<unknown> | unknown>()
  const fakeWin = {} as any

  registerRadarIpcHandlers({
    handle: (channel, listener) => {
      handlers.set(channel, listener)
    },
    validateSender: () =>
      senderValid
        ? { valid: true }
        : { valid: false, code: 'UNAUTHORIZED_IPC_SENDER', message: 'Denied' },
    winGetter: () => fakeWin,
    companionWinGetter: () => null,
    radarStorageGetter: () => radarStore,
    evidenceStorageGetter: () => evidenceStore,
    dnsLookup: async (hostname: string) => {
      if (hostname === 'example.org' || hostname.endsWith('.example.org')) {
        return [{ address: '93.184.216.34', family: 4 }]
      }
      return [{ address: '93.184.216.34', family: 4 }]
    },
  })

  const invoke = async (channel: string, ...args: any[]) => {
    const fn = handlers.get(channel)
    if (!fn) throw new Error(`Missing handler: ${channel}`)
    return await fn({ sender: {} }, ...args)
  }

  return { invoke, radarStore }
}

describe('Phase 5 Radar IPC Handlers & UI Render', () => {
  it('enforces assertSender across Radar IPC channels', async () => {
    const { invoke } = setupRadarIpc(false)
    await expect(invoke('portolan:radar:list-opportunities', {})).rejects.toThrow('UNAUTHORIZED_IPC_SENDER')
    await expect(invoke('portolan:radar:list-sources')).rejects.toThrow('UNAUTHORIZED_IPC_SENDER')
    await expect(invoke('portolan:radar:career-foundations')).rejects.toThrow('UNAUTHORIZED_IPC_SENDER')
  })

  it('supports manual import, envelope round-trip, application confirmation gate, .ics, brief, and roadmaps', async () => {
    const { invoke } = setupRadarIpc(true)

    await expect(
      invoke('portolan:radar:import-manual', {
        title: 'Bad URL',
        url: 'javascript:alert(1)',
      })
    ).rejects.toThrow(/INVALID_URL/)

    const created = (await invoke('portolan:radar:import-manual', {
      title: 'Portolan Systems Hackathon 2026',
      organizer: 'Portolan',
      kind: 'HACKATHON',
      url: 'https://portolan.example.org/hack-2026',
      deadlineIso: '2026-11-15T23:59:00.000Z',
      requiredSkills: ['TypeScript', 'SQLite'],
      summary: 'Local-first systems hackathon.',
    })) as any

    expect(created.id).toBeTruthy()

    const list = (await invoke('portolan:radar:list-opportunities', { kind: 'HACKATHON' })) as any
    expect(list.items).toHaveLength(1)

    const detail = (await invoke('portolan:radar:get-opportunity', { opportunityId: created.id })) as any
    expect(detail.opportunity.sourceFacts.title).toBe('Portolan Systems Hackathon 2026')
    expect(detail.hackathonWorkspace).not.toBeNull()

    // Reject invalid status
    await expect(
      invoke('portolan:radar:update-application', {
        opportunityId: created.id,
        status: 'BOGUS_STATUS',
      })
    ).rejects.toThrow(/INVALID_PAYLOAD/)

    // Never allow APPLIED without explicit user confirmation
    await expect(
      invoke('portolan:radar:update-application', {
        opportunityId: created.id,
        status: 'APPLIED',
        confirmedByUser: false,
      })
    ).rejects.toThrow(/USER_CONFIRMATION_REQUIRED/)

    const applied = (await invoke('portolan:radar:update-application', {
      opportunityId: created.id,
      status: 'APPLIED',
      confirmedByUser: true,
      notes: 'Submitted by user.',
    })) as any
    expect(applied.status).toBe('APPLIED')
    expect(applied.confirmedByUser).toBe(true)
    expect(applied.confirmedSubmittedAt).toBeTruthy()

    const ics = (await invoke('portolan:radar:export-ics', { opportunityId: created.id })) as string
    expect(ics).toContain('BEGIN:VCALENDAR')
    expect(ics).toContain('SUMMARY:[Portolan Radar] Portolan Systems Hackathon 2026')

    const brief = (await invoke('portolan:radar:export-hackathon-brief', { opportunityId: created.id })) as string
    expect(brief).toContain('# Hackathon Brief: Portolan Systems Hackathon 2026')

    const roadmap = (await invoke('portolan:radar:build-roadmap', { opportunityId: created.id })) as any
    expect(roadmap.milestones.length).toBeGreaterThan(0)
    const savedRoadmap = (await invoke('portolan:radar:save-roadmap', {
      ...roadmap,
      milestones: roadmap.milestones.map((m: any, i: number) => (i === 0 ? { ...m, userAdjustedHours: 10 } : m)),
    })) as any
    expect(savedRoadmap.milestones[0].userAdjustedHours).toBe(10)

    const envelope = (await invoke('portolan:radar:export-envelope')) as any
    expect(envelope.schemaVersion).toBe('2.0')
    expect(envelope.opportunities).toHaveLength(1)

    const career = (await invoke('portolan:radar:career-foundations')) as any
    expect(career.integrityNotice).toContain('zero metrics are fabricated')
  })

  it('rejects SSRF source URLs over IPC before persisting', async () => {
    const { invoke } = setupRadarIpc(true)
    await expect(
      invoke('portolan:radar:save-source', {
        name: 'Localhost Leak',
        kind: 'GREENHOUSE_ATS',
        url: 'http://127.0.0.1/v1/boards/test/jobs',
      })
    ).rejects.toThrow(/non-public|Localhost/i)

    await expect(
      invoke('portolan:radar:save-source', {
        name: 'IPv6 Mapped Leak',
        kind: 'GREENHOUSE_ATS',
        url: 'http://[::ffff:127.0.0.1]/v1/boards/test/jobs',
      })
    ).rejects.toThrow(/non-public/i)
  })

  it('rejects invalid RadarSourceKind and OpportunityKind values over IPC', async () => {
    const { invoke } = setupRadarIpc(true)
    await expect(
      invoke('portolan:radar:save-source', {
        name: 'Bad Source Kind',
        kind: 'CODEFORCES_API',
        url: 'https://codeforces.com/api/contest.list',
      })
    ).rejects.toThrow(/INVALID_PAYLOAD: invalid RadarSourceKind/)

    await expect(
      invoke('portolan:radar:save-source', {
        name: 'Bad Default Opp Kind',
        kind: 'RSS_ATOM_FEED',
        defaultOpportunityKind: 'BOGUS_KIND',
        url: 'https://example.org/feed.xml',
      })
    ).rejects.toThrow(/INVALID_PAYLOAD: invalid OpportunityKind/)

    await expect(
      invoke('portolan:radar:import-manual', {
        title: 'Bad Kind',
        kind: 'BOGUS_KIND',
        url: 'https://example.org/opp',
      })
    ).rejects.toThrow(/INVALID_PAYLOAD: invalid OpportunityKind/)

    await expect(
      invoke('portolan:radar:build-roadmap', {
        targetTitle: 'Bad Target',
        targetKind: 'BOGUS_KIND',
      })
    ).rejects.toThrow(/INVALID_PAYLOAD: invalid OpportunityKind/)
  })

  it('preserves createdAt on portolan:radar:save-source upserts', async () => {
    const { invoke, radarStore } = setupRadarIpc(true)
    const originalCreatedAt = '2026-01-15T08:00:00.000Z'
    radarStore.saveSource({
      id: 'src_preserve',
      name: 'Initial Name',
      kind: 'RSS_ATOM_FEED',
      url: 'https://example.org/feed.xml',
      enabled: true,
      rateLimitMs: 60_000,
      createdAt: originalCreatedAt,
      updatedAt: originalCreatedAt,
    })

    const updated = (await invoke('portolan:radar:save-source', {
      id: 'src_preserve',
      name: 'Updated Name',
      kind: 'RSS_ATOM_FEED',
      url: 'https://example.org/feed-v2.xml',
      enabled: false,
      rateLimitMs: 120_000,
    })) as { config: { createdAt: string; updatedAt: string; name: string; enabled: boolean } }

    expect(updated.config.name).toBe('Updated Name')
    expect(updated.config.enabled).toBe(false)
    expect(updated.config.createdAt).toBe(originalCreatedAt)
    expect(updated.config.updatedAt).not.toBe(originalCreatedAt)
  })

  it('renders RadarWorkspace cleanly with Telemetry Codex tokens', () => {
    const html = renderToStaticMarkup(
      React.createElement(RadarWorkspace, {
        tokens: SLATE_TOKENS,
      })
    )
    expect(html).toContain('id="radar-workspace"')
    expect(html).toContain('Opportunity Radar &amp; Career Foundations')
    expect(html).toContain('Import Envelope JSON')
  })
})
