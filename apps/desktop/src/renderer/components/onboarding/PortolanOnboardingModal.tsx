import React, { useEffect, useState } from 'react'
import { Compass, Cpu, CheckCircle2, X, Palette, Sparkles, FolderOpen } from 'lucide-react'
import {
  PORTOLAN_THEMES,
  type FolioThemeTokens,
  type PortolanThemeId,
} from '../studio/telemetryCodexTokens.js'
import { PortolanLogo } from '../brand/PortolanLogo.js'
import { MeridianAvatar } from '../brand/MeridianAvatar.js'
import { SpotlightTourOverlay } from './SpotlightTourOverlay.js'
import { getDesktopBridge } from '../../bridge.js'

export interface PortolanOnboardingModalProps {
  readonly tokens: FolioThemeTokens
  readonly isOpen: boolean
  readonly currentThemeId?: PortolanThemeId
  readonly reducedMotion?: boolean
  readonly onSelectTheme?: (themeId: PortolanThemeId) => void
  readonly onStartSpotlightTour?: () => void
  readonly onClose: () => void
  readonly onOpenCourses: () => void
  readonly onOpenLibrary: () => void
  readonly onOpenCompass: () => void
}

const THEME_LABELS: Record<PortolanThemeId, { name: string; subtitle: string }> = {
  'celestial-astrolabe': { name: 'Celestial Astrolabe', subtitle: 'Signature Dark' },
  'archival-portolan': { name: 'Archival Portolan', subtitle: 'Signature Light' },
  'obsidian-black': { name: 'Obsidian Black', subtitle: 'Professional Dark' },
  'paper-white': { name: 'Paper White', subtitle: 'Professional Light' },
}

