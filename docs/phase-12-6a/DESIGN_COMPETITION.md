# Phase 12.6A — Design Competition Evaluation & Winner Selection

**Prototypes Evaluated (all rendered at `1366×768` in Celestial Astrolabe & Archival Portolan):**
- **Direction A — Editorial Precision:** [direction-a-editorial.html](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/docs/phase-12-6a/prototypes/direction-a-editorial.html) (`dir-a-celestial.png`, `dir-a-archival.png`)
- **Direction B — Immersive Observatory:** [direction-b-observatory.html](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/docs/phase-12-6a/prototypes/direction-b-observatory.html) (`dir-b-celestial.png`, `dir-b-archival.png`)
- **Direction C — Adaptive Portolan:** [direction-c-adaptive.html](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/docs/phase-12-6a/prototypes/direction-c-adaptive.html) (`dir-c-celestial.png`, `dir-c-archival.png`)

All 6 rendered PNGs were visually inspected prior to scoring to verify local `.woff2` font loading, contrast, spacing, and `1366×768` viewport fit.

---

## 1. 100-Point Rubric Scorecard

| Criterion | Max | Dir A: Editorial | Dir B: Observatory | Dir C: Adaptive |
|---|---:|---:|---:|---:|
| **Visual hierarchy** | 15 | 13 | 11 | **14** |
| **Usability** | 15 | 13 | 11 | **14** |
| **Typography** | 10 | **9** | 8 | **9** |
| **Brand distinctiveness** | 10 | 5 | **10** | 9 |
| **Academic usefulness** | 10 | 7 | 8 | **9** |
| **Information architecture** | 10 | 8 | 7 | **10** |
| **Accessibility** | 10 | 9 | 8 | **9** |
| **Responsive behaviour** | 5 | **5** | 3 | **5** |
| **Interaction quality** | 5 | 4 | 4 | **5** |
| **Performance** | 5 | **5** | 4 | **5** |
| **Implementation maintainability** | 5 | **5** | 3 | 4 |
| **Total Score** | **100** | **83 / 100** | **77 / 100** | **93 / 100** |

---

## 2. Side-by-Side Critique & Honest Weaknesses

### Direction A — Editorial Precision (`83 / 100`)
- **Strengths:** Effortless scanability (`dir-a-celestial.png`, `dir-a-archival.png`), crisp `Newsreader` + `Plus Jakarta Sans` + `JetBrains Mono` hierarchy, zero visual noise, and instant `1366×768` breathing room.
- **Weaknesses:**
  - **Low Brand Distinctiveness (`5/10`):** Without the `PORTOLAN` topbar wordmark, this screen is nearly indistinguishable from Linear or Things 3. Meridian is relegated to a small footer strip at the bottom.
  - **Static Academic Context (`7/10`):** No progressive disclosure for *why* a waypoint matters or what checkpoint defines completion.

### Direction B — Immersive Observatory (`77 / 100`)
- **Strengths:** Unmistakable cartographic & armillary identity (`10/10` brand distinctiveness). The rhumb-line/coastline chart backdrop, large `128px` Meridian armillary sphere, and two-column "Chart Notes" give strong narrative atmosphere (`dir-b-celestial.png`, `dir-b-archival.png`).
- **Weaknesses:**
  - **Nested-Card Overload (`11/15` hierarchy, `7/10` IA):** Cards sit inside panels inside a full-bleed SVG canvas (hero panel -> stat tiles + Meridian box; waypoints panel -> task cards). This creates competing borders and higher extraneous cognitive load (`impeccable` Visual Noise Floor warning).
  - **Space & Responsive Cost (`3/5`):** The `204px` sidebar plus two-column lower deck feels cramped below `1024px` and leaves less room for long task titles or inline code/syllabus context.
  - **No Direct Task Launch CTA:** Waypoint cards show duration badges (`35 min`) but lack an immediate `Start` action.

### Direction C — Adaptive Portolan (`93 / 100` — Winner)
- **Strengths:**
  - **Bounded Brand Soul + Calm Execution (`14/15` hierarchy, `10/10` IA):** Confines the maritime coastline/compass-rose SVG and interactive **Meridian** companion to a single, bounded welcome banner (`dir-c-celestial.png`, `dir-c-archival.png`), then transitions cleanly into an un-boxed, hairline-divided working list.
  - **High `Operate + Read` Ergonomics (`14/15` usability, `9/10` academic usefulness):** Integrates `60m / 90m / 120m` session-window presets with a proportional budget bar (`90 min available · 80 min planned · 10 min buffer`) and **progressive disclosure** (`Details` drawer revealing rationale & syllabus checkpoint without cluttering the resting view).
- **Honest Weaknesses Remaining (to fix in Step 3):**
  1. **Competing `Start` Buttons:** All three task rows currently render the same brass/verdigris-outlined `Start` button; only the *next uncompleted* waypoint should carry a solid primary CTA, with subsequent rows using a quieter ghost `Open` style.
  2. **Disclosure Affordance:** The `Details` text button lacks a subtle chevron (`▾`) indicating an inline expandable drawer.
  3. **Custom Slider Fallback:** Presets (`60m / 90m / 120m`) are fast, but a compact custom-minutes input or popover should remain available for odd windows (e.g., `75m`).

---

## 3. Winning Selection & Synthesis Mandate

**Selected Winner:** **Direction C — Adaptive Portolan (`93 / 100`)**, synthesizing:
- Direction A's **hairline-divided, un-boxed working list** and typographic restraint,
- Direction B's **original maritime/armillary visual storytelling** (bounded strictly to the welcome/planning banner + Meridian),
- `impeccable`'s **`Operate` + `Read` mode discipline** (progressive disclosure, `≤4` choices per decision point, zero nested-card bloat).

**Next Step:** Proceed to Phase 12.6A Step 3 (`apps/desktop/src/` integration) only after applying the 3 minor refinements above (single primary `Start` CTA on the next active task, chevron on `Details`, and custom session-window input).
