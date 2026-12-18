/**
 * Portolan — Local Profile & Personal Compass Modal (Product Evolution 016)
 *
 * Provides:
 * - Local profile switching & creation (each profile has its own isolated SQLite dataRoot).
 * - Optional, editable, resettable Personal Compass (educational identity, separated
 *   existing knowledge / learning interests / goal-required skills, goals, opt-in toggle).
 * - Zero forced onboarding, zero fake cloud login, zero decorative sync toggles.
 */

import React, { useState, useEffect, useCallback } from 'react'
import {
  PORTOLAN_THEMES,
  DEFAULT_APPEARANCE_PREFERENCES,
  type AppearancePreferences,
  type FolioThemeTokens,
  type PortolanThemeId,
} from '../studio/telemetryCodexTokens.js'
import { getDesktopBridge } from '../../bridge.js'
import { PortolanCheckbox } from '../ui/index.js'
import type { LocalProfileRecord } from '@gravitas/core'
import type {
  PersonalCompassProfile,
  CompassCertainty,
  CompassGoalType,
} from '../../../compass/personalCompassStorage.js'
import { Compass, User, Plus, RotateCcw, Download, X, Check } from 'lucide-react'
import { LearningEvidencePanel } from './LearningEvidencePanel.js'
import { AiProviderSettingsPanel } from '../ai/AiProviderSettingsPanel.js'

export interface PersonalCompassModalProps {
  readonly isOpen: boolean
  readonly tokens: FolioThemeTokens
  readonly onSelectTheme?: (themeId: PortolanThemeId) => void
  readonly reducedMotion?: boolean
  readonly onToggleReducedMotion?: (next: boolean) => void
  readonly appearancePrefs?: AppearancePreferences
  readonly onUpdateAppearancePrefs?: (patch: Partial<AppearancePreferences>) => void
  readonly onResetAppearanceDefaults?: () => void
  readonly onResetWorkspaceLayouts?: () => void
  readonly onClose: () => void
  readonly onProfileSwitched?: () => void
}

