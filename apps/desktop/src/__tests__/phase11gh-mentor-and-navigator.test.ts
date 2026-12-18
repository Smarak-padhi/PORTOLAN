import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import * as http from 'node:http'
import { validateUniversityResourcePack } from '@portolan/domain'
import { SqliteProjectStorage } from '../projects/projectStorage.js'
import { SqliteEvidenceStorage } from '../companion/evidenceStorage.js'
import { SqliteCareerStorage } from '../career/careerStorage.js'
import { SqliteRadarStorage } from '../radar/radarStorage.js'
import { PersonalCompassStorage } from '../compass/personalCompassStorage.js'
import { registerProjectIpcHandlers } from '../main/ipc/projectIpc.js'
import { registerCareerIpcHandlers } from '../main/ipc/careerIpc.js'
import {
  clearGoogleDriveTokens,
  loadGoogleDriveTokens,
  runGoogleDrivePkceFlow,
} from '../academic/googleDriveOAuth.js'
import { createProfileCredentialPersistence } from '../ai/credentialVault.js'

describe('Phase 11G & 11H — Engineering Mentor, Career Viva & Controlled Resource Navigator', () => {
  let db: DatabaseSync
  let tempDir: string

  beforeEach(() => {
    db = new DatabaseSync(':memory:')
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-p11gh-'))
  })

  afterEach(() => {
    db.close()
    fs.rmSync(tempDir, { recursive: true, force: true })
  })

  it('Project mentor challenge & Career text viva work offline in Mode 0 without voice', async () => {
    const handlers = new Map<string, (e: any, ...args: any[]) => Promise<any>>()
    const fakeWin = { webContents: { id: 1 } } as any
    const fakeEvent = { sender: fakeWin.webContents } as any
    const projectStore = new SqliteProjectStorage(db)
    const evidenceStore = new SqliteEvidenceStorage(db)
    const careerStore = new SqliteCareerStorage(db)
    const radarStore = new SqliteRadarStorage(db)
    const compassStore = new PersonalCompassStorage(db)

    registerProjectIpcHandlers({
      handle: (ch, fn) => handlers.set(ch, fn),
      validateSender: () => ({ valid: true }),
      winGetter: () => fakeWin,
      companionWinGetter: () => null,
      projectStorageGetter: () => projectStore,
      evidenceStorageGetter: () => evidenceStore,
    })

    registerCareerIpcHandlers({
      handle: (ch, fn) => handlers.set(ch, fn),
      validateSender: () => ({ valid: true }),
      winGetter: () => fakeWin,
      companionWinGetter: () => null,
      careerStorageGetter: () => careerStore,
      evidenceStorageGetter: () => evidenceStore,
      projectStorageGetter: () => projectStore,
      radarStorageGetter: () => radarStore,
      personalCompassStorageGetter: () => compassStore,
      profileDataRootGetter: () => tempDir,
    })

    const created = await handlers.get('portolan:projects:create-custom')!(fakeEvent, {
      title: 'Local Telemetry Store',
      discipline: 'SYSTEMS',
      difficulty: 'INTERMEDIATE',
      summary: 'Offline-first metrics collector',
    })
    const challenge = await handlers.get('portolan:projects:mentor-challenge')!(fakeEvent, {
      projectId: created.id,
      studentReasoning: 'Considering embedded storage vs client-server',
    })
    expect(challenge.mode).toBe('deterministic')
    expect(challenge.challenges.length).toBeGreaterThanOrEqual(3)

    const viva = await handlers.get('portolan:career:viva-generate')!(fakeEvent, {
      courseOrTopic: 'Operating Systems',
      projectId: created.id,
    })
    expect(viva.voiceRequired).toBe(false)
    expect(viva.prompts.length).toBeGreaterThanOrEqual(2)
  })

  it('validates UniversityResourcePack and executes Google Drive PKCE flow into safeStorage', async () => {
    const valid = validateUniversityResourcePack({
      schemaVersion: '1.0',
      id: 'vtu-cs301',
      university: 'VTU',
      courseCode: 'CS301',
      title: 'OS Open Resources',
      version: '2026.1',
      resources: [
        {
          title: 'OS Lecture Notes',
          sourceKind: 'DIRECT_PDF_URL',
          location: 'https://example.edu/os.pdf',
        },
      ],
    })
    expect(valid.valid).toBe(true)

    const invalid = validateUniversityResourcePack({ schemaVersion: '2.0', resources: [] })
    expect(invalid.valid).toBe(false)

    // Mock token endpoint + safeStorage vault
    const tokenServer = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(
        JSON.stringify({
          access_token: 'gdrive_access_mock',
          refresh_token: 'gdrive_refresh_mock',
          expires_in: 3600,
          scope: 'https://www.googleapis.com/auth/drive.readonly',
        })
      )
    })
    await new Promise<void>((r) => tokenServer.listen(0, '127.0.0.1', () => r()))
    const tokenPort = (tokenServer.address() as any).port

    const vault = createProfileCredentialPersistence({
      profileDataRoot: tempDir,
      safeStorage: {
        isEncryptionAvailable: () => true,
        encryptString: (s) => Buffer.from(s, 'utf8'),
        decryptString: (b) => b.toString('utf8'),
      },
    })

    try {
      const tokens = await runGoogleDrivePkceFlow({
        clientId: 'test-client-id',
        vault,
        tokenEndpoint: `http://127.0.0.1:${tokenPort}/token`,
        openExternal: async (authUrl) => {
          const u = new URL(authUrl)
          expect(u.searchParams.get('code_challenge_method')).toBe('S256')
          expect(u.searchParams.get('scope')).toBe('https://www.googleapis.com/auth/drive.readonly')
          const redirectUri = u.searchParams.get('redirect_uri')!
          const state = u.searchParams.get('state')!
          await fetch(`${redirectUri}?code=mock_auth_code&state=${state}`)
        },
      })
      expect(tokens.accessToken).toBe('gdrive_access_mock')
      expect(loadGoogleDriveTokens(vault)?.refreshToken).toBe('gdrive_refresh_mock')
      clearGoogleDriveTokens(vault)
      expect(loadGoogleDriveTokens(vault)).toBeNull()
    } finally {
      tokenServer.close()
    }
  })
})
