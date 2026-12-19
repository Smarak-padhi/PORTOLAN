# Meridian Refinement (Activity Bar & Character Motion)

## 1. Meridian Activity Bar (`MeridianActivityBar.tsx`)

- **Integrated Topbar Pill:** Built cleanly into the global topbar (no iOS device cutout imitation).
- **Real Observable Operations Only:** Wired to `meridianActivityStore` for:
  - `Document indexing` / `Search indexing`
  - `Local OCR` (`CourseWorkspace.tsx`)
  - `Resource import` (`CourseWorkspace.tsx`)
  - `AI request processing` & `Retrieval` (`App.tsx` flap & `UniversalCompanionView.tsx`)
  - `Test execution` (`DsaWorkspace.tsx`)
  - `Focus-session progress` (`App.tsx` focus timer with measurable `%`)
  - Terminal states: `Completed`, `Failed`, `Cancelled`.
- **Safety & Modes:** Expandable popover shows concurrent operations and working `Cancel` actions (`cancelMeridianActivity`), never exposes private prompts/credentials/memories, and respects Focus Mode and `hidden` Meridian mode.

## 2. Meridian Character Motion (`MeridianAvatar.tsx`)

- **Silhouette Preserved:** Intersecting antique brass rings, compact tripod base, dark circular face, two cream expressive eyes, optional midnight-blue celestial pennant.
- **Refined Motion:** Occasional natural blink, subtle gaze direction, gentle ring realignment on `THINKING`, reading posture (`STUDYING`), guiding pointer (`GUIDING`), success (`CELEBRATING`), uncertainty (`UNCERTAIN`), offline (`OFFLINE`), and resting (`RESTING`).
- **Pause & Mode Controls:** Supports `animated`, `static`, and `hidden` modes (`CompanionDialogueFlap` and `UniversalCompanionView`), pauses automatically when hidden or when `reducedMotion` is active, and removed legacy 5-mascot flap tabs (`App.tsx` dock default open on desktop `>= 1024px`).
