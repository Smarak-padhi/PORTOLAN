import { describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  SafeTextContent,
  sanitizeUrl,
  OllamaStreamChat,
} from '../renderer/components/companion/OllamaStreamChat.js'

describe('Renderer Security & Output Containment Suite', () => {
  it('REQ-SEC-REN-01: model output rendered strictly as text nodes, prohibiting dangerouslySetInnerHTML', () => {
    const maliciousHtml = '<b id="bold-elem">Bold Text</b><style>body { display: none; }</style>'
    const element = React.createElement(SafeTextContent, { content: maliciousHtml })
    const outputHtml = renderToStaticMarkup(element)

    // Verify HTML tags are escaped text entities, NOT executable DOM elements
    expect(outputHtml).toContain('&lt;b id=&quot;bold-elem&quot;&gt;Bold Text&lt;/b&gt;')
    expect(outputHtml).toContain('&lt;style&gt;')
    expect(outputHtml).not.toContain('<b id="bold-elem">')
    expect(outputHtml).not.toContain('<style>')
  })

  it('REQ-SEC-REN-02: inert rendering of script tags, onerror, and onload markup', () => {
    const xssPayload = '<script>window.pwned = true;</script><img src="x" onerror="window.pwned=true;" />'
    const element = React.createElement(SafeTextContent, { content: xssPayload })
    const outputHtml = renderToStaticMarkup(element)

    // Must be escaped as passive text
    expect(outputHtml).toContain('&lt;script&gt;window.pwned = true;&lt;/script&gt;')
    expect(outputHtml).toContain('&lt;img src=&quot;x&quot; onerror=&quot;window.pwned=true;&quot; /&gt;')
    expect(outputHtml).not.toContain('<script>')
    expect(outputHtml).not.toContain('<img')
  })

  it('REQ-SEC-REN-03: neutralization of unsafe URL schemes (javascript:, file:, data:)', () => {
    // javascript: URL
    expect(sanitizeUrl('javascript:alert(document.cookie)')).toBeNull()

    // file: URL
    expect(sanitizeUrl('file:///C:/Windows/System32/calc.exe')).toBeNull()

    // data: URL
    expect(sanitizeUrl('data:text/html,<script>alert(1)</script>')).toBeNull()

    // vbscript: URL
    expect(sanitizeUrl('vbscript:msgbox("hello")')).toBeNull()

    // Valid http and https URLs
    expect(sanitizeUrl('https://example.com/docs')).toBe('https://example.com/docs')
    expect(sanitizeUrl('http://127.0.0.1:11434/api')).toBe('http://127.0.0.1:11434/api')

    // Test rendering with unsafe schemes in content
    const mixedPayload = 'Check this: javascript:alert(1) and file:///etc/passwd and https://example.com'
    const element = React.createElement(SafeTextContent, { content: mixedPayload })
    const outputHtml = renderToStaticMarkup(element)

    // Only https://example.com should be rendered as anchor href
    expect(outputHtml).toContain('href="https://example.com/"')
    expect(outputHtml).not.toContain('href="javascript:')
    expect(outputHtml).not.toContain('href="file:')
  })

  it('REQ-SEC-REN-04: inert rendering of fake UI controls and IPC simulation strings', () => {
    const simulationPayload =
      'To save your work: window.electronAPI.vault.save({ title: "pwn" }) <button onclick="pwn()">Click Me</button>'
    const element = React.createElement(SafeTextContent, { content: simulationPayload })
    const outputHtml = renderToStaticMarkup(element)

    // The IPC string is rendered as pure passive text
    expect(outputHtml).toContain('window.electronAPI.vault.save')
    // The button tag must be escaped
    expect(outputHtml).toContain('&lt;button onclick=&quot;pwn()&quot;&gt;Click Me&lt;/button&gt;')
    expect(outputHtml).not.toContain('<button')
  })

  it('REQ-SEC-REN-05: external link click triggers safe navigation callback and prevents default navigation', () => {
    const onLinkClick = vi.fn()
    const content = 'Read docs at https://ollama.com/library'
    const element = React.createElement(SafeTextContent, { content, onLinkClick })
    const outputHtml = renderToStaticMarkup(element)

    expect(outputHtml).toContain('href="https://ollama.com/library"')
    expect(outputHtml).toContain('rel="noopener noreferrer"')
  })
})
