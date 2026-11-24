import React, { useState } from 'react'
import { FolioThemeTokens } from './telemetryCodexTokens.js'
import { MascotState } from './MascotFamily.js'

export type InspectorTab = 'COMPANION' | 'EXPRESSIONS' | 'SPECIFICATIONS'
export type GravExpressionKey = 'idle' | 'attentive' | 'thinking' | 'delighted' | 'concerned' | 'sleepy'

export interface ExpressionDetail {
  key: GravExpressionKey
  label: string
  name: string
  assetPath: string
  description: string
  mascotState: MascotState
}

export const GRAV_EXPRESSIONS: Record<GravExpressionKey, ExpressionDetail> = {
  idle: {
    key: 'idle',
    label: 'Observant',
    name: 'Observant Neutral',
    assetPath: 'assets/grav/grav-expr-idle.png',
    description: 'Calm, steady forward gaze with gentle ear posture. Observes workspace calmly.',
    mascotState: 'idle',
  },
  attentive: {
    key: 'attentive',
    label: 'Attentive',
    name: 'Inquisitive Tilt',
    assetPath: 'assets/grav/grav-expr-attentive.png',
    description: 'Perks up attentively with a 15° head-tilt when you speak or open a dialogue.',
    mascotState: 'attentive',
  },
  thinking: {
    key: 'thinking',
    label: 'Thinking',
    name: 'Contemplative Proof',
    assetPath: 'assets/grav/grav-expr-thinking.png',
    description: 'Upward reflective gaze as celestial rings calculate workflows and logic.',
    mascotState: 'working',
  },
  delighted: {
    key: 'delighted',
    label: 'Delighted',
    name: 'Joyful Accomplishment',
    assetPath: 'assets/grav/grav-expr-delighted.png',
    description: 'Warm, curved-eye smile radiating quiet satisfaction at verified results.',
    mascotState: 'success',
  },
  concerned: {
    key: 'concerned',
    label: 'Alert',
    name: 'Empathetic Alert',
    assetPath: 'assets/grav/grav-expr-concerned.png',
    description: 'Attentive brow furrow signaling an action requiring authorization or clarification.',
    mascotState: 'concerned' as MascotState,
  },
  sleepy: {
    key: 'sleepy',
    label: 'Resting',
    name: 'Quiet Rest',
    assetPath: 'assets/grav/grav-expr-sleepy.png',
    description: 'Half-lidded, peaceful expression with relaxed ears during late study hours.',
    mascotState: 'idle',
  },
}

export const TECHNICAL_SPEC_CHECKLIST = [
  { id: 'ears', label: 'Tall tufted lynx ears with fine black whisker tips', verified: true },
  { id: 'eyes', label: 'Warm amber eyes with concentric optical iris rings', verified: true },
  { id: 'fur', label: 'Soft charcoal-gray fur with smooth satin finish', verified: true },
  { id: 'cheeks', label: 'Rounded muzzle and expressive cheek fur contours', verified: true },
  { id: 'body', label: 'Compact sitting body with grounded anatomical posture', verified: true },
  { id: 'tail', label: 'Curled tail with subtle brass detailing & celestial inlays', verified: true },
  { id: 'heart', label: 'Small illuminated amber lantern-heart on chest', verified: true },
  { id: 'emblem', label: 'Restrained brass astronomical forehead emblem', verified: true },
  { id: 'personality', label: 'Gentle, curious, intelligent, watchful companion personality', verified: true },
]

export interface GravPrototypeInspectorProps {
  readonly tokens: FolioThemeTokens
  readonly onOpenDialogueFlap: () => void
}

