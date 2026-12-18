/**
 * Portolan Definitive Design System — Semantic Tokens & Four Approved Themes
 *
 * Themes:
 * - celestial-astrolabe (alias: 'slate') — Signature Dark (#0B101B / #141C2E / #F4F1EA / #E8B86D / #7CA8E8)
 * - archival-portolan   (alias: 'vellum') — Signature Light (#FAF6EC / #F0E9D8 / #171512 / #8F4B18 / #1C6460)
 * - obsidian-black      — Professional Dark (#000000 / #121212 / #262626 / #FFFFFF / #A3A3A3)
 * - paper-white         — Professional Light (#FFFFFF / #F5F5F5 / #E5E5E5 / #171717 / #737373)
 */

export type PortolanThemeId =
  | 'celestial-astrolabe'
  | 'archival-portolan'
  | 'obsidian-black'
  | 'paper-white'

/** Backwards-compatible alias retained for existing imports & tests */
export type FolioTheme = PortolanThemeId | 'slate' | 'vellum'

export type ThemeFollowMode = 'manual' | 'system'

export type UiDensity = 'compact' | 'comfortable' | 'spacious'
export type DecorationIntensity = 'minimal' | 'balanced' | 'rich'
export type AnimationModePref = 'full' | 'reduced' | 'disabled'
export type MeridianModePref = 'animated' | 'static' | 'hidden'

export interface AppearancePreferences {
  readonly themeId: PortolanThemeId
  readonly themeMode: ThemeFollowMode
  readonly lightPairId: 'archival-portolan' | 'paper-white'
  readonly darkPairId: 'celestial-astrolabe' | 'obsidian-black'
  readonly editorTheme: 'match' | 'dark' | 'light'
  readonly uiDensity: UiDensity
  readonly fontSizeScale: number
  readonly editorFontSize: number
  readonly readingLineHeight: number
  readonly decorationIntensity: DecorationIntensity
  readonly animationMode: AnimationModePref
  readonly meridianMode: MeridianModePref
  readonly sidebarCollapsedDefault: boolean
  readonly reducedMotion: boolean
  readonly decorativeIllustrations: boolean
  readonly lowMemoryMode: boolean
}

export const DEFAULT_APPEARANCE_PREFERENCES: AppearancePreferences = {
  themeId: 'celestial-astrolabe',
  themeMode: 'manual',
  lightPairId: 'archival-portolan',
  darkPairId: 'celestial-astrolabe',
  editorTheme: 'match',
  uiDensity: 'comfortable',
  fontSizeScale: 1,
  editorFontSize: 13.5,
  readingLineHeight: 1.7,
  decorationIntensity: 'balanced',
  animationMode: 'full',
  meridianMode: 'animated',
  sidebarCollapsedDefault: false,
  reducedMotion: false,
  decorativeIllustrations: true,
  lowMemoryMode: false,
}

export interface FolioThemeTokens {
  readonly name: FolioTheme
  readonly themeId: PortolanThemeId
  readonly isDark: boolean
  readonly bgMain: string
  readonly bgSurface: string
  readonly bgElevated: string
  readonly bgSpine: string
  readonly bgTelemetryBezel: string
  readonly borderHairline: string
  readonly borderMuted: string
  readonly borderFocus: string
  readonly textPrimary: string
  readonly textSecondary: string
  readonly textMuted: string
  readonly accentBrass: string
  readonly accentBrassHover: string
  readonly accentBrassLight: string
  readonly textOnAccent: string
  readonly accentTelemetry: string
  readonly accentTelemetryBg: string
  readonly accentSuccess: string
  readonly accentDanger: string
  readonly accentWarning: string
  readonly accentLink: string
  readonly selectionBg: string
  readonly codeBg: string
  readonly codeBorder: string
  readonly mathDisplayBg: string
  readonly mathDisplayBorder: string
  readonly fontDisplay: string
  readonly fontFolio: string
  readonly fontMono: string
  readonly fontSans: string
  readonly shadowSubtle: string
  readonly shadowFlap: string
  readonly tagBg: string
  readonly tagText: string
}