export const PortolanOnboardingModal: React.FC<PortolanOnboardingModalProps> = ({
  tokens,
  isOpen,
  currentThemeId,
  reducedMotion = false,
  onSelectTheme,
  onStartSpotlightTour,
  onClose,
  onOpenCourses,
  onOpenCompass,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(() => {
    try {
      const saved = Number(localStorage.getItem('portolan_onboarding_step'))
      if (saved >= 1 && saved <= 6) return saved as 1 | 2 | 3 | 4 | 5 | 6
    } catch {}
    return 1
  })
  const [preferredName, setPreferredName] = useState('')
  const [domain, setDomain] = useState('')
  const [university, setUniversity] = useState('')
  const [semester, setSemester] = useState('')
  const [selectedGoals, setSelectedGoals] = useState<string[]>(['Study', 'DSA'])
  const [importedFolderPath, setImportedFolderPath] = useState<string | null>(null)
  const [syllabusText, setSyllabusText] = useState('')
  const [importStatus, setImportStatus] = useState<string | null>(null)
  const [aiStatus, setAiStatus] = useState<{ daemonAvailable: boolean; models: readonly string[] } | null>(null)
  const [showSpotlightTour, setShowSpotlightTour] = useState(false)

  useEffect(() => {
    try {
      localStorage.setItem('portolan_onboarding_step', String(step))
    } catch {}
  }, [step])

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showSpotlightTour) {
        void finish()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, showSpotlightTour])

  useEffect(() => {
    try {
      localStorage.setItem('portolan_onboarding_step', String(step))
    } catch {}
  }, [step])

  useEffect(() => {
    if (!isOpen || step !== 5) return
    const bridge = getDesktopBridge()
    if (bridge?.getLocalAiStatus) {
      bridge
        .getLocalAiStatus()
        .then((res) => setAiStatus({ daemonAvailable: res.daemonAvailable, models: res.models }))
        .catch(() => setAiStatus({ daemonAvailable: false, models: [] }))
    }
  }, [isOpen, step])

  if (!isOpen) return null

  const finish = async (saveProfile = false) => {
    if (saveProfile && (preferredName.trim() || domain.trim() || university.trim() || semester.trim())) {
      try {
        const bridge = getDesktopBridge()
        if (bridge?.savePersonalCompass) {
          await bridge.savePersonalCompass({
            preferredName: preferredName.trim() || null,
            engineeringDomain: domain.trim() || null,
            university: university.trim() || null,
            semester: semester.trim() || null,
            learningInterests: selectedGoals,
          })
        }
      } catch {}
    }
    try {
      localStorage.setItem('portolan_onboarding_done', '1')
      localStorage.removeItem('portolan_onboarding_step')
    } catch {}
    onClose()
  }

  const toggleGoal = (goal: string) => {
    setSelectedGoals((prev) => (prev.includes(goal) ? prev.filter((g) => g !== goal) : [...prev, goal]))
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to Portolan"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        backgroundColor: 'rgba(8, 12, 21, 0.78)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '580px',
          backgroundColor: tokens.bgSurface,
          border: `1px solid ${tokens.borderMuted}`,
          borderRadius: '12px',
          padding: '26px',
          color: tokens.textPrimary,
          fontFamily: tokens.fontSans,
          boxShadow: tokens.shadowFlap,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <span style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.accentBrass }}>
            CHART YOUR OWN COURSE · STEP {step} OF 6
          </span>
          <button
            type="button"
            onClick={() => void finish(false)}
            aria-label="Skip onboarding"
            style={{
              background: 'transparent',
              border: 'none',
              color: tokens.textMuted,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '12px',
            }}
          >
            Skip <X size={14} />
          </button>
        </div>

        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
              <PortolanLogo tokens={tokens} size={42} showWordmark showTagline />
              <MeridianAvatar
                state="GUIDING"
                variant="avatar"
                size={64}
                tokens={tokens}
                reducedMotion={reducedMotion}
              />
            </div>
            <h2 style={{ margin: 0, fontFamily: tokens.fontFolio, fontSize: '22px', fontWeight: 600 }}>
              Your engineering journey, guided by Meridian.
            </h2>
            <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.65, color: tokens.textSecondary }}>
              Portolan brings your academic courses, coding practice, engineering projects, opportunities, and placement prep into one local-first workspace. Everything stays on your device unless you opt in.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
              <button
                type="button"
                onClick={() => void finish(false)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '7px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: 'transparent',
                  color: tokens.textSecondary,
                  cursor: 'pointer',
                  fontSize: '12.5px',
                }}
              >
                Skip setup
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                style={{
                  padding: '8px 18px',
                  borderRadius: '7px',
                  border: 'none',
                  backgroundColor: tokens.accentBrass,
                  color: tokens.textOnAccent,
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontSize: '12.5px',
                }}
              >
                Continue
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Compass size={18} style={{ color: tokens.accentBrass }} />
              <h2 style={{ margin: 0, fontFamily: tokens.fontFolio, fontSize: '19px' }}>
                Academic Passport (Optional)
              </h2>
            </div>
            <p style={{ margin: 0, fontSize: '12.5px', color: tokens.textSecondary }}>
              All fields are optional and editable later from your profile badge.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <input
                value={preferredName}
                onChange={(e) => setPreferredName(e.target.value)}
                placeholder="Preferred name (optional)"
                aria-label="Preferred name"
                style={{ padding: '8px 10px', borderRadius: '6px', border: `1px solid ${tokens.borderMuted}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12.5px' }}
              />
              <input
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="Engineering discipline (e.g. CSE, ECE)"
                aria-label="Engineering discipline"
                style={{ padding: '8px 10px', borderRadius: '6px', border: `1px solid ${tokens.borderMuted}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12.5px' }}
              />
              <input
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                placeholder="University / College (optional)"
                aria-label="University"
                style={{ padding: '8px 10px', borderRadius: '6px', border: `1px solid ${tokens.borderMuted}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12.5px' }}
              />
              <input
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                placeholder="Year / Semester (e.g. Sem 4)"
                aria-label="Semester"
                style={{ padding: '8px 10px', borderRadius: '6px', border: `1px solid ${tokens.borderMuted}`, backgroundColor: tokens.bgMain, color: tokens.textPrimary, fontSize: '12.5px' }}
              />
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' }}>
              {['Study', 'DSA', 'Projects', 'Career & Placements', 'Exploration'].map((goal) => {
                const active = selectedGoals.includes(goal)
                return (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => toggleGoal(goal)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: '999px',
                      border: `1px solid ${active ? tokens.accentBrass : tokens.borderMuted}`,
                      backgroundColor: active ? tokens.accentBrassLight : 'transparent',
                      color: active ? tokens.accentBrass : tokens.textSecondary,
                      fontSize: '11.5px',
                      cursor: 'pointer',
                    }}
                  >
                    {goal}
                  </button>
                )
              })}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px' }}>
              <button type="button" onClick={() => setStep(1)} style={{ padding: '7px 12px', borderRadius: '6px', border: `1px solid ${tokens.borderMuted}`, background: 'transparent', color: tokens.textSecondary, cursor: 'pointer' }}>Back</button>
              <button type="button" onClick={() => setStep(3)} style={{ padding: '8px 16px', borderRadius: '6px', border: 'none', backgroundColor: tokens.accentBrass, color: tokens.textOnAccent, fontWeight: 600, cursor: 'pointer' }}>Next</button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Palette size={18} style={{ color: tokens.accentBrass }} />
              <h2 style={{ margin: 0, fontFamily: tokens.fontFolio, fontSize: '19px' }}>Choose your reading theme</h2>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              {(Object.keys(PORTOLAN_THEMES) as PortolanThemeId[]).map((id) => {
                const t = PORTOLAN_THEMES[id]
                const selected = (currentThemeId ?? tokens.themeId) === id
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectTheme?.(id)}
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
                    <span style={{ fontWeight: 700, fontSize: '13px' }}>{THEME_LABELS[id].name}</span>
                    <span style={{ fontSize: '11px', color: t.textSecondary }}>{THEME_LABELS[id].subtitle}</span>
                  </button>
                )
              })}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px' }}>
              <button type="button" onClick={() => setStep(2)} style={{ padding: '7px 12px', borderRadius: '6px', border: `1px solid ${tokens.borderMuted}`, background: 'transparent', color: tokens.textSecondary, cursor: 'pointer' }}>Back</button>
              <button type="button" onClick={() => setStep(4)} style={{ padding: '8px 16px', borderRadius: '6px', border: 'none', backgroundColor: tokens.accentBrass, color: tokens.textOnAccent, fontWeight: 600, cursor: 'pointer' }}>Next</button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <FolderOpen size={18} style={{ color: tokens.accentBrass }} />
              <h2 style={{ margin: 0, fontFamily: tokens.fontFolio, fontSize: '19px' }}>
                Import Syllabus or Study Folder (Optional)
              </h2>
            </div>
            <p style={{ margin: 0, fontSize: '12.5px', color: tokens.textSecondary, lineHeight: 1.6 }}>
              Link a local study folder or paste a course syllabus snippet to seed your Courses workspace. You can skip this and import anytime later.
            </p>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                onClick={async () => {
                  const bridge = getDesktopBridge()
                  if (!bridge?.selectInboxFolder) {
                    setImportStatus('Folder picker is available in the desktop app.')
                    return
                  }
                  try {
                    const res = await bridge.selectInboxFolder()
                    if (res.selected && res.folderPath) {
                      setImportedFolderPath(res.folderPath)
                      setImportStatus(`Linked folder: ${res.folderPath}`)
                    }
                  } catch {
                    setImportStatus('Could not open folder picker.')
                  }
                }}
                style={{
                  padding: '7px 12px',
                  borderRadius: '6px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: tokens.bgMain,
                  color: tokens.textPrimary,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                Choose Local Folder...
              </button>
              {importedFolderPath && (
                <span style={{ fontSize: '11.5px', color: tokens.accentSuccess, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {importedFolderPath}
                </span>
              )}
            </div>
            <textarea
              value={syllabusText}
              onChange={(e) => setSyllabusText(e.target.value)}
              placeholder="Optional: paste a syllabus outline or course topics here..."
              aria-label="Syllabus text"
              rows={3}
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: '6px',
                border: `1px solid ${tokens.borderMuted}`,
                backgroundColor: tokens.bgMain,
                color: tokens.textPrimary,
                fontSize: '12px',
                resize: 'vertical',
              }}
            />
            {importStatus && (
              <div style={{ fontSize: '11.5px', color: tokens.accentTelemetry }}>{importStatus}</div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px' }}>
              <button type="button" onClick={() => setStep(3)} style={{ padding: '7px 12px', borderRadius: '6px', border: `1px solid ${tokens.borderMuted}`, background: 'transparent', color: tokens.textSecondary, cursor: 'pointer' }}>Back</button>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" onClick={() => setStep(5)} style={{ padding: '7px 12px', borderRadius: '6px', border: `1px solid ${tokens.borderMuted}`, background: 'transparent', color: tokens.textSecondary, cursor: 'pointer' }}>Skip step</button>
                <button
                  type="button"
                  onClick={async () => {
                    const bridge = getDesktopBridge()
                    if (importedFolderPath && bridge?.discoverAcademicSubjects) {
                      try {
                        await bridge.discoverAcademicSubjects([importedFolderPath])
                      } catch {}
                    }
                    if (syllabusText.trim()) {
                      try {
                        if (bridge?.academicParseSyllabusPreview && bridge?.academicSaveSyllabus) {
                          const preview = await bridge.academicParseSyllabusPreview({ rawText: syllabusText.trim(), courseName: 'Imported Syllabus' })
                          if (preview?.syllabus) {
                            await bridge.academicSaveSyllabus(preview.syllabus)
                          }
                        }
                      } catch {}
                    }
                    setStep(5)
                  }}
                  style={{ padding: '8px 16px', borderRadius: '6px', border: 'none', backgroundColor: tokens.accentBrass, color: tokens.textOnAccent, fontWeight: 600, cursor: 'pointer' }}
                >
                  Continue
                </button>
              </div>
            </div>
          </div>
        )}

        {step === 5 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Cpu size={18} style={{ color: tokens.accentTelemetry }} />
              <h2 style={{ margin: 0, fontFamily: tokens.fontFolio, fontSize: '19px' }}>Offline & AI Mode</h2>
            </div>
            <p style={{ margin: 0, fontSize: '12.5px', color: tokens.textSecondary, lineHeight: 1.6 }}>
              Portolan works 100% offline in Deterministic Mode 0 by default. You can optionally enable Local Ollama, Sign in with ChatGPT, or your own API keys anytime in Settings.
            </p>
            <div style={{ padding: '12px', borderRadius: '8px', border: `1px solid ${tokens.borderMuted}`, backgroundColor: tokens.bgMain, fontSize: '12.5px' }}>
              <strong>Local Ollama:</strong>{' '}
              {aiStatus?.daemonAvailable
                ? `Detected (${aiStatus.models.length} model(s))`
                : 'Not running (Mode 0 offline active)'}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px' }}>
              <button type="button" onClick={() => setStep(4)} style={{ padding: '7px 12px', borderRadius: '6px', border: `1px solid ${tokens.borderMuted}`, background: 'transparent', color: tokens.textSecondary, cursor: 'pointer' }}>Back</button>
              <button type="button" onClick={() => setStep(6)} style={{ padding: '8px 16px', borderRadius: '6px', border: 'none', backgroundColor: tokens.accentBrass, color: tokens.textOnAccent, fontWeight: 600, cursor: 'pointer' }}>Next</button>
            </div>
          </div>
        )}

        {step === 6 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <CheckCircle2 size={18} style={{ color: tokens.accentSuccess }} />
              <h2 style={{ margin: 0, fontFamily: tokens.fontFolio, fontSize: '19px' }}>Ready to chart your course</h2>
            </div>
            <p style={{ margin: 0, fontSize: '12.5px', color: tokens.textSecondary, lineHeight: 1.6 }}>
              Start in <strong>Daily Compass</strong> to see today&apos;s focused plan, or launch the interactive spotlight tour of the workspace.
            </p>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  if (onStartSpotlightTour) {
                    void finish(true)
                    onStartSpotlightTour()
                  } else {
                    setShowSpotlightTour((v) => !v)
                  }
                }}
                style={{ padding: '7px 12px', borderRadius: '6px', border: `1px solid ${tokens.borderMuted}`, background: 'transparent', color: tokens.accentTelemetry, cursor: 'pointer', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <Sparkles size={13} /> {showSpotlightTour ? 'Hide Tour' : 'Start Spotlight Tour'}
              </button>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => {
                    void finish(true)
                    onOpenCourses()
                  }}
                  style={{ padding: '8px 12px', borderRadius: '6px', border: `1px solid ${tokens.borderMuted}`, background: 'transparent', color: tokens.textPrimary, cursor: 'pointer', fontSize: '12.5px' }}
                >
                  Open Courses
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void finish(true)
                    onOpenCompass()
                  }}
                  style={{ padding: '8px 16px', borderRadius: '6px', border: 'none', backgroundColor: tokens.accentBrass, color: tokens.textOnAccent, fontWeight: 600, cursor: 'pointer', fontSize: '12.5px' }}
                >
                  Go to Daily Compass
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      <SpotlightTourOverlay
        isOpen={showSpotlightTour}
        tokens={tokens}
        reducedMotion={reducedMotion}
        onClose={() => setShowSpotlightTour(false)}
      />
    </div>
  )
}
