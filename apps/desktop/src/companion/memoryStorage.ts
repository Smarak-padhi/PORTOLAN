/**
 * Portolan — SQLite Personal Memory, Knowledge Links, Collisions & Tool Audit Storage
 *
 * Profile-scoped additive persistence for Phase 7 Slice 3.
 * Ensures deleted, disabled, expired, and disabled-category memories never leak
 * into queries, search, or prompt selection.
 */

import crypto from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import {
  filterActiveMemories,
  PERSONAL_MEMORY_CATEGORIES,
  type CollisionDecisionStatus,
  type CompanionToolTier,
  type KnowledgeCollision,
  type KnowledgeEdge,
  type KnowledgeEntityKind,
  type KnowledgeRelationType,
  type PersonalMemoryCategory,
  type PersonalMemoryOrigin,
  type PersonalMemoryRecord,
  type PersonalMemoryRetentionPolicy,
  type PersonalMemoryScope,
  type PersonalMemorySensitivity,
  type PersonalMemoryVerificationStatus,
  type ToolAuthorizationReason,
} from '@portolan/domain'

export const MEMORY_AND_KNOWLEDGE_SCHEMA_DDL = `
  CREATE TABLE IF NOT EXISTS personal_memories (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    content TEXT NOT NULL,
    origin TEXT NOT NULL DEFAULT 'USER_EXPLICIT',
    scope TEXT NOT NULL DEFAULT 'GLOBAL',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    source_ref TEXT,
    verification_status TEXT NOT NULL DEFAULT 'VERIFIED',
    sensitivity TEXT NOT NULL DEFAULT 'LOCAL_ONLY',
    retention_policy TEXT NOT NULL DEFAULT 'PERSISTENT',
    expires_at TEXT,
    disabled INTEGER NOT NULL DEFAULT 0,
    deleted INTEGER NOT NULL DEFAULT 0
  );

  CREATE INDEX IF NOT EXISTS idx_personal_memories_category ON personal_memories(category);
  CREATE INDEX IF NOT EXISTS idx_personal_memories_scope ON personal_memories(scope);
  CREATE INDEX IF NOT EXISTS idx_personal_memories_active ON personal_memories(deleted, disabled);

  CREATE TABLE IF NOT EXISTS personal_memory_category_prefs (
    category TEXT PRIMARY KEY,
    disabled INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS knowledge_links (
    id TEXT PRIMARY KEY,
    source_id TEXT NOT NULL,
    source_kind TEXT NOT NULL,
    target_id TEXT NOT NULL,
    target_kind TEXT NOT NULL,
    relation TEXT NOT NULL,
    provenance TEXT NOT NULL,
    confidence REAL,
    rationale TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_knowledge_links_source ON knowledge_links(source_id);
  CREATE INDEX IF NOT EXISTS idx_knowledge_links_target ON knowledge_links(target_id);

  CREATE TABLE IF NOT EXISTS knowledge_collisions (
    id TEXT PRIMARY KEY,
    pair_kind TEXT NOT NULL,
    left_kind TEXT NOT NULL,
    left_id TEXT NOT NULL,
    left_title TEXT NOT NULL,
    right_kind TEXT NOT NULL,
    right_id TEXT NOT NULL,
    right_title TEXT NOT NULL,
    relationship TEXT NOT NULL,
    rationale TEXT NOT NULL,
    provenance TEXT NOT NULL,
    shared_tokens_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'SUGGESTED',
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_knowledge_collisions_status ON knowledge_collisions(status);

  CREATE TABLE IF NOT EXISTS companion_tool_audit (
    id TEXT PRIMARY KEY,
    tool_id TEXT NOT NULL,
    tier TEXT,
    allowed INTEGER NOT NULL,
    reason TEXT NOT NULL,
    requested_by_model INTEGER NOT NULL DEFAULT 0,
    user_approved INTEGER NOT NULL DEFAULT 0,
    external_consent_granted INTEGER NOT NULL DEFAULT 0,
    payload_summary TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_companion_tool_audit_time ON companion_tool_audit(created_at DESC);
`

