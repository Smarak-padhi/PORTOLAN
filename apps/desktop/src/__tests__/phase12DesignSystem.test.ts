import { afterEach, describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  PORTOLAN_THEMES,
  DEFAULT_APPEARANCE_PREFERENCES,
  applyThemeCssVariables,
  loadAppearancePreferences,
  normalizeThemeId,
  resolveThemeTokens,
  saveAppearancePreferences,
  type PortolanThemeId,
} from '../renderer/components/studio/telemetryCodexTokens.js'
import { MeridianAvatar, type MeridianState } from '../renderer/components/brand/MeridianAvatar.js'
import { PortolanLogo } from '../renderer/components/brand/PortolanLogo.js'
import {
  SpotlightTourOverlay,
  SPOTLIGHT_TOUR_STEPS,
  resolveSpotlightTourKeyAction,
} from '../renderer/components/onboarding/SpotlightTourOverlay.js'
import { PortolanOnboardingModal } from '../renderer/components/onboarding/PortolanOnboardingModal.js'

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean
  const num = parseInt(full, 16)
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex)
  const l2 = relativeLuminance(bgHex)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

describe('Phase 12 Design System, Tokens, Brand & Onboarding Suite', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('defines all 4 approved themes with WCAG AA (>= 4.5:1) contrast on primary text and primary buttons', () => {
    const expectedIds: PortolanThemeId[] = [
      'celestial-astrolabe',
      'archival-portolan',
      'obsidian-black',
      'paper-white',
    ]
    expect(Object.keys(PORTOLAN_THEMES).sort()).toEqual([...expectedIds].sort())
    expect(normalizeThemeId('slate')).toBe('celestial-astrolabe')
    expect(normalizeThemeId('vellum')).toBe('archival-portolan')
    expect(resolveThemeTokens('slate').themeId).toBe('celestial-astrolabe')
    expect(resolveThemeTokens('vellum').themeId).toBe('archival-portolan')

    for (const id of expectedIds) {
      const t = PORTOLAN_THEMES[id]
      expect(contrastRatio(t.textPrimary, t.bgMain)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(t.textPrimary, t.bgSurface)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(t.textOnAccent, t.accentBrass)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('applies CSS variables, reducedMotion dataset, fontScale, and readingLineHeight accurately', () => {
    const props = new Map<string, string>()
    const dataset: Record<string, string> = {}
    vi.stubGlobal('document', {
      documentElement: {
        dataset,
        style: {
          setProperty: (k: string, v: string) => {
            props.set(k, v)
          },
        },
      },
    })

    const tokens = PORTOLAN_THEMES['archival-portolan']
    applyThemeCssVariables(tokens, true)
    expect(dataset.portolanTheme).toBe('archival-portolan')
    expect(dataset.reducedMotion).toBe('true')
    expect(props.get('--portolan-accent')).toBe(tokens.accentBrass)
    expect(props.get('--portolan-font-scale')).toBe(String(DEFAULT_APPEARANCE_PREFERENCES.fontSizeScale))
    expect(props.get('--portolan-reading-lh')).toBe(String(DEFAULT_APPEARANCE_PREFERENCES.readingLineHeight))

    applyThemeCssVariables(PORTOLAN_THEMES['celestial-astrolabe'], {
      fontSizeScale: 1.15,
      readingLineHeight: 1.85,
      reducedMotion: false,
    })
    expect(dataset.portolanTheme).toBe('celestial-astrolabe')
    expect(dataset.reducedMotion).toBe('false')
    expect(props.get('--portolan-font-scale')).toBe('1.15')
    expect(props.get('--portolan-reading-lh')).toBe('1.85')
  })

  it('persists and loads full AppearancePreferences per profile ID', () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v)
      },
    })

    expect(loadAppearancePreferences('profile_a')).toEqual(DEFAULT_APPEARANCE_PREFERENCES)

    const custom = {
      ...DEFAULT_APPEARANCE_PREFERENCES,
      themeId: 'obsidian-black' as const,
      themeMode: 'system' as const,
      editorTheme: 'dark' as const,
      fontSizeScale: 1.2,
      editorFontSize: 15,
      readingLineHeight: 1.9,
      reducedMotion: true,
      decorativeIllustrations: false,
      lowMemoryMode: true,
    }
    saveAppearancePreferences(custom, 'profile_a')

    expect(loadAppearancePreferences('profile_a')).toEqual(custom)
    expect(loadAppearancePreferences('profile_b')).toEqual(DEFAULT_APPEARANCE_PREFERENCES)
  })

  it('renders MeridianAvatar across all 10 states and respects HIDDEN and reducedMotion', () => {
    const states: MeridianState[] = [
      'IDLE',
      'THINKING',
      'GUIDING',
      'STUDYING',
      'EXPLAINING',
      'CELEBRATING',
      'UNCERTAIN',
      'OFFLINE',
      'RESTING',
      'HIDDEN',
    ]

    for (const state of states) {
      const html = renderToStaticMarkup(
        React.createElement(MeridianAvatar, {
          state,
          tokens: PORTOLAN_THEMES['celestial-astrolabe'],
        })
      )
      if (state === 'HIDDEN') {
        expect(html).toBe('')
      } else {
        expect(html).toContain(`data-meridian-state="${state}"`)
        expect(html).toContain('<svg')
      }
    }

    const thinkingAnimated = renderToStaticMarkup(
      React.createElement(MeridianAvatar, { state: 'THINKING', reducedMotion: false })
    )
    const thinkingStatic = renderToStaticMarkup(
      React.createElement(MeridianAvatar, { state: 'THINKING', reducedMotion: true })
    )
    expect(thinkingAnimated).toContain('meridianRingSlow')
    expect(thinkingStatic).not.toContain('meridianRingSlow')
  })

  it('renders PortolanLogo with approved needle + pivot + 2-sail geometry and no generic compass rose', () => {
    const html = renderToStaticMarkup(
      React.createElement(PortolanLogo, {
        tokens: PORTOLAN_THEMES['celestial-astrolabe'],
        showWordmark: true,
        showTagline: true,
      })
    )
    expect(html).toContain('M40 10 L49 52 L40 118 L31 52 Z')
    expect(html).toContain('cx="40" cy="52"')
    expect(html).toContain('M46 22')
    expect(html).toContain('M49 68')
    expect(html).toContain('PORTOLAN')
    expect(html).toContain('Chart your own course.')
    expect(html).not.toContain('polygon')
  })

  it('renders SpotlightTourOverlay with 5 target selectors, Skip control, and reducedMotion support', () => {
    expect(SPOTLIGHT_TOUR_STEPS.map((s) => s.selector)).toEqual([
      '#instrument-spine',
      '#portolan-compass-trigger',
      '#portolan-search-trigger',
      '#spine-toggle-dialogue-flap',
      '#daily-compass-view',
    ])

    const html = renderToStaticMarkup(
      React.createElement(SpotlightTourOverlay, {
        isOpen: true,
        tokens: PORTOLAN_THEMES['celestial-astrolabe'],
        reducedMotion: true,
        onClose: () => {},
      })
    )
    expect(html).toContain('id="portolan-spotlight-tour"')
    expect(html).toContain('aria-label="Skip tour"')
    expect(html).toContain('SPOTLIGHT TOUR · 1 / 5')
    expect(html).toContain('6-Workspace Instrument Spine')

    const onboardingHtml = renderToStaticMarkup(
      React.createElement(PortolanOnboardingModal, {
        isOpen: true,
        tokens: PORTOLAN_THEMES['celestial-astrolabe'],
        reducedMotion: true,
        onClose: () => {},
        onOpenCourses: () => {},
        onOpenLibrary: () => {},
        onOpenCompass: () => {},
      })
    )
    expect(onboardingHtml).toContain('aria-label="Skip onboarding"')
    expect(onboardingHtml).toContain('Skip setup')

    expect(resolveSpotlightTourKeyAction('Escape', 0, 5)).toBe('close')
    expect(resolveSpotlightTourKeyAction('Escape', 3, 5)).toBe('close')
    expect(resolveSpotlightTourKeyAction('ArrowRight', 0, 5)).toBe('next')
    expect(resolveSpotlightTourKeyAction('ArrowRight', 4, 5)).toBe('close')
    expect(resolveSpotlightTourKeyAction('ArrowLeft', 2, 5)).toBe('prev')
    expect(resolveSpotlightTourKeyAction('Enter', 1, 5)).toBe('none')
  })
})
