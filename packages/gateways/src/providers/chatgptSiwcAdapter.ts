/**
 * Official Sign in with ChatGPT (Phase 11C) — OAuth 2.0 + PKCE (S256) + OIDC + /v1/responses Adapter
 *
 * Strictly uses official OpenAI Auth & Responses API endpoints:
 * - Discovery: https://auth.openai.com/.well-known/openid-configuration
 * - Authorize: https://auth.openai.com/api/accounts/authorize
 * - Token:     https://auth.openai.com/api/accounts/oauth/token
 * - Inference: https://api.openai.com/v1/responses
 *
 * Never uses unofficial endpoints, extracted cookies, or reverse-engineered flows.
 * Stores client_id, ext_agent_host_id, and tokens via ModelCredentialBroker (safeStorage-backed).
 */

import http from 'node:http'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type {
  AiModelDescriptor,
  AiPrivacyPolicy,
  AiProviderAdapter,
  AiProviderHealth,
  AiRequest,
  AiResponse,
  AiStreamChunk,
} from '@portolan/domain'
import { ModelCredentialBroker } from '../credentials/modelCredentialBroker.js'
import { assertAllowedProviderEndpoint } from '../security/networkContainment.js'
import { redactOutboundPii } from './byokAdapters.js'
import { AiGatewayError, iterateSseEvents, throwMappedHttpError } from './sseUtils.js'

export const CHATGPT_SIWC_PROVIDER_ID = 'chatgpt-siwc'
export const SIWC_OIDC_DISCOVERY_URL = 'https://auth.openai.com/.well-known/openid-configuration'
export const SIWC_DEFAULT_AUTHORIZE_URL = 'https://auth.openai.com/api/accounts/authorize'
export const SIWC_DEFAULT_TOKEN_URL = 'https://auth.openai.com/api/accounts/oauth/token'
export const SIWC_RESPONSES_URL = 'https://api.openai.com/v1/responses'
export const SIWC_DYNAMIC_CLIENT_ID = 'dynamic_agent_client'
export const SIWC_PLAN_PERMISSION_SCOPE = 'chatgpt.tokens.use.direct'
export const SIWC_DEFAULT_SCOPES = `openid profile email offline_access ${SIWC_PLAN_PERMISSION_SCOPE}`

export const CHATGPT_SIWC_MODELS: readonly AiModelDescriptor[] = [
  {
    id: 'gpt-4o-mini',
    displayName: 'GPT-4o mini (ChatGPT Plan)',
    providerId: CHATGPT_SIWC_PROVIDER_ID,
    mode: 'MANAGED',
    capabilities: ['CHAT_COMPLETION', 'STREAMING', 'STRUCTURED_JSON', 'RESPONSES_API', 'VISION'],
    contextWindowTokens: 128000,
  },
  {
    id: 'gpt-4o',
    displayName: 'GPT-4o (ChatGPT Plan)',
    providerId: CHATGPT_SIWC_PROVIDER_ID,
    mode: 'MANAGED',
    capabilities: ['CHAT_COMPLETION', 'STREAMING', 'STRUCTURED_JSON', 'RESPONSES_API', 'VISION'],
    contextWindowTokens: 128000,
  },
  {
    id: 'o4-mini',
    displayName: 'o4-mini (ChatGPT Plan)',
    providerId: CHATGPT_SIWC_PROVIDER_ID,
    mode: 'MANAGED',
    capabilities: ['CHAT_COMPLETION', 'STREAMING', 'REASONING', 'RESPONSES_API', 'VISION'],
    contextWindowTokens: 200000,
  },
]

export interface SiwcOidcMetadata {
  readonly authorization_endpoint: string
  readonly token_endpoint: string
  readonly revocation_endpoint?: string
}

export interface SiwcStoredSession {
  readonly clientId: string
  readonly extAgentHostId: string
  readonly accessToken: string
  readonly refreshToken?: string
  readonly expiresAtMs: number
  readonly scope: string
  readonly accountLabel?: string
  readonly connectedAt: string
}

