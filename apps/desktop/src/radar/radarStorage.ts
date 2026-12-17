/**
 * Portolan Opportunity Radar — Profile-Scoped SQLite Persistence
 *
 * Additive tables inside the active profile's SQLite database.
 * Ensures full profile isolation and offline-first caching.
 */

import type { DatabaseSync } from 'node:sqlite'
import type {
  ApplicationRecord,
  HackathonWorkspaceState,
  Opportunity,
  OpportunityChangeLogEntry,
  RadarSourceConfig,
  RadarSourceHealth,
  ReverseRoadmap,
} from '@portolan/domain'

export const RADAR_SCHEMA_DDL = `
  CREATE TABLE IF NOT EXISTS radar_opportunities (
    id TEXT PRIMARY KEY,
    identity_key TEXT NOT NULL,
    canonical_url TEXT NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    organizer TEXT NOT NULL,
    deadline_iso TEXT,
    status TEXT NOT NULL,
    is_stale INTEGER NOT NULL DEFAULT 0,
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_radar_opp_kind ON radar_opportunities(kind, updated_at DESC);
  CREATE INDEX IF NOT EXISTS idx_radar_opp_deadline ON radar_opportunities(deadline_iso);

  CREATE TABLE IF NOT EXISTS radar_sources (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    url TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    config_json TEXT NOT NULL,
    health_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS radar_applications (
    opportunity_id TEXT PRIMARY KEY,
    status TEXT NOT NULL,
    confirmed_by_user INTEGER NOT NULL DEFAULT 0,
    confirmed_submitted_at TEXT,
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_radar_app_status ON radar_applications(status, updated_at DESC);

  CREATE TABLE IF NOT EXISTS radar_change_log (
    id TEXT PRIMARY KEY,
    opportunity_id TEXT NOT NULL,
    field TEXT NOT NULL,
    previous_value TEXT NOT NULL,
    new_value TEXT NOT NULL,
    source_id TEXT NOT NULL,
    detected_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_radar_chg_opp ON radar_change_log(opportunity_id, detected_at DESC);

  CREATE TABLE IF NOT EXISTS radar_hackathon_workspaces (
    opportunity_id TEXT PRIMARY KEY,
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS radar_roadmaps (
    id TEXT PRIMARY KEY,
    opportunity_id TEXT,
    target_title TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`

export class SqliteRadarStorage {
  private readonly db: DatabaseSync

  constructor(db: DatabaseSync) {
    this.db = db
    this.db.exec(RADAR_SCHEMA_DDL)
  }

  public getDatabase(): DatabaseSync {
    return this.db
  }

  // ── Opportunities & Change Log ────────────────────────────────────────────
  public saveOpportunity(opp: Opportunity): Opportunity {
    this.db
      .prepare(
        `INSERT INTO radar_opportunities
           (id, identity_key, canonical_url, kind, title, organizer, deadline_iso, status, is_stale, payload_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           identity_key = excluded.identity_key,
           canonical_url = excluded.canonical_url,
           kind = excluded.kind,
           title = excluded.title,
           organizer = excluded.organizer,
           deadline_iso = excluded.deadline_iso,
           status = excluded.status,
           is_stale = excluded.is_stale,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`
      )
      .run(
        opp.id,
        opp.provenance.identityKey,
        opp.sourceFacts.canonicalUrl,
        opp.sourceFacts.kind,
        opp.sourceFacts.title,
        opp.sourceFacts.organizer,
        opp.sourceFacts.deadlineIso ?? null,
        opp.freshness.status,
        opp.freshness.isStale ? 1 : 0,
        JSON.stringify(opp),
        opp.provenance.updatedAt
      )
    return opp
  }

