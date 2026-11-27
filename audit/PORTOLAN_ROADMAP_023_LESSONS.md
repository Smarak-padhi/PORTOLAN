# PORTOLAN ROADMAP 023 — LESSONS LEARNED

**Mission:** `PORTOLAN-ROADMAP-023`  
**Date:** 2026-11-27

---

1. **Silent error masking hurts local-first trust more than missing models.**  
   Mapping every non-200 HTTP response (including `404` when `'llama3.2'` is absent) to `DAEMON_UNAVAILABLE` misled students into troubleshooting a running Ollama server. Explicit `MODEL_NOT_FOUND` + `/api/tags` discovery resolves this cleanly.
2. **Citation parsing must reject ambiguity as strictly as outright fabrication.**  
   Independent code review caught that even after removing empty-snippet fallback citations, loose substring matching (`notes` inside `FakeNotes`) could still promote a hallucinated filename onto a real file on the same page.
3. **Separating cold-start load timeout from inter-token idle timeout matches real laptop GPUs.**  
   Waiting up to `90 s` for CUDA model load while keeping `15–20 s` inter-token hang detection avoids false timeouts without sacrificing responsiveness.
4. **Controlled Vitest worker concurrency avoids spurious timing flakes.**  
   Running all `125` test files with `--maxWorkers=2` passed `1927/1927` tests cleanly on Windows.
