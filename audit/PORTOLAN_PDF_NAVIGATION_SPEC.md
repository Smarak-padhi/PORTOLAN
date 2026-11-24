# Portolan Bidirectional PDF Navigation Specification
**Document Version:** 1.0.0  
**Status:** Approved Architectural Specification  
**Mission ID:** `PORTOLAN-ROADMAP-003`

---

## 1. Navigational Continuity Objective

Students frequently lose context when switching between a high-level conceptual map and a low-level PDF reader. In traditional environments, clicking a citation opens an external viewer without preserving where the student came from or allowing them to return smoothly.

Portolan implements **Bidirectional PDF Navigation**:
1. **Forward Path (Map → PDF):** From any citation waypoint, document node, or assignment milestone on the map, the student can jump directly to the exact source page with evidence highlighted.
2. **Reverse Path (PDF → Map):** From any page in the document inspector or Course Workspace, the student can click **"View on Knowledge Chart"** to immediately re-orient themselves on the map with the node selected and history preserved.

---

## 2. Interaction Choreography

```
 ┌────────────────────────────────────────────────────────┐
 │                      FORWARD PATH                      │
 │ 1. Student selects Citation Waypoint on Map.           │
 │ 2. Context Panel displays:                             │
 │    - "CS161_Syllabus_2026.pdf (Page 3)"                │
 │    - Verbatim Excerpt Block                            │
 │    - Action: [ Inspect Source Page 3 ]                 │
 │ 3. User clicks action; slide-over PDF Inspector opens. │
 │ 4. Page 3 text is loaded; verbatim chunk highlighted.  │
 └──────────────────────────┬─────────────────────────────┘
                            │
 ┌──────────────────────────▼─────────────────────────────┐
 │                      REVERSE PATH                      │
 │ 1. Student reviews the page content in the inspector.  │
 │ 2. Inspector header provides: [ Return to Map (Esc) ]  │
 │ 3. Student triggers return; inspector closes cleanly.  │
 │ 4. Map retains exact zoom, selected node, and trail.   │
 └────────────────────────────────────────────────────────┘
```

---

## 3. Honest Highlighting Protocol

- **No Synthetic Bounding Boxes:** When PDF text extraction does not provide precise pixel-level bounding boxes, Portolan never invents synthetic coordinates that misalign with the visual PDF rendering.
- **Verbatim Text Matching:** The inspector renders the clean extracted text stream of `pageNumber` and marks matching words or sentences using native styled `<mark>` spans with case-insensitive token matching.
- **Fail-Safe Integrity:** If a document chunk is corrupted or unavailable, the viewer still navigates to `pageNumber` with an explicit notice: *"Page resolved; chunk text unavailable."*
