/**
 * Portolan — Unified AI Provider Settings Panel (Phase 11B + 11C)
 *
 * Supports:
 * - Mode 0 Deterministic (offline default, zero egress)
 * - Local Ollama (loopback-only)
 * - Official Sign in with ChatGPT ("Continue with ChatGPT", OAuth 2.0 + PKCE + /v1/responses)
 * - Mode 3 BYOK Cloud Providers (OpenAI, Groq, OpenRouter, Gemini, Anthropic)
 * - Persistent per-provider consent, safeStorage credential entry, spending limits,
 *   capability badges, connection testing, and usage/cost summary.
 */

import React, { useCallback, useEffect, useState } from 'react'
import type {
  AiProviderHealth,
  AiProviderId,
  AiProviderProfileSettings,
  AiUsageSummary,
} from '@portolan/domain'
import type { SiwcPublicStatus } from '@gravitas/gateways'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import { getDesktopBridge } from '../../bridge.js'
import { Shield, Key, CheckCircle2, AlertTriangle, RefreshCw, LogOut, Zap } from 'lucide-react'

export interface AiProviderSettingsPanelProps {
  readonly tokens: FolioThemeTokens
  readonly onSettingsUpdated?: () => void
}

const PROVIDER_LABELS: Record<AiProviderId, string> = {
  deterministic: 'Mode 0 — Deterministic Offline',
  'local-ollama': 'Local Ollama (Loopback)',
  'chatgpt-siwc': 'ChatGPT Plan (Continue with ChatGPT)',
  openai: 'OpenAI API (BYOK)',
  groq: 'Groq API (BYOK)',
  openrouter: 'OpenRouter API (BYOK)',
  gemini: 'Google Gemini API (BYOK)',
  anthropic: 'Anthropic Claude API (BYOK)',
}

const BYOK_PROVIDERS: readonly AiProviderId[] = [
  'openai',
  'groq',
  'openrouter',
  'gemini',
  'anthropic',
]