const FONT_STACKS = {
  fontDisplay: "'Cinzel', 'Newsreader', Georgia, serif",
  fontFolio: "'Newsreader', Georgia, 'Iowan Old Style', serif",
  fontMono: "'JetBrains Mono', 'Geist Mono', ui-monospace, Consolas, monospace",
  fontSans: "'Plus Jakarta Sans', 'Geist', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
} as const

export const CELESTIAL_ASTROLABE_TOKENS: FolioThemeTokens = {
  name: 'celestial-astrolabe',
  themeId: 'celestial-astrolabe',
  isDark: true,
  bgMain: '#0B101B',
  bgSurface: '#141C2E',
  bgElevated: '#1C2740',
  bgSpine: '#080C15',
  bgTelemetryBezel: '#101726',
  borderHairline: 'rgba(244, 241, 234, 0.09)',
  borderMuted: '#24314D',
  borderFocus: '#E8B86D',
  textPrimary: '#F4F1EA',
  textSecondary: '#B3C0D4',
  textMuted: '#7E8FA8',
  accentBrass: '#E8B86D',
  accentBrassHover: '#F1C988',
  accentBrassLight: 'rgba(232, 184, 109, 0.14)',
  textOnAccent: '#0B101B',
  accentTelemetry: '#7CA8E8',
  accentTelemetryBg: 'rgba(124, 168, 232, 0.14)',
  accentSuccess: '#4ADE80',
  accentDanger: '#F87171',
  accentWarning: '#FBBF24',
  accentLink: '#7CA8E8',
  selectionBg: 'rgba(232, 184, 109, 0.24)',
  codeBg: '#070B13',
  codeBorder: '#24314D',
  mathDisplayBg: '#101726',
  mathDisplayBorder: '#24314D',
  ...FONT_STACKS,
  shadowSubtle: '0 2px 10px rgba(0, 0, 0, 0.4)',
  shadowFlap: '-4px 0 18px rgba(0, 0, 0, 0.5)',
  tagBg: 'rgba(232, 184, 109, 0.14)',
  tagText: '#E8B86D',
}

export const ARCHIVAL_PORTOLAN_TOKENS: FolioThemeTokens = {
  name: 'archival-portolan',
  themeId: 'archival-portolan',
  isDark: false,
  bgMain: '#FAF6EC',
  bgSurface: '#F0E9D8',
  bgElevated: '#E5DCC6',
  bgSpine: '#F3EDE0',
  bgTelemetryBezel: '#E7DFCC',
  borderHairline: 'rgba(23, 21, 18, 0.1)',
  borderMuted: '#D4C9AE',
  borderFocus: '#8F4B18',
  textPrimary: '#171512',
  textSecondary: '#4E463B',
  textMuted: '#6E6456',
  accentBrass: '#1C6460', // Verdigris primary CTA on light parchment (6.7:1 contrast with white)
  accentBrassHover: '#154F4C',
  accentBrassLight: 'rgba(28, 100, 96, 0.11)',
  textOnAccent: '#FAF6EC',
  accentTelemetry: '#8F4B18', // Burnished copper secondary accent
  accentTelemetryBg: 'rgba(143, 75, 24, 0.1)',
  accentSuccess: '#166534',
  accentDanger: '#B91C1C',
  accentWarning: '#92400E',
  accentLink: '#1C6460',
  selectionBg: 'rgba(28, 100, 96, 0.18)',
  codeBg: '#EFE7D4',
  codeBorder: '#D4C9AE',
  mathDisplayBg: '#F4EEDF',
  mathDisplayBorder: '#D4C9AE',
  ...FONT_STACKS,
  shadowSubtle: '0 2px 8px rgba(23, 21, 18, 0.07)',
  shadowFlap: '-4px 0 16px rgba(23, 21, 18, 0.1)',
  tagBg: 'rgba(143, 75, 24, 0.12)',
  tagText: '#8F4B18',
}

