import http from 'node:http'
import { createHash } from 'node:crypto'
import { describe, it, expect, vi } from 'vitest'
import {
  AiGatewayError,
  ChatGptSiwcAdapter,
  createByokAdapter,
  DeterministicMode0Adapter,
  generatePkcePair,
  LocalOllamaAdapter,
  ModelCredentialBroker,
  SIWC_RESPONSES_URL,
  SiwcAuthError,
  SiwcAuthService,
} from '../index.js'

const baseBoundary = {
  maxContextTokens: 4096,
  maxOutputTokens: 256,
  allowPrivateDocuments: false,
  requireSourceCitations: true,
}

function makeSseStream(events: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const chunk of events) {
        controller.enqueue(encoder.encode(chunk))
      }
      controller.close()
    },
  })
}

function makeFakeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${header}.${body}.sig`
}

describe('Phase 11B/11C — Unified AI Gateway & Sign in with ChatGPT', () => {
  it('DeterministicMode0Adapter works 100% offline with zero egress', async () => {
    const adapter = new DeterministicMode0Adapter()
    expect(adapter.privacyPolicy.egressAllowed).toBe(false)
    const health = await adapter.checkHealth()
    expect(health.available).toBe(true)
    const res = await adapter.generate({
      modelId: 'mode-0-deterministic',
      messages: [{ role: 'user', content: 'Explain binary search' }],
      boundary: baseBoundary,
    })
    expect(res.providerId).toBe('deterministic')
    expect(res.text).toContain('Mode 0')

    const chunks: string[] = []
    for await (const c of adapter.stream({
      modelId: 'mode-0-deterministic',
      messages: [{ role: 'user', content: 'Hi' }],
      boundary: baseBoundary,
    })) {
      if (c.delta) chunks.push(c.delta)
    }
    expect(chunks.join('')).toContain('Mode 0')
  })

  it('streams real SSE chunks across OpenAI-compatible, Gemini, and Anthropic BYOK adapters', async () => {
    const broker = new ModelCredentialBroker()
    broker.registerSecret('openai', 'sk-test-1234567890abcdef')
    broker.registerSecret('gemini', 'AIzaMockKey12345678901234567890')
    broker.registerSecret('anthropic', 'sk-ant-mockkey1234567890ab')

    const mockFetch = vi.fn(async (url: RequestInfo | URL) => {
      const s = String(url)
      if (s.includes('api.openai.com')) {
        return new Response(
          makeSseStream([
            'data: {"choices":[{"delta":{"content":"Hello "}}]}\n\n',
            'data: {"choices":[{"delta":{"content":"OpenAI"}}]}\n\n',
            'data: [DONE]\n\n',
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
        )
      }
      if (s.includes('generativelanguage.googleapis.com')) {
        return new Response(
          makeSseStream([
            'data: {"candidates":[{"content":{"parts":[{"text":"Hello "}]}}]}\n\n',
            'data: {"candidates":[{"content":{"parts":[{"text":"Gemini"}]}}]}\n\n',
          ]),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
        )
      }
      return new Response(
        makeSseStream([
          'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hello "}}\n\n',
          'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Anthropic"}}\n\n',
          'event: message_stop\ndata: {"type":"message_stop"}\n\n',
        ]),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
      )
    }) as unknown as typeof fetch

    for (const [providerId, modelId, expected] of [
      ['openai', 'gpt-4o-mini', 'Hello OpenAI'],
      ['gemini', 'gemini-2.5-flash', 'Hello Gemini'],
      ['anthropic', 'claude-3-5-haiku-latest', 'Hello Anthropic'],
    ] as const) {
      const adapter = createByokAdapter({
        providerId,
        broker,
        isConsentGranted: () => true,
        fetchImpl: mockFetch,
      })
      const parts: string[] = []
      for await (const chunk of adapter.stream!({
        modelId,
        messages: [{ role: 'user', content: 'Say hello' }],
        boundary: baseBoundary,
      })) {
        if (chunk.delta) parts.push(chunk.delta)
      }
      expect(parts.join('')).toBe(expected)
    }
  })

  it('maps HTTP 429 rate limits and supports AbortSignal cancellation without leaking secrets', async () => {
    const broker = new ModelCredentialBroker()
    broker.registerSecret('openai', 'sk-secret-value-should-never-leak-12345')

    const rateLimitFetch = vi.fn(async () => {
      return new Response('Rate limit reached for key sk-secret-value-should-never-leak-12345', {
        status: 429,
        headers: { 'Retry-After': '12' },
      })
    }) as unknown as typeof fetch

    const adapter = createByokAdapter({
      providerId: 'openai',
      broker,
      isConsentGranted: () => true,
      fetchImpl: rateLimitFetch,
    })

    try {
      await adapter.generate({
        modelId: 'gpt-4o-mini',
        messages: [{ role: 'user', content: 'Test' }],
        boundary: baseBoundary,
      })
      expect.unreachable('Should have thrown RATE_LIMITED')
    } catch (err: any) {
      expect(err).toBeInstanceOf(AiGatewayError)
      expect(err.code).toBe('RATE_LIMITED')
      expect(err.retryable).toBe(true)
      expect(err.retryAfterMs).toBe(12000)
      expect(err.message).not.toContain('sk-secret-value-should-never-leak-12345')
    }

    const controller = new AbortController()
    controller.abort()
    await expect(
      adapter.generate({
        modelId: 'gpt-4o-mini',
        messages: [{ role: 'user', content: 'Cancelled' }],
        boundary: baseBoundary,
        signal: controller.signal,
      })
    ).rejects.toThrow('CANCELLED')
  })

  it('LocalOllamaAdapter implements AiProviderAdapter (checkHealth) on loopback only', async () => {
    const ollama = new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:19999/v1' })
    expect(ollama.mode).toBe('LOCAL_LLM')
    expect(ollama.privacyPolicy.egressAllowed).toBe(false)
    const health = await ollama.checkHealth()
    expect(health.providerId).toBe('local-ollama')
    expect(health.available).toBe(false)
  })

  it('SIWC: completes OAuth 2.0 + PKCE (S256) + OIDC nonce validation, token refresh, /v1/responses, and revocation', async () => {
    const broker = new ModelCredentialBroker()
    let capturedCodeChallenge = ''
    let capturedNonce = ''
    let tokenCallCount = 0

    const mockFetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const s = String(url)
      if (s.includes('.well-known/openid-configuration')) {
        return new Response(
          JSON.stringify({
            authorization_endpoint: 'https://auth.openai.com/api/accounts/authorize',
            token_endpoint: 'https://auth.openai.com/api/accounts/oauth/token',
          }),
          { status: 200 }
        )
      }
      if (s.includes('/api/accounts/oauth/token')) {
        tokenCallCount++
        const params = new URLSearchParams(String(init?.body || ''))
        if (params.get('grant_type') === 'authorization_code') {
          const verifier = params.get('code_verifier') || ''
          const expectedChallenge = createHash('sha256').update(verifier).digest('base64url')
          expect(expectedChallenge).toBe(capturedCodeChallenge)
          expect(params.get('client_id')).toBe('dynamic_agent_client')
          expect(params.get('ext_agent_host_id')).toBeTruthy()
          return new Response(
            JSON.stringify({
              access_token: 'siwc-access-1',
              refresh_token: 'siwc-refresh-1',
              expires_in: 3600,
              id_token: makeFakeJwt({ nonce: capturedNonce, email: 'student@example.edu' }),
            }),
            { status: 200 }
          )
        }
        if (params.get('grant_type') === 'refresh_token') {
          expect(params.get('refresh_token')).toBe('siwc-refresh-1')
          return new Response(
            JSON.stringify({
              access_token: 'siwc-access-2',
              refresh_token: 'siwc-refresh-2',
              expires_in: 3600,
            }),
            { status: 200 }
          )
        }
      }
      if (s === SIWC_RESPONSES_URL) {
        const authHeader = (init?.headers as Record<string, string>)?.['Authorization']
        expect(authHeader).toBe('Bearer siwc-access-2')
        return new Response(
          JSON.stringify({
            output_text: 'Responses API OK',
            usage: { input_tokens: 15, output_tokens: 4 },
          }),
          { status: 200 }
        )
      }
      return new Response('Not found', { status: 404 })
    }) as unknown as typeof fetch

    const authService = new SiwcAuthService({
      broker,
      fetchImpl: mockFetch,
      openExternalUrl: async (rawUrl) => {
        const parsed = new URL(rawUrl)
        capturedCodeChallenge = parsed.searchParams.get('code_challenge') || ''
        capturedNonce = parsed.searchParams.get('nonce') || ''
        const state = parsed.searchParams.get('state') || ''
        const redirectUri = parsed.searchParams.get('redirect_uri') || ''

        // Simulate browser redirect back to loopback callback
        const cbUrl = new URL(redirectUri)
        cbUrl.searchParams.set('code', 'auth_code_123')
        cbUrl.searchParams.set('state', state)
        await new Promise<void>((resolve, reject) => {
          http.get(cbUrl.toString(), (res) => {
            res.resume()
            res.on('end', resolve)
          }).on('error', reject)
        })
      },
    })

    const status = await authService.connectInteractive()
    expect(status.connected).toBe(true)
    expect(status.accountLabel).toBe('student@example.edu')
    expect(status.planPermission).toBe('chatgpt.tokens.use.direct')
    expect(tokenCallCount).toBe(1)

    // Refresh token
    const refreshed = await authService.refreshAccessToken()
    expect(refreshed.accessToken).toBe('siwc-access-2')
    expect(tokenCallCount).toBe(2)

    // Inference via /v1/responses
    const siwcAdapter = new ChatGptSiwcAdapter({
      authService,
      broker,
      isConsentGranted: () => true,
      fetchImpl: mockFetch,
    })
    const res = await siwcAdapter.generate({
      modelId: 'gpt-4o-mini',
      messages: [{ role: 'user', content: 'Hello ChatGPT' }],
      boundary: baseBoundary,
    })
    expect(res.text).toBe('Responses API OK')
    expect(res.providerId).toBe('chatgpt-siwc')

    // Disconnect / revoke
    await authService.disconnect()
    expect(authService.getPublicStatus().connected).toBe(false)
  })

  it('SIWC: rejects mismatched OAuth state and tampered OIDC nonce', async () => {
    const broker = new ModelCredentialBroker()
    const { codeVerifier } = generatePkcePair()

    const badNonceFetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          access_token: 'tok',
          id_token: makeFakeJwt({ nonce: 'wrong-nonce' }),
        }),
        { status: 200 }
      )
    }) as unknown as typeof fetch

    const authForNonce = new SiwcAuthService({ broker, fetchImpl: badNonceFetch })
    await expect(
      authForNonce.exchangeAuthorizationCode({
        code: 'c1',
        redirectUri: 'http://127.0.0.1:1234/auth/callback',
        codeVerifier,
        expectedNonce: 'expected-nonce',
        extAgentHostId: 'host-1',
      })
    ).rejects.toThrow(SiwcAuthError)

    const authForState = new SiwcAuthService({
      broker,
      fetchImpl: badNonceFetch,
      callbackTimeoutMs: 5000,
      openExternalUrl: async (rawUrl) => {
        const parsed = new URL(rawUrl)
        const redirectUri = parsed.searchParams.get('redirect_uri') || ''
        const cbUrl = new URL(redirectUri)
        cbUrl.searchParams.set('code', 'auth_code_123')
        cbUrl.searchParams.set('state', 'tampered_state')
        await new Promise<void>((resolve, reject) => {
          http.get(cbUrl.toString(), (res) => {
            res.resume()
            res.on('end', resolve)
          }).on('error', reject)
        })
      },
    })

    await expect(authForState.connectInteractive()).rejects.toThrow('STATE_MISMATCH')
  })

  it('ModelCredentialBroker stays fail-closed in-memory when persistence.save throws, and LocalOllamaAdapter maps AbortSignal to CANCELLED', async () => {
    const broker = new ModelCredentialBroker({
      loadAll: () => ({}),
      save: () => {
        throw new Error('SAFE_STORAGE_UNAVAILABLE')
      },
      remove: () => {},
    })
    expect(() => broker.registerSecret('openai', 'sk-never-cached')).toThrow(
      'SAFE_STORAGE_UNAVAILABLE'
    )
    expect(broker.getCredentialHandle('openai').isAvailable).toBe(false)

    const ollama = new LocalOllamaAdapter({ baseUrl: 'http://127.0.0.1:19999/v1', timeoutMs: 5000 })
    const controller = new AbortController()
    controller.abort()
    await expect(
      ollama.generate({
        modelId: 'llama3.2',
        messages: [{ role: 'user', content: 'Hi' }],
        boundary: baseBoundary,
        signal: controller.signal,
      })
    ).rejects.toMatchObject({ code: 'CANCELLED' })
  })
})