export interface SavePersonalMemoryInput {
  readonly id?: string
  readonly category: PersonalMemoryCategory
  readonly content: string
  readonly origin?: PersonalMemoryOrigin
  readonly scope?: PersonalMemoryScope
  readonly sourceRef?: string
  readonly verificationStatus?: PersonalMemoryVerificationStatus
  readonly sensitivity?: PersonalMemorySensitivity
  readonly retentionPolicy?: PersonalMemoryRetentionPolicy
  readonly expiresAt?: string
  readonly disabled?: boolean
}

export interface CorrectPersonalMemoryInput {
  readonly content?: string
  readonly category?: PersonalMemoryCategory
  readonly scope?: PersonalMemoryScope
  readonly verificationStatus?: PersonalMemoryVerificationStatus
  readonly sensitivity?: PersonalMemorySensitivity
  readonly retentionPolicy?: PersonalMemoryRetentionPolicy
  readonly expiresAt?: string | null
  readonly disabled?: boolean
}

export interface MemoryCategoryPref {
  readonly category: PersonalMemoryCategory
  readonly disabled: boolean
  readonly updatedAt: string
}

export interface PersonalMemoryExport {
  readonly exportedAt: string
  readonly memories: readonly PersonalMemoryRecord[]
  readonly disabledCategories: readonly PersonalMemoryCategory[]
}

export interface CompanionToolAuditEntry {
  readonly id: string
  readonly toolId: string
  readonly tier: CompanionToolTier | null
  readonly allowed: boolean
  readonly reason: ToolAuthorizationReason
  readonly requestedByModel: boolean
  readonly userApproved: boolean
  readonly externalConsentGranted: boolean
  readonly payloadSummary?: string
  readonly createdAt: string
}

export interface KnowledgeLinkRecord extends KnowledgeEdge {
  readonly sourceKind: KnowledgeEntityKind
  readonly targetKind: KnowledgeEntityKind
}

export class SqliteMemoryAndKnowledgeStorage {
  constructor(private readonly db: DatabaseSync) {
    this.db.exec(MEMORY_AND_KNOWLEDGE_SCHEMA_DDL)
  }

  private mapMemoryRow(row: Record<string, unknown>): PersonalMemoryRecord {
    return {
      id: String(row.id),
      category: String(row.category) as PersonalMemoryCategory,
      content: String(row.content),
      origin: String(row.origin) as PersonalMemoryOrigin,
      scope: String(row.scope) as PersonalMemoryScope,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      ...(row.source_ref != null ? { sourceRef: String(row.source_ref) } : {}),
      verificationStatus: String(row.verification_status) as PersonalMemoryVerificationStatus,
      sensitivity: String(row.sensitivity) as PersonalMemorySensitivity,
      retentionPolicy: String(row.retention_policy) as PersonalMemoryRetentionPolicy,
      ...(row.expires_at != null ? { expiresAt: String(row.expires_at) } : {}),
      disabled: Number(row.disabled) === 1,
      deleted: Number(row.deleted) === 1,
    }
  }

