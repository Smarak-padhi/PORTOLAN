import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { PORTOLAN_TIMINGS } from '../renderer/components/ui/PortolanMotion.js'
import { getSplitStorageKey } from '../renderer/components/ui/ResizableSplitPane.js'

const RENDERER_DIR = path.resolve(__dirname, '../renderer')

describe('Phase 12.5 Round 1 — UI Primitives, Navigation, Palette, Splits & P0 Fixes', () => {
  it('defines calibrated motion timing tokens within 90-450ms', () => {
    expect(PORTOLAN_TIMINGS.micro * 1000).toBeGreaterThanOrEqual(90)
    expect(PORTOLAN_TIMINGS.micro * 1000).toBeLessThanOrEqual(140)
    expect(PORTOLAN_TIMINGS.state * 1000).toBeGreaterThanOrEqual(180)
    expect(PORTOLAN_TIMINGS.state * 1000).toBeLessThanOrEqual(240)
    expect(PORTOLAN_TIMINGS.panel * 1000).toBeGreaterThanOrEqual(280)
    expect(PORTOLAN_TIMINGS.panel * 1000).toBeLessThanOrEqual(450)
  })

  it('scopes ResizableSplitPane storage keys by profileId and layoutId', () => {
    expect(getSplitStorageKey('dsa-main-split', 'prof-1')).toBe('portolan_split_prof-1_dsa-main-split')
    expect(getSplitStorageKey('dsa-main-split', null)).toBe('portolan_split_default_dsa-main-split')
  })

  it('defaults Meridian dock open on desktop viewports (>= 1024px) and consolidates sub-workspace bar in App.tsx', () => {
    const appSrc = fs.readFileSync(path.join(RENDERER_DIR, 'App.tsx'), 'utf8')
    expect(appSrc).toContain('window.innerWidth >= 1024')
    expect(appSrc).toContain('id="sub-workspace-tab-bar"')
    expect(appSrc).toContain('layoutId="subworkspace-tab-indicator"')
    expect(appSrc).toContain('PortolanMotionProvider')
  })

  it('retires Ada Study Folio label and focuses dialog container in SpotlightTourOverlay', () => {
    const folioSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/studio/AdaStudyFolio.tsx'), 'utf8')
    const compassSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/compass/DailyCompassView.tsx'), 'utf8')
    const tourSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/onboarding/SpotlightTourOverlay.tsx'), 'utf8')

    expect(folioSrc).not.toContain('ADA STUDY FOLIO')
    expect(folioSrc).toContain('STUDY FOLIO')
    expect(compassSrc).not.toContain('Ada Study Folio')
    expect(tourSrc).toContain('tabIndex={-1}')
    expect(tourSrc).toContain('dialogRef.current?.focus')
    expect(tourSrc).not.toContain('closeButtonRef')
  })

  it('eliminates hardcoded dark-slate hex/RGBA values in refactored components', () => {
    const files = [
      'components/search/UnifiedSearchModal.tsx',
      'components/compass/DailyCompassView.tsx',
      'components/dsa/DsaWorkspace.tsx',
      'components/dsa/AlgorithmVisualizer.tsx',
      'components/dsa/PrimmParsonsPanel.tsx',
      'components/library/LibraryView.tsx',
    ]
    const forbidden = ['#111418', '#28323A', '#21262D', '#1E232A', '#0D1014', 'rgba(15, 23, 42', '#56B6C2', '#81B29A', '#D4A373']
    for (const rel of files) {
      const content = fs.readFileSync(path.join(RENDERER_DIR, rel), 'utf8')
      for (const token of forbidden) {
        expect(content, `${rel} should not contain ${token}`).not.toContain(token)
      }
    }
  })

  it('removes legacy cross-navigation buttons from CareerWorkspace and adds ResizableSplitPane', () => {
    const careerSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/career/CareerWorkspace.tsx'), 'utf8')
    expect(careerSrc).not.toContain("onNavigateSurface('PROJECTS')")
    expect(careerSrc).not.toContain("onNavigateSurface('RADAR')")
    expect(careerSrc).toContain('ResizableSplitPane')
  })

  it('wires command palette prefixes, commands, and lucide-react icons in UnifiedSearchModal', () => {
    const searchSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/search/UnifiedSearchModal.tsx'), 'utf8')
    expect(searchSrc).toContain('lucide-react')
    expect(searchSrc).toContain("trimmed.startsWith('>')")
    expect(searchSrc).toContain("trimmed.startsWith('@')")
    expect(searchSrc).toContain("trimmed.startsWith('#')")
    expect(searchSrc).toContain("trimmed.startsWith('?')")
    expect(searchSrc).toContain('Create note')
    expect(searchSrc).toContain('Reset workspace layouts')
    expect(searchSrc).toContain('previousFocusRef')
  })

  it('wires Slice A features in InstrumentSpine and Slice D features in DailyCompassView', () => {
    const spineSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/studio/InstrumentSpine.tsx'), 'utf8')
    const compassSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/compass/DailyCompassView.tsx'), 'utf8')

    expect(spineSrc).toContain('layoutId="spine-active-indicator"')
    expect(spineSrc).toContain('portolan_spine_expanded_')
    expect(spineSrc).toContain('role="tooltip"')

    expect(compassSrc).toContain('PortolanCheckbox')
    expect(compassSrc).toContain('SelectiveShinyButton')
    expect(compassSrc).toContain('PortolanToast')
    expect(compassSrc).toContain('portolan_compass_order_')
    expect(compassSrc).toContain('portolan_compass_duration_')
  })

  it('replaces native checkbox inputs across TSX workspaces with PortolanCheckbox', () => {
    const walkTsx = (dir: string): string[] => {
      const out: string[] = []
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) out.push(...walkTsx(full))
        else if (entry.name.endsWith('.tsx')) out.push(full)
      }
      return out
    }
    const tsxFiles = walkTsx(RENDERER_DIR)
    const offenders = tsxFiles.filter((filePath) => {
      if (filePath.endsWith('PortolanCheckbox.tsx')) return false
      const src = fs.readFileSync(filePath, 'utf8')
      return /type=["']checkbox["']/.test(src)
    })
    expect(offenders).toEqual([])
  })

  it('passes profileId to all ResizableSplitPane workspaces and avoids 100% + 8px overflow', () => {
    const splitSrc = fs.readFileSync(path.join(RENDERER_DIR, 'components/ui/ResizableSplitPane.tsx'), 'utf8')
    expect(splitSrc).toContain("const secondaryFlex =\n    collapsed === 'secondary'\n      ? '0 0 0%'\n      : '1 1 0%'")

    const splitConsumers = [
      'components/dsa/DsaWorkspace.tsx',
      'components/courses/AcademicIntelligencePanel.tsx',
      'components/projects/ProjectStudioWorkspace.tsx',
      'components/career/CareerWorkspace.tsx',
    ]
    for (const rel of splitConsumers) {
      const src = fs.readFileSync(path.join(RENDERER_DIR, rel), 'utf8')
      expect(src, `${rel} should pass profileId to ResizableSplitPane`).toContain('profileId={profileId}')
    }
  })
})
