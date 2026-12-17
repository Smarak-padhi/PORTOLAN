import type { DsaExecutionResult, DsaRuntimeAdapter, DsaTestCase } from '@portolan/domain'

export interface PyodideWorkerConfig {
  /** User must explicitly opt in before loading ~18 MB WASM runtime assets. */
  readonly userOptedIn: boolean
  /** Local asset URL or CDN URL configured by user. Never loaded automatically. */
  readonly indexUrl?: string
}

export const PYODIDE_DISK_ESTIMATE_MB = 18

/**
 * Optional browser/renderer Web Worker adapter for Pyodide (MPL-2.0).
 *
 * Security & resource invariants:
 * - Never auto-downloads or auto-initializes on app startup.
 * - Requires explicit `userOptedIn: true`.
 * - Enforces hard timeout by calling `worker.terminate()` so infinite loops
 *   cannot freeze the renderer or leak worker memory after cancellation.
 * - Does not mount host filesystem or Electron preload APIs inside the worker.
 */
export class PyodideWorkerAdapter implements DsaRuntimeAdapter {
  public readonly language = 'python' as const

  constructor(private readonly config: PyodideWorkerConfig) {}

  async isAvailable(): Promise<boolean> {
    return Boolean(this.config.userOptedIn && typeof Worker !== 'undefined')
  }

  async executeTests(params: {
    code: string
    functionName: string
    testCases: readonly DsaTestCase[]
    timeoutMs: number
    signal?: AbortSignal
  }): Promise<DsaExecutionResult> {
    if (!this.config.userOptedIn) {
      return {
        language: 'python',
        passed: false,
        passedCount: 0,
        totalCount: params.testCases.length,
        durationMs: 0,
        stdout: '',
        stderr: `Pyodide WebAssembly runtime is disabled (optional ~${PYODIDE_DISK_ESTIMATE_MB} MB download). Enable it in DSA Runtime Settings or use the local Python sandbox.`,
        timedOut: false,
        results: [],
      }
    }

    if (typeof Worker === 'undefined') {
      return {
        language: 'python',
        passed: false,
        passedCount: 0,
        totalCount: params.testCases.length,
        durationMs: 0,
        stdout: '',
        stderr: 'Web Worker API is unavailable in this environment.',
        timedOut: false,
        results: [],
      }
    }

    const start = Date.now()
    const indexUrl = this.config.indexUrl ?? 'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/'

    const workerSource = `
      self.onmessage = async (ev) => {
        const { code, functionName, testCases, indexUrl } = ev.data;
        try {
          importScripts(indexUrl + 'pyodide.js');
          const pyodide = await loadPyodide({ indexURL: indexUrl });
          // Shadow worker network globals before executing untrusted Python code
          for (const netGlobal of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'navigator']) {
            try {
              Object.defineProperty(self, netGlobal, {
                value: undefined,
                writable: false,
                configurable: false,
              });
            } catch {
              try { self[netGlobal] = undefined; } catch {}
            }
          }
          let stdoutBuf = '';
          pyodide.setStdout({ batched: (s) => { if (stdoutBuf.length < 65536) stdoutBuf += s + '\\n'; } });
          await pyodide.runPythonAsync(code);
          const fn = pyodide.globals.get(functionName);
          if (!fn) {
            self.postMessage({ ok: false, error: 'Function ' + functionName + ' not defined', stdout: stdoutBuf });
            return;
          }
          const results = [];
          try {
            for (const tc of testCases) {
              let pyArgs = null;
              let outProxy = null;
              try {
                pyArgs = pyodide.toPy(tc.args);
                outProxy = fn(...pyArgs);
                const actual = outProxy && typeof outProxy.toJs === 'function'
                  ? outProxy.toJs({ dict_converter: Object.fromEntries })
                  : outProxy;
                const passed = JSON.stringify(actual) === JSON.stringify(tc.expected);
                results.push({
                  testId: tc.id,
                  description: tc.description,
                  passed,
                  actual,
                  expected: tc.expected,
                  isEdgeCase: Boolean(tc.isEdgeCase),
                });
              } catch (err) {
                results.push({
                  testId: tc.id,
                  description: tc.description,
                  passed: false,
                  actual: null,
                  expected: tc.expected,
                  error: String(err),
                  isEdgeCase: Boolean(tc.isEdgeCase),
                });
              } finally {
                if (outProxy && typeof outProxy.destroy === 'function') outProxy.destroy();
                if (pyArgs && typeof pyArgs.destroy === 'function') pyArgs.destroy();
              }
            }
          } finally {
            if (fn && typeof fn.destroy === 'function') fn.destroy();
          }
          self.postMessage({ ok: true, results, stdout: stdoutBuf });
        } catch (err) {
          self.postMessage({ ok: false, error: String(err), stdout: '' });
        }
      };
    `

    const blob = new Blob([workerSource], { type: 'application/javascript' })
    const blobUrl = URL.createObjectURL(blob)
    const worker = new Worker(blobUrl)

    return new Promise<DsaExecutionResult>((resolve) => {
      let settled = false
      const cleanup = () => {
        try {
          worker.terminate()
        } catch {}
        URL.revokeObjectURL(blobUrl)
      }

      const timer = setTimeout(() => {
        if (settled) return
        settled = true
        cleanup()
        resolve({
          language: 'python',
          passed: false,
          passedCount: 0,
          totalCount: params.testCases.length,
          durationMs: Date.now() - start,
          stdout: '',
          stderr: `Pyodide execution timed out after ${params.timeoutMs} ms (worker terminated).`,
          timedOut: true,
          results: [],
        })
      }, params.timeoutMs)

      if (params.signal) {
        params.signal.addEventListener(
          'abort',
          () => {
            if (settled) return
            settled = true
            clearTimeout(timer)
            cleanup()
            resolve({
              language: 'python',
              passed: false,
              passedCount: 0,
              totalCount: params.testCases.length,
              durationMs: Date.now() - start,
              stdout: '',
              stderr: 'Execution cancelled by user.',
              timedOut: false,
              results: [],
            })
          },
          { once: true }
        )
      }

      worker.onmessage = (ev) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        cleanup()
        const data = ev.data as {
          ok: boolean
          error?: string
          stdout?: string
          results?: DsaExecutionResult['results']
        }
        if (!data.ok) {
          resolve({
            language: 'python',
            passed: false,
            passedCount: 0,
            totalCount: params.testCases.length,
            durationMs: Date.now() - start,
            stdout: data.stdout ?? '',
            stderr: data.error ?? 'Pyodide execution error',
            timedOut: false,
            results: [],
          })
          return
        }
        const results = data.results ?? []
        const passedCount = results.filter((r) => r.passed).length
        resolve({
          language: 'python',
          passed: passedCount === params.testCases.length && results.length > 0,
          passedCount,
          totalCount: params.testCases.length,
          durationMs: Date.now() - start,
          stdout: data.stdout ?? '',
          stderr: '',
          timedOut: false,
          results,
        })
      }

      worker.onerror = (err) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        cleanup()
        resolve({
          language: 'python',
          passed: false,
          passedCount: 0,
          totalCount: params.testCases.length,
          durationMs: Date.now() - start,
          stdout: '',
          stderr: err.message || 'Pyodide worker failed',
          timedOut: false,
          results: [],
        })
      }

      worker.postMessage({
        code: params.code,
        functionName: params.functionName,
        testCases: params.testCases,
        indexUrl,
      })
    })
  }
}
