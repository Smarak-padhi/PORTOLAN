# Typography & Design Token Architecture (R5)

**Audit Context:** Existing `telemetryCodexTokens.ts` defines `'Newsreader'`, `'JetBrains Mono'`, and `'Plus Jakarta Sans'` across `SLATE_TOKENS` and `VELLUM_TOKENS`, plus `CODEX_LAYOUT` (`spineWidth: 44`, `spineExpandedWidth: 184`, `dialogueFlapWidth: 300`).

---

## 1. Typography System Evaluation

| Role | Recommended Stack | Rationale & Student-Device Notes |
|---|---|---|
| **UI & Navigation (`--font-sans`)** | `'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif` (or `'Geist'` / `'IBM Plex Sans'`) | Clean geometric-humanist legibility at `12px–14px` on 1366×768 and 1080p Windows laptop screens (common in Indian Tier-2/3 colleges). Sentence case everywhere; avoid uppercase tracked micro-labels. |
| **Long-Form Reading & Folio (`--font-serif`)** | `'Newsreader', 'Source Serif 4', Georgia, serif` | Preserves editorial/cartographic warmth in Daily Compass headings, Study Folio, and website storytelling without sacrificing readability. |
| **Code, Math Meta & Timings (`--font-mono`)** | `'JetBrains Mono', ui-monospace, Consolas, monospace` | Essential for DSA Lab, SQL Practice, FSRS intervals, and tabular metrics (`font-variant-numeric: tabular-nums`). |

**Scale & Weight Rules (`unslop` + Accessibility):**
- Body base: `14px` (`0.875rem`), line-height `1.5`; Long-form reading: `16px` (`1rem`), line-height `1.65`.
- Weights restricted to `400` (regular), `500` (medium), `600` (semibold). Avoid `700–900` heavy headings and negative letter-spacing on `<14px` text.
- **Spacing Grid:** Strict `4px` base unit (`4, 8, 12, 16, 20, 24, 32, 48px`).

---

## 2. Semantic Design Token Architecture

Instead of hardcoding palette hexes inside components (as `MascotFamily.tsx` and `App.tsx` currently do), separate **Primitive Tokens** -> **Semantic Tokens** -> **Component Tokens**:

```css
/* Layer 1: Semantic Surface & Text Tokens (Deep Harbour Dark / Light) */
:root[data-theme="harbour-dark"] {
  --bg-canvas: #0D2233;
  --bg-surface: #163346;
  --bg-elevated: #122B3A;
  --border-hairline: rgba(249, 246, 238, 0.10);
  --text-primary: #F9F6EE;
  --text-secondary: #B8C8D4;
  --text-muted: #8BA1B2;        /* 6.06:1 on canvas, 4.91:1 on surface */
  --accent-primary: #73E2CC;    /* 10.42:1 on canvas */
  --text-on-accent: #0D2233;
  --accent-warm: #F4C779;       /* Chart/badge highlight only */
  --focus-ring: #73E2CC;
}

:root[data-theme="harbour-light"] {
  --bg-canvas: #F9F6EE;
  --bg-surface: #EFECE2;
  --bg-elevated: #E5E0D3;
  --border-hairline: rgba(13, 34, 51, 0.12);
  --text-primary: #0D2233;
  --text-secondary: #2D485C;
  --text-muted: #556B7A;        /* 5.16:1 on canvas, 4.71:1 on surface */
  --accent-primary: #006B65;    /* 5.91:1 on canvas */
  --text-on-accent: #F9F6EE;
  --accent-warm: #8A5A00;       /* 5.49:1 on canvas */
  --focus-ring: #006B65;
}
```

---

## 3. Motion & Reduced-Motion Tokens

- **Duration:** `--motion-fast: 120ms` (hover/press), `--motion-base: 200ms` (drawer/modal enter).
- **Easing:** `cubic-bezier(0.2, 0.8, 0.2, 1)` (calm, non-bouncy).
- **Constraints:** Never animate `width`, `height`, or `margin`; never use `animate-pulse` on static badges; respect `@media (prefers-reduced-motion: reduce)` and Portolan's `isReducedMotion` toggle by collapsing transitions to `0ms`.
