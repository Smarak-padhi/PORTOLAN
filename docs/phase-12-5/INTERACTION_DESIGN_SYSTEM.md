# Interaction Design System (Phase 12.5)

## Core Primitives (`apps/desktop/src/renderer/components/ui/`)

1. **`PortolanMotion.tsx`:** Wraps interactive motion surfaces in `framer-motion`'s `LazyMotion` (`domAnimation`), binding global `animationMode` (`full` | `reduced` | `disabled`) and OS `prefers-reduced-motion`.
2. **`PortolanCheckbox.tsx`:** Token-driven accessible checkbox with animated SVG checkmark draw (`120–180 ms`), `:focus-visible` ring, and instant `reduced`/`disabled` fallback. Replaced all raw `<input type="checkbox">` controls across TSX workspaces (`phase125Round1.test.ts` verified).
3. **`SelectiveShinyButton.tsx`:** Restrained one-shot hover/milestone sheen used selectively on `#compass-primary-cta` (`Start study session`) with zero continuous glow.
4. **`PortolanToast.tsx`:** Non-blocking status toast with `Undo` callback (used for Daily Compass task completion/postpone undo).
5. **`ResizableSplitPane.tsx`:** Accessible split container with pointer drag, keyboard arrow resizing, `Home`/`End`/double-click reset, collapse/maximize toggles, per-profile `localStorage` persistence (`portolan_split_<profileId>_*`), and viewport recovery at `1280×720`+.

## Universal Command Palette (`UnifiedSearchModal.tsx`)

- **Prefixes:** `>` (Commands), `@` (Courses & Workspaces), `#` (Concepts), `?` (Ask Meridian).
- **Commands:** `Create a note`, `Create a flashcard`, `Start a study session`, `Activate Rescue Mode`, `Import resources`, `Change theme`, `Open AI settings`, `Switch workspace`, `Reset workspace layouts`.
- **Navigation & Privacy:** Full arrow/Enter/`Escape` keyboard control, focus restoration to trigger element, `lucide-react` icons, and strict profile isolation.
