# PORTOLAN — COMPETITIVE RESEARCH & DESIGN SYSTEM 022

**Mission:** `PORTOLAN-EXPERIENCE-022`  
**Date:** 2026-11-27

---

## 1. Phase 2 — Competitive & Windows Desktop Interaction Patterns

| Reference | Adopted Interaction Principle (Adapted for Portolan) | Explicitly Rejected |
| :--- | :--- | :--- |
| **Obsidian** | Collapsible left rail, `Ctrl+K` quick switcher, clean local-first Markdown/serif reading comfort, non-destructive folder indexing. | Plugin sprawl, overly technical vault jargon. |
| **Linear** | Crisp hairline borders, restrained monochrome + single warm accent (`#D4A373` / `#9E542C`), keyboard-first navigation (`Alt+1..6`, `Ctrl+K`), clear active indicators. | Hyper-dense issue-tracker chrome. |
| **Zotero / Readwise Reader** | Source-anchored PDF reading, calm parchment light theme (`Vellum`), clear provenance between source quote and student note. | Cluttered multi-toolbar legacy panes. |
| **Windows 11 Fluent** | High-contrast accessible focus rings, consistent `Escape` modal dismissal, predictable window resizing (`>= 1024×640`), clear primary vs secondary button hierarchy. | Heavy acrylic blur that hurts text legibility. |

---

## 2. Phase 3 — Portolan Design System (`Telemetry Codex 2.0`)

### 2.1 Color & Semantic Tokens (`Slate` Dark + `Vellum` Light)

| Token | Slate (Dark) | Vellum (Light) | Usage |
| :--- | :--- | :--- | :--- |
| `bgMain` | `#0D0F11` | `#F7F4EB` | Primary workspace canvas |
| `bgSurface` | `#14181B` | `#EDE7D9` | Cards, panels, top bar |
| `bgElevated` | `#1C2227` | `#DFD6C3` | Hover states, popovers, secondary controls |
| `bgSpine` | `#0B0D0F` | `#0B0D0F` | Permanent precision navigation rail |
| `textPrimary` | `#EDEAE3` | `#24211D` | Headings, body copy (AAA contrast) |
| `textSecondary` | `#9AA7B3` | `#544B40` | Subtitles, metadata |
| `textMuted` | `#677582` | `#7D7466` | Captions, placeholders |
| `accentBrass` | `#D4A373` | `#9E542C` | Primary CTAs, active nav indicator |
| `textOnAccent` | `#0D0F11` | `#FFFFFF` | High-contrast foreground on `accentBrass` buttons |
| `accentTelemetry` | `#56B6C2` | `#256D6E` | Status indicators, secondary highlights |
| `borderHairline` | `rgba(255,255,255,0.08)` | `rgba(0,0,0,0.09)` | Card & pane dividers |
| `borderFocus` | `#D4A373` | `#9E542C` | `:focus-visible` keyboard ring (`2px solid`) |

### 2.2 Typography, Spacing & Radius Scales
- **Display / UI Sans:** `'Plus Jakarta Sans', 'Segoe UI', sans-serif` (`20px` page title, `15px` card title, `13px` body, `12px` metadata)
- **Reading Serif (Study Folio):** `'Newsreader', Georgia, serif`
- **Monospace (Shortcuts / Code):** `'JetBrains Mono', Consolas, monospace`
- **Spacing Scale:** `4px`, `8px`, `12px`, `16px`, `20px`, `24px`, `32px`
- **Radius Scale:** `6px` (buttons/inputs), `8px` (cards), `12px` (modals), `9999px` (pills/badges)

### 2.3 Component Standards
1. **Buttons:** At most **one** primary (`accentBrass` + `textOnAccent`) CTA per header/card group; secondary actions use `bgElevated` + `borderMuted` + `textPrimary`.
2. **Headers:** Unified Title Case (`Course Hub`, `Learning Sessions`, `Personal Library`, `Knowledge Discovery`, `Knowledge Map`, `Study Folio`).
3. **Keyboard & Accessibility:** All interactive elements use native `<button>`, visible `:focus-visible` outlines, `aria-current="page"` on active nav items, and `Escape` dismissal on modals.