export interface SiwcPublicStatus {
  readonly connected: boolean
  readonly clientId: string
  readonly extAgentHostId?: string
  readonly accountLabel?: string
  readonly scope: string
  readonly planPermission: string
  readonly expiresAt?: string
  readonly hasRefreshToken: boolean
}

export interface SiwcAuthServiceOptions {
  readonly broker: ModelCredentialBroker
  readonly fetchImpl?: typeof fetch
  readonly openExternalUrl?: (url: string) => Promise<void> | void
  readonly callbackTimeoutMs?: number
  readonly credentialKeyPrefix?: string
}

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = randomBytes(32).toString('base64url')
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url')
  return { codeVerifier, codeChallenge }
}

export function decodeJwtPayloadUnsafe(jwt: string): Record<string, unknown> | null {
  const parts = jwt.split('.')
  if (parts.length !== 3 || !parts[1]) return null
  try {
    const json = Buffer.from(parts[1], 'base64url').toString('utf8')
    const parsed = JSON.parse(json)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export class SiwcAuthError extends Error {
  public readonly code: string
  public constructor(code: string, message: string) {
    super(`${code}: ${message}`)
    this.name = 'SiwcAuthError'
    this.code = code
    Object.setPrototypeOf(this, SiwcAuthError.prototype)
  }
}

export class SiwcAuthService {
  private readonly broker: ModelCredentialBroker
  private readonly fetchImpl: typeof fetch
  private readonly openExternalUrl?: (url: string) => Promise<void> | void
  private readonly callbackTimeoutMs: number
  private readonly sessionKey: string
  private readonly hostIdKey: string

  public constructor(options: SiwcAuthServiceOptions) {
    this.broker = options.broker
    this.fetchImpl = options.fetchImpl ?? fetch
    this.openExternalUrl = options.openExternalUrl
    this.callbackTimeoutMs = options.callbackTimeoutMs ?? 120000
    const prefix = options.credentialKeyPrefix || CHATGPT_SIWC_PROVIDER_ID
    this.sessionKey = `${prefix}:session`
    this.hostIdKey = `${prefix}:host-id`
  }

  public getOrCreateExtAgentHostId(): string {
    const handle = this.broker.getCredentialHandle(this.hostIdKey)
    if (handle.isAvailable) {
      const existing = this.broker.resolveSecret(handle.credentialRef)
      if (existing) return existing
    }
    const created = randomUUID()
    this.broker.registerSecret(this.hostIdKey, created)
    return created
  }

  public getStoredSession(): SiwcStoredSession | null {
    const handle = this.broker.getCredentialHandle(this.sessionKey)
    if (!handle.isAvailable) return null
    const raw = this.broker.resolveSecret(handle.credentialRef)
    if (!raw) return null
    try {
      const parsed = JSON.parse(raw) as SiwcStoredSession
      if (!parsed || typeof parsed.accessToken !== 'string' || !parsed.accessToken) {
        return null
      }
      return parsed
    } catch {
      return null
    }
  }

  private saveStoredSession(session: SiwcStoredSession): void {
    this.broker.registerSecret(this.sessionKey, JSON.stringify(session))
  }

  public getPublicStatus(): SiwcPublicStatus {
    const session = this.getStoredSession()
    const hostHandle = this.broker.getCredentialHandle(this.hostIdKey)
    const extAgentHostId = hostHandle.isAvailable
      ? this.broker.resolveSecret(hostHandle.credentialRef) ?? undefined
      : undefined
    return {
      connected: Boolean(session),
      clientId: session?.clientId ?? SIWC_DYNAMIC_CLIENT_ID,
      extAgentHostId: session?.extAgentHostId ?? extAgentHostId,
      accountLabel: session?.accountLabel,
      scope: session?.scope ?? SIWC_DEFAULT_SCOPES,
      planPermission: SIWC_PLAN_PERMISSION_SCOPE,
      expiresAt: session ? new Date(session.expiresAtMs).toISOString() : undefined,
      hasRefreshToken: Boolean(session?.refreshToken),
    }
  }

  public async discoverOidcMetadata(signal?: AbortSignal): Promise<SiwcOidcMetadata> {
    assertAllowedProviderEndpoint(CHATGPT_SIWC_PROVIDER_ID, SIWC_OIDC_DISCOVERY_URL)
    try {
      const res = await this.fetchImpl(SIWC_OIDC_DISCOVERY_URL, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: signal ?? AbortSignal.timeout(8000),
      })
      if (res.ok) {
        const json = (await res.json()) as Partial<SiwcOidcMetadata>
        const authEndpoint = json.authorization_endpoint || SIWC_DEFAULT_AUTHORIZE_URL
        const tokenEndpoint = json.token_endpoint || SIWC_DEFAULT_TOKEN_URL
        assertAllowedProviderEndpoint(CHATGPT_SIWC_PROVIDER_ID, authEndpoint)
        assertAllowedProviderEndpoint(CHATGPT_SIWC_PROVIDER_ID, tokenEndpoint)
        if (json.revocation_endpoint) {
          assertAllowedProviderEndpoint(CHATGPT_SIWC_PROVIDER_ID, json.revocation_endpoint)
        }
        return {
          authorization_endpoint: authEndpoint,
          token_endpoint: tokenEndpoint,
          revocation_endpoint: json.revocation_endpoint,
        }
      }
    } catch (err: any) {
      if (err?.name === 'NetworkContainmentError') {
        throw err
      }
    }
    return {
      authorization_endpoint: SIWC_DEFAULT_AUTHORIZE_URL,
      token_endpoint: SIWC_DEFAULT_TOKEN_URL,
    }
  }

  public buildAuthorizeUrl(params: {
    readonly authorizationEndpoint: string
    readonly redirectUri: string
    readonly state: string
    readonly nonce: string
    readonly codeChallenge: string
    readonly extAgentHostId: string
  }): string {
    assertAllowedProviderEndpoint(CHATGPT_SIWC_PROVIDER_ID, params.authorizationEndpoint)
    const url = new URL(params.authorizationEndpoint)
    url.searchParams.set('response_type', 'code')
    url.searchParams.set('client_id', SIWC_DYNAMIC_CLIENT_ID)
    url.searchParams.set('redirect_uri', params.redirectUri)
    url.searchParams.set('scope', SIWC_DEFAULT_SCOPES)
    url.searchParams.set('state', params.state)
    url.searchParams.set('nonce', params.nonce)
    url.searchParams.set('code_challenge', params.codeChallenge)
    url.searchParams.set('code_challenge_method', 'S256')
    url.searchParams.set('ext_agent_host_id', params.extAgentHostId)
    return url.toString()
  }

  public async exchangeAuthorizationCode(params: {
    readonly code: string
    readonly redirectUri: string
    readonly codeVerifier: string
    readonly expectedNonce: string
    readonly extAgentHostId: string
    readonly tokenEndpoint?: string
    readonly signal?: AbortSignal
  }): Promise<SiwcStoredSession> {
    const tokenEndpoint = params.tokenEndpoint ?? SIWC_DEFAULT_TOKEN_URL
    assertAllowedProviderEndpoint(CHATGPT_SIWC_PROVIDER_ID, tokenEndpoint)

    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: SIWC_DYNAMIC_CLIENT_ID,
      code: params.code,
      redirect_uri: params.redirectUri,
      code_verifier: params.codeVerifier,
      ext_agent_host_id: params.extAgentHostId,
    })

    const res = await this.fetchImpl(tokenEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
      signal: params.signal ?? AbortSignal.timeout(15000),
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      throw new SiwcAuthError(
        'TOKEN_EXCHANGE_FAILED',
        `OAuth token exchange failed (HTTP ${res.status}): ${this.broker.redactSensitive(errText).slice(0, 200)}`
      )
    }

    const tokenJson = (await res.json()) as {
      access_token?: string
      refresh_token?: string
      expires_in?: number
      id_token?: string
      scope?: string
    }

    if (!tokenJson.access_token || typeof tokenJson.access_token !== 'string') {
      throw new SiwcAuthError('INVALID_TOKEN_RESPONSE', 'Token endpoint did not return access_token')
    }

    let accountLabel: string | undefined
    if (tokenJson.id_token) {
      const claims = decodeJwtPayloadUnsafe(tokenJson.id_token)
      if (!claims) {
        throw new SiwcAuthError('INVALID_ID_TOKEN', 'Returned id_token is malformed')
      }
      if (claims['nonce'] !== params.expectedNonce) {
        throw new SiwcAuthError('NONCE_MISMATCH', 'OIDC id_token nonce validation failed')
      }
      if (typeof claims['email'] === 'string' && claims['email']) {
        accountLabel = claims['email']
      } else if (typeof claims['sub'] === 'string' && claims['sub']) {
        accountLabel = `ChatGPT Account (${claims['sub'].slice(0, 12)})`
      }
    }

    const expiresInSec = Number(tokenJson.expires_in ?? 3600)
    const session: SiwcStoredSession = {
      clientId: SIWC_DYNAMIC_CLIENT_ID,
      extAgentHostId: params.extAgentHostId,
      accessToken: tokenJson.access_token,
      refreshToken: tokenJson.refresh_token,
      expiresAtMs: Date.now() + Math.max(60, expiresInSec) * 1000,
      scope: tokenJson.scope || SIWC_DEFAULT_SCOPES,
      accountLabel: accountLabel ?? 'ChatGPT Plan Connected',
      connectedAt: new Date().toISOString(),
    }

    this.saveStoredSession(session)
    return session
  }

  /**
   * Executes the full interactive loopback OAuth 2.0 + PKCE + OIDC flow.
   */
  public async connectInteractive(signal?: AbortSignal): Promise<SiwcPublicStatus> {
    if (signal?.aborted) {
      throw new SiwcAuthError('CANCELLED', 'Sign in with ChatGPT was cancelled before starting')
    }

    const metadata = await this.discoverOidcMetadata(signal)
    const extAgentHostId = this.getOrCreateExtAgentHostId()
    const { codeVerifier, codeChallenge } = generatePkcePair()
    const state = randomBytes(24).toString('base64url')
    const nonce = randomBytes(24).toString('base64url')

    let server: http.Server | null = null
    try {
      const callbackResult = await new Promise<{ code: string; redirectUri: string }>(
        (resolve, reject) => {
          let settled = false
          let redirectUri = ''

          const finish = (err: Error | null, value?: { code: string; redirectUri: string }) => {
            if (settled) return
            settled = true
            clearTimeout(timer)
            if (err) reject(err)
            else if (value) resolve(value)
          }

          const timer = setTimeout(() => {
            finish(new SiwcAuthError('TIMEOUT', 'Timed out waiting for ChatGPT sign-in callback'))
          }, this.callbackTimeoutMs)

          if (signal) {
            signal.addEventListener(
              'abort',
              () => finish(new SiwcAuthError('CANCELLED', 'Sign in with ChatGPT was cancelled')),
              { once: true }
            )
          }

          server = http.createServer((req, res) => {
            try {
              const reqUrl = new URL(req.url || '/', 'http://127.0.0.1')
              if (reqUrl.pathname !== '/auth/callback') {
                res.writeHead(404, { 'Content-Type': 'text/plain' })
                res.end('Not found')
                return
              }

              const returnedError = reqUrl.searchParams.get('error')
              if (returnedError) {
                const desc = reqUrl.searchParams.get('error_description') || returnedError
                res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
                res.end('<html><body><h2>Sign in cancelled or denied</h2><p>You may close this window and return to Portolan.</p></body></html>')
                finish(new SiwcAuthError('OAUTH_DENIED', desc))
                return
              }

              const returnedState = reqUrl.searchParams.get('state')
              const returnedCode = reqUrl.searchParams.get('code')

              if (!returnedState || returnedState !== state) {
                res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
                res.end('<html><body><h2>Invalid OAuth state</h2><p>Please retry from Portolan.</p></body></html>')
                finish(new SiwcAuthError('STATE_MISMATCH', 'OAuth callback state did not match'))
                return
              }

              if (!returnedCode) {
                res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
                res.end('<html><body><h2>Missing authorization code</h2></body></html>')
                finish(new SiwcAuthError('MISSING_CODE', 'OAuth callback did not include authorization code'))
                return
              }

              res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
              res.end(
                '<html><body style="font-family:sans-serif;padding:24px;"><h2>Connected to Portolan</h2><p>Sign in with ChatGPT succeeded. You may close this browser tab and return to Portolan.</p></body></html>'
              )
              finish(null, { code: returnedCode, redirectUri })
            } catch (err: any) {
              finish(err instanceof Error ? err : new Error(String(err)))
            }
          })

          server.on('error', (err) => {
            finish(new SiwcAuthError('CALLBACK_SERVER_ERROR', err.message))
          })

          server.listen(0, '127.0.0.1', async () => {
            const addr = server?.address()
            if (!addr || typeof addr === 'string') {
              finish(new SiwcAuthError('CALLBACK_SERVER_ERROR', 'Failed to bind loopback callback port'))
              return
            }
            redirectUri = `http://127.0.0.1:${addr.port}/auth/callback`
            const authorizeUrl = this.buildAuthorizeUrl({
              authorizationEndpoint: metadata.authorization_endpoint,
              redirectUri,
              state,
              nonce,
              codeChallenge,
              extAgentHostId,
            })

            try {
              if (!this.openExternalUrl) {
                throw new SiwcAuthError('NO_BROWSER_LAUNCHER', 'No external browser launcher configured')
              }
              await this.openExternalUrl(authorizeUrl)
            } catch (err: any) {
              finish(err instanceof Error ? err : new Error(String(err)))
            }
          })
        }
      )

      await this.exchangeAuthorizationCode({
        code: callbackResult.code,
        redirectUri: callbackResult.redirectUri,
        codeVerifier,
        expectedNonce: nonce,
        extAgentHostId,
        tokenEndpoint: metadata.token_endpoint,
        signal,
      })

      return this.getPublicStatus()
    } finally {
      if (server) {
        try {
          ;(server as http.Server).close()
        } catch {}
      }
    }
  }

  public async refreshAccessToken(signal?: AbortSignal): Promise<SiwcStoredSession> {
    const existing = this.getStoredSession()
    if (!existing) {
      throw new SiwcAuthError('AUTH_REQUIRED', 'No ChatGPT session is connected')
    }
    if (!existing.refreshToken) {
      throw new SiwcAuthError('REFRESH_UNAVAILABLE', 'Session has no refresh token; please sign in again')
    }

    const metadata = await this.discoverOidcMetadata(signal)
    assertAllowedProviderEndpoint(CHATGPT_SIWC_PROVIDER_ID, metadata.token_endpoint)

    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: existing.clientId,
      refresh_token: existing.refreshToken,
      ext_agent_host_id: existing.extAgentHostId,
    })

    const res = await this.fetchImpl(metadata.token_endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
      signal: signal ?? AbortSignal.timeout(15000),
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      if (res.status === 400 || res.status === 401) {
        this.broker.clearSecret(this.sessionKey)
      }
      throw new SiwcAuthError(
        'REFRESH_FAILED',
        `ChatGPT token refresh failed (HTTP ${res.status}): ${this.broker.redactSensitive(errText).slice(0, 160)}`
      )
    }

    const json = (await res.json()) as {
      access_token?: string
      refresh_token?: string
      expires_in?: number
      scope?: string
    }

    if (!json.access_token) {
      throw new SiwcAuthError('REFRESH_FAILED', 'Refresh response missing access_token')
    }

    const updated: SiwcStoredSession = {
      ...existing,
      accessToken: json.access_token,
      refreshToken: json.refresh_token ?? existing.refreshToken,
      expiresAtMs: Date.now() + Math.max(60, Number(json.expires_in ?? 3600)) * 1000,
      scope: json.scope ?? existing.scope,
    }
    this.saveStoredSession(updated)
    return updated
  }

  public async ensureValidAccessToken(signal?: AbortSignal): Promise<string> {
    const session = this.getStoredSession()
    if (!session) {
      throw new AiGatewayError('AUTH_REQUIRED', 'Sign in with ChatGPT is required.')
    }
    // Refresh if within 60 seconds of expiry
    if (Date.now() >= session.expiresAtMs - 60_000) {
      const refreshed = await this.refreshAccessToken(signal)
      return refreshed.accessToken
    }
    return session.accessToken
  }

  public async disconnect(signal?: AbortSignal): Promise<void> {
    const session = this.getStoredSession()
    if (session?.refreshToken) {
      try {
        const metadata = await this.discoverOidcMetadata(signal)
        if (metadata.revocation_endpoint) {
          assertAllowedProviderEndpoint(CHATGPT_SIWC_PROVIDER_ID, metadata.revocation_endpoint)
          await this.fetchImpl(metadata.revocation_endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              client_id: session.clientId,
              token: session.refreshToken,
            }).toString(),
            signal: signal ?? AbortSignal.timeout(5000),
          }).catch(() => {})
        }
      } catch {}
    }
    this.broker.clearSecret(this.sessionKey)
  }
}

