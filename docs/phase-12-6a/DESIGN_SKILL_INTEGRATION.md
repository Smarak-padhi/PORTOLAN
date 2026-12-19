# Phase 12.6A — Design Skill Integration (`ui-ux-pro-max`, `frontend-design`, `impeccable`)

**Date:** 2026-12-19  
**Checkpoint:** `checkpoint/pre-phase12-6a` (`197ed7e`)  
**Scope:** Research & design-competition integration only (`apps/desktop/src/` untouched)

---

## 1. Installed Skills Inventory, Versions & Licensing

All three design skills were installed dev-only in `C:\Users\smara\.agents\skills\` and audited prior to prototype construction:

| Skill | Source / Package | Version / Commit | License | Local Path |
|---|---|---|---|---|
| **ui-ux-pro-max** | `ui-ux-pro-max-cli@2.15.0` | `2.15.0` (bundled Python CLI + CSV intelligence DB: 79 styles, 192 palettes, 74 font pairings, 119 UX guidelines) | MIT (CLI & local dataset) | `C:\Users\smara\.agents\skills\ui-ux-pro-max\` |
| **frontend-design** | Anthropic `anthropics/skills/skills/frontend-design` | Commit `41bbe19` | Apache 2.0 | `C:\Users\smara\.agents\skills\frontend-design\` |
| **impeccable** | `impeccable` design director & critique system | `v4.13.16` | MIT / Skill reference | `C:\Users\smara\.agents\skills\impeccable\` |

**Runtime Boundary:** None of these skills add runtime dependencies to `package.json`, `apps/desktop/`, or `packages/*`. They operate strictly as development-time design intelligence, critique rubrics, and creative-direction references.

---

## 2. Division of Responsibilities

To prevent conflicting advice between skills, Phase 12.6A assigns each skill a clear, non-overlapping role:

1. **`ui-ux-pro-max` → Quantitative Design-System Intelligence & Accessibility Checklist**
   - Used for domain-specific UX queries (`--design-system`, `--domain ux`, `--domain typography`), WCAG AA 4.5:1 contrast guardrails, keyboard focus visibility, `prefers-reduced-motion` checks, and structured pre-delivery verification.
2. **`frontend-design` → Creative Direction & Anti-Template Discipline**
   - Used to ground every visual choice in Portolan's actual subject matter (*personal academic & engineering cartography*), eliminate generic AI/SaaS tells (identical rounded cards, soft grey drop-shadows, tracked all-caps eyebrow spam, `→` link decoration), enforce `<80ch` reading measure, and "spend boldness in one place."
3. **`impeccable` → Mode-Aware Ergonomics & Objective Critique**
   - Used via its **Modes** (`Operate` for Daily Compass / DSA / Studio task execution; `Read` for Course/Folio/Notes comprehension) and `reference/critique-rubric.md` (Cognitive Load 8-item checklist, Miller/Cowan `≤4` working-memory rule, Nielsen's 10 Heuristics 0–4 scale, and Persona testing: *Alex* power user, *Jordan* first-timer, *Sam* accessibility-dependent).

---

## 3. Recommendations Adopted vs. Rejected

When `python search.py "education engineering study productivity desktop" --design-system -p "Portolan"` was executed against `ui-ux-pro-max`, it returned a generic SaaS productivity profile. Below is the explicit triage of what Portolan **adopted** vs. **rejected**:

### Adopted Recommendations
- **Strict 4.5:1 / 3:1 Contrast Floor:** Verified both **Celestial Astrolabe** (dark) and **Archival Portolan** (light) foreground/muted text pairings against surfaces (`#F4F1EA` / `#B3C0D4` on `#090E18` and `#111A29`; `#171512` / `#4E463B` on `#FAF7EF` and `#FFFDF8`).
- **4px Spacing Scale & Tabular Numerals:** Adopted a disciplined `4px` base grid and `font-variant-numeric: tabular-nums` (`JetBrains Mono`) for time budgets (`90 min`, `80 min`, `10 min`) and task durations.
- **No Emoji Icons & Explicit Focus Rings:** Replaced any decorative emojis with crisp inline SVG iconography and enforced `:focus-visible` `2px` rings.
- **Reduced Motion & Progressive Disclosure (`impeccable` + `ui-ux-pro-max`):** Adopted `≤4` visible choices per decision point, inline expandable task details instead of cluttered cards, and `prefers-reduced-motion` compliance.
- **Anti-SaaS Card Restraint (`frontend-design`):** Replaced nested boxed cards in the primary working list with hairline rules (`1px`) and generous vertical rhythm, spending visual boldness in one bounded place (the welcome/navigation banner + Meridian).

### Rejected Recommendations (with Rationale)
- **Rejected: Generic SaaS Teal/Orange Palette (`#0D9488` / `#EA580C` / `#F0FDFA`):** `ui-ux-pro-max` suggested a generic SaaS teal-and-orange palette. Overriding Portolan's **Telemetry Codex** 4-theme identity (*Celestial Astrolabe* `#090E18`/`#E8B86D`/`#87B6F4`, *Archival Portolan* `#FAF7EF`/`#176A62`/`#914D24`, *Obsidian Black*, *Paper White*) would destroy brand distinctiveness and look like a templated web dashboard.
- **Rejected: Tailwind CSS Conversion (`--stack html-tailwind`):** Portolan's Electron 44 renderer already uses deterministic CSS custom properties (`FolioThemeTokens` in `telemetryCodexTokens.ts`) with strict CSP (`style-src 'self' 'unsafe-inline'`) and zero build-time utility-class bloat. Converting to Tailwind would add churn and risk theme-token drift without UX gain.
- **Rejected: Marketing Hero Pattern ("Product Demo + Video CTA"):** `ui-ux-pro-max` defaulted to a landing-page pattern. Portolan is a local-first desktop **Operate + Read** workspace (`impeccable`), not a marketing site.
- **Rejected: Single-Font Monochrome (`Plus Jakarta Sans` everywhere):** Portolan's deliberate typographic triad—`Cinzel` (wordmark), `Newsreader` (literary/editorial headings & reading), `Plus Jakarta Sans` (UI controls), and `JetBrains Mono` (telemetry/code)—provides far stronger hierarchy and academic character.
