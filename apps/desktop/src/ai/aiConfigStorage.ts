/**
 * Profile-Scoped AI Provider Settings, Persistent Consent & Usage/Cost Ledger (SQLite)
 *
 * Replaces the legacy in-memory `byokConsentByProvider` Map so consent,
 * active provider/model selection, spending caps, and usage telemetry
 * survive restarts and stay isolated per local profile.
 */

import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type {
  AiProviderId,
  AiProviderProfileSettings,
  AiUsageRecord,
  AiUsageSummary,
} from '@portolan/domain'

const AI_CONFIG_DDL = `
CREATE TABLE IF NOT EXISTS ai_provider_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  active_provider_id TEXT NOT NULL DEFAULT 'deterministic',
  active_model_id TEXT NOT NULL DEFAULT 'mode-0-deterministic',
  consent_by_provider_json TEXT NOT NULL DEFAULT '{}',
  multimodal_consent INTEGER NOT NULL DEFAULT 0,
  monthly_spend_limit_usd REAL,
  session_spend_limit_usd REAL,
  allow_explicit_fallback INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_usage_ledger (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  model_id TEXT NOT NULL,
  caller TEXT NOT NULL,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  estimated_cost_usd REAL NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_created_at ON ai_usage_ledger(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_provider ON ai_usage_ledger(provider_id);
`

export const VALID_AI_PROVIDER_IDS: readonly AiProviderId[] = [
  'deterministic',
  'local-ollama',
  'chatgpt-siwc',
  'openai',
  'groq',
  'openrouter',
  'gemini',
  'anthropic',
]

export class AiConfigStorage {
  private readonly db: DatabaseSync
  private readonly sessionStartIso: string

  public constructor(db: DatabaseSync, sessionStartIso = new Date().toISOString()) {
    this.db = db
    this.sessionStartIso = sessionStartIso
    this.db.exec(AI_CONFIG_DDL)
    try {
      const cols = this.db.prepare(`PRAGMA table_info(ai_provider_settings)`).all() as Array<{ name?: string }>
      if (!cols.some((c) => c.name === 'multimodal_consent')) {
        this.db.exec(`ALTER TABLE ai_provider_settings ADD COLUMN multimodal_consent INTEGER NOT NULL DEFAULT 0`)
      }
    } catch {}
  }

  public getSettings(): AiProviderProfileSettings {
    const row = this.db
      .prepare(`SELECT * FROM ai_provider_settings WHERE id = 1`)
      .get() as Record<string, unknown> | undefined

    if (!row) {
      return {
        activeProviderId: 'deterministic',
        activeModelId: 'mode-0-deterministic',
        consentByProvider: {},
        multimodalConsent: false,
        monthlySpendLimitUsd: null,
        sessionSpendLimitUsd: null,
        allowExplicitFallback: false,
        updatedAt: new Date().toISOString(),
      }
    }

    let consentByProvider: Partial<Record<AiProviderId, boolean>> = {}
    try {
      const parsed = JSON.parse(String(row.consent_by_provider_json || '{}'))
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        consentByProvider = parsed as Partial<Record<AiProviderId, boolean>>
      }
    } catch {}

    const rawProvider = String(row.active_provider_id || 'deterministic')
    const activeProviderId = VALID_AI_PROVIDER_IDS.includes(rawProvider as AiProviderId)
      ? (rawProvider as AiProviderId)
      : 'deterministic'

