/**
 * Portolan — SQLite Learning Evidence Persistence Adapter
 *
 * Implements @portolan/domain EvidenceStoragePort using profile-bound node:sqlite.
 * Enforces deduplication, separation of verified evidence vs user overrides,
 * and reversible user corrections.
 */

import crypto from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import {
  computeVerifiedEvidenceLevel,
  detectCrutchVelocity,
  type AssistanceLevel,
  type DemonstratedAbility,
  type EvidenceOutcome,
  type EvidenceOverrideRecord,
  type EvidenceSourceKind,
  type EvidenceStoragePort,
  type LearningEvidenceLevel,
  type SkillEvidenceSummary,
} from '@portolan/domain'

export const LEARNING_EVIDENCE_SCHEMA_DDL = `
  CREATE TABLE IF NOT EXISTS learning_evidence_events (
    id TEXT PRIMARY KEY,
    skill_id TEXT NOT NULL,
    skill_name TEXT NOT NULL,
    domain TEXT NOT NULL DEFAULT 'General',
    evidence_level TEXT NOT NULL,
    assistance_level INTEGER NOT NULL CHECK (assistance_level IN (0, 1, 2, 3)),
    outcome TEXT NOT NULL CHECK (outcome IN ('PASS', 'PARTIAL', 'FAIL')),
    source_kind TEXT NOT NULL,
    artifact_ref TEXT NOT NULL,
    assessment_context TEXT,
    dedup_key TEXT UNIQUE,
    delay_days_since_exposure REAL,
    verified_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_evidence_skill ON learning_evidence_events(skill_id);
  CREATE INDEX IF NOT EXISTS idx_evidence_verified_at ON learning_evidence_events(verified_at);

  CREATE TABLE IF NOT EXISTS learning_evidence_overrides (
    id TEXT PRIMARY KEY,
    skill_id TEXT NOT NULL,
    previous_verified_level TEXT NOT NULL,
    overridden_level TEXT NOT NULL,
    reason TEXT NOT NULL,
    overridden_at TEXT NOT NULL,
    reverted_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_overrides_skill ON learning_evidence_overrides(skill_id);
`

export class SqliteEvidenceStorage implements EvidenceStoragePort {
  constructor(private readonly db: DatabaseSync) {
    this.db.exec(LEARNING_EVIDENCE_SCHEMA_DDL)
  }

