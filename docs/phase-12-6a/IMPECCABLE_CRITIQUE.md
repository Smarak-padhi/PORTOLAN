# Phase 12.6A — Impeccable Design Critique

**Target:** Phase 12.6A 3-Direction Prototypes (`direction-a-editorial.html`, `direction-b-observatory.html`, `direction-c-adaptive.html`) across 18 `1366×768` states (`celestial` / `archival` × `new` / `populated` / `exam`).  
**Method:** Single-context design review against `impeccable/reference/critique-rubric.md` & `critique.md` (visual inspection of all rendered PNGs + live Chromium interaction recordings).

---

## 1. Design Specificity Verdict

All three directions are **genuinely authored for Portolan** rather than generic SaaS templates:
- **Typography & Materiality:** `Cinzel` + `Newsreader` + `Plus Jakarta Sans` + `JetBrains Mono` paired with `Celestial Astrolabe` (`#090E18` + aged brass `#E8B86D`) and `Archival Portolan` (`#FAF7EF` + verdigris `#176A62`) ground the product in navigation and engineering study.
- **Meridian Character Consistency:** The antique brass armillary sphere SVG (intersecting engraved rings, dark circular face, cream pill eyes, midnight-blue star pennant, tripod base) scales cleanly across `28px` (Dir A), `200px` (Dir B), and `96px` (Dir C) without duplicate avatars.
- **Structural Differentiation:** Direction A (asymmetric `64ch + 300px` editorial folio), Direction B (`224px` observatory + nodal waypoint timeline + Harbor Watch), and Direction C (collapsible `208px/56px` sidebar + `96px` horizon strip + `62%/38%` un-boxed working plane) solve the same student fixture with three genuinely distinct spatial architectures.

---

## 2. Cognitive Load Assessment (`impeccable` 8-Item Checklist)

| Checklist Item | Dir A: Editorial | Dir B: Observatory | Dir C: Adaptive |
|---|---|---|---|
| **Single focus** | Pass | Partial (competing card borders) | **Pass** |
| **Chunking (`≤4` items/group)** | Pass (3 tasks) | Pass (3 waypoints) | **Pass** (`2` due + `1` rec) |
| **Grouping** | Pass | Pass | **Pass** |
| **Visual hierarchy** | Pass | Partial (hero & lower deck compete) | **Pass** |
| **One thing at a time** | Pass | Pass | **Pass** |
| **Minimal choices (`≤4`)** | Pass | Pass | **Pass** |
| **Working memory** | Pass | Pass | **Pass** |
| **Progressive disclosure** | Partial (all margin blocks open) | Partial (all Harbor Watch open) | **Pass** (accordions + `⋯` drawer) |
| **Failures** | **1 failure (low)** | **3 failures (moderate)** | **0 failures (low)** |

---

## 3. Nielsen's 10 Heuristics (0–4 Scale, Focused on Winner: Direction C)

| # | Heuristic | Score | Key Issue & Next Point |
|---|---|---:|---|
| 1 | Visibility of System Status | 4 | Live `90 min / 80 min / 10 min` bar, `Offline` pill, and Meridian state updates immediately on check-off. |
| 2 | Match System / Real World | 4 | 100% student-friendly vocabulary (`Offline`, `Scheduled reviews`, `Your saved materials`, `Activity`). Zero `FSRS` / `Mode 0` / `SQLite` jargon. |
| 3 | User Control and Freedom | 3 | Tasks toggle cleanly and `new` state has `Skip`, but there is no `Undo` toast if a student accidentally checks off a task (`F3 -> 4`). |
| 4 | Consistency and Standards | 4 | Cohesive hairline rules, consistent `Start` (primary) vs `Open` (secondary) row hierarchy, and uniform theme tokens. |
| 5 | Error Prevention | 3 | Presets (`60m / 90m / 120m`) prevent invalid time entry, though over-budget state (`< 0 min` buffer) could warn more explicitly (`F4 -> 4`). |
| 6 | Recognition Rather Than Recall | 3 | Labeled `208px` sidebar is clear, but collapsed `56px` rail buttons lack custom visible tooltips on keyboard focus (`F2 -> 4`). |
| 7 | Flexibility and Efficiency | 3 | Sidebar collapses and `60m/90m/120m` presets are 1-click, but custom minute windows (e.g., `75m`) and keyboard shortcuts (`j/k`, `Enter`) are absent (`F5 -> 4`). |
| 8 | Aesthetic and Minimalist Design | 4 | Un-boxed working plane eliminates nested-card noise while preserving bounded cartographic character in the top strip. |
| 9 | Help Users Recognize & Recover | n/a | Static prototype has no error-producing forms or network calls. |
| 10 | Help and Documentation | 3 | `⋯` detail drawer explains *what* to practice, but lacks a first-time hint on how `Due today` vs `Recommended today` are prioritized (`F1 -> 4`). |
| **Total** | | **31 / 36** | **86% — Good (Ready for production integration with minor polish)** |

---

## 4. Persona Red Flags

- **Impatient Power User ("Alex"):**
  - *Dir B Red Flag:* Cannot collapse the `224px` sidebar or adjust the `90 min` session window.
  - *Dir C Red Flag:* No keyboard shortcuts (`1/2/3` or `Space`) to start/check tasks; `⋯` overflow requires mouse click.
- **Confused First-Timer ("Jordan"):**
  - *Dir A Red Flag:* `56px` icon-only rail has no visible text labels, forcing Jordan to guess what each icon opens.
  - *Dir C Strength:* `New` state (`"Welcome aboard. Where would you like to begin?"`) presents 4 plain-English cards + `Skip`.
- **Accessibility-Dependent User ("Sam"):**
  - *All Directions:* Contrast meets WCAG AA (`≥ 5.4:1` muted, `≥ 8.6:1` accents, `≥ 16.8:1` primary), and focus-visible rings are present, but `aria-expanded` attributes should be added to Direction C's accordions and `⋯` drawer before production.

---

## 5. Priority Findings (P0–P3)

- **[F1 · P2] Overflow (`⋯`) Affordance in Direction C:** `⋯` does not clearly communicate "expand task rationale." **Fix:** Replace or pair with a `Details ▾` label or add `aria-expanded` + tooltip.
- **[F2 · P2] Icon-Only Rail Labels (Direction A & Collapsed C):** Keyboard-only users don't see tooltips on `:focus-visible`. **Fix:** Show an accessible floating label on focus/hover when collapsed.
- **[F3 · P2] Accidental Check-off Undo:** Checking a task immediately strikes it through and updates the buffer. **Fix:** Add a subtle non-blocking undo affordance in production integration.
- **[F4 · P3] Over-Budget Warning State (Fixed in Prototype):** Selecting `60m` against `80 min` of tasks now displays `20 min over` in `--warning` amber (`#F59E0B` / `#B45309`) and tints the budget bar to `--warning`, matching Direction A.
- **[F5 · P3] Custom Session Window:** **Fix:** Add a compact custom-minutes input beside `60m / 90m / 120m` in production.
