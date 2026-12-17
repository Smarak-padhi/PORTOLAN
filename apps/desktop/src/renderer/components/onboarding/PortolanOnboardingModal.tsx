import React, { useEffect, useState } from 'react'
import { Compass, FolderOpen, Cpu, CheckCircle2, X } from 'lucide-react'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'
import { getDesktopBridge } from '../../bridge.js'

export interface PortolanOnboardingModalProps {
  readonly tokens: FolioThemeTokens
  readonly isOpen: boolean
  readonly onClose: () => void
  readonly onOpenCourses: () => void
  readonly onOpenLibrary: () => void
  readonly onOpenCompass: () => void
}

export const PortolanOnboardingModal: React.FC<PortolanOnboardingModalProps> = ({
  tokens,
  isOpen,
  onClose,
  onOpenCourses,
  onOpenLibrary,
  onOpenCompass,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [aiStatus, setAiStatus] = useState<{ daemonAvailable: boolean; models: readonly string[] } | null>(null)

  useEffect(() => {
    if (!isOpen || step !== 2) return
    const bridge = getDesktopBridge()
    if (bridge?.getLocalAiStatus) {
      bridge
        .getLocalAiStatus()
        .then((res) => setAiStatus({ daemonAvailable: res.daemonAvailable, models: res.models }))
        .catch(() => setAiStatus({ daemonAvailable: false, models: [] }))
    }
  }, [isOpen, step])

  if (!isOpen) return null

  const finish = () => {
    try {
      localStorage.setItem('portolan_onboarding_done', '1')
    } catch {
      // Ignore storage errors
    }
    onClose()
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
        backgroundColor: 'rgba(10, 12, 16, 0.72)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '520px',
          backgroundColor: tokens.bgSurface,
          border: `1px solid ${tokens.borderMuted}`,
          borderRadius: '10px',
          padding: '24px',
          color: tokens.textPrimary,
          fontFamily: tokens.fontSans,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <span style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.accentBrass }}>
            WELCOME TO PORTOLAN · STEP {step} OF 3
          </span>
          <button
            type="button"
            onClick={finish}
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
            <span>Skip</span>
            <X size={14} />
          </button>
        </div>

        {step === 1 && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
              <FolderOpen size={20} color={tokens.accentBrass} />
              <h2 style={{ margin: 0, fontSize: '18px', fontFamily: tokens.fontFolio }}>
                Index Your Coursework In-Place
              </h2>
            </div>
            <p style={{ fontSize: '13px', color: tokens.textSecondary, lineHeight: 1.55, marginBottom: '18px' }}>
              Portolan keeps your PDFs, lecture notes, and code in your own local folders. Nothing is uploaded to the
              cloud. Start by adding a course PDF or scanning a study folder.
            </p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => {
                  finish()
                  onOpenCourses()
                }}
                style={{
                  padding: '8px 14px',
                  borderRadius: '6px',
                  border: `1px solid ${tokens.accentBrass}`,
                  backgroundColor: 'transparent',
                  color: tokens.accentBrass,
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Open Courses
              </button>
              <button
                type="button"
                onClick={() => {
                  finish()
                  onOpenLibrary()
                }}
                style={{
                  padding: '8px 14px',
                  borderRadius: '6px',
                  border: `1px solid ${tokens.borderMuted}`,
                  backgroundColor: 'transparent',
                  color: tokens.textPrimary,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                Open Personal Library
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
              <Cpu size={20} color={tokens.accentBrass} />
              <h2 style={{ margin: 0, fontSize: '18px', fontFamily: tokens.fontFolio }}>
                Local AI Socratic Tutor (Ollama)
              </h2>
            </div>
            <p style={{ fontSize: '13px', color: tokens.textSecondary, lineHeight: 1.55, marginBottom: '14px' }}>
              Portolan connects exclusively to loopback Ollama (<code>127.0.0.1:11434</code>). If Ollama is offline,
              PDF reading, FTS5 search, Knowledge Map, and FSRS flashcards remain 100% usable.
            </p>
            <div
              style={{
                padding: '10px 12px',
                borderRadius: '6px',
                backgroundColor: tokens.bgMain,
                border: `1px solid ${tokens.borderHairline}`,
                fontSize: '12px',
                marginBottom: '16px',
              }}
            >
              {aiStatus === null
                ? 'Checking local Ollama status…'
                : aiStatus.daemonAvailable
                ? `Ollama Ready (${aiStatus.models.length} model(s) installed)`
                : 'Ollama Offline — start Ollama anytime to enable local Socratic tutoring.'}
            </div>
          </div>
        )}

        {step === 3 && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
              <Compass size={20} color={tokens.accentBrass} />
              <h2 style={{ margin: 0, fontSize: '18px', fontFamily: tokens.fontFolio }}>
                Optional Personal Compass
              </h2>
            </div>
            <p style={{ fontSize: '13px', color: tokens.textSecondary, lineHeight: 1.55, marginBottom: '18px' }}>
              Personalization is opt-in and stored locally in SQLite. You can configure your degree, goals, and
              learning style anytime from the top header.
            </p>
            <button
              type="button"
              onClick={() => {
                finish()
                onOpenCompass()
              }}
              style={{
                padding: '8px 14px',
                borderRadius: '6px',
                border: `1px solid ${tokens.borderMuted}`,
                backgroundColor: 'transparent',
                color: tokens.textPrimary,
                fontSize: '12px',
                cursor: 'pointer',
              }}
            >
              Open Personal Compass
            </button>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '22px' }}>
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : s))}
            style={{
              padding: '7px 12px',
              borderRadius: '6px',
              border: `1px solid ${tokens.borderHairline}`,
              backgroundColor: 'transparent',
              color: step === 1 ? tokens.textMuted : tokens.textPrimary,
              fontSize: '12px',
              cursor: step === 1 ? 'default' : 'pointer',
            }}
          >
            Back
          </button>
          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => ((s + 1) as 1 | 2 | 3))}
              style={{
                padding: '7px 16px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: tokens.accentBrass,
                color: '#0D0F11',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              onClick={finish}
              style={{
                padding: '7px 16px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: tokens.accentBrass,
                color: '#0D0F11',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <CheckCircle2 size={14} />
              <span>Start Studying</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