  public saveMemory(input: SavePersonalMemoryInput): PersonalMemoryRecord {
    const content = input.content.trim()
    if (!content) {
      throw new Error('Memory content cannot be empty.')
    }
    if (!PERSONAL_MEMORY_CATEGORIES.includes(input.category)) {
      throw new Error(`Unsupported memory category: ${String(input.category)}`)
    }

    const now = new Date().toISOString()
    const id = input.id?.trim() || `mem_${crypto.randomUUID().slice(0, 12)}`

    const existing = this.db
      .prepare(`SELECT * FROM personal_memories WHERE id = ? AND deleted = 0`)
      .get(id) as Record<string, unknown> | undefined

    if (existing) {
      this.db
        .prepare(
          `UPDATE personal_memories
           SET category = ?, content = ?, origin = ?, scope = ?, updated_at = ?,
               source_ref = ?, verification_status = ?, sensitivity = ?,
               retention_policy = ?, expires_at = ?, disabled = ?
           WHERE id = ? AND deleted = 0`
        )
        .run(
          input.category,
          content,
          input.origin ?? String(existing.origin),
          input.scope ?? String(existing.scope),
          now,
          input.sourceRef ?? (existing.source_ref != null ? String(existing.source_ref) : null),
          input.verificationStatus ?? String(existing.verification_status),
          input.sensitivity ?? String(existing.sensitivity),
          input.retentionPolicy ?? String(existing.retention_policy),
          input.expiresAt ?? (existing.expires_at != null ? String(existing.expires_at) : null),
          input.disabled !== undefined ? (input.disabled ? 1 : 0) : Number(existing.disabled),
          id
        )
    } else {
      this.db
        .prepare(
          `INSERT INTO personal_memories (
            id, category, content, origin, scope, created_at, updated_at,
            source_ref, verification_status, sensitivity, retention_policy,
            expires_at, disabled, deleted
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
        )
        .run(
          id,
          input.category,
          content,
          input.origin ?? 'USER_EXPLICIT',
          input.scope ?? 'GLOBAL',
          now,
          now,
          input.sourceRef ?? null,
          input.verificationStatus ?? 'VERIFIED',
          input.sensitivity ?? 'LOCAL_ONLY',
          input.retentionPolicy ?? 'PERSISTENT',
          input.expiresAt ?? null,
          input.disabled ? 1 : 0
        )
    }

    const saved = this.db
      .prepare(`SELECT * FROM personal_memories WHERE id = ? AND deleted = 0`)
      .get(id) as Record<string, unknown>
    return this.mapMemoryRow(saved)
  }

  public correctMemory(id: string, updates: CorrectPersonalMemoryInput): PersonalMemoryRecord | null {
    const existing = this.db
      .prepare(`SELECT * FROM personal_memories WHERE id = ? AND deleted = 0`)
      .get(id) as Record<string, unknown> | undefined
    if (!existing) return null

    const nextContent = updates.content !== undefined ? updates.content.trim() : String(existing.content)
    if (!nextContent) {
      throw new Error('Memory content cannot be empty.')
    }
    const nextCategory = updates.category ?? (String(existing.category) as PersonalMemoryCategory)
    if (!PERSONAL_MEMORY_CATEGORIES.includes(nextCategory)) {
      throw new Error(`Unsupported memory category: ${String(nextCategory)}`)
    }

    const now = new Date().toISOString()
    this.db
      .prepare(
        `UPDATE personal_memories
         SET category = ?, content = ?, scope = ?, verification_status = ?,
             sensitivity = ?, retention_policy = ?, expires_at = ?, disabled = ?, updated_at = ?
         WHERE id = ? AND deleted = 0`
      )
      .run(
        nextCategory,
        nextContent,
        updates.scope ?? String(existing.scope),
        updates.verificationStatus ?? String(existing.verification_status),
        updates.sensitivity ?? String(existing.sensitivity),
        updates.retentionPolicy ?? String(existing.retention_policy),
        updates.expiresAt === null
          ? null
          : updates.expiresAt !== undefined
          ? updates.expiresAt
          : existing.expires_at != null
          ? String(existing.expires_at)
          : null,
        updates.disabled !== undefined ? (updates.disabled ? 1 : 0) : Number(existing.disabled),
        now,
        id
      )

    const updated = this.db
      .prepare(`SELECT * FROM personal_memories WHERE id = ? AND deleted = 0`)
      .get(id) as Record<string, unknown>
    return this.mapMemoryRow(updated)
  }

  public deleteMemory(id: string): boolean {
    const now = new Date().toISOString()
    const result = this.db
      .prepare(
        `UPDATE personal_memories
         SET deleted = 1, disabled = 1, updated_at = ?
         WHERE id = ? AND deleted = 0`
      )
      .run(now, id)
    return Number(result.changes ?? 0) > 0
  }

  public setCategoryDisabled(category: PersonalMemoryCategory, disabled: boolean): MemoryCategoryPref {
    if (!PERSONAL_MEMORY_CATEGORIES.includes(category)) {
      throw new Error(`Unsupported memory category: ${String(category)}`)
    }
    const now = new Date().toISOString()
    this.db
      .prepare(
        `INSERT INTO personal_memory_category_prefs (category, disabled, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(category) DO UPDATE SET disabled = excluded.disabled, updated_at = excluded.updated_at`
      )
      .run(category, disabled ? 1 : 0, now)
    return { category, disabled, updatedAt: now }
  }

  public getCategoryPrefs(): readonly MemoryCategoryPref[] {
    const rows = this.db
      .prepare(`SELECT category, disabled, updated_at FROM personal_memory_category_prefs`)
      .all() as Record<string, unknown>[]
    const map = new Map<PersonalMemoryCategory, MemoryCategoryPref>()
    for (const row of rows) {
      const cat = String(row.category) as PersonalMemoryCategory
      map.set(cat, {
        category: cat,
        disabled: Number(row.disabled) === 1,
        updatedAt: String(row.updated_at),
      })
    }
    return PERSONAL_MEMORY_CATEGORIES.map(
      (cat) => map.get(cat) ?? { category: cat, disabled: false, updatedAt: '' }
    )
  }

  public getDisabledCategories(): readonly PersonalMemoryCategory[] {
    return this.getCategoryPrefs()
      .filter((p) => p.disabled)
      .map((p) => p.category)
  }

  /**
   * Lists active memories only (excludes deleted, disabled, expired, and disabled categories).
   */
  public listActiveMemories(options?: {
    readonly scope?: PersonalMemoryScope
    readonly category?: PersonalMemoryCategory
    readonly nowIso?: string
  }): readonly PersonalMemoryRecord[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM personal_memories
         WHERE deleted = 0 AND disabled = 0
         ORDER BY updated_at DESC`
      )
      .all() as Record<string, unknown>[]

    const records = rows.map((r) => this.mapMemoryRow(r))
    const disabledCategories = this.getDisabledCategories()
    return filterActiveMemories(records, {
      disabledCategories,
      ...(options?.scope ? { scopes: [options.scope] } : {}),
      ...(options?.category ? { categories: [options.category] } : {}),
      ...(options?.nowIso ? { nowIso: options.nowIso } : {}),
    })
  }

  /**
   * Lists non-deleted memories for user management UI (can include disabled records so users can re-enable them).
   * Deleted memories are NEVER returned.
   */
  public listManageableMemories(includeDisabled = true): readonly PersonalMemoryRecord[] {
    const sql = includeDisabled
      ? `SELECT * FROM personal_memories WHERE deleted = 0 ORDER BY updated_at DESC`
      : `SELECT * FROM personal_memories WHERE deleted = 0 AND disabled = 0 ORDER BY updated_at DESC`
    const rows = this.db.prepare(sql).all() as Record<string, unknown>[]
    return rows.map((r) => this.mapMemoryRow(r))
  }

  public searchMemories(query: string, limit = 10): readonly PersonalMemoryRecord[] {
    const terms = query
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2)
    if (terms.length === 0) return []

    const active = this.listActiveMemories()
    const scored = active
      .map((mem) => {
        const hay = `${mem.content} ${mem.category} ${mem.scope}`.toLowerCase()
        let hits = 0
        for (const term of terms) {
          if (hay.includes(term)) hits += 1
        }
        return { mem, hits }
      })
      .filter((entry) => entry.hits > 0)
      .sort((a, b) => {
        if (b.hits !== a.hits) return b.hits - a.hits
        return b.mem.updatedAt.localeCompare(a.mem.updatedAt)
      })
      .slice(0, Math.max(1, limit))

    return scored.map((entry) => entry.mem)
  }

  public clearTemporarySessionContext(): number {
    const now = new Date().toISOString()
    const result = this.db
      .prepare(
        `UPDATE personal_memories
         SET deleted = 1, disabled = 1, updated_at = ?
         WHERE deleted = 0
           AND (retention_policy = 'SESSION_ONLY' OR source_ref = 'TEMPORARY_SESSION_CONTEXT')`
      )
      .run(now)
    return Number(result.changes ?? 0)
  }

  public exportMemories(): PersonalMemoryExport {
    return {
      exportedAt: new Date().toISOString(),
      memories: this.listActiveMemories(),
      disabledCategories: this.getDisabledCategories(),
    }
  }

  public upsertKnowledgeLink(link: {
    readonly id?: string
    readonly sourceId: string
    readonly sourceKind: KnowledgeEntityKind
    readonly targetId: string
    readonly targetKind: KnowledgeEntityKind
    readonly relation: KnowledgeRelationType
    readonly provenance: KnowledgeEdge['provenance']
    readonly confidence?: number
    readonly rationale?: string
  }): KnowledgeLinkRecord {
    const now = new Date().toISOString()
    const id = link.id?.trim() || `klink_${crypto.randomUUID().slice(0, 12)}`
    this.db
      .prepare(
        `INSERT INTO knowledge_links (
          id, source_id, source_kind, target_id, target_kind, relation,
          provenance, confidence, rationale, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          provenance = excluded.provenance,
          confidence = excluded.confidence,
          rationale = excluded.rationale`
      )
      .run(
        id,
        link.sourceId,
        link.sourceKind,
        link.targetId,
        link.targetKind,
        link.relation,
        link.provenance,
        link.confidence ?? null,
        link.rationale ?? null,
        now
      )

    return {
      id,
      sourceId: link.sourceId,
      sourceKind: link.sourceKind,
      targetId: link.targetId,
      targetKind: link.targetKind,
      relation: link.relation,
      provenance: link.provenance,
      ...(link.confidence !== undefined ? { confidence: link.confidence } : {}),
      ...(link.rationale !== undefined ? { rationale: link.rationale } : {}),
      createdAt: now,
    }
  }

  public listKnowledgeLinks(): readonly KnowledgeLinkRecord[] {
    const rows = this.db
      .prepare(`SELECT * FROM knowledge_links ORDER BY created_at DESC`)
      .all() as Record<string, unknown>[]
    return rows.map((r) => ({
      id: String(r.id),
      sourceId: String(r.source_id),
      sourceKind: String(r.source_kind) as KnowledgeEntityKind,
      targetId: String(r.target_id),
      targetKind: String(r.target_kind) as KnowledgeEntityKind,
      relation: String(r.relation) as KnowledgeRelationType,
      provenance: String(r.provenance) as KnowledgeEdge['provenance'],
      ...(r.confidence != null ? { confidence: Number(r.confidence) } : {}),
      ...(r.rationale != null ? { rationale: String(r.rationale) } : {}),
      createdAt: String(r.created_at),
    }))
  }

  public saveCollisions(collisions: readonly KnowledgeCollision[]): void {
    const now = new Date().toISOString()
    const stmt = this.db.prepare(
      `INSERT INTO knowledge_collisions (
        id, pair_kind, left_kind, left_id, left_title, right_kind, right_id, right_title,
        relationship, rationale, provenance, shared_tokens_json, status, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        rationale = excluded.rationale,
        shared_tokens_json = excluded.shared_tokens_json,
        updated_at = excluded.updated_at`
    )

    for (const c of collisions) {
      stmt.run(
        c.id,
        c.pairKind,
        c.leftRef.kind,
        c.leftRef.id,
        c.leftRef.title,
        c.rightRef.kind,
        c.rightRef.id,
        c.rightRef.title,
        c.relationship,
        c.rationale,
        c.provenance,
        JSON.stringify(c.sharedTokens),
        c.status,
        now
      )
    }
  }

  public respondToCollision(
    collisionId: string,
    decision: 'ACCEPTED' | 'DISMISSED',
    collisionSeed?: KnowledgeCollision
  ): KnowledgeCollision | null {
    const now = new Date().toISOString()
    const existing = this.db
      .prepare(`SELECT * FROM knowledge_collisions WHERE id = ?`)
      .get(collisionId) as Record<string, unknown> | undefined

    if (!existing && collisionSeed) {
      this.saveCollisions([{ ...collisionSeed, status: decision }])
    } else if (!existing) {
      return null
    }

    this.db
      .prepare(`UPDATE knowledge_collisions SET status = ?, updated_at = ? WHERE id = ?`)
      .run(decision, now, collisionId)

    const updated = this.db
      .prepare(`SELECT * FROM knowledge_collisions WHERE id = ?`)
      .get(collisionId) as Record<string, unknown> | undefined
    if (!updated) return null

    const mapped = this.mapCollisionRow(updated)
    if (decision === 'ACCEPTED') {
      this.upsertKnowledgeLink({
        id: `klink_col_${mapped.id}`,
        sourceId: mapped.leftRef.id,
        sourceKind: mapped.leftRef.kind,
        targetId: mapped.rightRef.id,
        targetKind: mapped.rightRef.kind,
        relation: mapped.relationship,
        provenance: 'USER_CREATED',
        rationale: mapped.rationale,
      })
    }
    return mapped
  }

  private mapCollisionRow(row: Record<string, unknown>): KnowledgeCollision {
    let sharedTokens: string[] = []
    try {
      const parsed = JSON.parse(String(row.shared_tokens_json ?? '[]'))
      if (Array.isArray(parsed)) {
        sharedTokens = parsed.map(String)
      }
    } catch {
      sharedTokens = []
    }
    return {
      id: String(row.id),
      pairKind: String(row.pair_kind) as KnowledgeCollision['pairKind'],
      leftRef: {
        kind: String(row.left_kind) as KnowledgeEntityKind,
        id: String(row.left_id),
        title: String(row.left_title),
      },
      rightRef: {
        kind: String(row.right_kind) as KnowledgeEntityKind,
        id: String(row.right_id),
        title: String(row.right_title),
      },
      relationship: String(row.relationship) as KnowledgeRelationType,
      rationale: String(row.rationale),
      provenance: String(row.provenance) as KnowledgeEdge['provenance'],
      sharedTokens,
      status: String(row.status) as CollisionDecisionStatus,
    }
  }

  public listCollisions(status?: CollisionDecisionStatus): readonly KnowledgeCollision[] {
    const rows = status
      ? (this.db
          .prepare(`SELECT * FROM knowledge_collisions WHERE status = ? ORDER BY updated_at DESC`)
          .all(status) as Record<string, unknown>[])
      : (this.db
          .prepare(`SELECT * FROM knowledge_collisions ORDER BY updated_at DESC`)
          .all() as Record<string, unknown>[])
    return rows.map((r) => this.mapCollisionRow(r))
  }

  public getCollisionDecisions(): Record<string, 'ACCEPTED' | 'DISMISSED'> {
    const rows = this.db
      .prepare(
        `SELECT id, status FROM knowledge_collisions WHERE status IN ('ACCEPTED', 'DISMISSED')`
      )
      .all() as Record<string, unknown>[]
    const decisions: Record<string, 'ACCEPTED' | 'DISMISSED'> = {}
    for (const row of rows) {
      const status = String(row.status)
      if (status === 'ACCEPTED' || status === 'DISMISSED') {
        decisions[String(row.id)] = status
      }
    }
    return decisions
  }

  public logToolInvocation(input: {
    readonly toolId: string
    readonly tier: CompanionToolTier | null
    readonly allowed: boolean
    readonly reason: ToolAuthorizationReason
    readonly requestedByModel?: boolean
    readonly userApproved?: boolean
    readonly externalConsentGranted?: boolean
    readonly payloadSummary?: string
  }): CompanionToolAuditEntry {
    const id = `taudit_${crypto.randomUUID().slice(0, 12)}`
    const createdAt = new Date().toISOString()
    this.db
      .prepare(
        `INSERT INTO companion_tool_audit (
          id, tool_id, tier, allowed, reason, requested_by_model,
          user_approved, external_consent_granted, payload_summary, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.toolId,
        input.tier,
        input.allowed ? 1 : 0,
        input.reason,
        input.requestedByModel ? 1 : 0,
        input.userApproved ? 1 : 0,
        input.externalConsentGranted ? 1 : 0,
        input.payloadSummary ?? null,
        createdAt
      )

    return {
      id,
      toolId: input.toolId,
      tier: input.tier,
      allowed: input.allowed,
      reason: input.reason,
      requestedByModel: Boolean(input.requestedByModel),
      userApproved: Boolean(input.userApproved),
      externalConsentGranted: Boolean(input.externalConsentGranted),
      ...(input.payloadSummary !== undefined ? { payloadSummary: input.payloadSummary } : {}),
      createdAt,
    }
  }

  public listToolAudit(limit = 50): readonly CompanionToolAuditEntry[] {
    const rows = this.db
      .prepare(`SELECT * FROM companion_tool_audit ORDER BY created_at DESC LIMIT ?`)
      .all(Math.max(1, Math.min(200, Math.floor(limit)))) as Record<string, unknown>[]
    return rows.map((r) => ({
      id: String(r.id),
      toolId: String(r.tool_id),
      tier: r.tier != null ? (String(r.tier) as CompanionToolTier) : null,
      allowed: Number(r.allowed) === 1,
      reason: String(r.reason) as ToolAuthorizationReason,
      requestedByModel: Number(r.requested_by_model) === 1,
      userApproved: Number(r.user_approved) === 1,
      externalConsentGranted: Number(r.external_consent_granted) === 1,
      ...(r.payload_summary != null ? { payloadSummary: String(r.payload_summary) } : {}),
      createdAt: String(r.created_at),
    }))
  }
}
