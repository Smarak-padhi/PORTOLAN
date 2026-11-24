import React, { useState, useEffect, useRef } from 'react'
import type { OllamaStreamEvent } from '../../../types.js'
import { getDesktopBridge } from '../../bridge.js'

export interface ChatMessage {
  readonly id: string
  readonly role: 'user' | 'assistant' | 'system'
  readonly content: string
}

export interface OllamaStreamChatProps {
  readonly defaultModel?: string
  readonly onLinkClick?: (url: string) => void
}

export function sanitizeUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href
    }
    return null
  } catch {
    return null
  }
}

/**
 * SafeTextContent renders model output strictly as plain text nodes.
 * It never evaluates HTML or executes scripts (dangerouslySetInnerHTML is prohibited).
 * Unsafe URL schemes (javascript:, file:, data:) are neutralized.
 */
export const SafeTextContent: React.FC<{
  readonly content: string
  readonly onLinkClick?: ((url: string) => void) | undefined
}> = ({ content, onLinkClick }) => {
  const urlRegex = /(https?:\/\/[^\s]+)/g
  const parts = content.split(urlRegex)

  return (
    <span className="safe-text-node">
      {parts.map((part, index) => {
        if (/^https?:\/\//i.test(part)) {
          const safeHref = sanitizeUrl(part)
          if (safeHref) {
            return (
              <a
                key={index}
                href={safeHref}
                onClick={(e) => {
                  e.preventDefault()
                  if (onLinkClick) {
                    onLinkClick(safeHref)
                  }
                }}
                rel="noopener noreferrer"
                style={{ color: '#4A89C8', textDecoration: 'underline', cursor: 'pointer' }}
              >
                {part}
              </a>
            )
          }
        }
        return <React.Fragment key={index}>{part}</React.Fragment>
      })}
    </span>
  )
}

export const OllamaStreamChat: React.FC<OllamaStreamChatProps> = ({
  defaultModel = 'llama3.2',
  onLinkClick,
}) => {
  const [messages, setMessages] = useState<readonly ChatMessage[]>([])
  const [inputText, setInputText] = useState('')
  const [status, setStatus] = useState<
    'IDLE' | 'ACCEPTED' | 'STREAMING' | 'COMPLETED' | 'CANCELLED' | 'FAILED'
  >('IDLE')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const activeRequestIdRef = useRef<string | null>(null)

  useEffect(() => {
    const api = window.electronAPI?.ollama || getDesktopBridge()?.ollama
    if (!api) return

    const unsubscribe = api.onStreamEvent((event: OllamaStreamEvent) => {
      if (event.requestId !== activeRequestIdRef.current) {
        return
      }

      if (event.type === 'delta') {
        setStatus('STREAMING')
        setMessages((prev) => {
          const lastMsg = prev[prev.length - 1]
          if (lastMsg && lastMsg.role === 'assistant') {
            return [
              ...prev.slice(0, -1),
              { ...lastMsg, content: lastMsg.content + event.delta },
            ]
          } else {
            return [
              ...prev,
              { id: `asst-${Date.now()}`, role: 'assistant', content: event.delta },
            ]
          }
        })
      } else if (event.type === 'complete') {
        setStatus('COMPLETED')
        activeRequestIdRef.current = null
      } else if (event.type === 'error') {
        if (event.errorCode === 'CANCELLED') {
          setStatus('CANCELLED')
        } else {
          setStatus('FAILED')
          setErrorMessage(`Stream error: ${event.errorCode}`)
        }
        activeRequestIdRef.current = null
      }
    })

    return () => {
      unsubscribe()
    }
  }, [])

  const handleSend = async () => {
    const trimmed = inputText.trim()
    if (!trimmed || status === 'STREAMING' || status === 'ACCEPTED') {
      return
    }

    const api = window.electronAPI?.ollama || getDesktopBridge()?.ollama
    if (!api) {
      setErrorMessage('Ollama streaming bridge is not available')
      return
    }

    const userMsg: ChatMessage = { id: `user-${Date.now()}`, role: 'user', content: trimmed }
    const updatedMessages = [...messages, userMsg]
    setMessages(updatedMessages)
    setInputText('')
    setErrorMessage(null)

    const requestId = crypto.randomUUID()
    activeRequestIdRef.current = requestId
    setStatus('ACCEPTED')

    try {
      await api.startStream({
        requestId,
        messages: updatedMessages.map((m) => ({ role: m.role, content: m.content })),
        model: defaultModel,
      })
    } catch (err: any) {
      setStatus('FAILED')
      setErrorMessage(err?.message || 'Failed to start stream')
      activeRequestIdRef.current = null
    }
  }

  const handleCancel = async () => {
    const reqId = activeRequestIdRef.current
    if (!reqId) return

    const api = window.electronAPI?.ollama || getDesktopBridge()?.ollama
    if (!api) return

    try {
      await api.cancelStream({ requestId: reqId })
      setStatus('CANCELLED')
      activeRequestIdRef.current = null
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to cancel stream')
    }
  }

  return (
    <div
      className="ollama-stream-chat"
      style={{ display: 'flex', flexDirection: 'column', height: '100%' }}
    >
      <div
        className="stream-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          padding: '8px 12px',
          borderBottom: '1px solid #2E3339',
        }}
      >
        <span style={{ fontWeight: 600, fontSize: '13px' }}>Local Ollama ({defaultModel})</span>
        <span
          className={`stream-status status-${status.toLowerCase()}`}
          style={{
            fontSize: '11px',
            padding: '2px 6px',
            borderRadius: '4px',
            backgroundColor:
              status === 'STREAMING'
                ? '#4A89C8'
                : status === 'FAILED'
                ? '#C96B61'
                : '#262B31',
          }}
        >
          {status}
        </span>
      </div>

      <div
        className="stream-messages"
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`chat-bubble role-${msg.role}`}
            style={{
              alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
              backgroundColor: msg.role === 'user' ? '#1D548F' : '#1C2025',
              padding: '8px 12px',
              borderRadius: '8px',
              maxWidth: '85%',
              wordBreak: 'break-word',
            }}
          >
            <SafeTextContent content={msg.content} onLinkClick={onLinkClick} />
          </div>
        ))}
        {errorMessage && (
          <div
            className="stream-error-banner"
            style={{ color: '#C96B61', fontSize: '12px', padding: '6px 8px' }}
          >
            {errorMessage}
          </div>
        )}
      </div>

      <div
        className="stream-controls"
        style={{
          padding: '8px 12px',
          borderTop: '1px solid #2E3339',
          display: 'flex',
          gap: '8px',
        }}
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          placeholder="Ask local model..."
          disabled={status === 'STREAMING' || status === 'ACCEPTED'}
          style={{
            flex: 1,
            padding: '6px 10px',
            backgroundColor: '#1C2025',
            border: '1px solid #2E3339',
            borderRadius: '4px',
            color: '#F0EEE8',
          }}
        />
        {status === 'STREAMING' || status === 'ACCEPTED' ? (
          <button
            onClick={handleCancel}
            style={{
              padding: '6px 12px',
              backgroundColor: '#C96B61',
              border: 'none',
              borderRadius: '4px',
              color: '#fff',
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
        ) : (
          <button
            onClick={handleSend}
            style={{
              padding: '6px 12px',
              backgroundColor: '#4A89C8',
              border: 'none',
              borderRadius: '4px',
              color: '#fff',
              cursor: 'pointer',
            }}
          >
            Send
          </button>
        )}
      </div>
    </div>
  )
}
