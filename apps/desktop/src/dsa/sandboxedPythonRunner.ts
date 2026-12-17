/**
 * Portolan Phase 3/4 — Best-Effort Isolated Python Runtime Adapter (Trusted Local Code Mode)
 *
 * IMPORTANT SECURITY HONESTY NOTE:
 * Python's official documentation explicitly states that `sys.addaudithook` and
 * `__import__` overrides are NOT a security sandbox. Therefore, native Python
 * execution is strictly gated behind explicit Trusted Local Code opt-in and
 * blocks untrusted or automatically imported code.
 *
 * Best-effort containment measures for trusted local code:
 * 1. Explicit `trustedLocalCodeOptIn: true` required; rejects `'IMPORTED'` / `'UNTRUSTED'` code.
 * 2. Runs `python -I -S` (isolated mode, no user site-packages) in a fresh empty temp dir.
 * 3. Strips all host environment variables (zero API keys, zero PORTOLAN_DATA_ROOT, zero USERPROFILE).
 * 4. Installs a CPython PEP 578 `sys.addaudithook` + restricted `__import__` before user code runs,
 *    blocking network sockets, subprocesses, ctypes/_ctypes, _winapi, importlib, and filesystem writes.
 * 5. Enforces hard wall-clock timeout (kills process on infinite loops) and 64 KB output cap.
 * 6. Fresh process per run — zero state persistence between runs.
 */

import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type {
  DsaExecutionResult,
  DsaRuntimeAdapter,
  DsaTestCase,
  DsaTestCaseResult,
} from '@portolan/domain'

const MAX_OUTPUT_BYTES = 64 * 1024

export type PythonCodeOrigin = 'LOCAL_USER' | 'CURRICULUM_REFERENCE' | 'IMPORTED' | 'UNTRUSTED'

export interface SandboxedPythonRunnerOptions {
  pythonExecutable?: string
  trustedLocalCodeOptIn?: boolean
}

const PYTHON_HARNESS_PRELUDE = `
import sys, json, io, builtins, time

_BLOCKED_MODULES = frozenset({
    "socket", "ssl", "http", "urllib", "ftplib", "poplib", "imaplib", "smtplib",
    "subprocess", "multiprocessing", "ctypes", "_ctypes", "_winapi", "importlib",
    "shutil", "pathlib", "tempfile",
    "webbrowser", "asyncio", "selectors", "socketserver", "xmlrpc", "pty", "fcntl"
})

_orig_import = builtins.__import__
def _safe_import(name, globals=None, locals=None, fromlist=(), level=0):
    root = str(name).split(".")[0]
    if root in _BLOCKED_MODULES:
        raise PermissionError(f"SECURITY_BLOCKED: module '{name}' is disabled in DSA runner")
    if root == "os":
        raise PermissionError("SECURITY_BLOCKED: 'os' module is disabled in DSA runner")
    return _orig_import(name, globals, locals, fromlist, level)

builtins.__import__ = _safe_import

def _audit_hook(event, args):
    if event == "import" and args:
        mod_root = str(args[0]).split(".")[0]
        if mod_root in _BLOCKED_MODULES or mod_root == "os":
            raise PermissionError(f"SECURITY_BLOCKED: import '{args[0]}' is prohibited")
    if event.startswith(("socket.", "subprocess.", "os.system", "os.popen", "os.spawn", "os.exec", "ctypes.", "_ctypes.", "_winapi.", "importlib.", "winreg.")):
        raise PermissionError(f"SECURITY_BLOCKED: audit event '{event}' is prohibited")
    if event == "open":
        target = str(args[0]) if args else ""
        mode = str(args[1]) if len(args) > 1 else "r"
        if any(m in mode for m in ("w", "a", "x", "+")):
            raise PermissionError("SECURITY_BLOCKED: filesystem write is prohibited")
        if target and not target.endswith((".py", ".pyc")):
            raise PermissionError("SECURITY_BLOCKED: arbitrary filesystem read is prohibited")

sys.addaudithook(_audit_hook)
`