export const AiProviderSettingsPanel: React.FC<AiProviderSettingsPanelProps> = ({
  tokens,
  onSettingsUpdated,
}) => {
  const [settings, setSettings] = useState<AiProviderProfileSettings | null>(null)
  const [providers, setProviders] = useState<readonly AiProviderHealth[]>([])
  const [usageSummary, setUsageSummary] = useState<AiUsageSummary | null>(null)
  const [siwcStatus, setSiwcStatus] = useState<SiwcPublicStatus | null>(null)
  const [safeStorageAvailable, setSafeStorageAvailable] = useState<boolean>(true)
  const [loading, setLoading] = useState(true)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [apiKeyDrafts, setApiKeyDrafts] = useState<Record<string, string>>({})
  const [monthlyLimitInput, setMonthlyLimitInput] = useState('')
  const [sessionLimitInput, setSessionLimitInput] = useState('')
  const [testingProvider, setTestingProvider] = useState<string | null>(null)
  const [siwcBusy, setSiwcBusy] = useState(false)

  const loadState = useCallback(async () => {
    const bridge = getDesktopBridge()
    if (!bridge?.aiGetState) {
      setLoading(false)
      return
    }
    try {
      setLoading(true)
      const state = await bridge.aiGetState()
      setSettings(state.settings)
      setProviders(state.providers)
      setUsageSummary(state.usageSummary)
      setSiwcStatus(state.siwcStatus)
      setSafeStorageAvailable(state.safeStorageAvailable)
      setMonthlyLimitInput(
        state.settings.monthlySpendLimitUsd !== null ? String(state.settings.monthlySpendLimitUsd) : ''
      )
      setSessionLimitInput(
        state.settings.sessionSpendLimitUsd !== null ? String(state.settings.sessionSpendLimitUsd) : ''
      )
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to load AI provider settings.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadState()
  }, [loadState])

  const handleSelectProvider = async (providerId: AiProviderId) => {
    const bridge = getDesktopBridge()
    if (!bridge?.aiUpdateSettings) return
    setErrorMessage(null)
    setStatusMessage(null)
    const health = providers.find((p) => p.providerId === providerId)
    const defaultModel = health?.models[0]?.id ?? (providerId === 'deterministic' ? 'mode-0-deterministic' : 'gpt-4o-mini')
    try {
      await bridge.aiUpdateSettings({
        activeProviderId: providerId,
        activeModelId: defaultModel,
      })
      await loadState()
      onSettingsUpdated?.()
      setStatusMessage(`Active AI provider set to ${PROVIDER_LABELS[providerId]}.`)
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to update active provider.')
    }
  }

  const handleSelectModel = async (modelId: string) => {
    const bridge = getDesktopBridge()
    if (!bridge?.aiUpdateSettings) return
    try {
      await bridge.aiUpdateSettings({ activeModelId: modelId })
      await loadState()
      onSettingsUpdated?.()
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to update model.')
    }
  }

  const handleToggleConsent = async (providerId: AiProviderId, granted: boolean) => {
    const bridge = getDesktopBridge()
    if (!bridge?.aiSetConsent) return
    setErrorMessage(null)
    try {
      await bridge.aiSetConsent(providerId, granted)
      await loadState()
      onSettingsUpdated?.()
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to update consent.')
    }
  }

  const handleSaveByokKey = async (providerId: AiProviderId) => {
    const bridge = getDesktopBridge()
    if (!bridge?.aiConfigureByok) return
    const key = (apiKeyDrafts[providerId] || '').trim()
    if (!key) {
      setErrorMessage('Please enter an API key before saving.')
      return
    }
    setErrorMessage(null)
    setStatusMessage(null)
    try {
      await bridge.aiConfigureByok({
        providerId,
        apiKey: key,
      })
      setApiKeyDrafts((prev) => ({ ...prev, [providerId]: '' }))
      await loadState()
      setStatusMessage(`Encrypted credential saved for ${PROVIDER_LABELS[providerId]}.`)
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to save API key.')
    }
  }

  const handleClearByok = async (providerId: AiProviderId) => {
    const bridge = getDesktopBridge()
    if (!bridge?.aiClearByok) return
    setErrorMessage(null)
    try {
      await bridge.aiClearByok(providerId)
      await loadState()
      setStatusMessage(`Cleared credential and revoked consent for ${PROVIDER_LABELS[providerId]}.`)
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to clear credential.')
    }
  }

  const handleTestConnection = async (providerId: AiProviderId) => {
    const bridge = getDesktopBridge()
    if (!bridge?.aiTestConnection) return
    setTestingProvider(providerId)
    setErrorMessage(null)
    setStatusMessage(null)
    try {
      const res = await bridge.aiTestConnection(providerId)
      if (res.ok) {
        setStatusMessage(res.message)
      } else {
        setErrorMessage(res.message)
      }
      await loadState()
    } catch (err: any) {
      setErrorMessage(err?.message || 'Connection test failed.')
    } finally {
      setTestingProvider(null)
    }
  }

  const handleSaveSpendLimits = async () => {
    const bridge = getDesktopBridge()
    if (!bridge?.aiUpdateSettings) return
    setErrorMessage(null)
    const monthly = monthlyLimitInput.trim() === '' ? null : Number(monthlyLimitInput)
    const session = sessionLimitInput.trim() === '' ? null : Number(sessionLimitInput)
    if ((monthly !== null && (!Number.isFinite(monthly) || monthly < 0)) ||
        (session !== null && (!Number.isFinite(session) || session < 0))) {
      setErrorMessage('Spending limits must be blank or non-negative numbers.')
      return
    }
    try {
      await bridge.aiUpdateSettings({
        monthlySpendLimitUsd: monthly,
        sessionSpendLimitUsd: session,
      })
      await loadState()
      setStatusMessage('Spending limits saved.')
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to save spending limits.')
    }
  }

  const handleSiwcConnect = async () => {
    const bridge = getDesktopBridge()
    if (!bridge?.aiSiwcConnect) return
    setSiwcBusy(true)
    setErrorMessage(null)
    setStatusMessage(null)
    try {
      await bridge.aiSiwcConnect()
      await loadState()
      setStatusMessage('Connected via Sign in with ChatGPT. Grant external egress consent to activate.')
    } catch (err: any) {
      setErrorMessage(err?.message || 'Sign in with ChatGPT failed or was cancelled.')
    } finally {
      setSiwcBusy(false)
    }
  }

  const handleSiwcDisconnect = async () => {
    const bridge = getDesktopBridge()
    if (!bridge?.aiSiwcDisconnect) return
    setSiwcBusy(true)
    setErrorMessage(null)
    try {
      await bridge.aiSiwcDisconnect()
      await loadState()
      onSettingsUpdated?.()
      setStatusMessage('Disconnected ChatGPT account from this profile.')
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to disconnect ChatGPT.')
    } finally {
      setSiwcBusy(false)
    }
  }

  if (loading) {
    return (
      <div style={{ padding: '12px', fontSize: '12px', color: tokens.textMuted }}>
        Loading AI provider configuration...
      </div>
    )
  }

  const activeProviderId = settings?.activeProviderId ?? 'deterministic'
  const activeHealth = providers.find((p) => p.providerId === activeProviderId)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '12px' }}>
      {!safeStorageAvailable && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 10px',
            borderRadius: '6px',
            border: '1px solid #C97A63',
            backgroundColor: 'rgba(201, 122, 99, 0.12)',
            color: tokens.textPrimary,
          }}
        >
          <AlertTriangle size={14} color="#C97A63" />
          <span>
            OS credential encryption (safeStorage) is unavailable. Cloud API keys and tokens cannot be persisted to disk.
          </span>
        </div>
      )}

      {statusMessage && (
        <div
          style={{
            padding: '8px 10px',
            borderRadius: '6px',
            border: '1px solid #5B9A8B',
            backgroundColor: 'rgba(91, 154, 139, 0.12)',
            color: tokens.textPrimary,
          }}
        >
          {statusMessage}
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          style={{
            padding: '8px 10px',
            borderRadius: '6px',
            border: '1px solid #C97A63',
            backgroundColor: 'rgba(201, 122, 99, 0.12)',
            color: tokens.textPrimary,
          }}
        >
          {errorMessage}
        </div>
      )}

      {/* Active Provider & Model Selector */}
      <div
        style={{
          padding: '12px',
          borderRadius: '8px',
          border: `1px solid ${tokens.borderHairline}`,
          backgroundColor: tokens.bgElevated,
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: 700, fontSize: '12px' }}>Active AI Runtime</span>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: tokens.textMuted, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={settings?.allowExplicitFallback === true}
              onChange={async (e) => {
                const bridge = getDesktopBridge()
                if (!bridge?.aiUpdateSettings) return
                try {
                  await bridge.aiUpdateSettings({ allowExplicitFallback: e.target.checked })
                  await loadState()
                } catch (err: any) {
                  setErrorMessage(err?.message || 'Failed to update fallback setting.')
                }
              }}
            />
            <span>Allow fallback to offline Mode 0 (never silently to cloud)</span>
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '11px', color: tokens.textMuted }}>Provider</span>
            <select
              aria-label="Active AI Provider"
              value={activeProviderId}
              onChange={(e) => void handleSelectProvider(e.target.value as AiProviderId)}
              style={{
                padding: '6px 8px',
                borderRadius: '6px',
                border: `1px solid ${tokens.borderMuted}`,
                backgroundColor: tokens.bgSurface,
                color: tokens.textPrimary,
                fontSize: '12px',
              }}
            >
              {(Object.keys(PROVIDER_LABELS) as AiProviderId[]).map((id) => (
                <option key={id} value={id}>
                  {PROVIDER_LABELS[id]}
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '11px', color: tokens.textMuted }}>Model</span>
            <select
              aria-label="Active AI Model"
              value={settings?.activeModelId ?? ''}
              onChange={(e) => void handleSelectModel(e.target.value)}
              style={{
                padding: '6px 8px',
                borderRadius: '6px',
                border: `1px solid ${tokens.borderMuted}`,
                backgroundColor: tokens.bgSurface,
                color: tokens.textPrimary,
                fontSize: '12px',
              }}
            >
              {(activeHealth?.models ?? []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName}
                </option>
              ))}
              {(!activeHealth || activeHealth.models.length === 0) && (
                <option value={settings?.activeModelId || 'mode-0-deterministic'}>
                  {settings?.activeModelId || 'mode-0-deterministic'}
                </option>
              )}
            </select>
          </label>
        </div>

        {/* Capability Badges */}
        {activeHealth && activeHealth.models.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
            {(activeHealth.models.find((m) => m.id === settings?.activeModelId) ?? activeHealth.models[0])?.capabilities.map(
              (cap) => (
                <span
                  key={cap}
                  style={{
                    fontSize: '10px',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    border: `1px solid ${tokens.borderMuted}`,
                    color: tokens.textSecondary,
                  }}
                >
                  {cap}
                </span>
              )
            )}
            <button
              type="button"
              onClick={() => void handleTestConnection(activeProviderId)}
              disabled={testingProvider === activeProviderId}
              style={{
                marginLeft: 'auto',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 10px',
                borderRadius: '6px',
                border: `1px solid ${tokens.borderMuted}`,
                backgroundColor: tokens.bgSurface,
                color: tokens.textPrimary,
                cursor: 'pointer',
                fontSize: '11px',
              }}
            >
              <Zap size={12} />
              {testingProvider === activeProviderId ? 'Testing...' : 'Test Connection'}
            </button>
          </div>
        )}
      </div>

      {/* Phase 11C: Official Sign in with ChatGPT */}
      <div
        style={{
          padding: '12px',
          borderRadius: '8px',
          border: `1px solid ${tokens.borderHairline}`,
          backgroundColor: tokens.bgElevated,
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}>
            <Shield size={14} color="#5B9A8B" />
            <span>Sign in with ChatGPT (Official OAuth + PKCE)</span>
          </div>
          <span
            style={{
              fontSize: '10px',
              padding: '2px 6px',
              borderRadius: '4px',
              backgroundColor: siwcStatus?.connected ? 'rgba(91,154,139,0.18)' : 'rgba(148,163,184,0.15)',
              color: siwcStatus?.connected ? '#5B9A8B' : tokens.textMuted,
            }}
          >
            {siwcStatus?.connected ? 'Connected' : 'Not Connected'}
          </span>
        </div>

        <p style={{ margin: 0, fontSize: '11px', color: tokens.textMuted, lineHeight: 1.4 }}>
          Use your existing ChatGPT plan via official OpenAI OAuth (`chatgpt.tokens.use.direct`).
          Portolan only sends prompts you explicitly trigger and does not access your ChatGPT conversation history.
        </p>

        {siwcStatus?.connected ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ fontSize: '11px', color: tokens.textSecondary }}>
              Account: <strong>{siwcStatus.accountLabel || 'ChatGPT Plan Connected'}</strong> · Scope:{' '}
              <code>{siwcStatus.planPermission}</code>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={settings?.consentByProvider?.['chatgpt-siwc'] === true}
                  onChange={(e) => void handleToggleConsent('chatgpt-siwc', e.target.checked)}
                />
                <span>Allow external data egress to ChatGPT Responses API</span>
              </label>
              <button
                type="button"
                onClick={() => void handleSiwcDisconnect()}
                disabled={siwcBusy}
                style={{
                  marginLeft: 'auto',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 10px',
                  borderRadius: '6px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: 'transparent',
                  color: tokens.textPrimary,
                  cursor: 'pointer',
                  fontSize: '11px',
                }}
              >
                <LogOut size={12} /> Disconnect
              </button>
            </div>
          </div>
        ) : (
          <div>
            <button
              type="button"
              onClick={() => void handleSiwcConnect()}
              disabled={siwcBusy}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                border: '1px solid #5B9A8B',
                backgroundColor: 'rgba(91, 154, 139, 0.16)',
                color: tokens.textPrimary,
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: '12px',
              }}
            >
              {siwcBusy ? 'Waiting for browser sign-in...' : 'Continue with ChatGPT'}
            </button>
          </div>
        )}
      </div>

      {/* Mode 3 BYOK Credentials & Consent */}
      <div
        style={{
          padding: '12px',
          borderRadius: '8px',
          border: `1px solid ${tokens.borderHairline}`,
          backgroundColor: tokens.bgElevated,
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}>
          <Key size={14} color="#D4A373" />
          <span>BYOK Cloud API Keys (safeStorage Encrypted)</span>
        </div>

        {BYOK_PROVIDERS.map((pid) => {
          const health = providers.find((p) => p.providerId === pid)
          const consentGranted = settings?.consentByProvider?.[pid] === true
          return (
            <div
              key={pid}
              style={{
                padding: '8px',
                borderRadius: '6px',
                border: `1px solid ${tokens.borderHairline}`,
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 600 }}>{PROVIDER_LABELS[pid]}</span>
                <span style={{ fontSize: '11px', color: health?.available ? '#5B9A8B' : tokens.textMuted }}>
                  {health?.available ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <CheckCircle2 size={12} /> Ready
                    </span>
                  ) : (
                    health?.reason || 'Not configured'
                  )}
                </span>
              </div>

              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  type="password"
                  placeholder="Enter API key (never stored in plaintext)"
                  aria-label={`${PROVIDER_LABELS[pid]} API Key`}
                  value={apiKeyDrafts[pid] || ''}
                  onChange={(e) =>
                    setApiKeyDrafts((prev) => ({ ...prev, [pid]: e.target.value }))
                  }
                  style={{
                    flex: 1,
                    padding: '5px 8px',
                    borderRadius: '5px',
                    border: `1px solid ${tokens.borderMuted}`,
                    backgroundColor: tokens.bgSurface,
                    color: tokens.textPrimary,
                    fontSize: '11px',
                  }}
                />
                <button
                  type="button"
                  onClick={() => void handleSaveByokKey(pid)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '5px',
                    border: `1px solid ${tokens.borderMuted}`,
                    backgroundColor: tokens.bgSurface,
                    color: tokens.textPrimary,
                    cursor: 'pointer',
                    fontSize: '11px',
                  }}
                >
                  Save Key
                </button>
                <button
                  type="button"
                  onClick={() => void handleClearByok(pid)}
                  style={{
                    padding: '5px 8px',
                    borderRadius: '5px',
                    border: `1px solid ${tokens.borderMuted}`,
                    backgroundColor: 'transparent',
                    color: tokens.textMuted,
                    cursor: 'pointer',
                    fontSize: '11px',
                  }}
                >
                  Revoke
                </button>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '11px' }}>
                  <input
                    type="checkbox"
                    checked={consentGranted}
                    onChange={(e) => void handleToggleConsent(pid, e.target.checked)}
                  />
                  <span>Grant explicit external egress consent</span>
                </label>
                <button
                  type="button"
                  onClick={() => void handleTestConnection(pid)}
                  disabled={testingProvider === pid}
                  style={{
                    padding: '3px 8px',
                    borderRadius: '5px',
                    border: `1px solid ${tokens.borderMuted}`,
                    backgroundColor: 'transparent',
                    color: tokens.textSecondary,
                    cursor: 'pointer',
                    fontSize: '10px',
                  }}
                >
                  {testingProvider === pid ? 'Testing...' : 'Test'}
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {/* Spending Limits & Usage Telemetry */}
      <div
        style={{
          padding: '12px',
          borderRadius: '8px',
          border: `1px solid ${tokens.borderHairline}`,
          backgroundColor: tokens.bgElevated,
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: 700 }}>Spending Caps & Usage Summary</span>
          <button
            type="button"
            onClick={() => void loadState()}
            aria-label="Refresh AI usage"
            style={{
              background: 'none',
              border: 'none',
              color: tokens.textMuted,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
            }}
          >
            <RefreshCw size={12} /> Refresh
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '8px', alignItems: 'end' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '11px', color: tokens.textMuted }}>Monthly Limit (USD)</span>
            <input
              type="number"
              min="0"
              step="0.5"
              placeholder="Unlimited"
              value={monthlyLimitInput}
              onChange={(e) => setMonthlyLimitInput(e.target.value)}
              style={{
                padding: '5px 8px',
                borderRadius: '5px',
                border: `1px solid ${tokens.borderMuted}`,
                backgroundColor: tokens.bgSurface,
                color: tokens.textPrimary,
                fontSize: '11px',
              }}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '11px', color: tokens.textMuted }}>Session Limit (USD)</span>
            <input
              type="number"
              min="0"
              step="0.1"
              placeholder="Unlimited"
              value={sessionLimitInput}
              onChange={(e) => setSessionLimitInput(e.target.value)}
              style={{
                padding: '5px 8px',
                borderRadius: '5px',
                border: `1px solid ${tokens.borderMuted}`,
                backgroundColor: tokens.bgSurface,
                color: tokens.textPrimary,
                fontSize: '11px',
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => void handleSaveSpendLimits()}
            style={{
              padding: '6px 10px',
              borderRadius: '5px',
              border: `1px solid ${tokens.borderMuted}`,
              backgroundColor: tokens.bgSurface,
              color: tokens.textPrimary,
              cursor: 'pointer',
              fontSize: '11px',
            }}
          >
            Save Caps
          </button>
        </div>

        {usageSummary && (
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '11px', color: tokens.textSecondary }}>
            <span>Requests: <strong>{usageSummary.requestCount}</strong></span>
            <span>Prompt tokens: <strong>{usageSummary.totalPromptTokens.toLocaleString()}</strong></span>
            <span>Completion tokens: <strong>{usageSummary.totalCompletionTokens.toLocaleString()}</strong></span>
            <span>Session est.: <strong>${usageSummary.sessionEstimatedCostUsd.toFixed(4)}</strong></span>
            <span>Monthly est.: <strong>${usageSummary.monthlyEstimatedCostUsd.toFixed(4)}</strong></span>
          </div>
        )}
      </div>
    </div>
  )
}
