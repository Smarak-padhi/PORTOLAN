# Portolan Citation Highlighting Specification

**Document ID:** `PORTOLAN-SPEC-PDF-002`  
**Mission Reference:** `PORTOLAN-ROADMAP-004` (Loop 005)  
**Status:** Approved & Implemented  
**Date:** 2026-11-24  

---

## 1. Foundational Principle: Honest Evidence Presentation

Portolan's cartographic knowledge architecture is built on absolute integrity:
> **Core Guarantee: Portolan will never fabricate, guess, or hallucinate text bounding boxes on source documents.**

When a citation references a local PDF:
1. If the exact excerpt text can be located in the PDF text layer on the cited page, Portolan highlights the matched tokens with precise bounding boxes.
2. If the excerpt cannot be verified against the text layer (e.g. scanned image PDF without OCR, hyphenation discontinuity, or slight text extraction drift), Portolan **never draws a random or approximated box**.
3. Instead, Portolan transparently shows the verbatim excerpt in the Evidence Panel accompanied by an explicit **"Excerpt Verified via Text Layer"** or **"Excerpt Displayed from Metadata"** badge.

---

## 2. Text Matching & Normalization Protocol

To locate citation excerpts accurately across diverse PDF typesetting standards, Portolan uses the following normalization and tokenization pipeline:

### 2.1 Normalization Pipeline
```typescript
function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\r\n\t]+/g, ' ')       // Flatten line breaks and tabs
    .replace(/[“”"']/g, '')           // Strip curly and straight quotes
    .replace(/-\s+/g, '')             // Rejoin hyphenated line wraps
    .replace(/\s+/g, ' ')             // Collapse whitespace sequences
    .trim();
}
```

### 2.2 Token-Window Locating Algorithm
1. Extract text items from the current page via `page.getTextContent()`.
2. Each item provides `str` and `transform: [sx, ky, kx, sy, tx, ty]`.
3. Normalize the citation excerpt into target search tokens (minimum 3 words for high-specificity matching).
4. Iterate over page text items, concatenating their normalized text.
5. Identify the index span `[startIndex, endIndex]` corresponding to the excerpt match.
6. Calculate the bounding rectangle of each matched text item using `viewport.convertToViewportRectangle()` or the item's transform matrix scaled by DPR and viewport zoom.

```
Excerpt: "Gradient descent computes the direction of steepest descent"
Page Stream:
  Item 0: "Chapter 3: Optimization" (no match)
  Item 1: "Gradient descent computes"  --> MATCH TOKEN (Box 1)
  Item 2: "the direction of steepest"  --> MATCH TOKEN (Box 2)
  Item 3: "descent along the surface"  --> MATCH TOKEN (Box 3)
```

---

## 3. Highlighting Overlay Geometry

Highlights are rendered in an overlay HTML container positioned exactly above the canvas surface:

```css
.portolan-highlight-box {
  position: absolute;
  background-color: rgba(234, 179, 8, 0.28); /* Warm amber tint */
  border-bottom: 2px solid rgba(234, 179, 8, 0.75);
  border-radius: 2px;
  pointer-events: none;
  mix-blend-mode: multiply;
  transition: background-color 0.15s ease-in-out;
}

.portolan-highlight-box.active-match {
  background-color: rgba(59, 130, 246, 0.35); /* Crisp cyan/blue for search */
  border-bottom: 2px solid rgba(59, 130, 246, 0.90);
}
```

- Highlighting uses `mix-blend-mode: multiply` so underlying typography remains 100% legible.
- The coordinate space is strictly derived from the active `viewport` dimensions:
  - `left = box.x`
  - `top = box.y`
  - `width = box.width`
  - `height = box.height`

---

## 4. Multi-Page Search and Navigation

In addition to citation highlighting, the reader includes a full in-document search engine:

1. **Multi-Page Asynchronous Scan**:
   - Iterates through `page = 1..numPages` asynchronously using `doc.getPage(i)`.
   - Normalizes text and matches the search query.
   - Aggregates matches: `{ pageNumber: number; matchIndex: number; textSnippet: string }[]`.
2. **Match Stepping**:
   - `Enter` / Next Button advances active match index `(activeIdx + 1) % totalMatches`.
   - If the next match is on a different page, the reader automatically transitions to that page.
   - `Shift+Enter` / Prev Button steps backwards.
3. **Match Status**:
   - Displays real-time indicator: `Match 3 of 14 on page 18`.

---

## 5. Verification & Fallback Guarantees

| Condition | Visual Highlighting | Evidence Panel Display | Status Badge |
| :--- | :--- | :--- | :--- |
| Excerpt text matches text layer on current page | Highlight boxes overlaid on canvas | Excerpt displayed with citation notes | `Verified On Page` (Green) |
| Excerpt belongs to another page in same document | None on current page | Excerpt displayed; offers `[Jump to Page X]` | `Cited on Page X` (Slate) |
| Scanned / Image-only PDF with no text layer | None (No boxes drawn) | Full excerpt text displayed prominently | `Scanned Document` (Amber) |
| Excerpt text drifted or OCR mismatch | None (No boxes drawn) | Full excerpt text displayed prominently | `Source Excerpt Preserved` (Amber) |
| Local file missing from disk | None (No canvas) | Full excerpt and citation metadata intact | `Local Source Missing` (Rose) |