export const OBSIDIAN_BLACK_TOKENS: FolioThemeTokens = {
  name: 'obsidian-black',
  themeId: 'obsidian-black',
  isDark: true,
  bgMain: '#000000',
  bgSurface: '#121212',
  bgElevated: '#262626',
  bgSpine: '#0A0A0A',
  bgTelemetryBezel: '#171717',
  borderHairline: 'rgba(255, 255, 255, 0.12)',
  borderMuted: '#2E2E2E',
  borderFocus: '#FFFFFF',
  textPrimary: '#FFFFFF',
  textSecondary: '#A3A3A3',
  textMuted: '#737373',
  accentBrass: '#E5E5E5',
  accentBrassHover: '#FFFFFF',
  accentBrassLight: 'rgba(255, 255, 255, 0.1)',
  textOnAccent: '#000000',
  accentTelemetry: '#93C5FD',
  accentTelemetryBg: 'rgba(147, 197, 253, 0.12)',
  accentSuccess: '#4ADE80',
  accentDanger: '#F87171',
  accentWarning: '#FBBF24',
  accentLink: '#93C5FD',
  selectionBg: 'rgba(255, 255, 255, 0.2)',
  codeBg: '#0A0A0A',
  codeBorder: '#2E2E2E',
  mathDisplayBg: '#121212',
  mathDisplayBorder: '#2E2E2E',
  ...FONT_STACKS,
  shadowSubtle: '0 2px 8px rgba(0, 0, 0, 0.6)',
  shadowFlap: '-4px 0 16px rgba(0, 0, 0, 0.7)',
  tagBg: 'rgba(255, 255, 255, 0.1)',
  tagText: '#E5E5E5',
}

export const PAPER_WHITE_TOKENS: FolioThemeTokens = {
  name: 'paper-white',
  themeId: 'paper-white',
  isDark: false,
  bgMain: '#FFFFFF',
  bgSurface: '#F5F5F5',
  bgElevated: '#EBEBEB',
  bgSpine: '#FAFAFA',
  bgTelemetryBezel: '#F0F0F0',
  borderHairline: '#E5E5E5',
  borderMuted: '#D4D4D4',
  borderFocus: '#171717',
  textPrimary: '#171717',
  textSecondary: '#525252',
  textMuted: '#737373',
  accentBrass: '#171717',
  accentBrassHover: '#262626',
  accentBrassLight: 'rgba(23, 23, 23, 0.08)',
  textOnAccent: '#FFFFFF',
  accentTelemetry: '#1D4ED8',
  accentTelemetryBg: 'rgba(29, 78, 216, 0.08)',
  accentSuccess: '#166534',
  accentDanger: '#B91C1C',
  accentWarning: '#92400E',
  accentLink: '#1D4ED8',
  selectionBg: 'rgba(29, 78, 216, 0.14)',
  codeBg: '#F5F5F5',
  codeBorder: '#E5E5E5',
  mathDisplayBg: '#FAFAFA',
  mathDisplayBorder: '#E5E5E5',
  ...FONT_STACKS,
  shadowSubtle: '0 2px 8px rgba(0, 0, 0, 0.06)',
  shadowFlap: '-4px 0 16px rgba(0, 0, 0, 0.08)',
  tagBg: 'rgba(23, 23, 23, 0.08)',
  tagText: '#171717',
}

export const SLATE_TOKENS: FolioThemeTokens = CELESTIAL_ASTROLABE_TOKENS
export const VELLUM_TOKENS: FolioThemeTokens = ARCHIVAL_PORTOLAN_TOKENS

export const PORTOLAN_THEMES: Record<PortolanThemeId, FolioThemeTokens> = {
  'celestial-astrolabe': CELESTIAL_ASTROLABE_TOKENS,
  'archival-portolan': ARCHIVAL_PORTOLAN_TOKENS,
  'obsidian-black': OBSIDIAN_BLACK_TOKENS,
  'paper-white': PAPER_WHITE_TOKENS,
}

