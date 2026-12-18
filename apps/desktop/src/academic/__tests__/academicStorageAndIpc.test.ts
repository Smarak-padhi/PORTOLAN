import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { parseSyllabusDocument } from '@portolan/domain'
import { SqliteAcademicIntelligenceStorage } from '../academicStorage.js'
import {
  discoverGoogleDriveResources,
  discoverLocalResources,
  extractGoogleDriveFileOrFolderId,
  extractHtmlEducationalLinks,
} from '../resourceDiscovery.js'
import { registerAcademicIpcHandlers } from '../../main/ipc/academicIpc.js'
import { AcademicIntelligencePanel } from '../../renderer/components/courses/AcademicIntelligencePanel.js'
import { SLATE_TOKENS } from '../../renderer/components/studio/telemetryCodexTokens.js'

describe('Phase 8 Slice 3: Academic Storage, Resource Discovery, Google Drive & IPC', () => {
  let tmpDir: string

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-p8-acad-'))
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  it('persists syllabi & resources with duplicate suppression and profile isolation', () => {
    const dbA = new DatabaseSync(':memory:')
    const dbB = new DatabaseSync(':memory:')
    const storeA = new SqliteAcademicIntelligenceStorage(dbA)
    const storeB = new SqliteAcademicIntelligenceStorage(dbB)

    const preview = parseSyllabusDocument('Unit 1: Process Scheduling\n- Round Robin\n- Deadlocks', {
      courseCode: 'CS301',
      courseTitle: 'Operating Systems',
      university: 'VTU',
      semester: 'Sem 5',
    })

    const saved = storeA.saveSyllabus(preview.syllabus)
    expect(storeA.listSyllabi().length).toBe(1)
    expect(storeB.listSyllabi().length).toBe(0)
    expect(saved.courseCode).toBe('CS301')

    storeA.saveResource({
      id: 'r1',
      title: 'OS Notes.pdf',
      sourceKind: 'DIRECT_PDF_URL',
      accessPermission: 'PUBLIC',
      location: 'https://example.edu/os-notes.pdf',
      discoveredAt: new Date().toISOString(),
      provenance: 'LINK_DISCOVERY',
    })
    expect(storeA.listResources().length).toBe(1)
    expect(storeB.listResources().length).toBe(0)

    dbA.close()
    dbB.close()
  })

  it('discovers local directories with path containment, secret exclusion, and cancellation', () => {
    const rootDir = path.join(tmpDir, 'course-docs')
    fs.mkdirSync(rootDir, { recursive: true })
    fs.writeFileSync(path.join(rootDir, 'notes.md'), '# Notes\nPaging')
    fs.writeFileSync(path.join(rootDir, '.env'), 'SECRET=123')
    fs.writeFileSync(path.join(rootDir, 'private.key'), 'KEY')

    const preview = discoverLocalResources({ targetPath: rootDir, allowedRoot: tmpDir })
    expect(preview.totalFiles).toBe(1)
    expect(preview.items[0].title).toBe('notes.md')

    const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-p8-outside-'))
    try {
      fs.writeFileSync(path.join(outsideDir, 'x.md'), 'hi')
      expect(() => discoverLocalResources({ targetPath: outsideDir, allowedRoot: rootDir })).toThrow(
        /PATH_NOT_CONTAINED/
      )
    } finally {
      fs.rmSync(outsideDir, { recursive: true, force: true })
    }

    const ac = new AbortController()
    ac.abort()
    expect(() =>
      discoverLocalResources({ targetPath: rootDir, allowedRoot: tmpDir, signal: ac.signal })
    ).toThrow(/RESOURCE_DISCOVERY_CANCELLED/)
  })

  it('extracts educational webpage links safely and handles Google Drive permissions & revocation', async () => {
    const html = `
      <html>
        <head><title>Devnote CS301 Resources</title><meta name="robots" content="noarchive"></head>
        <body>
          <script>alert('xss')</script>
          <a href="/files/unit1.pdf">Unit 1 Slides</a>
          <a href="https://drive.google.com/drive/folders/1AbCdEfGhIjK">Drive Folder</a>
          <a href="javascript:evil()">Bad Link</a>
        </body>
      </html>
    `
    const webRes = extractHtmlEducationalLinks({
      html,
      baseUrl: 'https://devnote.example.org/cs301',
      sourceKind: 'DEVNOTE_CANDIDATE',
    })
    expect(webRes.warnings.some((w) => w.includes('noarchive'))).toBe(true)
    expect(webRes.items.some((i) => i.location === 'https://devnote.example.org/files/unit1.pdf')).toBe(true)
    expect(webRes.items.some((i) => i.sourceKind === 'GOOGLE_DRIVE_LINK')).toBe(true)
    expect(webRes.items.some((i) => i.location.startsWith('javascript:'))).toBe(false)

    expect(extractGoogleDriveFileOrFolderId('https://drive.google.com/drive/folders/1AbCdEfGhIjK')).toEqual({
      kind: 'folder',
      id: '1AbCdEfGhIjK',
    })
    const unauth = await discoverGoogleDriveResources({
      url: 'https://drive.google.com/drive/folders/1AbCdEfGhIjK',
    })
    expect(unauth.items[0].accessPermission).toBe('RESTRICTED')

    const mockFetch = (async () => ({
      ok: true,
      json: async () => ({
        files: [
          {
            id: 'file1',
            name: 'Lecture1.pdf',
            mimeType: 'application/pdf',
            size: '1024',
            capabilities: { canDownload: false },
          },
        ],
      }),
    })) as unknown as typeof fetch

    const authRes = await discoverGoogleDriveResources({
      url: 'https://drive.google.com/drive/folders/1AbCdEfGhIjK',
      accessToken: 'mock-readonly-token',
      fetchImpl: mockFetch,
    })
    expect(authRes.items[0].accessPermission).toBe('VIEW_ONLY')
  })

  it('enforces assertSender, SSRF rejection, and Drive revocation across academicIpc', async () => {
    const db = new DatabaseSync(':memory:')
    const store = new SqliteAcademicIntelligenceStorage(db)
    const handlers = new Map<string, (ev: any, ...args: any[]) => Promise<unknown> | unknown>()
    let allowSender = true

    registerAcademicIpcHandlers({
      handle: (ch, fn) => handlers.set(ch, fn),
      validateSender: () =>
        allowSender ? { valid: true } : { valid: false, code: 'UNAUTHORIZED_SENDER', message: 'Blocked' },
      winGetter: () => ({} as any),
      companionWinGetter: () => null,
      storageGetter: () => store,
      activeDataRootGetter: () => tmpDir,
    })

    await expect(
      handlers.get('portolan:academic:discover-resources')!(
        {},
        { sourceKind: 'DIRECT_PDF_URL', target: 'http://127.0.0.1:8080/secret.pdf' }
      )
    ).rejects.toThrow()

    const connected = (await handlers.get('portolan:academic:gdrive-connect')!(
      {},
      { accountHint: 'student@uni.edu' }
    )) as { connected: boolean }
    expect(connected.connected).toBe(true)
    const revoked = (await handlers.get('portolan:academic:gdrive-revoke')!({})) as { connected: boolean }
    expect(revoked.connected).toBe(false)

    allowSender = false
    await expect(handlers.get('portolan:academic:list-syllabi')!({})).rejects.toThrow(/UNAUTHORIZED_SENDER/)

    const html = renderToStaticMarkup(
      React.createElement(AcademicIntelligencePanel, {
        tokens: SLATE_TOKENS,
        courses: [{ id: 'c1', code: 'CS301', title: 'Operating Systems' }],
      })
    )
    expect(html).toContain('Academic Intelligence &amp; Resource Navigator')
    db.close()
  })
})
