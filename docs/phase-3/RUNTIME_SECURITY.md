# Portolan Phase 3 — Runtime Security & Isolation

## Threat Model
All student-submitted and imported code is treated as untrusted.

## Implemented Controls (`SandboxedPythonRunner`)
1. **Explicit User Action Only:** Code never auto-executes on load, paste, or import; execution requires clicking **Run Tests** or **Submit & Record Evidence**.
2. **Process Isolation:** Runs out-of-process in `python -I -S` (isolated mode, no user site-packages, no `site.py` auto-imports) with a stripped environment (`PATH` only) and a fresh per-run temporary working directory deleted in `finally`.
3. **PEP 578 Audit Hook + Restricted Importer:** Blocks `socket`, `subprocess`, `os.system`, `ctypes`, `urllib`, `http`, `ftplib`, `importlib`, and filesystem write modes (`open(..., 'w'|'a'|'x'|'+')`). Allows safe pure-computation modules (`math`, `collections`, `heapq`, `bisect`, `itertools`, `functools`, `typing`).
4. **Resource & Hang Containment:** Hard wall-clock `timeoutMs` (default 3000 ms, bounded 500–10000 ms) kills the child process; stdout and stderr are capped at 64 KB.
5. **Optional Pyodide Web Worker (`PyodideWorkerAdapter`):** Disabled by default (`userOptedIn: false`), never auto-downloads WASM, runs in an isolated Web Worker without Electron preload access, and terminates via `worker.terminate()` on timeout or cancellation.
6. **IPC Security:** All `portolan:dsa:*` channels validate caller origin/frame via `validateOllamaStreamSender` (`assertSender`).

## Adversarial Verification Results
- `apps/desktop/src/dsa/__tests__/dsaCurriculumAndSandbox.test.ts`:
  - Blocked `import socket`, `import subprocess`, `open('pwned.txt', 'w')`, and `__import__('os').system(...)`.
  - Contained `while True: pass` (`timedOut: true`), capped excessive stdout, and verified zero state persistence across runs.
- Live Electron CDP (`verify-phase3-e2e.mjs`):
  - `import socket` rejected (`escapePassed: false`).
  - `while True: pass` terminated cleanly at 900 ms (`loopTimedOut: true`) without freezing the Electron UI.
