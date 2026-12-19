# Phase 12.6A — Background Art Direction & Direction C Refinement

**Scope:** Additional Background Art Direction, Asset Optimization, Direction C Prototype Refinement (`direction-c-adaptive.html`), 10× `1366×768` Verification Captures, `30 FPS` Real-Time Interaction Recording, and Portable Review Package.  
**Constraint Check:** Zero modifications to `apps/desktop/src/` or `packages/`; no release tags created.

---

## 1. Signature Background Concepts & Composition

All four 16:9 illustrations (`1344×756`) share a **left-quiet / right-anchored** composition engineered specifically for Portolan's `208px` sidebar + `62%` study plan + `38%` contextual column:

1. **Dark Concept A — The Observatory (`observatory-dark.webp`)**
   - **Mood:** Midnight coastal observatory dome perched on a stone cliff, warm amber interior lantern light, and subtle brass celestial armillary arcs in the upper-right sky.
   - **UI Fit:** Deep `#090E18`–`#101A28` ocean/sky negative space fills the left 60% behind the study plan, keeping task rows calm and legible.
2. **Dark Concept B — Midnight Voyage (`midnight-voyage-dark.webp`)**
   - **Mood:** Full-rigged sailing vessel crossing calm dark waters beneath a Milky Way starfield, with warm cabin lantern reflections on the bottom-right sea.
   - **UI Fit:** Minimalist dark horizon on the left 60%; vessel and starband sit cleanly behind the right-hand contextual column.
3. **Light Concept A — Archival Cartographer (`archival-cartographer-light.webp`)**
   - **Mood:** Warm vellum portolan chart with delicate rhumb lines, hand-inked coastline, sailing ship, compass rose, and brass dividers in the bottom-right corner.
   - **UI Fit:** Clean `#FAF7EF` parchment negative space on the left 60% preserves editorial contrast for `Archival Portolan` and `Paper White`.
4. **Light Concept B — Morning Harbour (`morning-harbour-light.webp`)**
   - **Mood:** Watercolor coastal harbour town at dawn with soft ochre/verdigris reflections and gentle boats moored along the right-hand quay.
   - **UI Fit:** Soft warm-white sky/paper wash on the left 65% prevents visual noise under dense typography.

---

## 2. Asset Optimization & Decoded Pixel Memory

Converted from `1344×756` `.jpg` originals via `ffmpeg` (`-c:v libwebp -q:v 80 -preset picture -compression_level 6`):

| Asset | Dimensions | Compressed Size | Decoded Pixel Memory (`W × H × 4`) |
|---|---:|---:|---:|
| `observatory-dark.webp` | `1344 × 756` | `43,092 B` (`42.08 KB`) | `4,064,256 B` (`3.88 MiB`) |
| `midnight-voyage-dark.webp` | `1344 × 756` | `29,396 B` (`28.71 KB`) | `4,064,256 B` (`3.88 MiB`) |
| `archival-cartographer-light.webp` | `1344 × 756` | `58,986 B` (`57.60 KB`) | `4,064,256 B` (`3.88 MiB`) |
| `morning-harbour-light.webp` | `1344 × 756` | `55,604 B` (`54.30 KB`) | `4,064,256 B` (`3.88 MiB`) |

- **Pair Budget Check (`< 1.00 MB` / `< 1024 KB`):**
  - `Observatory` + `Archival Cartographer` = `102,078 B` (**`99.69 KB`** — 90% under the 1 MB cap)
  - `Midnight Voyage` + `Morning Harbour` = `85,000 B` (**`83.01 KB`** — 92% under the 1 MB cap)
  - All 4 assets combined = `187,078 B` (`182.69 KB`).
- **Memory Discipline:** Keeping native `1344×756` avoids unnecessary upscaling, capping GPU/RAM decoded surface footprint at **`3.88 MiB` per active background** (and `0 B` in `Solid` mode).

---

## 3. Independent 4-Theme × Background & Presentation Architecture

In `docs/phase-12-6a/prototypes/direction-c-adaptive.html`, **color theme** and **background artwork** are decoupled:

