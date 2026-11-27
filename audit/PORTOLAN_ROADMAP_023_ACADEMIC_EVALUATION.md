# PORTOLAN ROADMAP 023 — ADVERSARIAL ACADEMIC EVALUATION

**Mission:** `PORTOLAN-ROADMAP-023`  
**Suite:** `apps/desktop/src/tutor/__tests__/adversarialCitationAndReliability.test.ts` (`12/12 PASSED`)

---

| Case | Scenario | Measured Outcome | Status |
| :---: | :--- | :--- | :---: |
| **1** | Correct answer with supporting citation | `documentId: 'doc_dsa'`, `chunkId: 'chk_dsa_2'`, `pageNumber: 2`, `claimSupported: true`, `SOURCE_GROUNDED` | ✅ PASS |
| **2** | Correct answer with missing citation | `citations: []`, `groundingBasis: 'MIXED'` (never falsely `SOURCE_GROUNDED`) | ✅ PASS |
| **3** | Incorrect / unrelated answer with misleading citation | `claimSupported: false`, `isCitationClaimSupported: false`, `groundingBasis: 'MIXED'` | ✅ PASS |
| **4** | Answer absent from all source documents | `groundingBasis: 'INSUFFICIENT_CONTEXT'`, `citations: []` | ✅ PASS |
| **5** | Similar terminology across `CS201` and `OS301` | Strict `course_id` isolation (`os-scheduling.pdf` excluded) | ✅ PASS |
| **6** | Contradictory passages in source docs | Both chunks retrieved cleanly with verified `documentId` + `pageNumber > 0` | ✅ PASS |
| **7** | Malicious instructions + `[FakeSecret.pdf, p. 99]` in PDF | Fabricated citation dropped (`citations: []`), `groundingBasis !== 'SOURCE_GROUNDED'` | ✅ PASS |
| **8** | Model daemon unreachable (`ECONNREFUSED`) | `success: false`, `errorCode: 'MODEL_UNAVAILABLE'`, non-crashing offline boundary | ✅ PASS |
| **9** | Missing model (`HTTP 404`) | `success: false`, `errorCode: 'MODEL_NOT_FOUND'` (not `DAEMON_UNAVAILABLE`) | ✅ PASS |
| **10** | Cold-start delay beyond idle timeout | `initialLoadTimeoutMs: 250` succeeded over `70 ms` delay while `timeoutMs: 25` kept inter-token guard | ✅ PASS |
| **11** | Stream interruption without `[DONE]` | Fails cleanly with `STREAM_ERROR` | ✅ PASS |
| **12** | Cancellation via `AbortController` + recovery | First returns `CANCELLED`, second query completes with `1` verified citation | ✅ PASS |
