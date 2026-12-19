# Phase 12.6A — Design System Recommendations

**Sources:** `ui-ux-pro-max` (WCAG & layout checklists) + `frontend-design` (typographic & anti-template discipline) + `impeccable` (`Operate` + `Read` mode ergonomics)

---

## 1. Information Architecture (IA) for `Operate` + `Read`

Portolan is a local-first engineering & study companion, not a marketing site or a nested card gallery. Based on the Phase 12.6A competition winner (**Direction C — Adaptive Portolan**), primary workspaces should follow a 3-tier rhythm:

1. **Collapsible Workspace Rail (`208px` expanded / `56px` collapsed) + Slim Topbar (`44px`):** Labeled navigation (`Daily Compass`, `Courses`, `Coding Practice`, `Engineering Projects`, `Learning Progress`) with a single collapse toggle and an honest, student-friendly `Offline` indicator.
2. **Bounded Welcome & Horizon Strip:** Houses the `Newsreader` greeting, immediate academic urgency (`DSA practical examination in 2 days` when applicable), theme-specific coastline/astrolabe engraving (`opacity ≤ 0.16`), **1 primary CTA**, and the **`96px` Companion Meridian** armillary sphere.
3. **Un-boxed `62% / 38%` Working Plane:**
   - **62% Today's Study Plan:** Live time-budget bar (`90 min available`, `80 min planned`, `10 min buffer` with `60m / 90m / 120m` presets), `Due today` vs `Recommended today` hairline groups, and clean rows (`Checkbox + Title + Context + Duration + Action + Overflow`).
   - **38% Progressive-Disclosure Contextual Column:** Collapsible hairline sections for `Scheduled reviews`, `Active assignments`, `Your saved materials`, and `Activity` (`Previous study session`).

**Working-Memory & Language Guardrails:**
- Keep `≤4` visible choices at any decision point.
- Use student-friendly language exclusively (`Offline`, `Activity`, `Scheduled reviews`, `Your saved materials`, `Learning progress`). Never expose internal architecture terms (`FSRS`, `Mode 0`, `SQLite`) in student-facing UI.

---

## 2. Four-Theme Token System

Portolan ships **two signature cartographic themes** (validated in all 18 Phase 12.6A prototypes) and **two high-contrast neutral themes** (`telemetryCodexTokens.ts`):

| Token Role | Celestial Astrolabe (Signature Dark) | Archival Portolan (Signature Light) | Obsidian Black (Neutral Dark) | Paper White (Neutral Light) |
|---|---|---|---|---|
| `bgMain` | `#090E18` | `#FAF7EF` | `#000000` | `#FFFFFF` |
| `bgRail` (`bgSpine`) | `#080C14` | `#F2EDDF` | `#0A0A0A` | `#FAFAFA` |
| `bgSurface` | `#111A29` | `#FFFDF8` | `#121212` | `#F5F5F5` |
| `bgElevated` | `#182338` | `#EFE9DA` | `#262626` | `#EBEBEB` |
| `textPrimary` | `#F4F1EA` | `#171512` | `#FFFFFF` | `#171717` |
| `textSecondary` | `#B3C0D4` | `#4E463B` | `#A3A3A3` | `#525252` |
| `textMuted` | `#7E8FA8` | `#6E6456` | `#737373` | `#737373` |
| `accentPrimary` | `#E8B86D` (Aged Brass) | `#176A62` (Verdigris) | `#E5E5E5` | `#171717` |
| `accentSecondary` | `#87B6F4` (Celestial Blue) | `#914D24` (Burnished Copper) | `#93C5FD` | `#1D4ED8` |
| `borderHairline` | `rgba(244, 241, 234, 0.10)` | `rgba(23, 21, 18, 0.11)` | `rgba(255, 255, 255, 0.12)` | `#E5E5E5` |

---

## 3. Meridian Armillary Sphere Scale System

Meridian must always render as the approved antique brass armillary sphere (intersecting engraved brass rings, dark circular face `#101521`, two cream pill eyes `#F4F1EA`, small midnight-blue star pennant `#1D3B72` on the left, compact tripod base) and never appear twice on the same screen:

| Scale | Size | Usage |
|---|---|---|
| **Mini** | `28px` | Margin colophon, compact headers, quiet focus mode (Direction A) |
| **Companion** | `96px` | Daily Compass Welcome & Horizon strip (Direction C) |
| **Hero** | `200px` | First-run onboarding, major milestone celebration, Observatory view (Direction B) |

---

## 4. Type Scale & Local `.woff2` Font Roles

All fonts are bundled locally in `apps/desktop/src/renderer/assets/fonts/` (zero network requests):

| Role | Font Family | Size / Line-Height / Weight | Usage |
|---|---|---|---|
| **Brand Wordmark** | `Cinzel` | `13px–14px` / `1.2` / `600`, `0.14em` tracking | `PORTOLAN` lockup only |
| **Page Greeting / H1** | `Newsreader` | `28px–32px` / `1.18` / `600`, `-0.02em` | `"Good morning, Smarak"`, Folio titles |
| **Section / H2** | `Newsreader` or `Plus Jakarta Sans` | `18px` (`Newsreader`) / `13px` (`Plus Jakarta Sans`) | Panel & section headers |
| **Body / Task Title** | `Plus Jakarta Sans` | `14px–14.5px` / `1.5` / `500` | Task rows, navigation, buttons |
| **Folio Reading Body** | `Newsreader` | `15.5px–16px` / `1.65` / `400`, `max-width: 64ch` | Course notes, margin colophon |
| **Telemetry / Duration** | `JetBrains Mono` | `11px–16px` / `1.3` / `400–600`, `tabular-nums` | `90 min`, `35 min`, `12 due` |

---

## 5. 4px Spacing, Motion & WCAG 2.1 AA Contrast

- **Spacing:** `4px` base unit (`4, 8, 12, 16, 20, 24, 32, 40`). Task rows use `12px–15px` vertical padding (`≥ 44px` interactive height) with hairline dividers instead of nested cards.
- **Motion:** Functional transitions only (`140ms–200ms ease` on sidebar collapse, progress bar, checkbox, and accordion toggle). Respect `prefers-reduced-motion: reduce`.
- **Contrast (verified `≥ 4.5:1` AA / `7:1` AAA):**
  - **Celestial Astrolabe:** `#F4F1EA` on `#090E18` (`17.0:1`), `#B3C0D4` on `#111A29` (`8.9:1`), `#E8B86D` on `#111A29` (`8.6:1`), `#7E8FA8` on `#090E18` (`5.6:1`).
  - **Archival Portolan:** `#171512` on `#FAF7EF` (`16.8:1`), `#4E463B` on `#FFFDF8` (`8.9:1`), `#176A62` on `#FFFDF8` (`6.3:1`), `#6E6456` on `#FAF7EF` (`5.4:1`).
