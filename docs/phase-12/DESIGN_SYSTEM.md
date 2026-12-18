# Portolan Phase 12 Design System

## Philosophy

**"The student is the sailor. Portolan is the navigator. Meridian is their companion."**

Portolan's Phase 12 design system establishes a cohesive, calm, high-legibility Engineering OS visual language rooted in historical cartographic instruments (portolan charts, brass armillary spheres, archival vellum, and celestial astrolabes) paired with crisp modern engineering ergonomics.

## Core Principles

1. **Single Semantic Token Architecture:** All four themes (`celestial-astrolabe`, `archival-portolan`, `obsidian-black`, `paper-white`) drive the same CSS custom properties in `apps/desktop/src/renderer/index.html` (`--bg-app`, `--bg-surface`, `--bg-elevated`, `--text-primary`, `--text-secondary`, `--accent-primary`, `--accent-secondary`, `--border-subtle`, `--status-success`, `--status-warning`, `--status-danger`). Components never hardcode theme-specific hex colors.
2. **Typography Hierarchy:**
   - Brand wordmark (`PORTOLAN`): `Cinzel` (`600` / `700`)
   - Editorial workspace & hero headings: `Newsreader` (`400`, `600`, `700`, plus italic `400`/`600`)
   - UI body & controls: `Plus Jakarta Sans` (`400`, `500`, `600`, `700`)
   - Code, terminal, complexity badges, & shortcut keys: `JetBrains Mono` (`400`, `600`, `700`)
   - Mathematics: KaTeX bundled locally
3. **Calm Ergonomics & Honest State:**
   - Zero decorative AI slop (no neon glows, pulsing fake indicators, or unearned mastery badges).
   - Offline Mode 0 is represented honestly across the Meridian dock (`Offline` pill, deterministic local plan/search continuity).
   - Full `prefers-reduced-motion` and user-togglable `reducedMotion` support.
4. **Adaptive Density & Accessibility:**
   - Compact `56px` / `216px` left navigation spine with 6 primary workspaces + `Settings`.
   - `Ctrl+Shift+F` Focus Mode collapses chrome for distraction-free study or coding.
   - Customizable `fontScale` (`--portolan-font-scale`), `readingLineHeight` (`--portolan-reading-lh`), `uiDensity`, `editorFontSize`, and `meridianReducedMotion` persisted per profile via `AppearancePreferences`.
