# Portolan PDF Fixture Accuracy Report

**Document ID:** `PORTOLAN-ACCURACY-001`  
**Mission Reference:** `PORTOLAN-ROADMAP-005` (Loop 006)  
**Status:** Verification Passed  
**Date:** 2026-11-24  

---

## 1. Synthetic Fixture Inventory

To test extraction fidelity and citation highlighting without committing copyright-protected coursework or personal student documents, Portolan created 7 deterministic PDF fixtures in `apps/desktop/src/__tests__/fixtures/pdfFixtures.ts`:

| Fixture ID | Name | Description | Test Focus |
| :--- | :--- | :--- | :--- |
| `FIXTURE_1` | `normal_selectable.pdf` | 2 pages, standard Helvetica typography, section headings, paragraphs. | Baseline extraction, 1-based page indexing, search across pages. |
| `FIXTURE_2` | `multi_column.pdf` | Academic paper layout with multi-column text items. | Text stream ordering, column search matching. |
| `FIXTURE_3` | `ligatures_hyphenations.pdf` | Contains ligatures (`fi`, `fl`), quotes, and split words (`backprop-\nagation`). | Text normalization pipeline and hyphenated rejoin. |
| `FIXTURE_4` | `scanned_no_text.pdf` | Canvas/image content with 0 extractable text items. | Honest zero-highlight guarantee, scanned document badge. |
| `FIXTURE_5` | `rotated_pages.pdf` | Page with `/Rotate 90` orientation metadata. | Viewport transform preservation and text extraction. |
| `FIXTURE_6` | `sparse_empty_pages.pdf` | 3 pages: Page 1 (text), Page 2 (blank/empty), Page 3 (text). | Accurate page count, empty page handling, page skipping. |
| `FIXTURE_7` | `malformed_truncated.pdf` | Truncated byte stream missing xref and trailer. | Graceful error recovery without application crash. |

---

## 2. Text Extraction & Page Indexing Results

Automated test execution (`pdf-fixture-accuracy.test.ts`) verified the following results:

### 2.1 Strictly 1-Based Page Indexing
- In all fixtures, `doc.numPages` accurately reflects the document length.
- `doc.getPage(1)` accesses the first page; `doc.getPage(0)` throws an invalid page error in `pdfjs-dist`.
- Citations anchored at page `N` align 1:1 with viewer page `N` without off-by-one shifts.

### 2.2 Text Stream Extraction & Search
- **Fixture 1**: Extracted `Machine Learning Foundations`, `Gradient descent computes...` from Page 1, and `Regularization Techniques` from Page 2 with 100% token accuracy.
- **Fixture 2**: Successfully found multi-word query `transformer attention` within academic section layout.
- **Fixture 3**: Hyphenated word wrap `backprop-\nagation` was normalized by the token pipeline into `backpropagation`, matching citation queries.

---

## 3. Highlighting Verification & Zero-Fabrication Guarantee

Portolan adheres to an absolute verification principle:

```
┌────────────────────────────────────────────────────────┐
│               Citation Matching Logic                  │
│                                                        │
│  Does the normalized excerpt match the page text?      │
│         │                                              │
│         ├── YES ──> Draw highlighted bounding boxes    │
│         │           Badge: "Verified On Page"          │
│         │                                              │
│         └── NO  ──> DO NOT DRAW BOUNDING BOXES         │
│                     Display excerpt in Evidence Panel  │
│                     Badge: "Source Excerpt Preserved"  │
└────────────────────────────────────────────────────────┘
```

- When tested against **Fixture 4 (Scanned Document)**:
  - Extracted text item count was exactly `0`.
  - Matched bounding box count was exactly `0`.
  - The UI presents the user with an explicit notice:  
    `"Scanned / image page (no selectable text layer). Excerpt displayed from vault metadata."`
- When tested against **Fixture 7 (Malformed PDF)**:
  - The parser threw an `UnknownErrorException` which was safely caught.
  - The reader displayed the **Broken Source State** with preserved excerpt metadata and zero unhandled exceptions.

---

## 4. Test Suite Summary

- Test File: `apps/desktop/src/__tests__/pdf-fixture-accuracy.test.ts`
- Total Fixture Tests: **7 passed (100%)**
- Execution Duration: **118ms**