export interface ChatGptSiwcAdapterOptions {
  readonly authService: SiwcAuthService
  readonly broker: ModelCredentialBroker
  readonly isConsentGranted: () => boolean
  readonly fetchImpl?: typeof fetch
  readonly timeoutMs?: number
}

export class ChatGptSiwcAdapter implements AiProviderAdapter {
  public readonly providerId = CHATGPT_SIWC_PROVIDER_ID
  public readonly mode = 'MANAGED' as const
  public readonly privacyPolicy: AiPrivacyPolicy = {
    egressAllowed: true,
    requiresExplicitUserConsent: true,
    providerRetainsData: true,
    trainingOptOutGuaranteed: false,
    piiRedactionRequired: true,
  }

  private readonly authService: SiwcAuthService
  private readonly broker: ModelCredentialBroker
  private readonly isConsentGranted: () => boolean
  private readonly fetchImpl: typeof fetch
  private readonly timeoutMs: number

  public constructor(options: ChatGptSiwcAdapterOptions) {
    this.authService = options.authService
    this.broker = options.broker
    this.isConsentGranted = options.isConsentGranted
    this.fetchImpl = options.fetchImpl ?? fetch
    this.timeoutMs = options.timeoutMs ?? 45000
  }

  public async checkHealth(): Promise<AiProviderHealth> {
    const status = this.authService.getPublicStatus()
    const consent = this.isConsentGranted()
    return {
      providerId: this.providerId,
      mode: this.mode,
      available: consent && status.connected,
      models: CHATGPT_SIWC_MODELS,
      reason: !consent
        ? 'Explicit user consent required for external cloud egress.'
        : !status.connected
        ? 'Continue with ChatGPT to connect your ChatGPT plan.'
        : undefined,
    }
  }

