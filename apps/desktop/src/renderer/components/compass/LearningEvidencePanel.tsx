import React, { useEffect, useState, useCallback } from 'react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import { getDesktopBridge } from '../../bridge.js'
import type {
  DemonstratedAbility,
  LearningEvidenceLevel,
  SkillEvidenceSummary,
} from '@portolan/domain'
import { AlertTriangle, RotateCcw, Edit3, CheckCircle2 } from 'lucide-react'

const EVIDENCE_LEVELS: readonly LearningEvidenceLevel[] = [
  'EXPOSED',
  'RECOGNIZED',
  'RECALLED',
  'GUIDED_SOLVED',
  'INDEPENDENTLY_DEMONSTRATED',
  'EXPLAINED',
  'RETAINED',
  'APPLIED_UNFAMILIAR',
]

export interface LearningEvidencePanelProps {
  readonly tokens: FolioThemeTokens
}

export const LearningEvidencePanel: React.FC<LearningEvidencePanelProps> = ({ tokens }) => {
  const [summaries, setSummaries] = useState<readonly SkillEvidenceSummary[]>([])
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null)
  const [abilities, setAbilities] = useState<readonly DemonstratedAbility[]>([])
  const [overrideLevel, setOverrideLevel] = useState<LearningEvidenceLevel>('EXPOSED')
  const [overrideReason, setOverrideReason] = useState('')
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    const bridge = getDesktopBridge()
    if (!bridge?.listSkillEvidence) return
    try {
      const list = await bridge.listSkillEvidence()
      setSummaries(list)
    } catch (err: any) {
      setStatusMessage(err?.message || 'Failed to load learning evidence.')
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const loadSkillDetails = async (skillId: string) => {
    setSelectedSkillId(skillId)
    const bridge = getDesktopBridge()
    if (!bridge?.listSkillAbilities) return
    try {
      const rows = await bridge.listSkillAbilities(skillId)
      setAbilities(rows)
    } catch {}
  }

  const handleOverride = async (skillId: string) => {
    const bridge = getDesktopBridge()
    if (!bridge?.overrideSkillEvidence || !overrideReason.trim()) return
    try {
      await bridge.overrideSkillEvidence({
        skillId,
        overriddenLevel: overrideLevel,
        reason: overrideReason.trim(),
      })
      setOverrideReason('')
      setStatusMessage(`Recorded reversible override for ${skillId}.`)
      await refresh()
    } catch (err: any) {
      setStatusMessage(err?.message || 'Failed to save override.')
    }
  }

  const handleRevert = async (overrideId: string) => {
    const bridge = getDesktopBridge()
    if (!bridge?.revertEvidenceOverride) return
    try {
      await bridge.revertEvidenceOverride(overrideId)
      setStatusMessage('Reverted override; restored verified evidence level.')
      await refresh()
    } catch (err: any) {
      setStatusMessage(err?.message || 'Failed to revert override.')
    }
  }

  if (summaries.length === 0) {
    return (
      <div
        id="learning-evidence-empty"
        style={{
          padding: '24px',
          borderRadius: '8px',
          border: `1px solid ${tokens.borderHairline}`,
          backgroundColor: tokens.bgMain,
          color: tokens.textSecondary,
          fontSize: '12.5px',
        }}
      >
        <div style={{ fontWeight: 600, color: tokens.textPrimary, marginBottom: '6px' }}>
          No verified learning evidence recorded yet
        </div>
        <div>
          Review flashcards, complete unassisted assessments, or log study demonstrations to build
          your transparent, user-correctable evidence ledger.
        </div>
      </div>
    )
  }

  return (
    <div id="learning-evidence-panel" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {statusMessage && (
        <div
          role="status"
          style={{
            padding: '8px 10px',
            borderRadius: '6px',
            backgroundColor: tokens.bgMain,
            border: `1px solid ${tokens.borderMuted}`,
            fontSize: '11.5px',
            color: tokens.textSecondary,
          }}
        >
          {statusMessage}
        </div>
      )}

      {summaries.map((item) => (
        <div
          key={item.skillId}
          style={{
            padding: '12px',
            borderRadius: '8px',
            border: `1px solid ${tokens.borderHairline}`,
            backgroundColor: tokens.bgMain,
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <div>
              <span style={{ fontWeight: 600, fontSize: '13px', color: tokens.textPrimary }}>
                {item.skillName}
              </span>
              <span style={{ marginLeft: '8px', fontSize: '11px', color: tokens.textMuted }}>
                {item.domain} • {item.attemptCount} attempts ({item.unassistedPassCount} unassisted)
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span
                style={{
                  fontSize: '10.5px',
                  fontFamily: tokens.fontMono,
                  padding: '2px 7px',
                  borderRadius: '4px',
                  border: `1px solid ${tokens.borderMuted}`,
                  color: tokens.accentBrass,
                }}
              >
                {item.effectiveLevel}
              </span>
              {item.activeOverride && (
                <span style={{ fontSize: '10px', color: tokens.textMuted }}>
                  (Verified: {item.verifiedLevel})
                </span>
              )}
            </div>
          </div>

          {item.crutchVelocityDetected && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '11px',
                color: '#E76F51',
              }}
            >
              <AlertTriangle size={13} />
              <span>
                High assisted accuracy with low delayed unassisted recall — try an unassisted review.
              </span>
            </div>
          )}

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => void loadSkillDetails(item.skillId)}
              style={{
                padding: '4px 8px',
                borderRadius: '5px',
                border: `1px solid ${tokens.borderMuted}`,
                backgroundColor: tokens.bgSurface,
                color: tokens.textSecondary,
                fontSize: '11px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <Edit3 size={11} /> Inspect & Correct
            </button>
            {item.activeOverride && (
              <button
                type="button"
                onClick={() => void handleRevert(item.activeOverride!.id)}
                style={{
                  padding: '4px 8px',
                  borderRadius: '5px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: tokens.bgSurface,
                  color: tokens.textSecondary,
                  fontSize: '11px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <RotateCcw size={11} /> Revert Override
              </button>
            )}
          </div>

          {selectedSkillId === item.skillId && (
            <div
              style={{
                marginTop: '6px',
                paddingTop: '8px',
                borderTop: `1px solid ${tokens.borderHairline}`,
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ fontSize: '11px', color: tokens.textMuted }}>
                Recent evidence events ({abilities.length}):
              </div>
              {abilities.slice(0, 5).map((ev) => (
                <div
                  key={ev.id}
                  style={{
                    fontSize: '11px',
                    color: tokens.textSecondary,
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  <span>
                    <CheckCircle2 size={11} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                    {ev.sourceKind} • {ev.evidenceLevel} • {ev.outcome} (Assist L{ev.assistanceLevel})
                  </span>
                  <span style={{ color: tokens.textMuted }}>{ev.verifiedAt.slice(0, 10)}</span>
                </div>
              ))}

              <div style={{ display: 'flex', gap: '6px', marginTop: '4px', flexWrap: 'wrap' }}>
                <select
                  aria-label="Override evidence level"
                  value={overrideLevel}
                  onChange={(e) => setOverrideLevel(e.target.value as LearningEvidenceLevel)}
                  style={{
                    padding: '4px 6px',
                    borderRadius: '5px',
                    border: `1px solid ${tokens.borderMuted}`,
                    backgroundColor: tokens.bgSurface,
                    color: tokens.textPrimary,
                    fontSize: '11px',
                  }}
                >
                  {EVIDENCE_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Reason for correction..."
                  aria-label="Reason for evidence override"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  style={{
                    flex: 1,
                    minWidth: '140px',
                    padding: '4px 8px',
                    borderRadius: '5px',
                    border: `1px solid ${tokens.borderMuted}`,
                    backgroundColor: tokens.bgSurface,
                    color: tokens.textPrimary,
                    fontSize: '11px',
                  }}
                />
                <button
                  type="button"
                  onClick={() => void handleOverride(item.skillId)}
                  disabled={!overrideReason.trim()}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '5px',
                    border: 'none',
                    backgroundColor: tokens.accentBrass,
                    color: '#101214',
                    fontWeight: 600,
                    fontSize: '11px',
                    cursor: overrideReason.trim() ? 'pointer' : 'not-allowed',
                  }}
                >
                  Save Correction
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