export function normalizeThemeId(theme: FolioTheme): PortolanThemeId {
  if (theme === 'slate') return 'celestial-astrolabe'
  if (theme === 'vellum') return 'archival-portolan'
  return theme
}

export function resolveThemeTokens(theme: FolioTheme): FolioThemeTokens {
  return PORTOLAN_THEMES[normalizeThemeId(theme)]
}

export function getAppearanceStorageKey(profileId?: string | null): string {
  return profileId ? `portolan_appearance_${profileId}` : 'portolan_appearance_default'
}

export function loadAppearancePreferences(profileId?: string | null): AppearancePreferences {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_APPEARANCE_PREFERENCES
    const key = getAppearanceStorageKey(profileId)
    const raw = localStorage.getItem(key)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppearancePreferences>
      const themeId = normalizeThemeId(parsed.themeId ?? DEFAULT_APPEARANCE_PREFERENCES.themeId)
      const animationMode: AnimationModePref =
        parsed.animationMode === 'full' || parsed.animationMode === 'reduced' || parsed.animationMode === 'disabled'
          ? parsed.animationMode
          : parsed.reducedMotion
          ? 'reduced'
          : DEFAULT_APPEARANCE_PREFERENCES.animationMode
      return {
        ...DEFAULT_APPEARANCE_PREFERENCES,
        ...parsed,
        themeId,
        animationMode,
        reducedMotion: parsed.reducedMotion ?? animationMode !== 'full',
        fontSizeScale:
          typeof parsed.fontSizeScale === 'number' && Number.isFinite(parsed.fontSizeScale)
            ? Math.min(1.4, Math.max(0.8, parsed.fontSizeScale))
            : DEFAULT_APPEARANCE_PREFERENCES.fontSizeScale,
        editorFontSize:
          typeof parsed.editorFontSize === 'number' && Number.isFinite(parsed.editorFontSize)
            ? Math.min(22, Math.max(10, parsed.editorFontSize))
            : DEFAULT_APPEARANCE_PREFERENCES.editorFontSize,
        readingLineHeight:
          typeof parsed.readingLineHeight === 'number' && Number.isFinite(parsed.readingLineHeight)
            ? Math.min(2.2, Math.max(1.3, parsed.readingLineHeight))
            : DEFAULT_APPEARANCE_PREFERENCES.readingLineHeight,
      }
    }
    if (!profileId) {
      const legacyTheme = localStorage.getItem('portolan_theme_id') as FolioTheme | null
      if (legacyTheme) {
        return {
          ...DEFAULT_APPEARANCE_PREFERENCES,
          themeId: normalizeThemeId(legacyTheme),
        }
      }
    }
  } catch {}
  return DEFAULT_APPEARANCE_PREFERENCES
}

export function saveAppearancePreferences(prefs: AppearancePreferences, profileId?: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(getAppearanceStorageKey(profileId), JSON.stringify(prefs))
    localStorage.setItem('portolan_theme_id', prefs.themeId)
  } catch {}
}

