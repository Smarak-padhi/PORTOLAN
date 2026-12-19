# Motion Specification

## Timing Tokens & Curves

| Surface / Control | Duration | Modeled Behavior |
|---|---|---|
| Button press feedback | `90–150 ms` | Subtle scale/tint response, interruptible |
| Checkbox transition | `120–180 ms` | Pop + SVG stroke draw (`PortolanCheckbox`) |
| Tab active indicator | `150–220 ms` | `LazyMotion` `layoutId` slide |
| Dropdown / Popover | `120–200 ms` | Opacity + slight Y-translate (`MeridianActivityBar`, menus) |
| Sidebar & Split Panels | `180–260 ms` | Smooth `InstrumentSpine` collapse/expand (`56px` ↔ `216px`) |
| Workspace transitions | `150–220 ms` | Non-blocking fade without resetting drafts |
| Theme transitions | `250–450 ms` | `document.startViewTransition` (instant fallback when unsupported or reduced) |

## Accessibility & Performance Guardrails

- **Three User Modes:** `full`, `reduced` (instant state swaps, minimal opacity), and `disabled` (zero motion).
- **Interruptibility:** Rapid tab switches or `Escape` key presses cancel active transitions without input lock.
- **Zero Idle Churn:** No continuous background `requestAnimationFrame` loops, WebGL shaders, or constant shimmer glows.
