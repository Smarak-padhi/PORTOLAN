/**
 * Portolan Phase 3 — Sandboxed Python Runtime Adapter
 *
 * Security boundaries for untrusted student/imported Python code:
 * 1. Runs `python -I -S` (isolated mode, no user site-packages) in a fresh empty temp dir.
 * 2. Strips all host environment variables (zero API keys, zero PORTOLAN_DATA_ROOT, zero USERPROFILE).
 * 3. Installs a CPython PEP 578 `sys.addaudithook` + restricted `__import__` before user code runs,
 *    blocking network sockets, subprocesses, ctypes, and filesystem writes/escapes.
 * 4. Enforces hard wall-clock timeout (kills process on infinite loops) and 64 KB output cap.
 * 5. Fresh process per run — zero state persistence between runs.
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

const PYTHON_HARNESS_PRELUDE = `
import sys, json, io, builtins, time

_BLOCKED_MODULES = frozenset({
    "socket", "ssl", "http", "urllib", "ftplib", "poplib", "imaplib", "smtplib",
    "subprocess", "multiprocessing", "ctypes", "shutil", "pathlib", "tempfile",
    "webbrowser", "asyncio", "selectors", "socketserver", "xmlrpc", "pty", "fcntl"
})

_orig_import = builtins.__import__
def _safe_import(name, globals=None, locals=None, fromlist=(), level=0):
    root = str(name).split(".")[0]
    if root in _BLOCKED_MODULES:
        raise PermissionError(f"SECURITY_BLOCKED: module '{name}' is disabled in DSA sandbox")
    if root == "os":
        raise PermissionError("SECURITY_BLOCKED: 'os' module is disabled in DSA sandbox")
    return _orig_import(name, globals, locals, fromlist, level)

builtins.__import__ = _safe_import

def _audit_hook(event, args):
    if event.startswith(("socket.", "subprocess.", "os.system", "os.popen", "os.spawn", "os.exec", "ctypes.", "winreg.")):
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

  public constructor(pythonExecutable = process.env['PORTOLAN_PYTHON_BIN'] || 'python') {
    this.pythonExecutable = pythonExecutable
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

  public async executeTests(params: {
    code: string
    functionName: string
    testCases: readonly DsaTestCase[]
    timeoutMs: number
    signal?: AbortSignal
  }): Promise<DsaExecutionResult> {
    const start = performance.now()
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'portolan-dsa-run-'))
    const script = buildPythonRunnerScript({
      code: params.code,
      functionName: params.functionName,
      testCases: params.testCases,
    })

    try {
      const cleanEnv: Record<string, string> = {}
      if (process.platform === 'win32' && process.env['SYSTEMROOT']) {
        cleanEnv['SYSTEMROOT'] = process.env['SYSTEMROOT']
      }
      if (process.env['PATH']) {
        cleanEnv['PATH'] = process.env['PATH']
      }

      const raw = await new Promise<{
        stdout: string
        stderr: string
        timedOut: boolean
        exitCode: number | null
      }>((resolve) => {
        const child = spawn(this.pythonExecutable, ['-I', '-S', '-c', script], {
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
        stderr: err?.message || 'Sandbox execution failed',
        durationMs: Math.round(performance.now() - start),
        timedOut: false,
      }
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {})
    }
  }
}