  public async recordAbility(
    ability: DemonstratedAbility
  ): Promise<{ inserted: boolean; id: string }> {
    const id = ability.id || `ev_${crypto.randomUUID().slice(0, 12)}`
    const skillId = ability.skillId.trim()
    const skillName = (ability.skillName || skillId).trim()
    const domain = (ability.domain || 'General').trim()
    if (!skillId) {
      throw new Error('skillId is required for learning evidence.')
    }

    if (ability.dedupKey) {
      const existing = this.db
        .prepare(`SELECT id FROM learning_evidence_events WHERE dedup_key = ?`)
        .get(ability.dedupKey) as { id?: string } | undefined
      if (existing?.id) {
        return { inserted: false, id: existing.id }
      }
    }

    this.db
      .prepare(
        `INSERT INTO learning_evidence_events (
          id, skill_id, skill_name, domain, evidence_level, assistance_level,
          outcome, source_kind, artifact_ref, assessment_context, dedup_key,
          delay_days_since_exposure, verified_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        skillId,
        skillName,
        domain,
        ability.evidenceLevel,
        ability.assistanceLevel,
        ability.outcome,
        ability.sourceKind,
        ability.artifactRef,
        ability.assessmentContext ?? null,
        ability.dedupKey ?? null,
        ability.delayDaysSinceExposure ?? null,
        ability.verifiedAt
      )

    return { inserted: true, id }
  }

  public async listAbilities(skillId?: string): Promise<readonly DemonstratedAbility[]> {
    const rows = skillId
      ? (this.db
          .prepare(
            `SELECT * FROM learning_evidence_events WHERE skill_id = ? ORDER BY verified_at DESC`
          )
          .all(skillId) as Record<string, unknown>[])
      : (this.db
          .prepare(`SELECT * FROM learning_evidence_events ORDER BY verified_at DESC`)
          .all() as Record<string, unknown>[])

    return rows.map((r) => ({
      id: String(r.id),
      skillId: String(r.skill_id),
      skillName: String(r.skill_name),
      domain: String(r.domain),
      evidenceLevel: String(r.evidence_level) as LearningEvidenceLevel,
      assistanceLevel: Number(r.assistance_level) as AssistanceLevel,
      outcome: String(r.outcome) as EvidenceOutcome,
      sourceKind: String(r.source_kind) as EvidenceSourceKind,
      artifactRef: String(r.artifact_ref),
      assessmentContext: r.assessment_context ? String(r.assessment_context) : undefined,
      dedupKey: r.dedup_key ? String(r.dedup_key) : undefined,
      delayDaysSinceExposure:
        r.delay_days_since_exposure !== null && r.delay_days_since_exposure !== undefined
          ? Number(r.delay_days_since_exposure)
          : undefined,
      verifiedAt: String(r.verified_at),
    }))
  }

  public async recordOverride(input: {
    skillId: string
    overriddenLevel: LearningEvidenceLevel
    reason: string
  }): Promise<EvidenceOverrideRecord> {
    const skillId = input.skillId.trim()
    const reason = input.reason.trim()
    if (!skillId || !reason) {
      throw new Error('skillId and reason are required to override evidence.')
    }

    const abilities = await this.listAbilities(skillId)
    const previousVerifiedLevel = computeVerifiedEvidenceLevel(abilities)
    const nowIso = new Date().toISOString()
    const id = `ov_${crypto.randomUUID().slice(0, 12)}`

    // Mark any prior active overrides for this skill as reverted so at most one is active
    this.db
      .prepare(
        `UPDATE learning_evidence_overrides SET reverted_at = ? WHERE skill_id = ? AND reverted_at IS NULL`
      )
      .run(nowIso, skillId)

    this.db
      .prepare(
        `INSERT INTO learning_evidence_overrides (
          id, skill_id, previous_verified_level, overridden_level, reason, overridden_at, reverted_at
        ) VALUES (?, ?, ?, ?, ?, ?, NULL)`
      )
      .run(id, skillId, previousVerifiedLevel, input.overriddenLevel, reason, nowIso)

    return {
      id,
      skillId,
      previousVerifiedLevel,
      overriddenLevel: input.overriddenLevel,
      reason,
      overriddenAt: nowIso,
      revertedAt: null,
    }
  }

  public async revertOverride(overrideId: string): Promise<void> {
    const nowIso = new Date().toISOString()
    this.db
      .prepare(
        `UPDATE learning_evidence_overrides SET reverted_at = ? WHERE id = ? AND reverted_at IS NULL`
      )
      .run(nowIso, overrideId)
  }

  public async listSkillEvidenceSummaries(): Promise<readonly SkillEvidenceSummary[]> {
    const allAbilities = await this.listAbilities()
    const grouped = new Map<string, DemonstratedAbility[]>()
    for (const a of allAbilities) {
      const list = grouped.get(a.skillId) ?? []
      list.push(a)
      grouped.set(a.skillId, list)
    }

    const activeOverrideRows = this.db
      .prepare(
        `SELECT * FROM learning_evidence_overrides WHERE reverted_at IS NULL ORDER BY overridden_at DESC`
      )
      .all() as Record<string, unknown>[]
    const overrideBySkill = new Map<string, EvidenceOverrideRecord>()
    for (const r of activeOverrideRows) {
      const sid = String(r.skill_id)
      if (!overrideBySkill.has(sid)) {
        overrideBySkill.set(sid, {
          id: String(r.id),
          skillId: sid,
          previousVerifiedLevel: String(r.previous_verified_level) as LearningEvidenceLevel,
          overriddenLevel: String(r.overridden_level) as LearningEvidenceLevel,
          reason: String(r.reason),
          overriddenAt: String(r.overridden_at),
          revertedAt: null,
        })
      }
    }

    const summaries: SkillEvidenceSummary[] = []
    for (const [skillId, events] of grouped.entries()) {
      const verifiedLevel = computeVerifiedEvidenceLevel(events)
      const activeOverride = overrideBySkill.get(skillId) ?? null
      const effectiveLevel = activeOverride ? activeOverride.overriddenLevel : verifiedLevel

      const assisted = events.filter((e) => e.assistanceLevel > 0)
      const assistedAccuracy =
        assisted.length > 0
          ? assisted.filter((e) => e.outcome === 'PASS').length / assisted.length
          : 0

      const delayedUnassisted = events.filter(
        (e) => e.assistanceLevel === 0 && (e.delayDaysSinceExposure ?? 0) >= 7
      )
      const unassistedDelayedRecall =
        delayedUnassisted.length > 0
          ? delayedUnassisted.filter((e) => e.outcome === 'PASS').length / delayedUnassisted.length
          : 1

      const crutchVelocityDetected =
        assisted.length >= 2 &&
        delayedUnassisted.length >= 1 &&
        detectCrutchVelocity({ assistedAccuracy, unassistedDelayedRecall })

      const unassistedPassCount = events.filter(
        (e) => e.assistanceLevel === 0 && e.outcome === 'PASS'
      ).length

      summaries.push({
        skillId,
        skillName: events[0]?.skillName || skillId,
        domain: events[0]?.domain || 'General',
        verifiedLevel,
        effectiveLevel,
        activeOverride,
        attemptCount: events.length,
        unassistedPassCount,
        crutchVelocityDetected,
        lastAssessedAt: events[0]?.verifiedAt ?? null,
      })
    }

    return summaries
  }
}
