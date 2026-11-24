# Portolan Academic Citation Model
**Document Version:** 1.0.0  
**Status:** Approved Architectural Specification  
**Mission ID:** `PORTOLAN-ROADMAP-003`

---

## 1. Philosophical Imperative

> **"Every meaningful academic connection must be explainable and traceable to its source."**

Portolan refuses to present artificial links or LLM hallucinations as facts. In traditional AI apps, citations are often decorative footnotes pointing to whole books or generic filenames. In Portolan, an academic citation is a **first-class spatial waypoint** with verifiable provenance linking a concept, assignment, or milestone directly to a document, a physical page number, and extracted verbatim evidence.

---

## 2. Citation Data Contract

```typescript
export type CitationVerificationStatus =
  | 'VERIFIED'             // Source file exists, SHA-256 matches, page/chunk verified on disk
  | 'EXTRACTED_UNVERIFIED' // Text extracted by ingestion engine, pending user or hash confirmation
  | 'USER_CREATED'        // Authored directly by the user as an academic connection
  | 'BROKEN_SOURCE'        // Source document was moved, renamed, or deleted from host disk

export interface AcademicCitation {
  readonly id: string
  readonly documentId: string
  readonly courseId?: string
  readonly sourcePath: string
  readonly fileName: string
  readonly pageNumber: number
  readonly chunkId?: string
  readonly excerpt: string
  readonly heading?: string | null
  readonly verificationStatus: CitationVerificationStatus
  readonly fileSha256?: string
  readonly lastVerifiedAt?: string
}
```

---

## 3. Four Tiers of Citation Verification

| Tier | Status | Verification Criteria | UI Representation |
|---|---|---|---|
| **Tier 1: Verified Citation** | `VERIFIED` | Document exists on host disk; SHA-256 matches indexed fingerprint; page text contains verbatim excerpt. | Solid emerald badge with `[VERIFIED]` tag; solid rhumb line. |
| **Tier 2: Extracted Reference** | `EXTRACTED_UNVERIFIED` | Document chunk extracted by PDF parser (`DocumentChunkRecord`), but host file has not been verified in the current session. | Amber border with `[EXTRACTED]` tag; dashed rhumb line. |
| **Tier 3: User-Created Citation** | `USER_CREATED` | Student explicitly linked a concept or note to a document page with an accompanying explanation. | Cyan badge with pencil icon and `[USER LINK]`; dotted rhumb line. |
| **Tier 4: Broken Reference** | `BROKEN_SOURCE` | Document path is missing from filesystem or file was replaced with mismatched checksum. | Crimson warning badge with `[BROKEN SOURCE]`; shows path warning in context panel. |

---

## 4. Grounding Invariants

1. **No Filename-Only Proof:** A document's filename alone is never proof that a citation is valid. The citation must resolve to an on-disk document with page-level chunk extraction.
2. **Honest Page Resolution:** If bounding box coordinates are absent in extracted text, the system navigates to the exact `pageNumber` and displays the verbatim excerpt in the waypoint panel rather than fabricating a visual bounding box.
3. **Fail-Closed on Missing Documents:** If a file has been relocated, Portolan alerts the student with a `relink` prompt rather than failing silently or pretending the file still exists.