  private buildResponsesPayload(request: AiRequest, stream: boolean) {
    const sanitized = request.messages.map((m) => ({
      role: m.role,
      content: m.role === 'user' ? redactOutboundPii(m.content) : m.content,
      ...(m.parts
        ? {
            parts: m.parts.map((p) =>
              p.type === 'text'
                ? { type: 'text' as const, text: m.role === 'user' ? redactOutboundPii(p.text) : p.text }
                : p
            ),
          }
        : {}),
    }))
    const systemMsg = sanitized.find((m) => m.role === 'system')?.content
    const input = sanitized
      .filter((m) => m.role !== 'system')
      .map((m) => {
        const hasImages = m.parts?.some((p) => p.type === 'image_base64')
        if (!hasImages || !m.parts) {
          return { role: m.role, content: m.content }
        }
        return {
          role: m.role,
          content: m.parts.map((p) =>
            p.type === 'text'
              ? { type: 'input_text', text: p.text }
              : { type: 'input_image', image_url: `data:${p.mimeType};base64,${p.dataBase64}` }
          ),
        }
      })

    return {
      model: request.modelId || 'gpt-4o-mini',
      ...(systemMsg ? { instructions: systemMsg } : {}),
      input,
      max_output_tokens: request.boundary.maxOutputTokens,
      ...(typeof request.temperature === 'number' ? { temperature: request.temperature } : {}),
      ...(stream ? { stream: true } : {}),
    }
  }

