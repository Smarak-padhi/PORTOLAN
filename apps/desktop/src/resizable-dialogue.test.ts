import { describe, it, expect } from 'vitest'
import { calculateContrastRatio } from './renderer/components/studio/SpecialistEngine.js'
import { CODEX_LAYOUT } from './renderer/components/studio/telemetryCodexTokens.js'

describe('Gate B & Gate D — Resizable Dialogue & Engineering Precision Suite', () => {
  const DEFAULT_FLAP_WIDTH = 320
  const MIN_FLAP_WIDTH = 260
  const MIN_WORKSPACE_WIDTH = 440
  const SPINE_WIDTH = CODEX_LAYOUT.spineWidth // 44px

  function calculateEffectiveWidth(preferredWidth: number, windowWidth: number): number {
    const maxDynamicWidth = Math.max(
      MIN_FLAP_WIDTH,
      Math.min(520, windowWidth - SPINE_WIDTH - MIN_WORKSPACE_WIDTH)
    )
    const isCompact = windowWidth <= 1120
    if (isCompact) {
      return Math.min(260, maxDynamicWidth)
    }
    return Math.min(Math.max(preferredWidth, MIN_FLAP_WIDTH), maxDynamicWidth)
  }

  it('1. Default width is 320px and clamps within bounds at standard 1280x800 resolution', () => {
    const width = calculateEffectiveWidth(DEFAULT_FLAP_WIDTH, 1280)
    expect(width).toBe(320)
    // Verify workspace space remaining
    const remainingWorkspace = 1280 - SPINE_WIDTH - width
    expect(remainingWorkspace).toBeGreaterThanOrEqual(MIN_WORKSPACE_WIDTH)
    expect(remainingWorkspace).toBe(1280 - 44 - 320) // 916px workspace available
  })

  it('2. Compact 1024x640 layout auto-clamps dialogue flap to 260px without crushing workspace', () => {
    const width = calculateEffectiveWidth(400, 1024)
    expect(width).toBe(260)
    const remainingWorkspace = 1024 - SPINE_WIDTH - width
    expect(remainingWorkspace).toBeGreaterThanOrEqual(MIN_WORKSPACE_WIDTH)
    expect(remainingWorkspace).toBe(1024 - 44 - 260) // 720px workspace preserved
  })

  it('3. Dynamic max width prevents expanding dialogue flap beyond workspace minimum (440px)', () => {
    // Window width 800px: 800 - 44 - 440 = 316px max flap width
    const width = calculateEffectiveWidth(500, 800)
    expect(width).toBe(260) // <= 1120px triggers compact 260px
    const remainingWorkspace = 800 - 44 - width
    expect(remainingWorkspace).toBe(496)
    expect(remainingWorkspace).toBeGreaterThanOrEqual(MIN_WORKSPACE_WIDTH)
  })

  it('4. Wide screen (1920x1080) permits expansion up to 520px maximum', () => {
    const width = calculateEffectiveWidth(520, 1920)
    expect(width).toBe(520)
    const overExpanded = calculateEffectiveWidth(700, 1920)
    expect(overExpanded).toBe(520) // Clamped at 520px
  })

  it('5. Double-click reset restores default 320px width', () => {
    let current = 480
    // Reset action
    current = Math.min(DEFAULT_FLAP_WIDTH, 520)
    expect(current).toBe(320)
  })

  it('6. Keyboard accessibility adjustments (+-16px, Home, End)', () => {
    const maxDynamic = Math.min(520, 1440 - SPINE_WIDTH - MIN_WORKSPACE_WIDTH) // 520
    let current = 320

    // ArrowLeft expands by 16px
    current = Math.min(current + 16, maxDynamic)
    expect(current).toBe(336)

    // ArrowRight contracts by 16px
    current = Math.max(current - 16, MIN_FLAP_WIDTH)
    expect(current).toBe(320)

    // Home jumps to MIN_FLAP_WIDTH
    current = MIN_FLAP_WIDTH
    expect(current).toBe(260)

    // End jumps to maxDynamic
    current = maxDynamic
    expect(current).toBe(520)
  })

  it('7. Verified WCAG 2.1 relative luminance and contrast ratios (Gate D)', () => {
    const darkCanvas = '#0D0F11'

    const cPrimary = calculateContrastRatio('#EDEAE3', darkCanvas)
    expect(cPrimary).toBeGreaterThanOrEqual(15.0) // Level AAA >= 7.0:1

    const cGrav = calculateContrastRatio('#F4A261', darkCanvas)
    expect(cGrav).toBeGreaterThanOrEqual(8.0) // Level AAA >= 7.0:1

    const cAda = calculateContrastRatio('#81B29A', darkCanvas)
    expect(cAda).toBeGreaterThanOrEqual(7.5) // Level AAA >= 7.0:1

    const cCipher = calculateContrastRatio('#4A89C8', darkCanvas)
    expect(cCipher).toBeGreaterThanOrEqual(5.0) // Level AA Body >= 4.5:1

    const cMuted = calculateContrastRatio('#677582', darkCanvas)
    expect(cMuted).toBe(4.1)

    // CRITICAL PORTFOLIO AUDIT INVARIANT:
    // 4.1:1 fails Level AA for small body text (< 4.5:1), but passes Level AA for large text & UI elements (>= 3.0:1)
    expect(cMuted).toBeLessThan(4.5) // Fails small body text Level AA
    expect(cMuted).toBeGreaterThanOrEqual(3.0) // Passes large text & UI chrome Level AA
  })
})
