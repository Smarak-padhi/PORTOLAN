# Portolan Desktop Experience Specification
**Document Version:** 1.0.0  
**Status:** Approved Product Experience Specification  
**Mission ID:** `PORTOLAN-ROADMAP-002`

---

## 1. Information Architecture & Primary Surfaces

Portolan organizes knowledge through a primary navigational spine (`InstrumentSpine`) on the left edge of the desktop window:

```
[Portolan Compass Emblem] -> Jump to Cartographic Knowledge Map ('MAP')
-----------------------------------------------------------------------
[Map (Compass)]          -> Primary topological navigation over all known places
[Courses (GraduationCap)]-> Academic course hubs, syllabi & assignment breakers
[Library (BookOpen)]     -> Personal library, folder roots & local FTS5 search
[Folio (Edit3)]          -> Study notes, flashcards & field journal entries
[Subjects (Layers)]      -> Hierarchical subject & project workspace explorer
```

The Cartographic Knowledge Map (`activeSurface === 'MAP'`) serves as the central crossroads. When users want to see the "big picture" of how an assignment in CS161 relates to an operating systems note or a GitHub repository on disk, the Cartographic Map visualizes that landscape.

---

## 2. Visual Theme & Cartographic Aesthetic

Portolan adheres to a refined, serious cartographic visual language:
- **Palette & Contrast:**
  - Base Background: `#0B0D0F` (Night Navigation Slate) / `#12161A` (Sea Chart Surface)
  - Brass Parchment Accent: `#D4A373` (Primary bearings, active nodes, compass markings)
  - Telemetry Cyan Accent: `#56B6C2` (Rhumb lines, coordinates, search matches)
  - Emerald Sage Accent: `#98C379` (Verified documents, completed milestones)
  - Crimson Coral Accent: `#E06C75` (Due deadlines, security bounds)
  - Orchid Purple Accent: `#C678DD` (Synthesized notes, conceptual topics)
  - Grid Linework: `#1C2227` / `#28323A` with dashed 1.5px rhumb lines
- **Typography:**
  - Headers & Map Marks: Serif styling with generous tracking (`font-family: serif`, `letterSpacing: '0.08em'`).
  - Interface & Meta Labels: Clean monospace and sans-serif (`Plus Jakarta Sans`, `Geist Mono`).

---

## 3. Core Interaction Patterns

### A. Zoom and Pan Controls
- **Mouse Drag:** Pan canvas across 2D plane with smooth acceleration.
- **Scroll Wheel:** Zoom in/out between 0.4x and 2.5x magnification.
- **HUD Controls:** Zoom In (`+`), Zoom Out (`-`), and Reset (`⊙`) buttons anchored in the lower-right corner.

### B. Selection & Context Waypoint Panel
When any place node is clicked or focused via keyboard:
1. The canvas smoothly re-centers on the selected place.
2. An active bearing ring pulses around the node.
3. Connected rhumb lines illuminate with full opacity; unconnected nodes gently fade to 35% opacity.
4. The **Context Waypoint Panel** slides out from the right (width: 360px):
   - **Header:** Place Type Badge (`[COURSE]`, `[DOCUMENT]`, etc.) + Title.
   - **Summary:** Markdown-rendered preview or excerpt.
   - **Provenance Coordinates:** Exact disk path (`C:\Users\...`) or DB record ID.
   - **Host Actions:**
     - `[Open File]`: Launches default application for document.
     - `[Reveal in Explorer]`: Opens file in native Windows Explorer.
     - `[Deep Surface Action]`: For a Course -> "Open Course Hub"; for a Note -> "Edit in Folio".
   - **Connected Waypoints:** Clickable listing of connected Places grouped by relationship. Clicking any item shifts focus directly to that place.

### C. Search & Live Wayfinding
- Universal Search Bar at the top of the map.
- Shortcut: `Ctrl+K` or `/` focuses search instantly.
- Typing immediately filters matching nodes; pressing `Enter` selects the first matching place and centers the map.
- Clear button or `Escape` resets search.

### D. Wayfinding History & Breadcrumbs
- Breadcrumb trail at top: e.g. `Map > Algorithms > Homework 2 > Master Theorem`.
- Back button (`<`) and Forward button (`>`).
- Keyboard shortcut: `Alt + Left Arrow` / `Backspace` navigates back.

---

## 4. Accessibility & Offline Invariants

1. **Full Offline Availability:** The entire cartographic view operates using local SQLite data through Electron IPC. It requires zero cloud APIs, zero external stylesheets, and zero running LLM servers.
2. **Reduced Motion Support:** Respects `prefers-reduced-motion: reduce`, disabling smooth pan/zoom transitions and animations.
3. **Keyboard Focus Trap Prevention:** Users can enter the map, tab through all places, open the context panel, trigger actions, and exit cleanly with standard keys.