  private async prepareAuthorizedRequest(callerSignal?: AbortSignal): Promise<{
    accessToken: string
    signal: AbortSignal
  }> {
    if (callerSignal?.aborted) {
      throw new AiGatewayError('CANCELLED', 'Request cancelled before dispatch')
    }
    if (!this.isConsentGranted()) {
      throw new AiGatewayError(
        'EGRESS_BLOCKED',
        'Explicit user consent is required before sending context to ChatGPT.'
      )
    }
    assertAllowedProviderEndpoint(CHATGPT_SIWC_PROVIDER_ID, SIWC_RESPONSES_URL)
    const timeoutSignal = AbortSignal.timeout(this.timeoutMs)
    const signal = callerSignal ? AbortSignal.any([callerSignal, timeoutSignal]) : timeoutSignal
    const accessToken = await this.authService.ensureValidAccessToken(signal)
    return { accessToken, signal }
  }

  public async generate(request: AiRequest): Promise<AiResponse> {
    const t0 = performance.now()
    const { accessToken, signal } = await this.prepareAuthorizedRequest(request.signal)

    let res: Response
    try {
      res = await this.fetchImpl(SIWC_RESPONSES_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(this.buildResponsesPayload(request, false)),
        signal,
      })
    } catch (err: any) {
      if (request.signal?.aborted) {
        throw new AiGatewayError('CANCELLED', 'ChatGPT request cancelled')
      }
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new AiGatewayError('TIMEOUT', 'ChatGPT request timed out', { retryable: true })
      }
      throw new AiGatewayError(
        'UNAVAILABLE',
        this.broker.redactSensitive(err?.message || 'ChatGPT network error'),
        { retryable: true }
      )
    }

    if (!res.ok) {
      await throwMappedHttpError(res, CHATGPT_SIWC_PROVIDER_ID, this.broker)
    }

    const data = (await res.json()) as {
      output_text?: string
      output?: Array<{ content?: Array<{ type?: string; text?: string }> }>
      usage?: { input_tokens?: number; output_tokens?: number }
    }

    const text =
      data.output_text ??
      data.output
        ?.flatMap((item) => item.content ?? [])
        .map((c) => c.text ?? '')
        .join('') ??
      ''

    return {
      text,
      modelId: request.modelId || 'gpt-4o-mini',
      providerId: CHATGPT_SIWC_PROVIDER_ID,
      usage: data.usage
        ? {
            promptTokens: Number(data.usage.input_tokens ?? 0),
            completionTokens: Number(data.usage.output_tokens ?? 0),
          }
        : undefined,
      latencyMs: Math.round(performance.now() - t0),
    }
  }

  public async *stream(request: AiRequest): AsyncIterable<AiStreamChunk> {
    const { accessToken, signal } = await this.prepareAuthorizedRequest(request.signal)

    let res: Response
    try {
      res = await this.fetchImpl(SIWC_RESPONSES_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(this.buildResponsesPayload(request, true)),
        signal,
      })
    } catch (err: any) {
      if (request.signal?.aborted) {
        throw new AiGatewayError('CANCELLED', 'ChatGPT stream cancelled')
      }
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new AiGatewayError('TIMEOUT', 'ChatGPT stream timed out', { retryable: true })
      }
      throw new AiGatewayError(
        'UNAVAILABLE',
        this.broker.redactSensitive(err?.message || 'ChatGPT network error'),
        { retryable: true }
      )
    }

    if (!res.ok) {
      await throwMappedHttpError(res, CHATGPT_SIWC_PROVIDER_ID, this.broker)
    }
    if (!res.body) {
      throw new AiGatewayError('INVALID_RESPONSE', 'ChatGPT returned empty stream body')
    }

    for await (const ev of iterateSseEvents(res.body, signal)) {
      if (ev.data === '[DONE]' || ev.event === 'response.completed' || ev.event === 'response.done') {
        yield { delta: '', done: true }
        return
      }
      try {
        const parsed = JSON.parse(ev.data) as {
          type?: string
          delta?: string
        }
        if (
          (ev.event === 'response.output_text.delta' || parsed.type === 'response.output_text.delta') &&
          typeof parsed.delta === 'string' &&
          parsed.delta.length > 0
        ) {
          yield { delta: parsed.delta, done: false }
        }
      } catch {}
    }
    yield { delta: '', done: true }
  }
}
