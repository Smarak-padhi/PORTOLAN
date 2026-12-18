/**
 * Portolan Phase 11H — Google Drive Read-Only OAuth 2.0 + PKCE Flow
 *
 * Security invariants:
 * - Uses S256 PKCE + random state parameter + loopback 127.0.0.1 ephemeral port callback.
 * - Scope restricted strictly to https://www.googleapis.com/auth/drive.readonly.
 * - Tokens persisted via safeStorage-backed CredentialVault (never leaked into AI prompts or logs).
 */

import { createHash, randomBytes } from 'node:crypto'
import * as http from 'node:http'
import type { CredentialVaultPersistence } from '@gravitas/gateways'

export const GDRIVE_READONLY_SCOPE = 'https://www.googleapis.com/auth/drive.readonly'
const GDRIVE_TOKEN_REF = 'gdrive:oauth:tokens'

export interface GoogleDriveTokenSet {
  readonly accessToken: string
  readonly refreshToken?: string
  readonly expiresAtIso?: string
  readonly scope: string
}

export function generatePkcePair(): { readonly verifier: string; readonly challenge: string } {
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  return { verifier, challenge }
}

export function buildGoogleDriveAuthorizeUrl(params: {
  readonly clientId: string
  readonly redirectUri: string
  readonly state: string
  readonly codeChallenge: string
}): string {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.searchParams.set('client_id', params.clientId)
  url.searchParams.set('redirect_uri', params.redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', GDRIVE_READONLY_SCOPE)
  url.searchParams.set('code_challenge', params.codeChallenge)
  url.searchParams.set('code_challenge_method', 'S256')
  url.searchParams.set('state', params.state)
  url.searchParams.set('access_type', 'offline')
  url.searchParams.set('prompt', 'consent')
  return url.toString()
}

export function saveGoogleDriveTokens(vault: CredentialVaultPersistence, tokens: GoogleDriveTokenSet): void {
  vault.save(GDRIVE_TOKEN_REF, JSON.stringify(tokens))
}

export function loadGoogleDriveTokens(vault: CredentialVaultPersistence): GoogleDriveTokenSet | null {
  const raw = vault.loadAll()[GDRIVE_TOKEN_REF]
  if (!raw) return null
  try {
    return JSON.parse(raw) as GoogleDriveTokenSet
  } catch {
    return null
  }
}

export function clearGoogleDriveTokens(vault: CredentialVaultPersistence): void {
  vault.remove(GDRIVE_TOKEN_REF)
}

export async function runGoogleDrivePkceFlow(params: {
  readonly clientId: string
  readonly vault: CredentialVaultPersistence
  readonly openExternal: (url: string) => Promise<void> | void
  readonly fetchImpl?: typeof fetch
  readonly tokenEndpoint?: string
  readonly timeoutMs?: number
}): Promise<GoogleDriveTokenSet> {
  if (!params.clientId.trim()) {
    throw new Error('GOOGLE_DRIVE_CLIENT_ID_REQUIRED')
  }
  const { verifier, challenge } = generatePkcePair()
  const expectedState = randomBytes(16).toString('hex')
  const fetchFn = params.fetchImpl ?? fetch
  const tokenEndpoint = params.tokenEndpoint ?? 'https://oauth2.googleapis.com/token'
  const timeoutMs = params.timeoutMs ?? 120_000

  let server: http.Server | null = null
  let capturedRedirectUri = ''
  const codePromise = new Promise<{ code: string; redirectUri: string }>((resolve, reject) => {
    const timer = setTimeout(() => {
      try { server?.close() } catch {}
      reject(new Error('GOOGLE_DRIVE_OAUTH_TIMEOUT'))
    }, timeoutMs)

    server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1')
      const state = reqUrl.searchParams.get('state')
      const code = reqUrl.searchParams.get('code')
      const err = reqUrl.searchParams.get('error')
      if (state !== expectedState) {
        res.writeHead(400, { 'Content-Type': 'text/plain' })
        res.end('Invalid OAuth state')
        clearTimeout(timer)
        try { server?.close() } catch {}
        reject(new Error('GOOGLE_DRIVE_OAUTH_STATE_MISMATCH'))
        return
      }
      if (err || !code) {
        res.writeHead(400, { 'Content-Type': 'text/plain' })
        res.end('Google Drive authorization cancelled or failed')
        clearTimeout(timer)
        try { server?.close() } catch {}
        reject(new Error(`GOOGLE_DRIVE_OAUTH_ERROR: ${err || 'missing_code'}`))
        return
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end('<html><body><h3>Portolan Google Drive connected.</h3><p>You may close this tab.</p></body></html>')
      clearTimeout(timer)
      try { server?.close() } catch {}
      resolve({ code, redirectUri: capturedRedirectUri })
    })

    server.listen(0, '127.0.0.1', () => {
      const addr = server!.address()
      if (!addr || typeof addr === 'string') {
        clearTimeout(timer)
        reject(new Error('GOOGLE_DRIVE_LOOPBACK_BIND_FAILED'))
        return
      }
      capturedRedirectUri = `http://127.0.0.1:${addr.port}/oauth2/callback`
      const authUrl = buildGoogleDriveAuthorizeUrl({
        clientId: params.clientId.trim(),
        redirectUri: capturedRedirectUri,
        state: expectedState,
        codeChallenge: challenge,
      })
      void Promise.resolve(params.openExternal(authUrl)).catch((e) => {
        clearTimeout(timer)
        try { server?.close() } catch {}
        reject(e)
      })
    })
  })

  const { code, redirectUri } = await codePromise

  const body = new URLSearchParams({
    client_id: params.clientId.trim(),
    code,
    code_verifier: verifier,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri,
  })
  const tokenRes = await fetchFn(tokenEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  })
  if (!tokenRes.ok) {
    throw new Error(`GOOGLE_DRIVE_TOKEN_EXCHANGE_FAILED: HTTP ${tokenRes.status}`)
  }
  const json = (await tokenRes.json()) as {
    access_token?: string
    refresh_token?: string
    expires_in?: number
    scope?: string
  }
  if (!json.access_token) {
    throw new Error('GOOGLE_DRIVE_TOKEN_MISSING')
  }
  const tokenSet: GoogleDriveTokenSet = {
    accessToken: json.access_token,
    ...(json.refresh_token ? { refreshToken: json.refresh_token } : {}),
    ...(typeof json.expires_in === 'number'
      ? { expiresAtIso: new Date(Date.now() + json.expires_in * 1000).toISOString() }
      : {}),
    scope: json.scope || GDRIVE_READONLY_SCOPE,
  }
  saveGoogleDriveTokens(params.vault, tokenSet)
  return tokenSet
}
