# Visual Identity Research (R5)

**Narrative Anchor:** *"Every engineering student is a sailor navigating an unfamiliar ocean; Portolan is the navigator that helps them chart their own course."*  
**Design Guardrail:** Avoid literal pirate-ship clichés, cheesy wooden textures, glowing AI gradients, emoji clutter, and decorative noise that alienate serious engineering students.  
**Stitch MCP Status Note:** A Stitch project (`projects/4945720773125930024`) was initialized prior to a mid-session server restart; following the restart, MCP tool bindings were unavailable in the runtime, so no Stitch screens were generated and no unperformed Stitch critique is claimed. Below, the `unslop` craft framework is applied directly to Portolan's existing UI (`App.tsx`, `InstrumentSpine.tsx`, `MascotFamily.tsx`) and to the 6 candidate visual directions.

---

## 1. Six Distinct Creative Directions

| Direction | Aesthetic World & Inspiration | Signature Visual Detail | App Icon & Wordmark Concept | Best Fit / Risk |
|---|---|---|---|---|
| **1. Deep Harbour (Modern Maritime Navigation)** | Deep harbour water (`#0D2233`), sea-glass teal (`#73E2CC` / `#006B65`), warm chart vellum (`#F9F6EE`), brass dividers (`#F4C779`). | Crisp `1px` chart-grid hairline + subtle rhumb-line/compass-tick progress bar. | Geometric sextant-arc + vector wave-crest inside a rounded-square dark-harbour badge; `Newsreader` + `Plus Jakarta Sans` wordmark. | **Best balance** of distinctive nautical identity, syntax-friendly dark surfaces, and warm low-glare reading vellum. |
| **2. Atlantic Blue (Oceanic Telemetry)** | Deep Atlantic navy (`#111C36`), crisp ice-white (`#F5F8FF`), signal cobalt (`#244EC3` / `#A9C7FF`), buoy coral (`#FFB59C`). | Crisp latitude/longitude coordinate ticks in tabular monospace. | Minimalist buoy/radar-sweep monogram in cobalt & ice-white. | High technical clarity; **risk:** resembles generic developer SaaS (VS Code / Linear / Jira) unless paired with strong maritime typography. |
| **3. Coastal Pine (Pacific Northwest Cartography)** | Deep evergreen fjord (`#112B27`), seafoam (`#9BE3BE` / `#235F4C`), lichen parchment (`#F7F7EE`), ochre (`#E6CC82`). | Topographic contour-line divider in empty states & onboarding. | Layered pine-cape & compass-needle negative-space mark. | Calm & restorative; **risk:** green-tinted surfaces clash with green code-diff / test-pass indicators and feel less "oceanic navigation." |
| **4. Celestial Astrolabe (Night-Sky Navigation)** | Midnight observatory (`#0B101B`), warm starlight (`#F4F1EA`), astrolabe gold (`#E8B86D` / `#8B5A12`), zenith blue (`#7CA8E8`). | Precision circular astrolabe degree-ring around focus timers & mastery gauges. | Concentric brass astrolabe arcs intersecting a North Star vertex. | Distinctively scholarly & timeless; **risk:** gold-on-black can read slightly "luxury/fintech" if overused. |
| **5. Archival Portolan Vellum (Historical Cartography)** | Aged ink-sepia (`#171512`), warm manuscript vellum (`#FAF6EC`), burnished copper (`#8F4B18` / `#D99B52`), verdigris (`#1C6460`). | Hand-ruled double-hairline folio border on study & reading views. | Eight-point wind-rose (compass rose) drawn with crisp hairline geometry (no distressed/pirate textures). | Unmistakably literary & academic; **risk:** dark-sepia mode can feel muddy on cheap laptop TN panels compared to cool-navy `#0D2233`. |
| **6. Editorial Ink & Chart (Swiss Maritime Technical)** | Pure charcoal ink (`#101418`), crisp paper (`#FFFFFF` / `#F4F6F8`), harbour teal (`#0F6B5B` / `#63C7B2`), amber (`#E09F5A`). | Strict Swiss typographic rules with tabular monospace telemetry indices. | Minimalist `P` formed by a meridian arc and plumb line. | Zero distraction for 8-hour coding/DSA; **risk:** pure `#FFFFFF` light mode causes glare on cheap displays; lower emotional warmth on website. |

---

## 2. `unslop` Audit of Portolan's Current UI (`App.tsx`, `InstrumentSpine.tsx`, `MascotFamily.tsx`)

Applying the `unslop` 9-pass rubric to the actual codebase at `bd8dd29`:
1. **Slop Tells Present Today:**
   - `MascotFamily.tsx:60,87`: Uses `Sparkles` icon, `backdropFilter: 'blur(8px)'`, and `0 0 12px ${color}22` colored glow shadows on activity bubbles, plus 17 broken PNG `<img>` references.
   - `telemetryCodexTokens.ts`: `textMuted` (`#677582` dark / `#7D7466` light) fails WCAG 2.2 AA (`4.06:1` and `4.19:1`).
   - `InstrumentSpine.tsx`: 12 unlabeled icons in a 44px rail creates severe navigation density and symbol ambiguity (`MAP` vs `COMPANION` vs `DISCOVERY`).
   - `App.tsx`: `CompanionDialogueFlap` and `UniversalCompanionView` duplicate AI/companion entry points.
2. **Direction for Portolan ("Calm, Exact, Charted"):**
   - **Chrome:** Quiet tinted neutrals (`#0D2233` / `#F9F6EE` in Deep Harbour), `1px` hairlines, zero colored glows, zero decorative emojis.
   - **Moments of Craft:** Put richness into **content moments**—the interactive algorithm visualizer, the KaTeX derivation cards, the Knowledge Graph, and the Daily Compass briefing—not the surrounding chrome.
   - **Motion:** Functional transitions only (`120ms`–`200ms` ease-out); zero looping pulse/ping on static badges.

---

## 3. Simplified Workspace Navigation Architecture

Consolidate the 12 current `InstrumentSpine` surfaces into **6 primary workspaces** (plus `Ctrl+K` Command Palette):
1. **Compass** *(Default Home)* — Daily briefing, FSRS due queue, upcoming deadlines, Engineering Passport.
2. **Courses** — Syllabi, PDF reader, Markdown/KaTeX notes, FSRS flashcards, Assignment breakdown, Library/Discovery folded inside.
3. **Practice (DSA)** — 19-topic curriculum, local Python/PRIMM/Parsons, visualizers, Mistake Intelligence.
4. **Projects** — 18 dossiers, Design Mentor/ADRs, repo scanner, `.tours/` walkthroughs, Defense prep.
5. **Career & Radar** — Opportunity feeds + `.ics` deadlines (tab 1) paired with Role Roadmaps, Resume Vault, and Interview Lab (tab 2).
6. **Companion** — Grounded Q&A, unified Knowledge Map (absorbing `MAP` tab), Personal Memory, Workflows.
*(Retire `ADA_FOLIO` as a separate broken surface by unifying notes into `Courses`, and remove `CompanionDialogueFlap` + `companion.html`.)*
