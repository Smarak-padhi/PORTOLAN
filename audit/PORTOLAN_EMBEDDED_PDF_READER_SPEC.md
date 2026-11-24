# Portolan Embedded PDF Reader Specification

**Document ID:** `PORTOLAN-SPEC-PDF-001`  
**Mission Reference:** `PORTOLAN-ROADMAP-004` (Loop 005)  
**Status:** Approved & Implemented  
**Date:** 2026-11-24  

---

## 1. Architectural Overview

The Portolan Embedded PDF Reader provides a local-first, offline-first document viewing surface directly embedded within the cartographic workspace. It bridges abstract conceptual nodes (places, citations, milestones) with concrete primary source evidence without relying on external PDF viewers, web iframes, or cloud services.

```
┌──────────────────────────────────────────────────────────────────┐
│                   Cartographic Workspace                         │
│  ┌────────────────────┐          ┌────────────────────────────┐  │
│  │ Selected Concept / │ ───────> │ Evidence-First Traversal   │  │
│  │ Academic Citation  │          │ (Open Embedded PDF Surface)│  │
│  └────────────────────┘          └──────────────┬─────────────┘  │
└─────────────────────────────────────────────────┼────────────────┘
                                                  ▼
┌──────────────────────────────────────────────────────────────────┐
│                 PortolanEmbeddedPdfReader (Overlay)              │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │ Toolbar: Title | Page Controls | Zoom | Search | Esc       │  │
│  └────────────────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────┬─────────────────────────────┐  │
│  │ HTML5 Canvas Surface         │ Evidence Panel              │  │
│  │  - Single-page on-demand     │  - Exact Citation Excerpt   │  │
│  │  - DPR & zoom scaling        │  - Verification Status      │  │
│  │  - Honest text highlight     │  - Intra-doc Waypoints      │  │
│  │  - Render cancellation       │  - Source File Metadata     │  │
│  └──────────────────────────────┴─────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────┘
               ▲
               │ IPC: gravitas:documents-read-binary(documentId)
               ▼
┌──────────────────────────────────────────────────────────────────┐
│                   Electron Main Process                          │
│  - Lookup document record in SQLite `course_documents`           │
│  - Validate absolute file path & existence on disk               │
│  - Read Buffer into Uint8Array with size limit check             │
│  - Return binary safely across context bridge                    │
└──────────────────────────────────────────────────────────────────┘
```

---

## 2. IPC Security Boundary & Binary Ingestion

1. **Context Isolation**:
   - The renderer process never accesses Node.js `fs` or the local filesystem directly.
   - All binary reads are mediated through the context bridge method `window.portolanDesktop.readDocumentBinary(documentId: string)`.

2. **Server-Side Validation**:
   - The IPC handler `gravitas:documents-read-binary` in `apps/desktop/src/main/index.ts` looks up the document by `documentId` in the local SQLite `course_documents` table.
   - If found, it validates that `filePath` exists on disk.
   - If not found or if the path is invalid, it throws a structured error (`Document not found` or `PDF source file not found on disk`).
   - Binary buffer sizes are checked against reasonable desktop memory bounds (up to 150MB per document).
   - Data is returned as a plain `Uint8Array` to the renderer.

3. **Offline Worker Architecture**:
   - The PDF.js web worker (`pdf.worker.min.mjs`, version `4.10.38`) is copied into `dist/renderer/assets/` during the ESBuild step in `apps/desktop/build.mjs`.
   - In the renderer, `GlobalWorkerOptions.workerSrc` points to the local asset path `./assets/pdf.worker.min.mjs` (or falls back to inline parsing if worker spawning is restricted by environment).
   - Zero network requests are made; the reader operates in 100% offline environments.

---

## 3. Reader Component Architecture

The reader is implemented as `PortolanEmbeddedPdfReader.tsx`:

### 3.1 Properties Contract
```typescript
interface PortolanEmbeddedPdfReaderProps {
  documentId: string;
  documentTitle: string;
  sourcePath?: string;
  initialPage?: number;
  citationInfo?: AcademicCitationInfo;
  documentCitations?: AcademicCitationInfo[];
  onClose: () => void;
  onNavigateToCitation?: (citation: AcademicCitationInfo) => void;
}
```

### 3.2 Viewport Layout
- **Header Action Bar**:
  - `[Return to Chart (Esc)]` button with prominent keyboard badge.
  - Document title and filename badge.
  - Page navigation: `[<]`, Current Page Input (1-based, editable), `[>]`, Total Pages count.
  - Zoom controls: `[-]`, Percentage label, `[+]`, `[Fit Width]`.
  - In-document search toggle: `[Ctrl+F Search]`.
- **Main Viewing Stage**:
  - Centered scrolling container with neutral dark slate backdrop (`#0d1117`).
  - Active HTML5 `<canvas>` element rendered at crisp physical pixels (`canvas.width = viewport.width * dpr`, CSS styled to viewport size).
  - Optional highlight overlay layer synchronized with canvas dimensions.
- **Evidence Panel (Collapsible Sidebar, 340px)**:
  - Active citation card: page number, verbatim quote, note text, and confidence status.
  - Intra-document citation index: clickable list of other places and concepts citing this document, enabling 1-click page jumps without leaving the reading context.
  - Source provenance: local filesystem path, document ID, file status.

---

## 4. Broken Source & Error Resilience

When a referenced local PDF has been moved, renamed, or deleted from disk:
1. The IPC handler rejects gracefully without crashing the application.
2. `PortolanEmbeddedPdfReader` catches the error and transitions into a clean **Broken Source State**:
   - Warning banner: "Local PDF File Not Found on Disk".
   - Explains that the document at `sourcePath` is missing or inaccessible.
   - The Evidence Panel **remains fully visible and interactive**: students can still read the extracted quote, citation notes, and conceptual connections captured during ingestion.
   - Provides clear action buttons: `[Return to Chart]` and path inspection.

---

## 5. Keyboard Navigation Standards

- `Esc`: Closes reader overlay, restores cartographic chart focus.
- `ArrowLeft` / `PageUp`: Navigate to previous page.
- `ArrowRight` / `PageDown`: Navigate to next page.
- `+` / `=`: Zoom in (+15%).
- `-`: Zoom out (-15%).
- `Ctrl+F` / `Cmd+F`: Open search drawer and focus input.
- `Enter` (in search input): Advance to next match.
- `Shift+Enter` (in search input): Step back to previous match.
- `Esc` (in search input with query active): Dismiss search drawer.