export function buildPythonRunnerScript(params: {
  code: string
  functionName: string
  testCases: readonly DsaTestCase[]
}): string {
  const payload = JSON.stringify({
    code: params.code,
    functionName: params.functionName,
    testCases: params.testCases,
  })
  return `${PYTHON_HARNESS_PRELUDE}
_payload = json.loads(${JSON.stringify(payload)})
_buf = io.StringIO()
_orig_stdout = sys.stdout
sys.stdout = _buf
_ns = {}
_results = []
_sec_err = None

try:
    exec(compile(_payload["code"], "<student_code>", "exec"), _ns, _ns)
    _fn = _ns.get(_payload["functionName"])
    if not callable(_fn):
        raise NameError(f"Function '{_payload['functionName']}' is not defined.")
    for _tc in _payload["testCases"]:
        try:
            _actual = _fn(*_tc["args"])
            _passed = _actual == _tc["expected"]
            _results.append({
                "testId": _tc["id"],
                "description": _tc["description"],
                "passed": bool(_passed),
                "actual": _actual,
                "expected": _tc["expected"],
                "isEdgeCase": bool(_tc.get("isEdgeCase", False)),
            })
        except PermissionError as _pe:
            _sec_err = str(_pe)
            raise
        except Exception as _ex:
            _results.append({
                "testId": _tc["id"],
                "description": _tc["description"],
                "passed": False,
                "expected": _tc["expected"],
                "error": f"{type(_ex).__name__}: {_ex}",
                "isEdgeCase": bool(_tc.get("isEdgeCase", False)),
            })
except PermissionError as _pe:
    _sec_err = str(_pe)
except Exception as _top_ex:
    _results = [{
        "testId": tc["id"],
        "description": tc["description"],
        "passed": False,
        "expected": tc["expected"],
        "error": f"{type(_top_ex).__name__}: {_top_ex}",
        "isEdgeCase": bool(tc.get("isEdgeCase", False)),
    } for tc in _payload["testCases"]]
finally:
    sys.stdout = _orig_stdout

print(json.dumps({
    "results": _results,
    "stdout": _buf.getvalue()[:4096],
    "securityRejected": _sec_err is not None,
    "securityReason": _sec_err,
}))
`
}

export class SandboxedPythonRunner implements DsaRuntimeAdapter {
  public readonly language = 'python' as const
  private readonly pythonExecutable: string
  private readonly trustedLocalCodeOptIn: boolean

  public constructor(optionsOrExecutable?: string | SandboxedPythonRunnerOptions) {
    if (typeof optionsOrExecutable === 'string') {
      this.pythonExecutable = optionsOrExecutable
      this.trustedLocalCodeOptIn = false
    } else {
      this.pythonExecutable =
        optionsOrExecutable?.pythonExecutable || process.env['PORTOLAN_PYTHON_BIN'] || 'python'
      this.trustedLocalCodeOptIn = optionsOrExecutable?.trustedLocalCodeOptIn === true
    }
  }

  public isTrustedLocalCodeEnabled(): boolean {
    return this.trustedLocalCodeOptIn
  }

  private checkTrustGate(params: {
    trustedLocalCodeOptIn?: boolean
    codeOrigin?: PythonCodeOrigin
  }): { allowed: true } | { allowed: false; reason: string } {
    if (params.codeOrigin === 'IMPORTED' || params.codeOrigin === 'UNTRUSTED') {
      return {
        allowed: false,
        reason:
          'UNTRUSTED_CODE_BLOCKED: Untrusted or automatically imported code cannot execute in native Trusted Local Code mode. Use Pyodide WebAssembly instead.',
      }
    }
    const optedIn = params.trustedLocalCodeOptIn ?? this.trustedLocalCodeOptIn
    if (!optedIn) {
      return {
        allowed: false,
        reason:
          'TRUSTED_LOCAL_CODE_OPT_IN_REQUIRED: Native Python execution uses best-effort -I -S isolation and audit hooks (not a formal OS sandbox). Explicitly enable Trusted Local Code mode to run local Python.',
      }
    }
    return { allowed: true }
  }