export const GravPrototypeInspector: React.FC<GravPrototypeInspectorProps> = ({
  tokens,
  onOpenDialogueFlap,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTab>('COMPANION')
  const [selectedExpr, setSelectedExpr] = useState<GravExpressionKey>('idle')
  const [testBackground, setTestBackground] = useState<'slate' | 'vellum'>('slate')
  const [lanternGlowActive, setLanternGlowActive] = useState<boolean>(true)

  const activeExprData = GRAV_EXPRESSIONS[selectedExpr]

  return (
    <div
      id="grav-prototype-inspector"
      style={{
        flex: 1,
        height: '100%',
        backgroundColor: tokens.bgMain,
        color: tokens.textPrimary,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        boxSizing: 'border-box',
        fontFamily: tokens.fontSans,
      }}
    >
      {/* ── HEADER ── */}
      <div
        style={{
          borderBottom: `1px solid ${tokens.borderHairline}`,
          padding: '16px 28px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: tokens.bgSurface,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div>
            <div
              style={{
                fontSize: '11px',
                fontFamily: tokens.fontMono,
                color: tokens.accentBrass,
                fontWeight: 600,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
              }}
            >
              Telemetry Codex · Companion Profile
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '2px' }}>
              <h1
                style={{
                  margin: 0,
                  fontSize: '21px',
                  fontFamily: tokens.fontFolio,
                  color: tokens.textPrimary,
                  fontWeight: 600,
                  letterSpacing: '-0.01em',
                }}
              >
                Grav — The Astrolabe Lynx
              </h1>
              <span
                style={{
                  fontSize: '9.5px',
                  fontFamily: tokens.fontMono,
                  padding: '2px 7px',
                  borderRadius: '3px',
                  backgroundColor: tokens.tagBg,
                  color: tokens.accentBrass,
                  border: `1px solid ${tokens.accentBrass}55`,
                  fontWeight: 600,
                  letterSpacing: '0.02em',
                }}
              >
                OFFICIAL IDENTITY
              </span>
            </div>
          </div>
        </div>

        {/* Talk with Grav CTA */}
        <button
          onClick={onOpenDialogueFlap}
          style={{
            padding: '7px 14px',
            borderRadius: '6px',
            border: `1px solid ${tokens.accentBrass}`,
            backgroundColor: tokens.tagBg,
            color: tokens.accentBrass,
            fontSize: '12px',
            fontFamily: tokens.fontMono,
            fontWeight: 600,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            transition: 'all 0.15s ease',
          }}
        >
          <span>Talk with Grav</span>
          <span style={{ fontSize: '11px' }}>→</span>
        </button>
      </div>

      {/* ── CLEAN TAB BAR ── */}
      <div
        style={{
          display: 'flex',
          gap: '4px',
          padding: '0 28px',
          borderBottom: `1px solid ${tokens.borderHairline}`,
          backgroundColor: tokens.bgSurface,
          flexShrink: 0,
        }}
      >
        {[
          { id: 'COMPANION', label: 'Studio Companion' },
          { id: 'EXPRESSIONS', label: 'Expression Studio' },
          { id: 'SPECIFICATIONS', label: 'Technical Dossier' },
        ].map((tab) => {
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as InspectorTab)}
              style={{
                padding: '10px 16px',
                border: 'none',
                borderBottom: isActive ? `2px solid ${tokens.accentBrass}` : '2px solid transparent',
                backgroundColor: 'transparent',
                color: isActive ? tokens.textPrimary : tokens.textSecondary,
                fontSize: '12.5px',
                fontFamily: tokens.fontMono,
                fontWeight: isActive ? 600 : 500,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* ── MAIN CONTENT ── */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '24px 28px',
          display: 'flex',
          flexDirection: 'column',
          gap: '24px',
        }}
      >
        {/* ── TAB 1: STUDIO COMPANION (PRIMARY REFINED VIEW) ── */}
        {activeTab === 'COMPANION' && (
          <div style={{ display: 'flex', gap: '28px', flexWrap: 'wrap' }}>
            {/* Left Column: Prominent Character Showcase Stage */}
            <div
              style={{
                flex: '0 0 460px',
                backgroundColor: tokens.bgSurface,
                border: `1px solid ${tokens.borderHairline}`,
                borderRadius: '12px',
                padding: '20px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                boxShadow: tokens.shadowSubtle,
                position: 'relative',
              }}
            >
              {/* Stage Surface Controls */}
              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '12px',
                }}
              >
                <span style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.accentBrass, fontWeight: 600 }}>
                  CHARACTER STAGE
                </span>

                {/* Subtle Surface Mode Switcher */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ fontSize: '10px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>Surface:</span>
                  <button
                    onClick={() => setTestBackground('slate')}
                    style={{
                      padding: '2px 8px',
                      borderRadius: '4px',
                      fontSize: '10.5px',
                      fontFamily: tokens.fontMono,
                      border: testBackground === 'slate' ? '1px solid #D4A373' : '1px solid #333',
                      backgroundColor: '#0E1113',
                      color: '#FFF',
                      cursor: 'pointer',
                    }}
                  >
                    Slate
                  </button>
                  <button
                    onClick={() => setTestBackground('vellum')}
                    style={{
                      padding: '2px 8px',
                      borderRadius: '4px',
                      fontSize: '10.5px',
                      fontFamily: tokens.fontMono,
                      border: testBackground === 'vellum' ? '1px solid #D4A373' : '1px solid #DDD',
                      backgroundColor: '#F7F4EB',
                      color: '#222',
                      cursor: 'pointer',
                    }}
                  >
                    Vellum
                  </button>
                </div>
              </div>

              {/* Character Artwork Stage Canvas (Prominent & Centered) */}
              <div
                id="grav-stage-canvas"
                style={{
                  width: '100%',
                  height: '380px',
                  backgroundColor: testBackground === 'slate' ? '#0E1113' : '#F7F4EB',
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '10px',
                  position: 'relative',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  transition: 'background-color 0.2s ease',
                }}
              >
                {/* Subtle Coordinate Grid */}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    opacity: testBackground === 'slate' ? 0.08 : 0.04,
                    backgroundImage:
                      'linear-gradient(to right, #56B6C2 1px, transparent 1px), linear-gradient(to bottom, #56B6C2 1px, transparent 1px)',
                    backgroundSize: '24px 24px',
                    pointerEvents: 'none',
                  }}
                />

                {/* Grounding Contact Shadow */}
                <div
                  style={{
                    position: 'absolute',
                    bottom: '24px',
                    width: '190px',
                    height: '24px',
                    borderRadius: '50%',
                    background: testBackground === 'slate'
                      ? 'radial-gradient(ellipse, rgba(0,0,0,0.7) 0%, transparent 70%)'
                      : 'radial-gradient(ellipse, rgba(60,50,40,0.25) 0%, transparent 70%)',
                    pointerEvents: 'none',
                  }}
                />

                {/* High-Resolution Character Display */}
                <div
                  style={{
                    position: 'relative',
                    width: '215px',
                    height: '320px',
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'flex-start',
                  }}
                >
                  <img
                    src="assets/grav/grav-fullbody.png"
                    alt="Grav Astrolabe Lynx"
                    style={{
                      width: '215px',
                      height: '320px',
                      objectFit: 'contain',
                      display: 'block',
                      filter: testBackground === 'slate'
                        ? 'drop-shadow(0 8px 24px rgba(0,0,0,0.55))'
                        : 'drop-shadow(0 8px 18px rgba(0,0,0,0.18))',
                    }}
                  />

                  {/* Expression Head Overlay */}
                  {selectedExpr !== 'idle' && (
                    <img
                      src={activeExprData.assetPath}
                      alt={`Grav expression: ${activeExprData.name}`}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: '50%',
                        transform: 'translateX(-50%)',
                        width: '145px',
                        height: 'auto',
                        objectFit: 'contain',
                        pointerEvents: 'none',
                        zIndex: 4,
                      }}
                    />
                  )}

                  {/* Pulsing Amber Lantern-Heart on Chest */}
                  {lanternGlowActive && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '159px',
                        left: '122px',
                        width: '26px',
                        height: '26px',
                        borderRadius: '50%',
                        background: 'radial-gradient(circle, #FFA028 0%, #F4A261 60%, transparent 100%)',
                        boxShadow: '0 0 16px #FFA028, 0 0 32px rgba(244, 162, 97, 0.7)',
                        pointerEvents: 'none',
                        zIndex: 8,
                        opacity: 0.9,
                      }}
                    />
                  )}
                </div>
              </div>

              {/* Expression Selector Bar (Clean Human Labels) */}
              <div
                style={{
                  display: 'flex',
                  gap: '6px',
                  width: '100%',
                  justifyContent: 'center',
                  flexWrap: 'wrap',
                  borderTop: `1px solid ${tokens.borderHairline}`,
                  marginTop: '16px',
                  paddingTop: '14px',
                }}
              >
                {(Object.keys(GRAV_EXPRESSIONS) as GravExpressionKey[]).map((exprKey) => {
                  const expr = GRAV_EXPRESSIONS[exprKey]
                  const isSelected = selectedExpr === exprKey
                  return (
                    <button
                      key={exprKey}
                      onClick={() => setSelectedExpr(exprKey)}
                      style={{
                        padding: '5px 11px',
                        borderRadius: '5px',
                        fontSize: '11px',
                        fontFamily: tokens.fontMono,
                        fontWeight: isSelected ? 600 : 500,
                        border: `1px solid ${isSelected ? tokens.accentBrass : tokens.borderHairline}`,
                        backgroundColor: isSelected ? tokens.tagBg : 'transparent',
                        color: isSelected ? tokens.tagText : tokens.textSecondary,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {expr.label}
                    </button>
                  )
                })}
              </div>

              {/* Micro-Scale Verification Row */}
              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderTop: `1px solid ${tokens.borderHairline}`,
                  marginTop: '14px',
                  paddingTop: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: '16px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                    <div
                      style={{
                        width: '28px',
                        height: '28px',
                        backgroundColor: '#0E1113',
                        border: '1px solid #28323A',
                        borderRadius: '4px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <img src="assets/grav/grav-head-icon-28.png" width="22" height="22" alt="28px" />
                    </div>
                    <span style={{ fontSize: '9px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>Spine 28px</span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                    <div
                      style={{
                        width: '46px',
                        height: '46px',
                        backgroundColor: '#0E1113',
                        border: '1px solid #28323A',
                        borderRadius: '6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <img src="assets/grav/grav-head-icon-64.png" width="40" height="40" alt="64px" />
                    </div>
                    <span style={{ fontSize: '9px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>Badge 64px</span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                    <div
                      style={{
                        width: '54px',
                        height: '66px',
                        backgroundColor: '#0E1113',
                        border: '1px solid #28323A',
                        borderRadius: '6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <img src="assets/grav/grav-simplified-120.png" width="48" height="58" alt="120px" />
                    </div>
                    <span style={{ fontSize: '9px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>Studio 120px</span>
                  </div>
                </div>

                {/* Heart Glow Toggle */}
                <button
                  onClick={() => setLanternGlowActive((g) => !g)}
                  style={{
                    fontSize: '10px',
                    fontFamily: tokens.fontMono,
                    background: 'transparent',
                    border: 'none',
                    color: lanternGlowActive ? tokens.accentBrass : tokens.textMuted,
                    cursor: 'pointer',
                    textDecoration: 'underline',
                  }}
                >
                  {lanternGlowActive ? 'Heart Light: ON' : 'Heart Light: OFF'}
                </button>
              </div>
            </div>

            {/* Right Column: Companion Narrative & Presence */}
            <div style={{ flex: 1, minWidth: '380px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Companion Introduction Card */}
              <div
                style={{
                  backgroundColor: tokens.bgSurface,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '10px',
                  padding: '22px 24px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.accentBrass, fontWeight: 600 }}>
                  STUDIO COMPANION
                </div>
                <h2 style={{ margin: 0, fontSize: '20px', fontFamily: tokens.fontFolio, color: tokens.textPrimary }}>
                  Grav
                </h2>
                <p style={{ margin: 0, fontSize: '13.5px', color: tokens.textSecondary, lineHeight: 1.6 }}>
                  Grav is your quiet, watchful companion across the Telemetry Codex. Built with Cassini-inspired scientific precision,
                  he inhabits your personal workspace to coordinate specialists, navigate folios, and observe runtime tasks without
                  unsolicited distraction.
                </p>
              </div>

              {/* Active Mood & Presence State */}
              <div
                style={{
                  backgroundColor: tokens.bgSurface,
                  border: `1px solid ${tokens.accentBrass}`,
                  borderRadius: '10px',
                  padding: '18px 22px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.accentBrass, fontWeight: 700 }}>
                    ACTIVE PRESENCE: {activeExprData.name.toUpperCase()}
                  </div>
                  <span style={{ fontSize: '10px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>
                    Mood: {activeExprData.label}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: '13px', color: tokens.textPrimary, lineHeight: 1.55 }}>
                  {activeExprData.description}
                </p>
              </div>

              {/* Companion Core Traits */}
              <div
                style={{
                  backgroundColor: tokens.bgSurface,
                  border: `1px solid ${tokens.borderHairline}`,
                  borderRadius: '10px',
                  padding: '18px 22px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.accentBrass, fontWeight: 600 }}>
                  COMPANION ATTRIBUTES
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                    <span style={{ fontSize: '14px' }}>🐾</span>
                    <div>
                      <strong style={{ fontSize: '12.5px', color: tokens.textPrimary }}>Quiet Workspace Presence:</strong>
                      <div style={{ fontSize: '12px', color: tokens.textSecondary, marginTop: '1px' }}>
                        Treads silently across folios and stays grounded beside your desk without cluttering your focus.
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                    <span style={{ fontSize: '14px' }}>🧭</span>
                    <div>
                      <strong style={{ fontSize: '12.5px', color: tokens.accentBrass }}>Astrolabe Horology:</strong>
                      <div style={{ fontSize: '12px', color: tokens.textSecondary, marginTop: '1px' }}>
                        Carries turned brass celestial calipers and an astrolabe forehead emblem symbolizing navigation and telemetry.
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                    <span style={{ fontSize: '14px' }}>💡</span>
                    <div>
                      <strong style={{ fontSize: '12.5px', color: '#FFA028' }}>Amber Heart Luminescence:</strong>
                      <div style={{ fontSize: '12px', color: tokens.textSecondary, marginTop: '1px' }}>
                        A small lantern-heart pulses slowly during deep reasoning and radiates steady warmth during study sprints.
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 2: EXPRESSION STUDIO ── */}
        {activeTab === 'EXPRESSIONS' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div
              style={{
                backgroundColor: tokens.bgSurface,
                border: `1px solid ${tokens.borderHairline}`,
                borderRadius: '8px',
                padding: '16px 20px',
              }}
            >
              <h3 style={{ margin: '0 0 4px 0', fontSize: '16px', fontFamily: tokens.fontFolio, color: tokens.textPrimary }}>
                Grav Expression Studio
              </h3>
              <p style={{ margin: 0, fontSize: '13px', color: tokens.textSecondary }}>
                All six emotional expressions extracted with antialiased transparency from the approved model sheet. Click any card to preview.
              </p>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
                gap: '16px',
              }}
            >
              {(Object.keys(GRAV_EXPRESSIONS) as GravExpressionKey[]).map((key) => {
                const expr = GRAV_EXPRESSIONS[key]
                const isSelected = selectedExpr === key
                return (
                  <div
                    key={key}
                    onClick={() => {
                      setSelectedExpr(key)
                      setActiveTab('COMPANION')
                    }}
                    style={{
                      backgroundColor: tokens.bgSurface,
                      border: isSelected ? `1.5px solid ${tokens.accentBrass}` : `1px solid ${tokens.borderHairline}`,
                      borderRadius: '8px',
                      padding: '16px',
                      cursor: 'pointer',
                      display: 'flex',
                      gap: '16px',
                      alignItems: 'center',
                      boxShadow: tokens.shadowSubtle,
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div
                      style={{
                        width: '74px',
                        height: '74px',
                        borderRadius: '6px',
                        backgroundColor: '#0E1113',
                        border: '1px solid #28323A',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <img src={expr.assetPath} alt={expr.name} width="66" height="66" style={{ objectFit: 'contain' }} />
                    </div>

                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '10.5px', fontFamily: tokens.fontMono, color: tokens.accentBrass, fontWeight: 700 }}>
                          {expr.label.toUpperCase()}
                        </span>
                        <span style={{ fontSize: '9px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>
                          state: {expr.mascotState}
                        </span>
                      </div>
                      <h4 style={{ margin: '2px 0 4px 0', fontSize: '14.5px', color: tokens.textPrimary, fontFamily: tokens.fontFolio }}>
                        {expr.name}
                      </h4>
                      <p style={{ margin: 0, fontSize: '12px', color: tokens.textSecondary, lineHeight: 1.4 }}>
                        {expr.description}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* ── TAB 3: TECHNICAL DOSSIER (DEVELOPER / SPECIFICATIONS) ── */}
        {activeTab === 'SPECIFICATIONS' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div
              style={{
                backgroundColor: tokens.bgSurface,
                border: `1px solid ${tokens.borderHairline}`,
                borderRadius: '8px',
                padding: '18px 22px',
              }}
            >
              <div style={{ fontSize: '11px', fontFamily: tokens.fontMono, color: tokens.accentBrass, fontWeight: 700 }}>
                ENGINEERING & ASSET SPECIFICATIONS
              </div>
              <h3 style={{ margin: '4px 0 6px 0', fontSize: '17px', fontFamily: tokens.fontFolio, color: tokens.textPrimary }}>
                Owner-Approved Identity Verification Checklist
              </h3>
              <p style={{ margin: 0, fontSize: '13px', color: tokens.textSecondary, lineHeight: 1.55 }}>
                Separated from the companion UI. Records the deterministic verification of all nine identity criteria specified by the owner.
              </p>
            </div>

            {/* Checklist Grid */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: '10px',
              }}
            >
              {TECHNICAL_SPEC_CHECKLIST.map((item) => (
                <div
                  key={item.id}
                  style={{
                    backgroundColor: tokens.bgElevated,
                    border: `1px solid ${tokens.borderHairline}`,
                    borderRadius: '6px',
                    padding: '10px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <span style={{ color: '#81B29A', fontSize: '14px', fontWeight: 'bold' }}>✓</span>
                  <span style={{ fontSize: '12px', color: tokens.textPrimary, lineHeight: 1.35 }}>
                    {item.label}
                  </span>
                </div>
              ))}
            </div>

            {/* Material & Color Palette */}
            <div
              style={{
                backgroundColor: tokens.bgSurface,
                border: `1px solid ${tokens.borderHairline}`,
                borderRadius: '8px',
                padding: '16px 20px',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '14px',
              }}
            >
              <div>
                <div style={{ fontSize: '9.5px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>PRIMARY BODY</div>
                <div style={{ fontSize: '12px', color: tokens.textPrimary, fontWeight: 600, marginTop: '2px' }}>
                  Charcoal Basalt (#1E2226)
                </div>
              </div>
              <div>
                <div style={{ fontSize: '9.5px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>HOROLOGICAL TRIM</div>
                <div style={{ fontSize: '12px', color: tokens.accentBrass, fontWeight: 600, marginTop: '2px' }}>
                  Florentine Brass (#D4A373)
                </div>
              </div>
              <div>
                <div style={{ fontSize: '9.5px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>OPTICAL LUMINESCENCE</div>
                <div style={{ fontSize: '12px', color: '#FFA028', fontWeight: 600, marginTop: '2px' }}>
                  Amber Optical Rings (#FFA028)
                </div>
              </div>
              <div>
                <div style={{ fontSize: '9.5px', fontFamily: tokens.fontMono, color: tokens.textMuted }}>ASSET RESOLUTION</div>
                <div style={{ fontSize: '12px', color: tokens.textSecondary, marginTop: '2px' }}>
                  275 × 410 Native Retina PNG
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
