# PORTOLAN ROADMAP 023 — CITATION INTEGRITY

**Mission:** `PORTOLAN-ROADMAP-023`  
**Date:** 2026-11-27

---

## 1. End-to-End Provenance Pipeline Traced & Hardened

`ContextAssemblyService` → `buildSessionTutorMessages` → `SocraticTutorEngine` → `extractCitationsFromResponse` → `isCitationClaimSupported` → `classifyGroundingBasis` → `LearningSessionStorage` → `LearningSessionWorkspace` → `PortolanEmbeddedPdfReader`.

### Fixes Implemented
1. **No Manufactured Citations (`prompts.ts`):** Removed the `else` branch in `extractCitationsFromResponse` that previously fabricated `{ fileName, pageNumber, textSnippet: '' }` for hallucinated model citations (such as `[MaliciousInjection.pdf, p. 999]` or `[FakeSecret.pdf, p. 99]`). Only citations matching retrieved course chunks (`textSnippet` non-empty) are returned.
2. **Full Document & Chunk Identity (`types.ts`, `contextAssemblyService.ts`):** Added optional `documentId`, `chunkId`, `relevanceScore`, and `verificationStatus` to `TutorCitation` and populated `c.document_id` + `c.id` directly from `document_chunks` (`LIMIT 20` scored by keyword overlap, top `4` returned).
3. **Claim-Support Verification (`isCitationClaimSupported` & `classifyGroundingBasis`):** Evaluated salient lexical stem overlap between the tutor response and cited chunk excerpt before granting `SOURCE_GROUNDED`. Unrelated responses carrying a citation default honestly to `MIXED`; missing citations with course docs stay `MIXED`; absent facts trigger `INSUFFICIENT_CONTEXT`.
4. **Strict Personal Compass Isolation:** `PersonalCompassProfile` is formatted separately into a delimited untrusted block and never enters `items`, `candidateCitations`, or `citedSources`.
5. **Direct UI Evidence Navigation (`LearningSessionWorkspace.tsx`):** Citation chips now pass `cite.documentId || matchedRef?.documentId || cite.fileName` to `onOpenPdfPage`, opening `PortolanEmbeddedPdfReader` directly to the verified document & page.
