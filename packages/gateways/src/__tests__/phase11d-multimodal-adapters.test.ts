import { describe, expect, it } from 'vitest'
import type { AiRequest } from '@portolan/domain'
import {
  AnthropicByokAdapter,
  ChatGptSiwcAdapter,
  GeminiByokAdapter,
  LocalOllamaAdapter,
  ModelCredentialBroker,
  OpenAiCompatibleByokAdapter,
  SiwcAuthService,
  isOllamaVisionModel,
} from '@gravitas/gateways'

const BASE_BOUNDARY = {
  maxContextTokens: 8192,
  maxOutputTokens: 512,
  allowPrivateDocuments: true,
  requireSourceCitations: true,
}

const IMAGE_REQUEST: AiRequest = {
  modelId: 'test-vision-model',
  boundary: BASE_BOUNDARY,
  messages: [
    { role: 'system', content: 'You are a vision assistant.' },
    {
      role: 'user',
      content: 'Analyze diagram from C:\\Users\\alice\\notes.png',
      parts: [
        { type: 'text', text: 'Analyze diagram from C:\\Users\\alice\\notes.png' },
        {
          type: 'image_base64',
          mimeType: 'image/png',
          dataBase64: 'iVBORw0KGgoAAAANSUhEUg==',
          label: 'diagram.png',
        },
      ],
    },
  ],
}

describe('Phase 11D: Multimodal Provider Payload Formatting', () => {
  it('formats image_url for OpenAI-compatible BYOK and redacts PII in text parts', async () => {
    const broker = new ModelCredentialBroker()
    broker.registerSecret('openai', 'sk-openai-test-1234567890123456')
    let capturedBody: any = null

    const adapter = new OpenAiCompatibleByokAdapter({
      providerId: 'openai',
      broker,
      isConsentGranted: () => true,
      fetchImpl: async (_url, init) => {
        capturedBody = JSON.parse(String(init?.body))
        return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      },
    })

    await adapter.generate(IMAGE_REQUEST)
    const userMsg = capturedBody.messages.find((m: any) => m.role === 'user')
    expect(Array.isArray(userMsg.content)).toBe(true)
    expect(userMsg.content[0].text).toContain('[USER_HOME]')
    expect(userMsg.content[0].text).not.toContain('alice')
    expect(userMsg.content[1]).toEqual({
      type: 'image_url',
      image_url: { url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==' },
    })
  })

  it('formats inlineData for Gemini BYOK', async () => {
    const broker = new ModelCredentialBroker()
    broker.registerSecret('gemini', 'AIzaSyTest1234567890123456789012')
    let capturedBody: any = null

    const adapter = new GeminiByokAdapter({
      broker,
      isConsentGranted: () => true,
      fetchImpl: async (_url, init) => {
        capturedBody = JSON.parse(String(init?.body))
        return new Response(
          JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      },
    })

    await adapter.generate(IMAGE_REQUEST)
    expect(capturedBody.contents[0].parts[1]).toEqual({
      inlineData: {
        mimeType: 'image/png',
        data: 'iVBORw0KGgoAAAANSUhEUg==',
      },
    })
  })

  it('formats base64 image source blocks for Anthropic BYOK', async () => {
    const broker = new ModelCredentialBroker()
    broker.registerSecret('anthropic', 'sk-ant-test-123456789012345678')
    let capturedBody: any = null

    const adapter = new AnthropicByokAdapter({
      broker,
      isConsentGranted: () => true,
      fetchImpl: async (_url, init) => {
        capturedBody = JSON.parse(String(init?.body))
        return new Response(JSON.stringify({ content: [{ text: 'ok' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      },
    })

    await adapter.generate(IMAGE_REQUEST)
    expect(capturedBody.messages[0].content[1]).toEqual({
      type: 'image',
      source: {
        type: 'base64',
        media_type: 'image/png',
        data: 'iVBORw0KGgoAAAANSUhEUg==',
      },
    })
  })

  it('formats input_image for ChatGPT SIWC /v1/responses', async () => {
    const broker = new ModelCredentialBroker()
    const authService = new SiwcAuthService({ broker })
    broker.registerSecret('chatgpt-siwc:session', JSON.stringify({
      clientId: 'dynamic_agent_client',
      extAgentHostId: 'host-1',
      accessToken: 'eyJ.test.token',
      expiresAtMs: Date.now() + 3600_000,
      scope: 'openid',
      connectedAt: new Date().toISOString(),
    }))

    let capturedBody: any = null
    const adapter = new ChatGptSiwcAdapter({
      authService,
      broker,
      isConsentGranted: () => true,
      fetchImpl: async (_url, init) => {
        capturedBody = JSON.parse(String(init?.body))
        return new Response(JSON.stringify({ output_text: 'ok' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      },
    })

    await adapter.generate(IMAGE_REQUEST)
    expect(capturedBody.input[0].content).toEqual([
      { type: 'input_text', text: 'Analyze diagram from [USER_HOME]\\notes.png' },
      { type: 'input_image', image_url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==' },
    ])
  })

  it('detects vision-capable Ollama models and attaches images array on local requests', async () => {
    expect(isOllamaVisionModel('llava:7b')).toBe(true)
    expect(isOllamaVisionModel('qwen2.5vl:7b')).toBe(true)
    expect(isOllamaVisionModel('llama3.2')).toBe(false)

    const originalFetch = globalThis.fetch
    let capturedBody: any = null
    globalThis.fetch = (async (_url: any, init: any) => {
      capturedBody = JSON.parse(String(init?.body))
      return new Response(
        JSON.stringify({ choices: [{ message: { content: 'ollama vision ok' } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }) as typeof fetch

    try {
      const ollama = new LocalOllamaAdapter({ defaultModel: 'llava:7b' })
      const res = await ollama.generate(IMAGE_REQUEST)
      expect(res.text).toBe('ollama vision ok')
      expect(capturedBody.messages[1].images).toEqual(['iVBORw0KGgoAAAANSUhEUg=='])
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})