    return {
      activeProviderId,
      activeModelId: String(row.active_model_id || 'mode-0-deterministic'),
      consentByProvider,
      multimodalConsent: Boolean(row.multimodal_consent),
      monthlySpendLimitUsd:
        typeof row.monthly_spend_limit_usd === 'number' ? row.monthly_spend_limit_usd : null,
      sessionSpendLimitUsd:
        typeof row.session_spend_limit_usd === 'number' ? row.session_spend_limit_usd : null,
      allowExplicitFallback: Boolean(row.allow_explicit_fallback),
      updatedAt: String(row.updated_at || new Date().toISOString()),
    }
  }

  public saveSettings(patch: {
    readonly activeProviderId?: AiProviderId
    readonly activeModelId?: string
    readonly consentByProvider?: Readonly<Partial<Record<AiProviderId, boolean>>>
    readonly multimodalConsent?: boolean
    readonly monthlySpendLimitUsd?: number | null
    readonly sessionSpendLimitUsd?: number | null
    readonly allowExplicitFallback?: boolean
  }): AiProviderProfileSettings {
    const current = this.getSettings()
    const next: AiProviderProfileSettings = {
      activeProviderId: patch.activeProviderId ?? current.activeProviderId,
      activeModelId: patch.activeModelId ?? current.activeModelId,
      consentByProvider: patch.consentByProvider
        ? { ...current.consentByProvider, ...patch.consentByProvider }
        : current.consentByProvider,
      multimodalConsent:
        patch.multimodalConsent !== undefined
          ? patch.multimodalConsent
          : Boolean(current.multimodalConsent),
      monthlySpendLimitUsd:
        patch.monthlySpendLimitUsd !== undefined
          ? patch.monthlySpendLimitUsd
          : current.monthlySpendLimitUsd,
      sessionSpendLimitUsd:
        patch.sessionSpendLimitUsd !== undefined
          ? patch.sessionSpendLimitUsd
          : current.sessionSpendLimitUsd,
      allowExplicitFallback:
        patch.allowExplicitFallback !== undefined
          ? patch.allowExplicitFallback
          : current.allowExplicitFallback,
      updatedAt: new Date().toISOString(),
    }

    this.db
      .prepare(
        `INSERT INTO ai_provider_settings (
          id, active_provider_id, active_model_id, consent_by_provider_json, multimodal_consent,
          monthly_spend_limit_usd, session_spend_limit_usd, allow_explicit_fallback, updated_at
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          active_provider_id = excluded.active_provider_id,
          active_model_id = excluded.active_model_id,
          consent_by_provider_json = excluded.consent_by_provider_json,
          multimodal_consent = excluded.multimodal_consent,
          monthly_spend_limit_usd = excluded.monthly_spend_limit_usd,
          session_spend_limit_usd = excluded.session_spend_limit_usd,
          allow_explicit_fallback = excluded.allow_explicit_fallback,
          updated_at = excluded.updated_at`
      )
      .run(
        next.activeProviderId,
        next.activeModelId,
        JSON.stringify(next.consentByProvider),
        next.multimodalConsent ? 1 : 0,
        next.monthlySpendLimitUsd,
        next.sessionSpendLimitUsd,
        next.allowExplicitFallback ? 1 : 0,
        next.updatedAt
      )

    return next
  }

  public isMultimodalConsentGranted(): boolean {
    return Boolean(this.getSettings().multimodalConsent)
  }

  public setMultimodalConsent(granted: boolean): AiProviderProfileSettings {
    return this.saveSettings({ multimodalConsent: granted })
  }

  public isConsentGranted(providerId: AiProviderId): boolean {
    if (providerId === 'deterministic' || providerId === 'local-ollama') {
      return true
    }
    const settings = this.getSettings()
    return settings.consentByProvider[providerId] === true
  }

  public setProviderConsent(providerId: AiProviderId, granted: boolean): AiProviderProfileSettings {
    return this.saveSettings({
      consentByProvider: {
        [providerId]: granted,
      },
    })
  }

  public recordUsage(input: Omit<AiUsageRecord, 'id' | 'createdAt'>): AiUsageRecord {
    const record: AiUsageRecord = {
      id: `aiu_${randomUUID().replace(/-/g, '').slice(0, 12)}`,
      providerId: input.providerId,
      modelId: input.modelId,
      caller: input.caller,
      promptTokens: Math.max(0, Math.round(input.promptTokens)),
      completionTokens: Math.max(0, Math.round(input.completionTokens)),
      estimatedCostUsd: Math.max(0, Number(input.estimatedCostUsd)),
      latencyMs: Math.max(0, Math.round(input.latencyMs)),
      createdAt: new Date().toISOString(),
    }

    this.db
      .prepare(
        `INSERT INTO ai_usage_ledger (
          id, provider_id, model_id, caller, prompt_tokens, completion_tokens,
          estimated_cost_usd, latency_ms, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        record.id,
        record.providerId,
        record.modelId,
        record.caller,
        record.promptTokens,
        record.completionTokens,
        record.estimatedCostUsd,
        record.latencyMs,
        record.createdAt
      )

    return record
  }

  public getCurrentMonthSpendUsd(now = new Date()): number {
    const monthPrefix = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-`
    const row = this.db
      .prepare(
        `SELECT COALESCE(SUM(estimated_cost_usd), 0) AS total
         FROM ai_usage_ledger
         WHERE created_at >= ?`
      )
      .get(`${monthPrefix}01T00:00:00.000Z`) as { total?: number } | undefined
    return Number(row?.total ?? 0)
  }

  public getSessionSpendUsd(): number {
    const row = this.db
      .prepare(
        `SELECT COALESCE(SUM(estimated_cost_usd), 0) AS total
         FROM ai_usage_ledger
         WHERE created_at >= ?`
      )
      .get(this.sessionStartIso) as { total?: number } | undefined
    return Number(row?.total ?? 0)
  }

  public getUsageSummary(now = new Date()): AiUsageSummary {
    const totals = this.db
      .prepare(
        `SELECT
          COUNT(*) AS request_count,
          COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens,
          COALESCE(SUM(completion_tokens), 0) AS completion_tokens,
          COALESCE(SUM(estimated_cost_usd), 0) AS estimated_cost_usd
         FROM ai_usage_ledger`
      )
      .get() as Record<string, unknown> | undefined

    const rows = this.db
      .prepare(
        `SELECT
          provider_id,
          COUNT(*) AS request_count,
          COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens,
          COALESCE(SUM(completion_tokens), 0) AS completion_tokens,
          COALESCE(SUM(estimated_cost_usd), 0) AS estimated_cost_usd
         FROM ai_usage_ledger
         GROUP BY provider_id`
      )
      .all() as Array<Record<string, unknown>>

    const byProvider: Record<
      string,
      {
        requestCount: number
        promptTokens: number
        completionTokens: number
        estimatedCostUsd: number
      }
    > = {}

    for (const r of rows) {
      byProvider[String(r.provider_id)] = {
        requestCount: Number(r.request_count ?? 0),
        promptTokens: Number(r.prompt_tokens ?? 0),
        completionTokens: Number(r.completion_tokens ?? 0),
        estimatedCostUsd: Number(r.estimated_cost_usd ?? 0),
      }
    }

    return {
      totalPromptTokens: Number(totals?.prompt_tokens ?? 0),
      totalCompletionTokens: Number(totals?.completion_tokens ?? 0),
      totalEstimatedCostUsd: Number(totals?.estimated_cost_usd ?? 0),
      monthlyEstimatedCostUsd: this.getCurrentMonthSpendUsd(now),
      sessionEstimatedCostUsd: this.getSessionSpendUsd(),
      requestCount: Number(totals?.request_count ?? 0),
      byProvider,
    }
  }

  public listRecentUsage(limit = 25): AiUsageRecord[] {
    const rows = this.db
      .prepare(`SELECT * FROM ai_usage_ledger ORDER BY created_at DESC LIMIT ?`)
      .all(Math.max(1, Math.min(limit, 200))) as Array<Record<string, unknown>>

    return rows.map((r) => ({
      id: String(r.id),
      providerId: String(r.provider_id) as AiProviderId,
      modelId: String(r.model_id),
      caller: String(r.caller),
      promptTokens: Number(r.prompt_tokens ?? 0),
      completionTokens: Number(r.completion_tokens ?? 0),
      estimatedCostUsd: Number(r.estimated_cost_usd ?? 0),
      latencyMs: Number(r.latency_ms ?? 0),
      createdAt: String(r.created_at),
    }))
  }
}
