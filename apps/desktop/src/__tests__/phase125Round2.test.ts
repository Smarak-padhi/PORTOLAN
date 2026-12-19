import { describe, it, expect, beforeEach, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import {
  startMeridianActivity,
  updateMeridianActivity,
  completeMeridianActivity,
  failMeridianActivity,
  cancelMeridianActivity,
  clearCompletedMeridianActivities,
  getMeridianActivitiesSnapshot,
  resetMeridianActivitiesForTest,
} from '../renderer/components/studio/meridianActivityStore.js'
import {
  DEFAULT_APPEARANCE_PREFERENCES,
  switchThemeWithTransition,
} from '../renderer/components/studio/telemetryCodexTokens.js'
import { resolveSpotlightTourKeyAction } from '../renderer/components/onboarding/SpotlightTourOverlay.js'

const RENDERER_DIR = path.resolve(__dirname, '../renderer')

describe('Phase 12.5 Round 2 — Slices F–L', () => {
  beforeEach(() => {
    resetMeridianActivitiesForTest()
  })

  it('Slice F: meridianActivityStore tracks concurrent operations, measurable %, completion, failure, and cancellation', () => {
    const onCancel = vi.fn()
    const id1 = startMeridianActivity({
      kind: 'Document indexing',
      label: 'Indexing Lecture 4',
      progressPct: 25,
    })
    const id2 = startMeridianActivity({
      kind: 'AI request processing',
      label: 'Querying local records',
      progressPct: null,
      onCancel,
    })

    expect(getMeridianActivitiesSnapshot()).toHaveLength(2)
    updateMeridianActivity(id1, { progressPct: 80 })
    expect(getMeridianActivitiesSnapshot().find((a) => a.id === id1)?.progressPct).toBe(80)

    cancelMeridianActivity(id2)
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(getMeridianActivitiesSnapshot().find((a) => a.id === id2)?.status).toBe('Cancelled')

    completeMeridianActivity(id1, 'Indexed 12 pages')
    expect(getMeridianActivitiesSnapshot().find((a) => a.id === id1)?.status).toBe('Completed')
    expect(getMeridianActivitiesSnapshot().find((a) => a.id === id1)?.progressPct).toBe(100)

    const id3 = startMeridianActivity({ kind: 'Test execution', label: 'Running Python tests' })
    failMeridianActivity(id3, 'SyntaxError on line 2')
    expect(getMeridianActivitiesSnapshot().find((a) => a.id === id3)?.status).toBe('Failed')

    clearCompletedMeridianActivities()
    expect(getMeridianActivitiesSnapshot()).toHaveLength(0)
  })

  it('Slice F: MeridianActivityBar integrates into App.tsx topbar and respects quiet/focus modes', () => {
    const barSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/studio/MeridianActivityBar.tsx'), 'utf8')
    const appSrc = fs.readFileSync(path.join(RENDERER_DIR, 'App.tsx'), 'utf8')

    expect(barSrc).toContain("if (meridianMode === 'hidden')")
    expect(barSrc).toContain('if (isFocusMode && running.length === 0)')
    expect(barSrc).toContain('role="progressbar"')
    expect(barSrc).toContain('cancelMeridianActivity')
    expect(appSrc).toContain('<MeridianActivityBar')
    expect(appSrc).toContain("kind: 'Focus-session progress'")
    expect(appSrc).toContain("kind: 'AI request processing'")

    const courseSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/courses/CourseWorkspace.tsx'), 'utf8')
    expect(courseSrc).toContain("kind: 'Local OCR'")
    expect(courseSrc).toContain("kind: 'Resource import'")
  })

  it('Slice G: MeridianAvatar preserves silhouette, uses natural blink/realignment, and never continuously spins', () => {
    const avatarSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/brand/MeridianAvatar.tsx'), 'utf8')
    expect(avatarSrc).toContain('meridianNaturalBlink')
    expect(avatarSrc).toContain('getRingTransform')
    expect(avatarSrc).toContain('getGazeOffset')
    expect(avatarSrc).toContain('staticMode')
    expect(avatarSrc).toContain('minimized')
    expect(avatarSrc).not.toContain('meridianRingSlow 3.6s linear infinite')
    expect(avatarSrc).not.toContain('360deg')
  })

  it('Slice H: UniversalCompanionView and CompanionDialogueFlap support multiline composer, provider badge, Stop/Retry/Copy, citations, and activity drawer', () => {
    const companionSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/companion/UniversalCompanionView.tsx'), 'utf8')
    const flapSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/studio/CompanionDialogueFlap.tsx'), 'utf8')

    for (const src of [companionSrc, flapSrc]) {
      expect(src).toContain('<textarea')
      expect(src).toContain('!e.shiftKey')
      expect(src).toContain('Mode 0 Offline')
      expect(src).toContain('Ollama')
      expect(src).toContain('BYOK')
      expect(src).toContain('Stop')
      expect(src).toContain('Retry')
      expect(src).toContain('Copy')
      expect(src).toContain('onOpenDocumentAtPage')
      expect(src).toContain('View activity')
    }

    expect(companionSrc).toContain('Documents retrieved')
    expect(companionSrc).toContain('Approved sources selected')
    expect(companionSrc).toContain('Inference requested')
    expect(companionSrc).toContain('Response received')
    expect(companionSrc).toContain('Citations verified')
    expect(companionSrc).toContain('cancelMeridianActivity')

    const appSrc = fs.readFileSync(path.join(RENDERER_DIR, 'App.tsx'), 'utf8')
    expect(appSrc).toContain('onStopGeneration={handleStopFlapGeneration}')
    expect(appSrc).toContain('pipelineEvents={flapPipelineEvents}')
    expect(flapSrc).toContain('staticMode={meridianMode === \'static\'}')
  })

  it('Slice I: DsaWorkspace supports debounced autosave, execution mode indicator, run cancellation, and lazy CodeMirror', () => {
    const dsaSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/dsa/DsaWorkspace.tsx'), 'utf8')
    expect(dsaSrc).toContain("const DsaCodeEditor = lazy(() => import('./DsaCodeEditor.js'))")
    expect(dsaSrc).toContain('Trusted Local Code · Python 3')
    expect(dsaSrc).toContain('Syntax-Highlighting Only · No Execution')
    expect(dsaSrc).toContain('Cancel Run')
    expect(dsaSrc).toContain('cancelMeridianActivity')
    expect(dsaSrc).toContain('Draft autosaved')
    expect(dsaSrc).toContain('e.shiftKey && e.key === \'Enter\'')
  })

  it('Slice J: AlgorithmVisualizer renders variable inspector, pointer labels, array indices, Replay/Reset, and trace source badge', () => {
    const vizSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/dsa/AlgorithmVisualizer.tsx'), 'utf8')
    expect(vizSrc).toContain('data-testid="visualizer-variable-inspector"')
    expect(vizSrc).toContain('data-testid="visualizer-trace-source-badge"')
    expect(vizSrc).toContain('Curated Reference Demo')
    expect(vizSrc).toContain('Student Execution Trace')
    expect(vizSrc).toContain('[{idx}]')
    expect(vizSrc).toContain('Replay')
    expect(vizSrc).toContain('Reset')
    expect(vizSrc).toContain('aria-live="polite"')
  })

  it('Slice K: AppearancePreferences, PersonalCompassModal, View Transition fallback, and zero startup white flash', () => {
    expect(DEFAULT_APPEARANCE_PREFERENCES.uiDensity).toBe('comfortable')
    expect(DEFAULT_APPEARANCE_PREFERENCES.decorationIntensity).toBe('balanced')
    expect(DEFAULT_APPEARANCE_PREFERENCES.animationMode).toBe('full')
    expect(DEFAULT_APPEARANCE_PREFERENCES.meridianMode).toBe('animated')
    expect(DEFAULT_APPEARANCE_PREFERENCES.sidebarCollapsedDefault).toBe(false)

    // Fallback works cleanly in Node / non-ViewTransition environments
    const applyFn = vi.fn()
    switchThemeWithTransition(applyFn, false)
    expect(applyFn).toHaveBeenCalledTimes(1)

    const modalSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/compass/PersonalCompassModal.tsx'), 'utf8')
    const htmlSrc = fs.readFileSync(path.join(RENDERER_DIR, 'index.html'), 'utf8')

    expect(modalSrc).toContain('Reset workspace layouts')
    expect(modalSrc).toContain('Restore appearance defaults')
    expect(modalSrc).toContain('UI Density')
    expect(modalSrc).toContain('Decoration Intensity')
    expect(modalSrc).toContain('Animation Mode')
    expect(modalSrc).toContain('Meridian Companion Mode')

    expect(htmlSrc).toContain('background-color: #0B101B')
    expect(htmlSrc).toContain('var(--portolan-bg-main, #0B101B)')
    expect(htmlSrc).toContain('::view-transition-old(root)')
    const spineSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/studio/InstrumentSpine.tsx'), 'utf8')
    expect(spineSrc).toContain('defaultCollapsed')
  })

  it('Slice L: SpotlightTourOverlay uses ResizeObserver + keyboard navigation, and PortolanOnboardingModal persists step', () => {
    expect(resolveSpotlightTourKeyAction('Escape', 0, 5)).toBe('close')
    expect(resolveSpotlightTourKeyAction('ArrowRight', 0, 5)).toBe('next')
    expect(resolveSpotlightTourKeyAction('ArrowRight', 4, 5)).toBe('close')
    expect(resolveSpotlightTourKeyAction('ArrowLeft', 2, 5)).toBe('prev')

    const tourSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/onboarding/SpotlightTourOverlay.tsx'), 'utf8')
    const onboardingSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/onboarding/PortolanOnboardingModal.tsx'), 'utf8')

    expect(tourSrc).toContain('ResizeObserver')
    expect(tourSrc).toContain('requestAnimationFrame')
    expect(onboardingSrc).toContain('portolan_onboarding_step')
  })
})
