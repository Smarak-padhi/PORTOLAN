# Phase 12.6A — Design Competition Evaluation & Ranked Recommendation

**Prototypes Evaluated (all rendered at `1366×768` across `Celestial Astrolabe` & `Archival Portolan`, in `New`, `Populated`, and `Exam` states — 18 PNGs + 3 real-time 30 FPS MP4 recordings):**
- **Interactive Gallery:** [prototype-gallery.html](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/docs/phase-12-6a/prototype-gallery.html)
- **Direction A — Editorial Precision:** [direction-a-editorial.html](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/docs/phase-12-6a/prototypes/direction-a-editorial.html) (`dir-a-{celestial,archival}-{new,populated,exam}.png`)
- **Direction B — Immersive Observatory:** [direction-b-observatory.html](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/docs/phase-12-6a/prototypes/direction-b-observatory.html) (`dir-b-{celestial,archival}-{new,populated,exam}.png`)
- **Direction C — Adaptive Portolan:** [direction-c-adaptive.html](file:///c:/Users/smara/Desktop/PROJECTS/PORTOLAN/docs/phase-12-6a/prototypes/direction-c-adaptive.html) (`dir-c-{celestial,archival}-{new,populated,exam}.png`)

All prototypes use the isolated Semester 3 student fixture (`Smarak`, `B.Tech Computer Science Engineering`, `CSE 2221`, `CSE 2631`, `CSE 2195`, `Probability and Statistics`) with student-friendly language (`Offline`, `Activity`, `Scheduled reviews`, `Your saved materials`, `Learning progress` — zero `FSRS` / `Mode 0` / `SQLite` jargon).

---

## 1. 100-Point Rubric Scorecard (11 Criteria)

| Criterion | Max | Dir A: Editorial | Dir B: Observatory | Dir C: Adaptive |
|---|---:|---:|---:|---:|
| **1. Visual hierarchy** | 15 | 13 | 11 | **14** |
| **2. Usability** | 15 | 13 | 11 | **14** |
| **3. Typography** | 10 | **10** | 8 | 9 |
| **4. Brand distinctiveness** | 10 | 6 | **10** | 9 |
| **5. Academic usefulness** | 10 | 8 | 8 | **9** |
| **6. Information architecture** | 10 | 8 | 7 | **10** |
| **7. Accessibility** | 10 | 9 | 8 | **9** |
| **8. Responsive behaviour** | 5 | **5** | 3 | **5** |
| **9. Interaction quality** | 5 | 4 | 4 | **5** |
| **10. Performance** | 5 | **5** | 4 | **5** |
| **11. Implementation maintainability** | 5 | **5** | 3 | 4 |
| **Total Score** | **100** | **86 / 100** | **77 / 100** | **93 / 100** |

---

## 2. Side-by-Side Critique & Honest Weaknesses (>= 3 per Direction)

### Rank 1 (Winner): Direction C — Adaptive Portolan (`93 / 100`)
- **Strengths:**
  - **Bounded Brand Soul + Calm Working Plane (`14/15` hierarchy, `10/10` IA):** Confines the `96px` Companion Meridian armillary sphere, theme-specific coastline/astrolabe engraving, and single primary CTA (`Start Linked list implementation`) to a crisp top Welcome & Horizon strip, then transitions into an un-boxed `62% / 38%` working plane.
  - **Due vs Recommended Clarity (`14/15` usability, `9/10` academic usefulness):** Separates `Due today` from `Recommended today`, pairs `60m / 90m / 120m` presets with a live proportional budget bar, and keeps secondary context (`Scheduled reviews`, `Active assignments`, `Your saved materials`, `Activity`) in collapsible progressive-disclosure accordions.
  - **Collapsible `208px / 56px` Sidebar:** Adapts cleanly between discoverable labels for new students and a compact `56px` icon rail for deep study sessions.
- **Concrete Weaknesses (3):**
  1. **Overflow Menu (`⋯`) Discoverability:** Clicking `⋯` opens an inline detail drawer, which is helpful, but the ellipsis icon alone does not signal "expand rationale" as clearly as a labeled toggle or chevron (`▾`).
  2. **Welcome Strip Vertical Footprint in Exam Mode:** At `1366×768`, the top Welcome & Horizon strip consumes ~185px even during urgent exam prep, pushing the `Recommended today` section near the bottom fold.
  3. **Custom Time Window Missing:** Presets (`60m / 90m / 120m`) cover common blocks, but a student with `75 min` or `45 min` has no inline custom-minutes input.

### Rank 2: Direction A — Editorial Precision (`86 / 100`)
- **Strengths:**
  - **Best-in-Class Typographic Craft (`10/10` typography):** The asymmetric `64ch` reading/plan column + `300px` margin column (`dir-a-celestial-populated.png`, `dir-a-archival-exam.png`) feels like a true engineering folio. Zero nested cards, crisp hairline dividers, and a restrained marginalia compass rose.
  - **Low Cognitive Load:** Every task row has one clear role and generous breathing room.
- **Concrete Weaknesses (3):**
  1. **Icon-Only `56px` Rail Hurts First-Timers (`13/15` usability):** New students (`dir-a-celestial-new.png`) must hover or guess what the 5 rail icons represent because there are no text labels.
  2. **Subtle Brand Presence (`6/10` brand distinctiveness):** With Meridian scaled down to `28px` in the margin colophon and no horizon strip, the app feels closer to a generic editorial reader than a bespoke cartographic companion.
  3. **No Due vs Recommended Separation:** `Today's Study Plan` renders all 3 tasks in a flat list without distinguishing urgent due items from recommended follow-ups.

### Rank 3: Direction B — Immersive Observatory (`77 / 100`)
- **Strengths:**
  - **Peak Cartographic & Armillary Identity (`10/10` brand distinctiveness):** The `200px` Hero Meridian antique brass armillary sphere (`dir-b-celestial-populated.png`, `dir-b-archival-exam.png`) paired with the constellation/astrolabe backdrop (Celestial) or coastline/compass rose (Archival) and `224px` observatory sidebar + voyage footer creates unmistakable product character.
- **Concrete Weaknesses (4):**
  1. **Nested-Card Visual Noise (`11/15` hierarchy, `7/10` IA):** Waypoint cards sit inside a rounded panel below a large rounded horizon panel, creating multiple competing borders (`impeccable` Visual Noise Floor).
  2. **Weak Responsive Behavior (`3/5`):** The fixed `224px` sidebar + `224px` Hero Meridian stage + 2-column lower deck (`Nodal Waypoint Timeline` + `Harbor Watch`) cramps below `1100px`.
  3. **Missing Session-Window Controls:** Displays `90 min / 80 min / 10 min` chips, but unlike A and C, offers no `60m / 90m / 120m` adjustment control.
  4. **Over-Prominent Hero Height:** The `236px+` panoramic horizon pushes the actual study waypoints into the lower half of the `1366×768` viewport.

---

## 3. Ranked Recommendation

1. **Adopt Direction C — Adaptive Portolan (`93 / 100`)** as the primary architecture for `Daily Compass` and core `Operate + Read` workspaces.
2. **Borrow from Direction A (`86 / 100`):** Keep A's un-boxed `64ch` reading measure for long-form Course Folio / Notes views and its hairline-divided margin discipline.
3. **Borrow from Direction B (`77 / 100`):** Reserve B's `200px` Hero Meridian armillary sphere and full panoramic horizon strictly for **First-Run Onboarding (`new` state)** and **Milestone/Welcome moments**, while keeping daily study sessions on C's `96px` Companion scale.
