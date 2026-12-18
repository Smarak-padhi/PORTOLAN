# Execution Runtime Decision — Pyodide vs Sandboxed Local Python

**Date:** 2026-12-18
**Status:** Active (Phase 9 Slice 1)

## Decision

1. **Sandboxed Local Python (`sandboxedPythonRunner.ts`) remains the primary DSA code execution runtime.**
   - Executes in an isolated child process with restricted environment, timeout enforcement, output capping, and AST/import guards.
   - Zero external network dependencies and zero renderer-side WASM/CSP surface expansion.
2. **Pyodide WebAssembly (`pyodideWorkerAdapter.ts`) remains disabled and unwired from the UI.**
   - The unwired `pyodideOptIn` checkbox in `DsaWorkspace.tsx` has been removed because no local Pyodide WASM/stdlib bundle is shipped, and `index.html` enforces `connect-src 'none'; script-src 'self'` (prohibiting remote CDN downloads).
   - Pyodide will remain disabled/unwired unless offline-bundled, CSP-safe local assets are explicitly justified and packaged in a future phase.