- **4 Themes:** `Celestial Astrolabe`, `Archival Portolan`, `Obsidian Black`, `Paper White`.
- **6 Background Sources:** `Solid`, `Observatory`, `Midnight Voyage`, `Archival Cartographer`, `Morning Harbour`, and **Custom Wallpaper Import** (client-side validation enforcing `image/webp | image/png | image/jpeg`, `<= 5 MB`, and `>= 800×450` dimensions).
- **3 Presentation Modes:**
  1. `Header-only`: Illustration confined to the Welcome/Horizon strip; working plane remains 100% solid.
  2. `Full workspace`: Illustration spans the workspace stage behind a directional scrim + opaque reading/plan surfaces.
  3. `Immersive onboarding`: Atmospheric backdrop behind the `New` 4-card onboarding stage.
- **Fine Controls:** `Solid / Illustrated` one-click toggle, `Intensity` (`10%–100%`), `Blur` (`0px–16px`), `Static / Subtle` motion toggle, and `Reset to defaults` inside **Settings > Appearance**.

---

## 4. Scrim, Contrast & Restrained Motion Design

- **Scrim & Contrast (`>= 4.5:1`):**
  - `Full workspace` mode applies a two-layer directional scrim (`rgba(var(--scrim-rgb), 0.94)` on the left `0%–48%` tapering to `0.34` on the far right) plus opaque/high-opacity surfaces (`0.78–0.84` on `.study-plane` / `.context-col` and `1.0` on `.session-drawer`, `.row-drawer`, and `.appearance-panel`).
  - Dense reading, task-detail, and active study-session drawers sit on fully opaque `--bg-surface-opaque` cards so text never competes with illustration linework.
- **Restrained Environmental Motion:**
  - Default is `Static`.
  - `Subtle` mode adds a single GPU-composited radial starlight/lantern shimmer (`ambientShimmer`, `14s ease-in-out infinite`, `opacity` + `transform: scale(1..1.04)` only) — zero layout thrashing, zero parallax scroll listeners.
  - Automatically disabled under `@media (prefers-reduced-motion: reduce)`.

---

## 5. Direction C Prototype Refinements & Impeccable Critique

Key fixes implemented in `direction-c-adaptive.html`:

1. **Approved 6-Workspace Shell + Settings:** Restored `Compass`, `Courses`, `Practice`, `Projects`, `Career & Radar`, `Companion`, + `Settings`, with `Learning Progress` as a contextual secondary view and the approved Sail-and-Compass `P` SVG mark (`apps/desktop/assets/portolan-mark.svg`).
2. **Corrected Task Interaction Model (Critical Invariant):**
   - `Start` opens the **Active Study Session** workflow drawer (`startStudySession`) without completing the task.
   - `Open` opens the task detail/material drawer (`openMaterialDrawer`) without completing the task.
   - Completion occurs **only** on explicit checkbox click (or explicit `Mark Complete` inside the active session drawer), paired with a non-blocking **Undo toast**.
3. **Affordance & Density Polish:**
   - Replaced `⋯` with explicit `Details ▾ / ▴` (`aria-expanded`).
   - Added inline **custom-minute input** (`15–360m`) beside `60m / 90m / 120m` presets.
   - Tightened Exam-mode welcome strip padding (`exam-compact`) so tasks stay prominent above the fold.
   - Added `?chrome=clean` to hide prototype-only state switchers from topbar chrome.
   - Added hover/focus floating tooltips on the collapsed `56px` rail.

---

## 6. Verification Record

- **10× `1366×768` PNG Captures:** `docs/phase-12-6a/backgrounds/01-*.png` through `10-*.png` rendered via headless Chromium and visually inspected.
- **Automated Interaction Assertions (Chromium):** Verified `?chrome=clean`, `Start` -> `.session-drawer` (0 tasks completed), `Open` -> `.row-drawer` (0 tasks completed), checkbox -> `.plan-row.done` + `.undo-toast`, and custom-minute input -> live budget recalculation.
- **Real-Time Recording:** `audit/10-realtime-background-switching.mp4` (`1366×768`, `30/1` FPS `ffprobe`-verified, `12.0s`, `998,318 B`).
- **Portable Package:** `docs/phase-12-6a/background-review-gallery.html` + `audit/phase-12-6a-background-review.zip`.
