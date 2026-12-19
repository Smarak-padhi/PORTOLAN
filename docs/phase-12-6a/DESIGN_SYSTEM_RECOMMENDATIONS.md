# Phase 12.6A — Design System Recommendations

**Sources:** `ui-ux-pro-max` (WCAG & layout checklists) + `frontend-design` (typographic & anti-template discipline) + `impeccable` (`Operate` + `Read` mode ergonomics)

---

## 1. Information Architecture (IA) for `Operate` + `Read`

Portolan is a local-first engineering & study instrument, not a marketing site or a nested card gallery. Primary workspaces (starting with **Daily Compass**) should follow a 3-tier vertical rhythm inside a centered `max-width: 900px` working measure:

1. **Instrument Spine (`56px–58px` left rail) + Slim Topbar (`46px`):** Persistent workspace switching, `Mode 0 · Deterministic` privacy indicator, and quick theme toggle. Zero secondary clutter.
2. **Bounded Welcome & Planning Banner:** Houses the greeting (`Newsreader`), immediate academic urgency (`DSA PRACTICAL APPROACHING`), subtle cartographic horizon SVG, and inline **Meridian** companion (`≤ 1` primary hint + cycle control).
3. **Time Budget Bar + Un-boxed Working Route:** Direct numeric telemetry (`available`, `planned`, `buffer`) with `60m / 90m / 120m` presets, proportional progress bar, and hairline-divided task rows with **progressive disclosure** (`Details` drawer for rationale & checkpoint).

**Working-Memory Guardrail (`impeccable`):** Keep `≤4` visible choices at any decision point (e.g., 3 budget presets, 1–2 row actions, max 3–5 active daily waypoints visible before grouping).

---

## 2. Four-Theme Token System

Portolan ships **two signature cartographic themes** (refined in Phase 12.6A prototypes) and **two high-contrast neutral themes** (`telemetryCodexTokens.ts`):

| Token Role | Celestial Astrolabe (Signature Dark) | Archival Portolan (Signature Light) | Obsidian Black (Neutral Dark) | Paper White (Neutral Light) |
|---|---|---|---|---|
| `bgMain` | `#090E18` | `#FAF7EF` | `#000000` | `#FFFFFF` |
| `bgRail` (`bgSpine`) | `#080C14` | `#F2EDDF` | `#0A0A0A` | `#FAFAFA` |
| `bgSurface` | `#111A29` | `#FFFDF8` | `#121212` | `#F5F5F5` |
| `bgElevated` | `#182338` | `#F5F0E5` | `#262626` | `#EBEBEB` |
| `textPrimary` | `#F4F1EA` | `#171512` | `#FFFFFF` | `#171717` |
| `textSecondary` | `#B3C0D4` | `#4E463B` | `#A3A3A3` | `#525252` |
| `textMuted` | `#7E8FA8` | `#6E6456` | `#737373` | `#737373` |
| `accentPrimary` | `#E8B86D` (Aged Brass) | `#176A62` (Verdigris) | `#E5E5E5` | `#171717` |
| `accentSecondary` | `#87B6F4` (Celestial Blue) | `#914D24` (Burnished Copper) | `#93C5FD` | `#1D4ED8` |
| `borderHairline` | `rgba(244, 241, 234, 0.09)` | `rgba(23, 21, 18, 0.10)` | `rgba(255, 255, 255, 0.12)` | `#E5E5E5` |

---

## 3. Type Scale & Font Roles (`apps/desktop/src/renderer/assets/fonts/`)

All fonts are bundled locally as `.woff2` (zero network font requests):

| Role | Font Family | Size / Line-Height / Weight | Usage |
|---|---|---|---|
| **Brand Wordmark** | `Cinzel` | `13px–15px` / `1.2` / `600`, `0.14em` tracking | `PORTOLAN` topbar/rail lockup only |
| **Page Greeting / H1** | `Newsreader` | `28px–32px` / `1.18` / `600`, `-0.02em` | `"Good morning, Smarak"`, Folio titles |
| **Section / H2** | `Newsreader` or `Plus Jakarta Sans` | `19px–20px` / `1.3` / `600` (`Newsreader` in Read, `Plus Jakarta Sans` `13.5px` in Operate) | Section headers |
| **Body / Task Title** | `Plus Jakarta Sans` | `14px–14.5px` / `1.5` / `500` | Task rows, buttons, UI controls |
| **Folio Reading Body** | `Newsreader` | `15.5px` / `1.7` / `400`, `max-width: 68ch` | Course notes, explanations, journal |
| **Telemetry / Duration** | `JetBrains Mono` | `11px–18px` / `1.3` / `400–600`, `tabular-nums` | `90 min`, `80 min`, `10 min`, `Mode 0` |

---

## 4. 4px Spacing Scale & Layout Discipline

- **Base unit:** `4px` (`4, 8, 12, 16, 20, 24, 28, 32, 40, 48`).
- **Row padding:** `14px–16px` vertical on hairline task rows (`min-height ≥ 44px` touch/click target).
- **Card restraint:** Do **not** wrap every task in a rounded card with drop shadow. Reserve surface elevation (`bgSurface`) for the bounded welcome banner, expandable detail drawers, and modals.

---

## 5. Decoration Intensity & Motion Rules

Supports Portolan's existing `decorationIntensity` (`minimal` | `balanced` | `rich`) and `animationMode` (`full` | `reduced` | `disabled`):
- **`minimal`:** Hides banner rhumb-line/coastline SVG; keeps Meridian static icon.
- **`balanced` (Default):** Subtle cartographic SVG (`opacity ≤ 0.20`) inside the welcome banner + compact interactive Meridian.
- **`rich`:** Full armillary ring accents in hero/onboarding surfaces.
- **Motion:** Functional transitions only (`140ms–220ms ease` on checkbox, progress bar, drawer toggle). Zero continuous idle bounce/pulse; respect `prefers-reduced-motion: reduce`.

---

## 6. WCAG 2.1 AA Contrast Verification

Key pairings verified for `4.5:1` normal text / `3:1` large text & UI graphics:
- **Celestial Astrolabe:** `#F4F1EA` on `#090E18` (`17.0:1` AAA), `#B3C0D4` on `#111A29` (`8.9:1` AAA), `#E8B86D` on `#111A29` (`8.6:1` AAA), `#87B6F4` on `#090E18` (`8.8:1` AAA), `#7E8FA8` on `#090E18` (`5.6:1` AA).
- **Archival Portolan:** `#171512` on `#FAF7EF` (`16.8:1` AAA), `#4E463B` on `#FFFDF8` (`8.9:1` AAA), `#176A62` on `#FFFDF8` (`6.3:1` AA), `#914D24` on `#FAF7EF` (`6.1:1` AA), `#6E6456` on `#FAF7EF` (`5.4:1` AA).