  public saveOpportunitiesWithChangeLog(
    opportunities: readonly Opportunity[],
    changeLog: readonly OpportunityChangeLogEntry[] = []
  ): void {
    this.db.exec('BEGIN')
    try {
      for (const opp of opportunities) {
        this.saveOpportunity(opp)
      }
      const insertLog = this.db.prepare(
        `INSERT OR IGNORE INTO radar_change_log
           (id, opportunity_id, field, previous_value, new_value, source_id, detected_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      for (const entry of changeLog) {
        insertLog.run(
          entry.id,
          entry.opportunityId,
          entry.field,
          entry.previousValue,
          entry.newValue,
          entry.sourceId,
          entry.detectedAt
        )
      }
      this.db.exec('COMMIT')
    } catch (err) {
      try {
        this.db.exec('ROLLBACK')
      } catch {}
      throw err
    }
  }

  public listOpportunities(): Opportunity[] {
    const rows = this.db
      .prepare(`SELECT payload_json FROM radar_opportunities ORDER BY updated_at DESC`)
      .all() as { payload_json: string }[]
    return rows.map((r) => JSON.parse(r.payload_json) as Opportunity)
  }

  public getOpportunity(id: string): Opportunity | null {
    const row = this.db
      .prepare(`SELECT payload_json FROM radar_opportunities WHERE id = ?`)
      .get(id) as { payload_json: string } | undefined
    return row ? (JSON.parse(row.payload_json) as Opportunity) : null
  }

  public deleteOpportunity(id: string): boolean {
    const res = this.db.prepare(`DELETE FROM radar_opportunities WHERE id = ?`).run(id)
    return Number(res.changes ?? 0) > 0
  }

  public markSourceOpportunitiesStale(sourceId: string, reason: string): number {
    const opps = this.listOpportunities()
    let updated = 0
    for (const opp of opps) {
      if (opp.provenance.primarySourceId === sourceId) {
        const next: Opportunity = {
          ...opp,
          freshness: {
            ...opp.freshness,
            isStale: true,
            staleReason: reason,
          },
        }
        this.saveOpportunity(next)
        updated++
      }
    }
    return updated
  }

  public listChangeLog(opportunityId?: string): OpportunityChangeLogEntry[] {
    const rows = opportunityId
      ? (this.db
          .prepare(
            `SELECT id, opportunity_id, field, previous_value, new_value, source_id, detected_at
             FROM radar_change_log WHERE opportunity_id = ? ORDER BY detected_at DESC`
          )
          .all(opportunityId) as any[])
      : (this.db
          .prepare(
            `SELECT id, opportunity_id, field, previous_value, new_value, source_id, detected_at
             FROM radar_change_log ORDER BY detected_at DESC LIMIT 200`
          )
          .all() as any[])

    return rows.map((r) => ({
      id: r.id,
      opportunityId: r.opportunity_id,
      field: r.field,
      previousValue: r.previous_value,
      newValue: r.new_value,
      sourceId: r.source_id,
      detectedAt: r.detected_at,
    }))
  }

  // ── Sources & Health ──────────────────────────────────────────────────────
  public saveSource(config: RadarSourceConfig, health?: RadarSourceHealth): {
    config: RadarSourceConfig
    health: RadarSourceHealth
  } {
    const existing = this.getSource(config.id)
    const resolvedConfig: RadarSourceConfig = existing
      ? {
          ...config,
          createdAt: existing.config.createdAt,
        }
      : config
    const resolvedHealth: RadarSourceHealth = health ??
      existing?.health ?? {
        sourceId: resolvedConfig.id,
        enabled: resolvedConfig.enabled,
        operationalState: resolvedConfig.enabled ? 'ACTIVE_UNVERIFIED' : 'DISABLED',
        consecutiveFailures: 0,
        cachedCount: 0,
        rateLimitMs: resolvedConfig.rateLimitMs,
      }

    this.db
      .prepare(
        `INSERT INTO radar_sources (id, name, kind, url, enabled, config_json, health_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           kind = excluded.kind,
           url = excluded.url,
           enabled = excluded.enabled,
           config_json = excluded.config_json,
           health_json = excluded.health_json,
           updated_at = excluded.updated_at`
      )
      .run(
        resolvedConfig.id,
        resolvedConfig.name,
        resolvedConfig.kind,
        resolvedConfig.url,
        resolvedConfig.enabled ? 1 : 0,
        JSON.stringify(resolvedConfig),
        JSON.stringify(resolvedHealth),
        resolvedConfig.updatedAt
      )

    return { config: resolvedConfig, health: resolvedHealth }
  }

  public updateSourceHealth(health: RadarSourceHealth): void {
    const existing = this.getSource(health.sourceId)
    if (!existing) return
    const now = new Date().toISOString()
    this.db
      .prepare(`UPDATE radar_sources SET health_json = ?, enabled = ?, updated_at = ? WHERE id = ?`)
      .run(JSON.stringify(health), health.enabled ? 1 : 0, now, health.sourceId)
  }

  public setSourceEnabled(sourceId: string, enabled: boolean): {
    config: RadarSourceConfig
    health: RadarSourceHealth
  } | null {
    const existing = this.getSource(sourceId)
    if (!existing) return null
    const now = new Date().toISOString()
    const nextConfig: RadarSourceConfig = {
      ...existing.config,
      enabled,
      updatedAt: now,
    }
    const nextHealth: RadarSourceHealth = {
      ...existing.health,
      enabled,
      operationalState: enabled
        ? existing.health.lastSuccessAt
          ? 'ACTIVE_VERIFIED'
          : 'ACTIVE_UNVERIFIED'
        : 'DISABLED',
    }
    return this.saveSource(nextConfig, nextHealth)
  }

  public getSource(id: string): { config: RadarSourceConfig; health: RadarSourceHealth } | null {
    const row = this.db
      .prepare(`SELECT config_json, health_json FROM radar_sources WHERE id = ?`)
      .get(id) as { config_json: string; health_json: string } | undefined
    if (!row) return null
    return {
      config: JSON.parse(row.config_json) as RadarSourceConfig,
      health: JSON.parse(row.health_json) as RadarSourceHealth,
    }
  }

  public listSources(): { config: RadarSourceConfig; health: RadarSourceHealth }[] {
    const rows = this.db
      .prepare(`SELECT config_json, health_json FROM radar_sources ORDER BY name ASC`)
      .all() as { config_json: string; health_json: string }[]
    return rows.map((r) => ({
      config: JSON.parse(r.config_json) as RadarSourceConfig,
      health: JSON.parse(r.health_json) as RadarSourceHealth,
    }))
  }

  // ── Applications ──────────────────────────────────────────────────────────
  public saveApplication(record: ApplicationRecord): ApplicationRecord {
    this.db
      .prepare(
        `INSERT INTO radar_applications
           (opportunity_id, status, confirmed_by_user, confirmed_submitted_at, payload_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(opportunity_id) DO UPDATE SET
           status = excluded.status,
           confirmed_by_user = excluded.confirmed_by_user,
           confirmed_submitted_at = excluded.confirmed_submitted_at,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`
      )
      .run(
        record.opportunityId,
        record.status,
        record.confirmedByUser ? 1 : 0,
        record.confirmedSubmittedAt ?? null,
        JSON.stringify(record),
        record.updatedAt
      )
    return record
  }

  public getApplication(opportunityId: string): ApplicationRecord | null {
    const row = this.db
      .prepare(`SELECT payload_json FROM radar_applications WHERE opportunity_id = ?`)
      .get(opportunityId) as { payload_json: string } | undefined
    return row ? (JSON.parse(row.payload_json) as ApplicationRecord) : null
  }

  public listApplications(): ApplicationRecord[] {
    const rows = this.db
      .prepare(`SELECT payload_json FROM radar_applications ORDER BY updated_at DESC`)
      .all() as { payload_json: string }[]
    return rows.map((r) => JSON.parse(r.payload_json) as ApplicationRecord)
  }

  // ── Hackathon Workspaces ──────────────────────────────────────────────────
  public saveHackathonWorkspace(ws: HackathonWorkspaceState): HackathonWorkspaceState {
    this.db
      .prepare(
        `INSERT INTO radar_hackathon_workspaces (opportunity_id, payload_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(opportunity_id) DO UPDATE SET
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`
      )
      .run(ws.opportunityId, JSON.stringify(ws), ws.updatedAt)
    return ws
  }

  public getHackathonWorkspace(opportunityId: string): HackathonWorkspaceState | null {
    const row = this.db
      .prepare(`SELECT payload_json FROM radar_hackathon_workspaces WHERE opportunity_id = ?`)
      .get(opportunityId) as { payload_json: string } | undefined
    return row ? (JSON.parse(row.payload_json) as HackathonWorkspaceState) : null
  }

  // ── Reverse Roadmaps ──────────────────────────────────────────────────────
  public saveRoadmap(roadmap: ReverseRoadmap): ReverseRoadmap {
    this.db
      .prepare(
        `INSERT INTO radar_roadmaps (id, opportunity_id, target_title, payload_json, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           opportunity_id = excluded.opportunity_id,
           target_title = excluded.target_title,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`
      )
      .run(
        roadmap.id,
        roadmap.opportunityId ?? null,
        roadmap.targetTitle,
        JSON.stringify(roadmap),
        roadmap.updatedAt
      )
    return roadmap
  }

  public listRoadmaps(): ReverseRoadmap[] {
    const rows = this.db
      .prepare(`SELECT payload_json FROM radar_roadmaps ORDER BY updated_at DESC`)
      .all() as { payload_json: string }[]
    return rows.map((r) => JSON.parse(r.payload_json) as ReverseRoadmap)
  }

  public getRoadmap(id: string): ReverseRoadmap | null {
    const row = this.db
      .prepare(`SELECT payload_json FROM radar_roadmaps WHERE id = ?`)
      .get(id) as { payload_json: string } | undefined
    return row ? (JSON.parse(row.payload_json) as ReverseRoadmap) : null
  }
}