function splitCsv(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

export const PersonalCompassModal: React.FC<PersonalCompassModalProps> = ({
  isOpen,
  tokens,
  onSelectTheme,
  reducedMotion = false,
  onToggleReducedMotion,
  appearancePrefs = DEFAULT_APPEARANCE_PREFERENCES,
  onUpdateAppearancePrefs,
  onResetAppearanceDefaults,
  onResetWorkspaceLayouts,
  onClose,
  onProfileSwitched,
}) => {
  const [profiles, setProfiles] = useState<readonly LocalProfileRecord[]>([])
  const [activeProfile, setActiveProfile] = useState<LocalProfileRecord | null>(null)
  const [newProfileName, setNewProfileName] = useState('')
  const [compass, setCompass] = useState<PersonalCompassProfile | null>(null)

  const [institution, setInstitution] = useState('')
  const [preferredName, setPreferredName] = useState('')
  const [university, setUniversity] = useState('')
  const [programme, setProgramme] = useState('')
  const [degree, setDegree] = useState('')
  const [branch, setBranch] = useState('')
  const [engineeringDomain, setEngineeringDomain] = useState('')
  const [year, setYear] = useState('')
  const [semester, setSemester] = useState('')
  const [programmingLanguages, setProgrammingLanguages] = useState('')
  const [activeProjects, setActiveProjects] = useState('')
  const [currentCourses, setCurrentCourses] = useState('')
  const [resourcePreferences, setResourcePreferences] = useState('')
  const [weeklyAvailableHours, setWeeklyAvailableHours] = useState('')
  const [existingKnowledge, setExistingKnowledge] = useState('')
  const [learningInterests, setLearningInterests] = useState('')
  const [goalRequiredSkills, setGoalRequiredSkills] = useState('')
  const [goalTitle, setGoalTitle] = useState('')
  const [goalType, setGoalType] = useState<CompassGoalType>('GENERAL_LEARNING')
  const [certainty, setCertainty] = useState<CompassCertainty>('EXPLORING')
  const [personalizationEnabled, setPersonalizationEnabled] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'COMPASS' | 'EVIDENCE' | 'AI_GATEWAY' | 'APPEARANCE'>('COMPASS')

  const loadData = useCallback(async () => {
    const bridge = getDesktopBridge()
    if (!bridge) return
    try {
      if (bridge.listLocalProfiles) {
        setProfiles(await bridge.listLocalProfiles())
      }
      if (bridge.getActiveLocalProfile) {
        setActiveProfile(await bridge.getActiveLocalProfile())
      }
      if (bridge.getPersonalCompass) {
        const c = await bridge.getPersonalCompass()
        setCompass(c)
        setInstitution(c.institution || '')
        setPreferredName(c.preferredName || '')
        setUniversity(c.university || '')
        setProgramme(c.programme || '')
        setDegree(c.degree || '')
        setBranch(c.branch || '')
        setEngineeringDomain(c.engineeringDomain || '')
        setYear(c.year || '')
        setSemester(c.semester || '')
        setProgrammingLanguages((c.programmingLanguages || []).join(', '))
        setActiveProjects((c.activeProjects || []).join(', '))
        setCurrentCourses((c.currentCourses || []).map((x: any) => `${x.code ? `${x.code}: ` : ''}${x.title || ''}`).join(', '))
        setResourcePreferences((c.resourcePreferences?.preferredFormats || []).join(', '))
        setWeeklyAvailableHours(c.weeklyAvailableHours ? String(c.weeklyAvailableHours) : '')
        setExistingKnowledge(c.existingKnowledge.join(', '))
        setLearningInterests(c.learningInterests.join(', '))
        setGoalRequiredSkills(c.goalRequiredSkills.join(', '))
        setGoalTitle(c.goals[0]?.title || '')
        setGoalType(c.goals[0]?.goalType || 'GENERAL_LEARNING')
        setCertainty(c.careerCertainty || 'EXPLORING')
        setPersonalizationEnabled(c.personalizationEnabled)
      }
    } catch (err: any) {
      setStatusMessage(err?.message || 'Failed to load profile settings.')
    }
  }, [])

  useEffect(() => {
    if (isOpen) {
      setStatusMessage(null)
      void loadData()
    }
  }, [isOpen, loadData])

  if (!isOpen) return null

  const handleCreateProfile = async () => {
    const bridge = getDesktopBridge()
    if (!bridge?.createLocalProfile || !newProfileName.trim()) return
    try {
      const created = await bridge.createLocalProfile({ displayName: newProfileName.trim() })
      setNewProfileName('')
      if (bridge.switchLocalProfile) {
        await bridge.switchLocalProfile(created.id)
        onProfileSwitched?.()
      }
      await loadData()
      setStatusMessage(`Switched to new isolated local profile "${created.displayName}".`)
    } catch (err: any) {
      setStatusMessage(err?.message || 'Failed to create local profile.')
    }
  }

  const handleSwitchProfile = async (profileId: string) => {
    const bridge = getDesktopBridge()
    if (!bridge?.switchLocalProfile) return
    try {
      const switched = await bridge.switchLocalProfile(profileId)
      await loadData()
      onProfileSwitched?.()
      setStatusMessage(`Switched to local profile "${switched.displayName}".`)
    } catch (err: any) {
      setStatusMessage(err?.message || 'Failed to switch profile.')
    }
  }

  const handleSaveCompass = async () => {
    const bridge = getDesktopBridge()
    if (!bridge?.savePersonalCompass) return
    try {
      const saved = await bridge.savePersonalCompass({
        institution: institution || null,
        preferredName: preferredName || null,
        university: university || null,
        programme: programme || null,
        degree: degree || null,
        branch: branch || null,
        engineeringDomain: engineeringDomain || null,
        year: year || null,
        semester: semester || null,
        programmingLanguages: splitCsv(programmingLanguages),
        activeProjects: splitCsv(activeProjects),
        currentCourses: splitCsv(currentCourses).map((entry, idx) => {
          const [code, ...rest] = entry.split(':')
          const hasColon = rest.length > 0
          return {
            id: `course_${idx + 1}`,
            code: hasColon ? code.trim() : undefined,
            title: hasColon ? rest.join(':').trim() : entry.trim(),
          }
        }),
        resourcePreferences: {
          preferredFormats: splitCsv(resourcePreferences).map((s) => s.toUpperCase() as any),
        },
        weeklyAvailableHours: weeklyAvailableHours.trim() ? Number(weeklyAvailableHours) || null : null,
        existingKnowledge: splitCsv(existingKnowledge),
        learningInterests: splitCsv(learningInterests),
        goalRequiredSkills: splitCsv(goalRequiredSkills),
        goals: goalTitle.trim()
          ? [{ id: compass?.goals[0]?.id || 'goal_primary', goalType, title: goalTitle.trim() }]
          : [],
        careerCertainty: certainty,
        personalizationEnabled,
        onboardingSkipped: false,
      })
      setCompass(saved)
      setStatusMessage('Personal Compass saved locally.')
    } catch (err: any) {
      setStatusMessage(err?.message || 'Failed to save Personal Compass.')
    }
  }

  const handleResetCompass = async () => {
    const bridge = getDesktopBridge()
    if (!bridge?.resetPersonalCompass) return
    try {
      await bridge.resetPersonalCompass('ALL')
      await loadData()
      setStatusMessage('Personal Compass reset to empty defaults.')
    } catch (err: any) {
      setStatusMessage(err?.message || 'Failed to reset Personal Compass.')
    }
  }

  const handleExport = async () => {
    const bridge = getDesktopBridge()
    if (!bridge?.exportPersonalCompass) return
    try {
      const json = await bridge.exportPersonalCompass()
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(json)
      }
      setStatusMessage('Personal Compass JSON copied to clipboard.')
    } catch {
      setStatusMessage('Export ready.')
    }
  }

  return (
    <div
      id="portolan-compass-modal"
      role="dialog"
      aria-label="Local Profile and Personal Compass"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(6, 8, 10, 0.78)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 80,
        padding: '24px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '680px',
          maxHeight: '88vh',
          overflowY: 'auto',
          backgroundColor: tokens.bgSurface,
          border: `1px solid ${tokens.borderMuted}`,
          borderRadius: '10px',
          padding: '20px 24px',
          color: tokens.textPrimary,
          fontFamily: tokens.fontSans,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Compass size={18} color={tokens.accentBrass} />
            <span style={{ fontWeight: 700, fontSize: '15px' }}>Student Profile & Personal Compass</span>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Personal Compass"
            style={{ background: 'none', border: 'none', color: tokens.textMuted, cursor: 'pointer' }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', marginBottom: '14px', borderBottom: `1px solid ${tokens.borderHairline}`, paddingBottom: '8px' }}>
          <button
            type="button"
            onClick={() => setActiveTab('COMPASS')}
            style={{
              padding: '5px 10px',
              borderRadius: '6px',
              border: activeTab === 'COMPASS' ? `1px solid ${tokens.accentBrass}` : `1px solid ${tokens.borderMuted}`,
              backgroundColor: activeTab === 'COMPASS' ? tokens.accentBrassLight : 'transparent',
              color: activeTab === 'COMPASS' ? tokens.accentBrass : tokens.textSecondary,
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Profile & Passport
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('EVIDENCE')}
            style={{
              padding: '5px 10px',
              borderRadius: '6px',
              border: activeTab === 'EVIDENCE' ? `1px solid ${tokens.accentBrass}` : `1px solid ${tokens.borderMuted}`,
              backgroundColor: activeTab === 'EVIDENCE' ? tokens.accentBrassLight : 'transparent',
              color: activeTab === 'EVIDENCE' ? tokens.accentBrass : tokens.textSecondary,
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Learning Evidence
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('AI_GATEWAY')}
            style={{
              padding: '5px 10px',
              borderRadius: '6px',
              border: activeTab === 'AI_GATEWAY' ? `1px solid ${tokens.accentBrass}` : `1px solid ${tokens.borderMuted}`,
              backgroundColor: activeTab === 'AI_GATEWAY' ? tokens.accentBrassLight : 'transparent',
              color: activeTab === 'AI_GATEWAY' ? tokens.accentBrass : tokens.textSecondary,
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            AI Providers
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('APPEARANCE')}
            style={{
              padding: '5px 10px',
              borderRadius: '6px',
              border: activeTab === 'APPEARANCE' ? `1px solid ${tokens.accentBrass}` : `1px solid ${tokens.borderMuted}`,
              backgroundColor: activeTab === 'APPEARANCE' ? tokens.accentBrassLight : 'transparent',
              color: activeTab === 'APPEARANCE' ? tokens.accentBrass : tokens.textSecondary,
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Appearance
          </button>
        </div>

        {activeTab === 'EVIDENCE' ? (
          <LearningEvidencePanel tokens={tokens} />
        ) : activeTab === 'AI_GATEWAY' ? (
          <AiProviderSettingsPanel tokens={tokens} />
        ) : activeTab === 'APPEARANCE' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ fontSize: '12.5px', color: tokens.textSecondary }}>
              Choose one of Portolan&apos;s four themes and configure motion &amp; reading comfort.
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              {(
                [
                  { id: 'celestial-astrolabe', name: 'Celestial Astrolabe', desc: 'Signature Dark (#0B101B)' },
                  { id: 'archival-portolan', name: 'Archival Portolan', desc: 'Signature Light (#FAF6EC)' },
                  { id: 'obsidian-black', name: 'Obsidian Black', desc: 'Professional Dark (#000000)' },
                  { id: 'paper-white', name: 'Paper White', desc: 'Professional Light (#FFFFFF)' },
                ] as const
              ).map((item) => {
                const t = PORTOLAN_THEMES[item.id]
                const selected = tokens.themeId === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-theme-option={item.id}
                    onClick={() => onSelectTheme?.(item.id)}
                    style={{
                      padding: '12px',
                      borderRadius: '8px',
                      border: `2px solid ${selected ? t.accentBrass : t.borderMuted}`,
                      backgroundColor: t.bgMain,
                      color: t.textPrimary,
                      textAlign: 'left',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                    }}
                  >
                    <span style={{ fontWeight: 700, fontSize: '13px' }}>{item.name}</span>
                    <span style={{ fontSize: '11px', color: t.textSecondary }}>{item.desc}</span>
                  </button>
                )
              })}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: tokens.textSecondary }}>
                <span>Theme Mode</span>
                <select
                  aria-label="Theme mode"
                  value={appearancePrefs.themeMode}
                  onChange={(e) => onUpdateAppearancePrefs?.({ themeMode: e.target.value as AppearancePreferences['themeMode'] })}
                  style={{ padding: '6px 8px', borderRadius: '6px', border: `1px solid ${tokens.borderMuted}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }}
                >
                  <option value="manual">Manual</option>
                  <option value="system">Follow System (Light / Dark)</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: tokens.textSecondary }}>
                <span>Code Editor Theme</span>
                <select
                  aria-label="Code editor theme"
                  value={appearancePrefs.editorTheme}
                  onChange={(e) => onUpdateAppearancePrefs?.({ editorTheme: e.target.value as AppearancePreferences['editorTheme'] })}
                  style={{ padding: '6px 8px', borderRadius: '6px', border: `1px solid ${tokens.borderMuted}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }}
                >
                  <option value="match">Match Workspace Theme</option>
                  <option value="dark">Always Dark</option>
                  <option value="light">Always Light</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: tokens.textSecondary }}>
                <span>Reading Font Scale ({appearancePrefs.fontSizeScale.toFixed(2)}x)</span>
                <input
                  type="range"
                  min={0.85}
                  max={1.3}
                  step={0.05}
                  value={appearancePrefs.fontSizeScale}
                  onChange={(e) => onUpdateAppearancePrefs?.({ fontSizeScale: Number(e.target.value) })}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: tokens.textSecondary }}>
                <span>Reading Line Height ({appearancePrefs.readingLineHeight.toFixed(2)})</span>
                <input
                  type="range"
                  min={1.4}
                  max={2.0}
                  step={0.05}
                  value={appearancePrefs.readingLineHeight}
                  onChange={(e) => onUpdateAppearancePrefs?.({ readingLineHeight: Number(e.target.value) })}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: tokens.textSecondary }}>
                <span>Editor Font Size ({appearancePrefs.editorFontSize}px)</span>
                <input
                  type="range"
                  min={11}
                  max={18}
                  step={0.5}
                  value={appearancePrefs.editorFontSize}
                  onChange={(e) => onUpdateAppearancePrefs?.({ editorFontSize: Number(e.target.value) })}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: tokens.textSecondary }}>
                <span>UI Density</span>
                <select
                  aria-label="UI density"
                  value={appearancePrefs.uiDensity}
                  onChange={(e) => onUpdateAppearancePrefs?.({ uiDensity: e.target.value as AppearancePreferences['uiDensity'] })}
                  style={{ padding: '6px 8px', borderRadius: '6px', border: `1px solid ${tokens.borderMuted}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }}
                >
                  <option value="compact">Compact</option>
                  <option value="comfortable">Comfortable</option>
                  <option value="spacious">Spacious</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: tokens.textSecondary }}>
                <span>Decoration Intensity</span>
                <select
                  aria-label="Decoration intensity"
                  value={appearancePrefs.decorationIntensity}
                  onChange={(e) => onUpdateAppearancePrefs?.({ decorationIntensity: e.target.value as AppearancePreferences['decorationIntensity'] })}
                  style={{ padding: '6px 8px', borderRadius: '6px', border: `1px solid ${tokens.borderMuted}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }}
                >
                  <option value="minimal">Minimal</option>
                  <option value="balanced">Balanced</option>
                  <option value="rich">Rich</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: tokens.textSecondary }}>
                <span>Animation Mode</span>
                <select
                  aria-label="Animation mode"
                  value={appearancePrefs.animationMode}
                  onChange={(e) => {
                    const nextMode = e.target.value as AppearancePreferences['animationMode']
                    const nextReduced = nextMode !== 'full'
                    onToggleReducedMotion?.(nextReduced)
                    onUpdateAppearancePrefs?.({ animationMode: nextMode, reducedMotion: nextReduced })
                  }}
                  style={{ padding: '6px 8px', borderRadius: '6px', border: `1px solid ${tokens.borderMuted}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }}
                >
                  <option value="full">Full (Calibrated)</option>
                  <option value="reduced">Reduced</option>
                  <option value="disabled">Disabled</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: tokens.textSecondary }}>
                <span>Meridian Companion Mode</span>
                <select
                  aria-label="Meridian mode"
                  value={appearancePrefs.meridianMode}
                  onChange={(e) => onUpdateAppearancePrefs?.({ meridianMode: e.target.value as AppearancePreferences['meridianMode'] })}
                  style={{ padding: '6px 8px', borderRadius: '6px', border: `1px solid ${tokens.borderMuted}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }}
                >
                  <option value="animated">Animated (Contextual)</option>
                  <option value="static">Static</option>
                  <option value="hidden">Hidden / Quiet</option>
                </select>
              </label>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <PortolanCheckbox
                size="sm"
                accent="brass"
                checked={reducedMotion}
                onChange={(checked) => {
                  onToggleReducedMotion?.(checked)
                  onUpdateAppearancePrefs?.({
                    reducedMotion: checked,
                    animationMode: checked ? 'reduced' : 'full',
                  })
                }}
                label={<span style={{ fontSize: '12.5px', color: tokens.textPrimary }}>Reduce animations &amp; character motion</span>}
              />
              <PortolanCheckbox
                size="sm"
                accent="brass"
                checked={appearancePrefs.sidebarCollapsedDefault}
                onChange={(checked) => onUpdateAppearancePrefs?.({ sidebarCollapsedDefault: checked })}
                label={<span style={{ fontSize: '12.5px', color: tokens.textPrimary }}>Collapse navigation rail by default</span>}
              />
              <PortolanCheckbox
                size="sm"
                accent="brass"
                checked={appearancePrefs.decorativeIllustrations}
                onChange={(checked) => onUpdateAppearancePrefs?.({ decorativeIllustrations: checked })}
                label={<span style={{ fontSize: '12.5px', color: tokens.textPrimary }}>Show decorative Folio illustrations</span>}
              />
              <PortolanCheckbox
                size="sm"
                accent="brass"
                checked={appearancePrefs.lowMemoryMode}
                onChange={(checked) => onUpdateAppearancePrefs?.({ lowMemoryMode: checked })}
                label={<span style={{ fontSize: '12.5px', color: tokens.textPrimary }}>Low-memory mode (defer heavy background caches)</span>}
              />
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', paddingTop: '8px', borderTop: `1px solid ${tokens.borderHairline}` }}>
              <button
                type="button"
                onClick={() => {
                  onResetWorkspaceLayouts?.()
                  setStatusMessage('Workspace split layouts reset to defaults.')
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: 'transparent',
                  color: tokens.textSecondary,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                <RotateCcw size={13} />
                <span>Reset workspace layouts</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onResetAppearanceDefaults) {
                    onResetAppearanceDefaults()
                  } else {
                    onUpdateAppearancePrefs?.({ ...DEFAULT_APPEARANCE_PREFERENCES })
                  }
                  onToggleReducedMotion?.(DEFAULT_APPEARANCE_PREFERENCES.reducedMotion)
                  setStatusMessage('Appearance preferences restored to defaults.')
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: 'transparent',
                  color: tokens.textSecondary,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                <RotateCcw size={13} />
                <span>Restore appearance defaults</span>
              </button>
            </div>
          </div>
        ) : (
          <>

        <div style={{ fontSize: '11.5px', color: tokens.textMuted, marginBottom: '16px' }}>
          User-Provided • Local-First SQLite • Optional &amp; Editable • No Cloud Account Required
        </div>

        {statusMessage && (
          <div
            style={{
              marginBottom: '12px',
              padding: '8px 12px',
              borderRadius: '6px',
              backgroundColor: tokens.accentTelemetryBg,
              border: `1px solid ${tokens.accentTelemetry}`,
              fontSize: '12px',
              color: tokens.textPrimary,
            }}
          >
            {statusMessage}
          </div>
        )}

        {/* Local Profiles Section */}
        <section style={{ marginBottom: '18px', padding: '12px', borderRadius: '8px', backgroundColor: tokens.bgElevated, border: `1px solid ${tokens.borderHairline}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, marginBottom: '8px' }}>
            <User size={14} color={tokens.accentTelemetry} />
            <span>Local Profiles (Physically Isolated Databases)</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
            {profiles.map((p) => {
              const isActive = activeProfile?.id === p.id
              return (
                <button
                  key={p.id}
                  onClick={() => handleSwitchProfile(p.id)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '5px',
                    fontSize: '11.5px',
                    cursor: 'pointer',
                    border: `1px solid ${isActive ? tokens.accentBrass : tokens.borderHairline}`,
                    backgroundColor: isActive ? tokens.accentBrassLight : tokens.bgMain,
                    color: isActive ? tokens.accentBrass : tokens.textSecondary,
                  }}
                >
                  {p.displayName} {isActive ? '(Active)' : ''}
                </button>
              )
            })}
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              type="text"
              value={newProfileName}
              onChange={(e) => setNewProfileName(e.target.value)}
              placeholder="New local profile name..."
              style={{
                flex: 1,
                padding: '6px 10px',
                borderRadius: '5px',
                border: `1px solid ${tokens.borderHairline}`,
                backgroundColor: tokens.bgMain,
                color: tokens.textPrimary,
                fontSize: '12px',
              }}
            />
            <button
              onClick={handleCreateProfile}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 12px',
                borderRadius: '5px',
                border: 'none',
                backgroundColor: tokens.accentBrass,
                color: tokens.textOnAccent,
                fontWeight: 600,
                fontSize: '12px',
                cursor: 'pointer',
              }}
            >
              <Plus size={13} />
              <span>Create &amp; Switch</span>
            </button>
          </div>
        </section>

        {/* Personal Compass Form */}
        <section style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
          <input value={preferredName} onChange={(e) => setPreferredName(e.target.value)} placeholder="Preferred Name (optional)" style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }} />
          <input value={programme} onChange={(e) => setProgramme(e.target.value)} placeholder="Programme (e.g. B.Tech CSE)" style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }} />
          <input value={degree} onChange={(e) => setDegree(e.target.value)} placeholder="Degree (e.g. B.Tech)" style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }} />
          <input value={engineeringDomain} list="portolan-domain-presets" onChange={(e) => setEngineeringDomain(e.target.value)} placeholder="Engineering Discipline (e.g. CSE, ECE, Mechanical)" style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }} />
          <datalist id="portolan-domain-presets">
            <option value="CSE" />
            <option value="AI/ML" />
            <option value="Data Science" />
            <option value="IoT" />
            <option value="ECE" />
            <option value="Mechanical" />
            <option value="Civil" />
            <option value="Interdisciplinary" />
          </datalist>
          <input value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="Specialization / Branch (optional)" style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }} />
          <input value={year} onChange={(e) => setYear(e.target.value)} placeholder="Year (e.g. 2nd Year)" style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }} />
          <input value={semester} onChange={(e) => setSemester(e.target.value)} placeholder="Semester (e.g. Semester 4)" style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }} />
          <input value={weeklyAvailableHours} type="number" min={1} max={100} onChange={(e) => setWeeklyAvailableHours(e.target.value)} placeholder="Study Hours / Week (optional)" style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }} />
          <input value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="Institution / College (optional)" style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }} />
          <input value={university} onChange={(e) => setUniversity(e.target.value)} placeholder="University (optional)" style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }} />
        </section>

        <section style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px' }}>
          <input value={programmingLanguages} onChange={(e) => setProgrammingLanguages(e.target.value)} placeholder="Languages / Tools (optional, comma-separated, e.g. Python, MATLAB, CAD)" style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }} />
          <input value={activeProjects} onChange={(e) => setActiveProjects(e.target.value)} placeholder="Active Projects (optional, comma-separated)" style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }} />
          <input value={currentCourses} onChange={(e) => setCurrentCourses(e.target.value)} placeholder="Current Courses (optional, comma-separated, e.g. CS301, MA202)" style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }} />
          <input value={resourcePreferences} onChange={(e) => setResourcePreferences(e.target.value)} placeholder="Resource Preferences (optional, comma-separated, e.g. PDFs, MIT OCW, Textbooks)" style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }} />
          <input value={existingKnowledge} onChange={(e) => setExistingKnowledge(e.target.value)} placeholder="Existing Knowledge (comma-separated, e.g. C++, Python, Arrays)" style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }} />
          <input value={learningInterests} onChange={(e) => setLearningInterests(e.target.value)} placeholder="Learning Interests (comma-separated, e.g. AI/ML, Distributed Systems)" style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }} />
          <input value={goalRequiredSkills} onChange={(e) => setGoalRequiredSkills(e.target.value)} placeholder="Goal-Required Skills (comma-separated, e.g. DBMS, System Design, DSA)" style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
            <input value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} placeholder="Primary Goal (optional)" style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }} />
            <select aria-label="Primary learning goal" value={goalType} onChange={(e) => setGoalType(e.target.value as CompassGoalType)} style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }}>
              <option value="GENERAL_LEARNING">General Learning</option>
              <option value="PLACEMENTS">Placements</option>
              <option value="GATE">GATE / Competitive Exam</option>
              <option value="PRIVATE_EMPLOYMENT">Private-Sector Employment</option>
              <option value="RESEARCH">Research</option>
              <option value="HIGHER_STUDIES">Higher Studies</option>
              <option value="ENTREPRENEURSHIP">Entrepreneurship</option>
              <option value="PERSONAL_PROJECT">Personal Project</option>
            </select>
            <select aria-label="Goal certainty" value={certainty} onChange={(e) => setCertainty(e.target.value as CompassCertainty)} style={{ padding: '7px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12px' }}>
              <option value="EXPLORING">Exploring</option>
              <option value="LEANING">Leaning Towards</option>
              <option value="DECIDED">Decided</option>
              <option value="UNDECIDED">Undecided</option>
            </select>
          </div>
        </section>

        <div style={{ marginBottom: '16px' }}>
          <PortolanCheckbox
            size="sm"
            accent="brass"
            checked={personalizationEnabled}
            onChange={setPersonalizationEnabled}
            label={
              <span style={{ fontSize: '12px', color: tokens.textPrimary }}>
                Opt-in: Use Personal Compass context in Socratic Sessions (never overrides citations or guardrails)
              </span>
            }
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button onClick={handleResetCompass} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: 'transparent', color: tokens.accentDanger, fontSize: '12px', cursor: 'pointer' }}>
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>
            <button onClick={handleExport} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: 'transparent', color: tokens.textSecondary, fontSize: '12px', cursor: 'pointer' }}>
              <Download size={13} />
              <span>Export JSON</span>
            </button>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button onClick={onClose} style={{ padding: '6px 12px', borderRadius: '5px', border: `1px solid ${tokens.borderHairline}`, backgroundColor: 'transparent', color: tokens.textSecondary, fontSize: '12px', cursor: 'pointer' }}>
              Skip / Close
            </button>
            <button onClick={handleSaveCompass} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 14px', borderRadius: '6px', border: 'none', backgroundColor: tokens.accentBrass, color: tokens.textOnAccent, fontWeight: 600, fontSize: '12px', cursor: 'pointer' }}>
              <Check size={14} />
              <span>Save Compass</span>
            </button>
          </div>
        </div>
        </>
        )}
      </div>
    </div>
  )
}