  public async isAvailable(): Promise<boolean> {
    return new Promise((resolve) => {
      const child = spawn(this.pythonExecutable, ['--version'], {
        stdio: 'ignore',
        timeout: 3000,
      })
      child.on('error', () => resolve(false))
      child.on('exit', (code) => resolve(code === 0))
    })
  }

  private async spawnIsolatedPython(params: {
    script: string
    timeoutMs: number
    signal?: AbortSignal
  }): Promise<{
    stdout: string
    stderr: string
    timedOut: boolean
    exitCode: number | null
  }> {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'portolan-dsa-run-'))
    try {
      const cleanEnv: Record<string, string> = {}
      if (process.platform === 'win32' && process.env['SYSTEMROOT']) {
        cleanEnv['SYSTEMROOT'] = process.env['SYSTEMROOT']
      }
      if (process.env['PATH']) {
        cleanEnv['PATH'] = process.env['PATH']
      }

      return await new Promise((resolve) => {
        const child = spawn(this.pythonExecutable, ['-I', '-S', '-c', params.script], {
          cwd: tempDir,
          env: cleanEnv,
          stdio: ['ignore', 'pipe', 'pipe'],
        })

        let stdout = ''
        let stderr = ''
        let timedOut = false
        let settled = false

        const finish = (code: number | null) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          resolve({ stdout, stderr, timedOut, exitCode: code })
        }

        const killProc = () => {
          try {
            child.kill('SIGKILL')
          } catch {}
        }

        const timer = setTimeout(() => {
          timedOut = true
          killProc()
          finish(-1)
        }, Math.max(250, params.timeoutMs))

        if (params.signal) {
          params.signal.addEventListener(
            'abort',
            () => {
              timedOut = true
              killProc()
              finish(-1)
            },
            { once: true }
          )
        }

        child.stdout.on('data', (chunk: Buffer) => {
          if (stdout.length < MAX_OUTPUT_BYTES) {
            stdout += chunk.toString('utf8').slice(0, MAX_OUTPUT_BYTES - stdout.length)
          } else {
            killProc()
          }
        })
        child.stderr.on('data', (chunk: Buffer) => {
          if (stderr.length < MAX_OUTPUT_BYTES) {
            stderr += chunk.toString('utf8').slice(0, MAX_OUTPUT_BYTES - stderr.length)
          }
        })
        child.on('error', (err) => {
          stderr += err.message
          finish(-1)
        })
        child.on('close', (code) => finish(code))
      })
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {})
    }
  }

  public async executeTests(params: {
    code: string
    functionName: string
    testCases: readonly DsaTestCase[]
    timeoutMs: number
    signal?: AbortSignal
    trustedLocalCodeOptIn?: boolean
    codeOrigin?: PythonCodeOrigin
  }): Promise<DsaExecutionResult> {
    const start = performance.now()
    const gate = this.checkTrustGate({
      trustedLocalCodeOptIn: params.trustedLocalCodeOptIn,
      codeOrigin: params.codeOrigin,
    })
    if (gate.allowed === false) {
      return {
        language: 'python',
        passed: false,
        passedCount: 0,
        totalCount: params.testCases.length,
        results: [],
        stdout: '',
        stderr: gate.reason,
        durationMs: Math.round(performance.now() - start),
        timedOut: false,
        securityRejected: true,
        securityReason: gate.reason,
      }
    }

    const script = buildPythonRunnerScript({
      code: params.code,
      functionName: params.functionName,
      testCases: params.testCases,
    })

    try {
      const raw = await this.spawnIsolatedPython({
        script,
        timeoutMs: params.timeoutMs,
        signal: params.signal,
      })

      const durationMs = Math.round(performance.now() - start)
      if (raw.timedOut) {
        return {
          language: 'python',
          passed: false,
          passedCount: 0,
          totalCount: params.testCases.length,
          results: params.testCases.map((tc) => ({
            testId: tc.id,
            description: tc.description,
            passed: false,
            expected: tc.expected,
            error: `Execution timed out after ${params.timeoutMs}ms`,
            isEdgeCase: tc.isEdgeCase,
          })),
          stdout: raw.stdout.slice(0, 1024),
          stderr: raw.stderr,
          durationMs,
          timedOut: true,
        }
      }

      const lastLine = raw.stdout.trim().split(/\r?\n/).pop() || '{}'
      const parsed = JSON.parse(lastLine) as {
        results?: DsaTestCaseResult[]
        stdout?: string
        securityRejected?: boolean
        securityReason?: string | null
      }
      const results = parsed.results ?? []
      const passedCount = results.filter((r) => r.passed).length
      const secRejected = Boolean(parsed.securityRejected)

      return {
        language: 'python',
        passed: !secRejected && passedCount === params.testCases.length && params.testCases.length > 0,
        passedCount,
        totalCount: params.testCases.length,
        results,
        stdout: parsed.stdout ?? '',
        stderr: raw.stderr,
        durationMs,
        timedOut: false,
        securityRejected: secRejected,
        securityReason: parsed.securityReason ?? undefined,
      }
    } catch (err: any) {
      return {
        language: 'python',
        passed: false,
        passedCount: 0,
        totalCount: params.testCases.length,
        results: [],
        stdout: '',
        stderr: err?.message || 'Isolated Python execution failed',
        durationMs: Math.round(performance.now() - start),
        timedOut: false,
      }
    }
  }

  /**
   * Executes a Python scaling benchmark inside the exact same isolated runner
   * (-I -S, stripped env, temp cwd, audit hook, blocked imports, trust gate).
   */
  public async executeBenchmark(params: {
    code: string
    functionName: string
    inputGeneratorExpr: string
    sizes: readonly number[]
    repetitions?: number
    timeoutMs?: number
    trustedLocalCodeOptIn?: boolean
    codeOrigin?: PythonCodeOrigin
  }): Promise<{ timings: { n: number; durationMs: number }[]; securityRejected?: boolean }> {
    const gate = this.checkTrustGate({
      trustedLocalCodeOptIn: params.trustedLocalCodeOptIn,
      codeOrigin: params.codeOrigin,
    })
    if (!gate.allowed) {
      return { timings: [], securityRejected: true }
    }

    const reps = Math.max(1, Math.min(11, params.repetitions ?? 5))
    const payload = JSON.stringify({
      code: params.code,
      functionName: params.functionName,
      sizes: params.sizes,
      reps,
    })

    const script = `${PYTHON_HARNESS_PRELUDE}
_payload = json.loads(${JSON.stringify(payload)})
_buf = io.StringIO()
_orig_stdout = sys.stdout
sys.stdout = _buf
_ns = {}
_timings = []
_sec_err = None

def _gen_args(n):
    return (${params.inputGeneratorExpr})

try:
    exec(compile(_payload["code"], "<bench>", "exec"), _ns, _ns)
    _fn = _ns.get(_payload["functionName"])
    if callable(_fn):
        # Warmup
        _warm_args = _gen_args(min(20, max(1, _payload["sizes"][0] // 10)))
        _fn(*_warm_args)
        for _n in _payload["sizes"]:
            _samples = []
            for _ in range(_payload["reps"]):
                _args = _gen_args(_n)
                _t0 = time.perf_counter()
                _fn(*_args)
                _samples.append((time.perf_counter() - _t0) * 1000.0)
            _samples.sort()
            _median = _samples[len(_samples) // 2]
            _timings.append({"n": _n, "durationMs": round(_median, 4)})
except PermissionError as _pe:
    _sec_err = str(_pe)
    _timings = []
except Exception:
    _timings = []
finally:
    sys.stdout = _orig_stdout

print(json.dumps({"timings": _timings, "securityRejected": _sec_err is not None}))
`

    try {
      const raw = await this.spawnIsolatedPython({
        script,
        timeoutMs: params.timeoutMs ?? 4500,
      })
      if (raw.timedOut) {
        return { timings: [] }
      }
      const lastLine = raw.stdout.trim().split(/\r?\n/).pop() || '{}'
      const parsed = JSON.parse(lastLine) as {
        timings?: { n: number; durationMs: number }[]
        securityRejected?: boolean
      }
      return {
        timings: Array.isArray(parsed.timings) ? parsed.timings : [],
        securityRejected: Boolean(parsed.securityRejected),
      }
    } catch {
      return { timings: [] }
    }
  }
}
