# Meridian Character Guide

## Identity & Role

**Meridian** (`apps/desktop/src/renderer/components/meridian/MeridianAvatar.tsx`) is Portolan's living antique brass armillary sphere companion — the visual personality of the existing Universal Companion, never a separate duplicated AI engine.

### Visual Silhouette

- Intersecting antique brass celestial navigation rings.
- Compact tripod base.
- Dark circular face with two simple cream-colored expressive eyes.
- Optional small midnight-blue celestial pennant.
- Scales cleanly across `hero` (onboarding/companion), `dock` (Daily Compass right panel), `avatar`, and `icon` (`64px`, `32px`, `24px` monochrome/reduced-detail) variants.

## 10 Context-Aware Runtime States

| State | Trigger / Meaning | Visual Expression |
|---|---|---|
| `idle` | Default calm readiness | Balanced rings, steady cream eyes |
| `thinking` | Active AI inference in progress (real requests only) | Subtle ring rotation + attentive gaze |
| `guiding` | Presenting Daily Compass or spotlight tour step | Directional pointer ring alignment |
| `studying` | Active Courses / Study Folio / PDF session | Tilted reading posture |
| `explaining` | Delivering Socratic/mentor explanation | Open expressive eye posture |
| `celebrating` | Meaningful verified milestone (never fake streaks) | Warm upward arc eyes |
| `uncertain` | Ambiguous query / low-confidence evidence | Slight tilt + narrowed inquisitive gaze |
| `offline` | Mode 0 / offline network state | Calm muted brass, honest `Offline` status pill |
| `resting` | Prolonged idle / low-activity period | Half-closed restful eyes |
| `hidden` | Quiet / Focus mode (`hidden` / `quiet` user preference) | Compact minimal badge or hidden dock |

## Behavioral Guardrails

- No fake background-processing states when idle.
- No missed-session guilt, punitive streaks, or manipulative emotional hooks.
- Full `reducedMotion` static SVG rendering when OS `prefers-reduced-motion` or user `meridianReducedMotion` is active.