export function applyThemeCssVariables(
  tokens: FolioThemeTokens,
  prefsOrReducedMotion:
    | boolean
    | Partial<Pick<AppearancePreferences, 'fontSizeScale' | 'readingLineHeight' | 'reducedMotion' | 'uiDensity' | 'decorationIntensity' | 'animationMode'>> = DEFAULT_APPEARANCE_PREFERENCES
): void {
  if (typeof document === 'undefined') return
  const prefs =
    typeof prefsOrReducedMotion === 'boolean'
      ? { ...DEFAULT_APPEARANCE_PREFERENCES, reducedMotion: prefsOrReducedMotion }
      : { ...DEFAULT_APPEARANCE_PREFERENCES, ...prefsOrReducedMotion }
  const root = document.documentElement
  root.dataset.portolanTheme = tokens.themeId
  root.dataset.reducedMotion = prefs.reducedMotion ? 'true' : 'false'
  root.dataset.uiDensity = prefs.uiDensity
  root.dataset.decorationIntensity = prefs.decorationIntensity
  root.dataset.animationMode = prefs.animationMode
  const s = root.style
  s.setProperty('--portolan-density-gap', prefs.uiDensity === 'compact' ? '6px' : prefs.uiDensity === 'spacious' ? '14px' : '10px')
  s.setProperty('--portolan-density-pad', prefs.uiDensity === 'compact' ? '6px 10px' : prefs.uiDensity === 'spacious' ? '12px 18px' : '8px 14px')
  s.setProperty('--portolan-bg-main', tokens.bgMain)
  s.setProperty('--portolan-bg-surface', tokens.bgSurface)
  s.setProperty('--portolan-bg-elevated', tokens.bgElevated)
  s.setProperty('--portolan-bg-spine', tokens.bgSpine)
  s.setProperty('--portolan-bg-bezel', tokens.bgTelemetryBezel)
  s.setProperty('--portolan-bg-code', tokens.codeBg)
  s.setProperty('--portolan-border-code', tokens.codeBorder)
  s.setProperty('--portolan-border-hairline', tokens.borderHairline)
  s.setProperty('--portolan-border-muted', tokens.borderMuted)
  s.setProperty('--portolan-border-focus', tokens.borderFocus)
  s.setProperty('--portolan-text-primary', tokens.textPrimary)
  s.setProperty('--portolan-text-secondary', tokens.textSecondary)
  s.setProperty('--portolan-text-muted', tokens.textMuted)
  s.setProperty('--portolan-accent', tokens.accentBrass)
  s.setProperty('--portolan-accent-primary', tokens.accentBrass)
  s.setProperty('--portolan-accent-secondary', tokens.accentTelemetry)
  s.setProperty('--portolan-accent-brass', tokens.accentBrass)
  s.setProperty('--portolan-accent-brass-hover', tokens.accentBrassHover)
  s.setProperty('--portolan-accent-brass-light', tokens.accentBrassLight)
  s.setProperty('--portolan-accent-telemetry', tokens.accentTelemetry)
  s.setProperty('--portolan-accent-telemetry-bg', tokens.accentTelemetryBg)
  s.setProperty('--portolan-accent-success', tokens.accentSuccess)
  s.setProperty('--portolan-accent-danger', tokens.accentDanger)
  s.setProperty('--portolan-accent-warning', tokens.accentWarning)
  s.setProperty('--portolan-accent-link', tokens.accentLink)
  s.setProperty('--portolan-text-on-accent', tokens.textOnAccent)
  s.setProperty('--portolan-shadow-subtle', tokens.shadowSubtle)
  s.setProperty('--portolan-shadow-flap', tokens.shadowFlap)
  s.setProperty('--portolan-tag-bg', tokens.tagBg)
  s.setProperty('--portolan-tag-text', tokens.tagText)
  s.setProperty('--portolan-font-display', tokens.fontDisplay)
  s.setProperty('--portolan-font-folio', tokens.fontFolio)
  s.setProperty('--portolan-font-mono', tokens.fontMono)
  s.setProperty('--portolan-font-sans', tokens.fontSans)
  s.setProperty('--portolan-font-scale', String(prefs.fontSizeScale))
  s.setProperty('--portolan-reading-lh', String(prefs.readingLineHeight))
}

export function switchThemeWithTransition(applyFn: () => void, reducedMotion = false): void {
  if (
    !reducedMotion &&
    typeof document !== 'undefined' &&
    typeof (document as Document & { startViewTransition?: (cb: () => void) => unknown }).startViewTransition === 'function'
  ) {
    try {
      ;(document as Document & { startViewTransition: (cb: () => void) => unknown }).startViewTransition(applyFn)
      return
    } catch {
      // Fall through to synchronous update
    }
  }
  applyFn()
}

export const CODEX_LAYOUT = {
  spineWidth: 54,
  spineExpandedWidth: 204,
  dialogueFlapWidth: 330,
  telemetryBezelHeight: 74,
  minWidth: 1024,
  minHeight: 640,
} as const
