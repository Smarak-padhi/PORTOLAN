# Motion & Animation System

## Principles

1. **Purposeful, Not Decorative:** Motion communicates real state changes (e.g., Meridian `thinking` ring rotation only during active AI requests, smooth drawer/modal entry, subtle button hover transitions).
2. **No Fake Activity:** Meridian never animates `thinking` or pulsing badges when idle or offline (`Mode 0`).
3. **Zero Layout Thrashing:** Transitions target `opacity` and `transform` rather than layout geometry properties.

## Reduced Motion Support

- Respects OS `@media (prefers-reduced-motion: reduce)` globally in `apps/desktop/src/renderer/index.html`.
- Respects per-profile `AppearancePreferences.meridianReducedMotion` toggled in `Settings -> Appearance`.
- When `isReducedMotion` is active (`App.tsx` + `MeridianAvatar.tsx`), Meridian switches to crisp static SVG geometry and all non-essential transitions collapse cleanly.
