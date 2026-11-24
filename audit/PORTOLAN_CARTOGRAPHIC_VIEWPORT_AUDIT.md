# Portolan Cartographic Viewport Audit
**Document Version:** 1.0.0  
**Status:** Audit & Engineering Blueprint  
**Mission ID:** `PORTOLAN-ROADMAP-002`

---

## 1. Audit of the Current Viewport

During Work Loop 002 (Genesis), the heavy Three.js 3D isometric office (`ThreeOfficeViewport.tsx`) was removed to eliminate excessive GPU load, multi-megabyte bundle bloat, and unneeded 3D avatar subroutines.

In its place, a static SVG stub was positioned in `FloatingPanels.tsx` (lines 40-54):
```tsx
const PortolanCartographicViewport: React.FC<{ isReducedMotion?: boolean }> = () => (
  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#D4A373', fontFamily: 'serif' }}>
    <svg width="128" height="128" viewBox="0 0 512 512" fill="none">
      <circle cx="256" cy="256" r="240" stroke="#D4A373" strokeWidth="6" opacity="0.4" />
      ...
    </svg>
    <div style={{ marginTop: '16px', fontSize: '14px', letterSpacing: '0.15em', fontWeight: 600 }}>PORTOLAN NAVIGATIONAL ROSE</div>
    <div style={{ fontSize: '11px', color: '#9FA4A8', marginTop: '4px' }}>A Map for Navigating What You Know</div>
  </div>
)
```

### Deficiencies Identified:
1. **Zero Interactivity:** It is merely a decorative static icon with no node selection, panning, zooming, or data loading.
2. **Hidden in Modal:** It is nested inside `FloatingPanels` under `activePanel === 'OFFICE_3D'`, which was a legacy modal pop-up rather than the primary desktop workspace.
3. **No Integration with Knowledge Data:** It does not read courses, subjects, study notes, or documents.
4. **No Keyboard or Wayfinding Support:** Missing focus management, ARIA roles, breadcrumb history, and context drawers.

---

## 2. Requirements for the Production Cartographic Viewport

The new cartographic workspace must satisfy these strict design constraints:

### A. Performance & Lightweight Native Rendering
- **Zero Heavy WebGL / Three.js:** Must use lightweight, responsive SVG + Canvas rendering that executes at a steady 60 FPS on standard student laptops with integrated graphics.
- **Pan & Zoom:** Smooth linear transformations with boundary clamping and mouse-wheel / pinch gesture support.
- **Node Geometry:** Clear visual hierarchy with archetype-specific badges (Course, Subject, Document, Note, Project, Topic), high-contrast labels, and subtle rhumb lines connecting them.

### B. Usability & Spatial Orientation
- **Spatial Clustering:** Nodes are positioned logically by topic/subject clusters rather than random force-directed oscillations that disorient the user.
- **Selection & Highlighting:** Clicking any node highlights all adjacent connections and dims unrelated nodes, providing instant focus.
- **Connection Clarity:** Connections display typed badges (`BELONGS_TO`, `REFERENCES`, `EXPLAINS`, etc.) with directional flow markers.

### C. First-Class Accessibility & Keyboard Navigation
- `Tab` / `Shift+Tab` cycles through visible places in order.
- Arrow keys (`Up`, `Down`, `Left`, `Right`) move spatial focus between geographically neighboring places.
- `Enter` selects and opens the Context Waypoint Panel.
- `Escape` dismisses search or deselects active place.
- `Backspace` / `Alt+Left` moves back along the breadcrumb navigation trail.

---

## 3. Architecture Blueprint

```
 ┌────────────────────────────────────────────────────────────────────────┐
 │                      TOP BAR: WAYFINDING CONTROLS                      │
 │ [ < Back ] [ > Fwd ]  Breadcrumb Trail: Map > CS161 > Assignment 2     │
 │ [ Search Places... (Ctrl+K) ]  [ Type Filters: All | Courses | Notes ] │
 ├──────────────────────────────────────────┬─────────────────────────────┤
 │                                          │                             │
 │       CARTOGRAPHIC CANVAS / SVG          │   CONTEXT WAYPOINT PANEL    │
 │                                          │   (Details & Actions)       │
 │   - Rhumb Lines & Nautical Grid Marks    │                             │
 │   - Clustered Knowledge Places           │   * Title & Place Type      │
 │   - Active Selection Ring                │   * Provenance & Host Path  │
 │   - Connected Rhumb Lines Highlighted    │   * Summary & Excerpt       │
 │                                          │   * Connected Places (Jump) │
 │                                          │   * [ Open File ]           │
 │                                          │   * [ Reveal in Explorer ]  │
 │                                          │   * [ Deep Workspace View ] │
 └──────────────────────────────────────────┴─────────────────────────────┘
```

The new component will be implemented cleanly in:
`apps/desktop/src/renderer/components/cartography/PortolanCartographicWorkspace.tsx`
supported by:
- `cartographicModel.ts` (Core type definitions)
- `knowledgeGraphResolver.ts` (Deterministic SQLite bridge aggregator)
- `cartographicLayout.ts` (Deterministic spatial placement engine)
