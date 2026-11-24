# Portolan Navigation State Review

**Document ID:** `PORTOLAN-REVIEW-NAV-001`  
**Mission Reference:** `PORTOLAN-ROADMAP-004` (Loop 005)  
**Status:** Complete  
**Date:** 2026-11-24  

---

## 1. Product Invariant: Unbroken Navigation Context

> **Rule:** Navigating to source evidence must never destroy the student's cartographic context.

In traditional tools, opening a PDF switches to a full-window document viewer or launches an external application. When returning, the user finds their map reset to `(0, 0)` zoom `1.0`, their selected node deselected, and their exploration trail lost.

In Portolan:
1. A student zooms into a complex cluster of Machine Learning concepts.
2. They select the concept `Backpropagation`, noting its connection to `Assignment 2`.
3. They click the citation for page 14 of `Deep_Learning_Goodfellow.pdf`.
4. The embedded PDF reader opens over the map.
5. They read the definition, inspect the math, and step through search matches.
6. They press `Esc` to return.
7. **The map is exactly as they left it**: same zoom level, same pan position, same selected place, same trail history, and immediate focus restored.

---

## 2. State Retention Architecture

```typescript
// PortolanCartographicWorkspace.tsx

// Persistent Cartographic State (Never unmounted)
const [viewportTransform, setViewportTransform] = useState({ scale: 1.25, panX: -140, panY: 85 });
const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>('place-opt-01');
const [navigationHistory, setNavigationHistory] = useState<string[]>(['place-intro', 'place-opt-01']);
const [activeFilter, setActiveFilter] = useState<'all' | 'milestones' | 'evidence'>('evidence');

// Overlay Reader State (Mounted conditionally above workspace)
const [isPdfReaderOpen, setIsPdfReaderOpen] = useState(false);
const [pdfReaderDocId, setPdfReaderDocId] = useState<string | null>(null);
const [pdfReaderInitialPage, setPdfReaderInitialPage] = useState<number>(14);
const [pdfReaderCitationInfo, setPdfReaderCitationInfo] = useState<AcademicCitationInfo | null>(...);
```

### Architectural Benefits:
1. **Zero DOM Tear-Down**: The SVG cartographic canvas and its D3/SVG node graph remain in the React virtual DOM tree.
2. **Instant Exit**: Closing the reader is an `O(1)` state change (`isPdfReaderOpen = false`). No graph re-layout, node simulation re-calculation, or data refetching is triggered.
3. **Preserved Waypoint History**: The back/forward exploration stack continues to record the student's journey without discontinuity.

---

## 3. Bidirectional Intra-Document Navigation

Within the Evidence Panel of the reader, Portolan displays all other places in the student's vault that cite the currently open document.

```
┌────────────────────────────────────────────────────────┐
│ Evidence Panel                                         │
│                                                        │
│ Active Citation:                                       │
│   Page 14: "Gradient descent computes..."              │
│                                                        │
│ Other Citations in this Document (3):                  │
│   • Page 4  — Introduction to Optimization             │
│   • Page 28 — Stochastic Gradient Descent (SGD)        │
│   • Page 65 — Momentum & Adaptive Rates                │
└────────────────────────────────────────────────────────┘
```

- Clicking `Page 28 — SGD` in the Evidence Panel:
  1. Updates `currentPage` to `28`.
  2. Updates `activeCitation` to the SGD citation excerpt.
  3. Triggers honest canvas re-highlighting on page 28.
  4. Does **not** re-read the binary file from disk.
  5. Does **not** reload or re-instantiate PDF.js document objects.

---

## 4. Empirical Test Verification

The navigation state retention guarantees were verified by automated tests in `apps/desktop/src/__tests__/embedded-pdf-reader.test.ts`:
- `preserves cartographic navigation state and transform when opening and closing PDF reader` (PASSED)
- `allows intra-document citation hopping without reloading document` (PASSED)
- `handles 1-based page indexing clamping properly` (PASSED)
- `maintains keyboard navigation shortcuts and focus management` (PASSED)
