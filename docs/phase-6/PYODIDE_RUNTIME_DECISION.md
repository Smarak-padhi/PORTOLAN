# Pyodide Runtime Decision

## 1. Current Architecture (`apps/desktop/src/dsa/pyodideWorkerAdapter.ts`)
- **Default Execution (`SandboxedPythonRunner`):** DSA Lab executes Python code in `python -I -S` with stripped environment, fresh temporary `cwd`, PEP 578 `sys.addaudithook`, restricted `__import__`, wall-clock kill timeout, and `64 KB` output cap.
- **Optional Browser-Worker Fallback (`PyodideWorkerAdapter`):** Remains explicitly opt-in (`userOptedIn: false` by default), never auto-downloads WASM assets in Mode 0, displays an explicit `~18 MB` payload disclosure, and terminates via `worker.terminate()` on timeout or cancellation.

## 2. Phase 6 Decision
**Keep `PyodideWorkerAdapter` strictly opt-in and off by default** (`0 MB` baseline overhead). Do not bundle Pyodide WASM into `apps/desktop/dist` or enable automatic network fetches in Mode 0.
