# Portolan PDF Performance Baseline

**Document ID:** `PORTOLAN-PERF-001`  
**Mission Reference:** `PORTOLAN-ROADMAP-005` (Loop 006)  
**Status:** Verification Passed  
**Date:** 2026-11-24  

---

## 1. Test Environment & Measurement Methodology

Performance measurements were recorded using Portolan's automated test harness (`apps/desktop/src/__tests__/pdf-performance.test.ts`) using the standard Node.js `performance.now()` high-resolution monotonic timer and `process.memoryUsage().heapUsed` heap counters.

- **Operating System:** Windows 11 Pro x64
- **Runtime:** Node.js v22.x / Electron v44.5.1
- **Test File:** `apps/desktop/src/__tests__/pdf-performance.test.ts`
- **Methodology:**
  1. Measured initial binary load and catalog parsing for multi-page document.
  2. Measured per-page text layer extraction latency.
  3. Measured multi-page in-document search across a 10-page textbook fixture.
  4. Ran 100 rapid sequential page turn cancellations and measured heap allocation delta before and after garbage collection.

---

## 2. Empirical Benchmark Measurements

| Benchmark Flow | Document Target | Measured Latency | Acceptance Threshold | Result |
| :--- | :--- | :--- | :--- | :--- |
| **Initial PDF Load** | 2-page academic fixture | **57.56 ms** | < 150 ms | **PASS** |
| **Text Layer Extraction** | Single academic page | **22.65 ms** | < 50 ms | **PASS** |
| **10-Page In-Doc Search** | 10-page synthetic textbook | **9.57 ms** | < 250 ms | **PASS** |
| **100 Rapid Page Turns** | 20-page document (100 flips) | **100 cancellations** | 100 tasks cancelled | **PASS** |
| **Memory Delta (100 Flips)** | 100 sequential page turns | **-3.31 MB delta** | < 35 MB heap growth | **PASS** |

### Memory Behavior Analysis:
- Initial Heap: **24.79 MB**
- Final Heap after 100 page flips and cancellations: **21.47 MB**
- **Net Heap Delta:** `-3.31 MB`
- **Finding:** The single-page canvas recycling architecture and explicit task cancellation prevent continuous DOM and context accumulation. The V8 garbage collector successfully reclaims unreferenced page streams without persistent retention.

---

## 3. Render Task Cancellation Verification

When students rapidly flip through pages or jump between waypoints, asynchronous rendering tasks in flight must be cancelled to prevent canvas collisions:

```typescript
if (renderTaskRef.current) {
  try {
    renderTaskRef.current.cancel()
  } catch {
    // Ignore cancellation error during rapid turn
  }
  renderTaskRef.current = null
}
```

In the benchmark test:
- 100 rapid sequential flips triggered exactly **100 task cancellations**.
- Zero canvas race conditions or corrupted draw operations occurred.
- Zero orphaned render contexts remained active.

---

## 4. Known Bottlenecks & Future Optimizations

1. **Large Scanned PDF Previews**:
   - While image-only pages render fast on single-page canvas, multi-megabyte uncompressed TIFF/JPEG scans require initial rasterization. OffscreenCanvas in web workers provides a future avenue for off-thread image pre-decoding.
2. **Search Index Caching**:
   - In-document search currently scans pages sequentially upon query submission (taking ~9.5ms for 10 pages). For 500-page textbooks, background text indexing upon initial document load would yield instantaneous (<1ms) search responses.
