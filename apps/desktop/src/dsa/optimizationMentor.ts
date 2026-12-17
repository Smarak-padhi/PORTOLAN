/**
 * Portolan Phase 3 — Optimization Mentor & Hybrid Complexity Analyzer
 *
 * Combines:
 * 1. Python AST structural observations (never claiming exact Big-O from loop count alone)
 * 2. Empirical doubling benchmark T(2N)/T(N) on synthetic inputs
 * 3. Mistake-pattern detection
 * 4. Adaptive Assistance Policy coaching for correct-but-inefficient solutions
 */

import { spawn } from 'node:child_process'
import type {
  ComplexityObservation,
  DsaExecutionResult,
  DsaProblem,
  MistakeCategory,
} from '@portolan/domain'

const AST_INSPECT_SCRIPT = `
import ast, json, sys

code = sys.argv[1]
try:
    tree = ast.parse(code)
except SyntaxError as e:
    print(json.dumps({"syntaxError": str(e), "observations": []}))
    sys.exit(0)

obs = []
max_loop_depth = 0
has_recursion = False
fn_names = set()

for node in ast.walk(tree):
    if isinstance(node, ast.FunctionDef):
        fn_names.add(node.name)

class Visitor(ast.NodeVisitor):
    def __init__(self):
        self.depth = 0
        self.cur_fn = None

    def visit_FunctionDef(self, node):
        prev = self.cur_fn
        self.cur_fn = node.name
        self.generic_visit(node)
        self.cur_fn = prev

    def visit_For(self, node):
        global max_loop_depth
        self.depth += 1
        max_loop_depth = max(max_loop_depth, self.depth)
        self.generic_visit(node)
        self.depth -= 1

    def visit_While(self, node):
        global max_loop_depth
        self.depth += 1
        max_loop_depth = max(max_loop_depth, self.depth)
        self.generic_visit(node)
        self.depth -= 1

    def visit_Call(self, node):
        global has_recursion
        if isinstance(node.func, ast.Name):
            if node.func.id == self.cur_fn:
                has_recursion = True
            if node.func.id in ("sorted",):
                obs.append("Uses sorted() (typically O(n log n) comparison sort)")
        elif isinstance(node.func, ast.Attribute):
            if node.func.attr == "sort":
                obs.append("Uses .sort() (typically O(n log n))")
            if node.func.attr == "pop" and node.args and isinstance(node.args[0], ast.Constant) and node.args[0].value == 0:
                obs.append("Uses list.pop(0) which is O(n) per call; collections.deque.popleft() is O(1)")
        self.generic_visit(node)

Visitor().visit(tree)
if max_loop_depth >= 2:
    obs.append(f"Syntactic loop nesting depth={max_loop_depth} (structural cue only — two-pointer/bounded inner loops can still be O(n))")
elif max_loop_depth == 1:
    obs.append("Single-level loop structure detected")
if has_recursion:
    obs.append("Direct recursion detected")

print(json.dumps({"observations": obs, "maxLoopDepth": max_loop_depth, "hasRecursion": has_recursion}))
`

export async function inspectPythonAst(
  code: string,
  pythonExecutable = process.env['PORTOLAN_PYTHON_BIN'] || 'python'
): Promise<{ observations: string[]; maxLoopDepth: number; hasRecursion: boolean }> {
  return new Promise((resolve) => {
    const child = spawn(pythonExecutable, ['-I', '-S', '-c', AST_INSPECT_SCRIPT, code], {
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    })
    let out = ''
    child.stdout.on('data', (d: Buffer) => (out += d.toString('utf8')))
    child.on('error', () => resolve({ observations: [], maxLoopDepth: 0, hasRecursion: false }))
    child.on('close', () => {
      try {
        const parsed = JSON.parse(out.trim() || '{}')
        resolve({
          observations: Array.isArray(parsed.observations) ? parsed.observations : [],
          maxLoopDepth: Number(parsed.maxLoopDepth ?? 0),
          hasRecursion: Boolean(parsed.hasRecursion),
        })
      } catch {
        resolve({ observations: [], maxLoopDepth: 0, hasRecursion: false })
      }
    })
  })
}

export async function runEmpiricalScaling(params: {
  code: string
  functionName: string
  sizes?: readonly number[]
  pythonExecutable?: string
}): Promise<{ timings: { n: number; durationMs: number }[]; ratio: number | null }> {
  const sizes = params.sizes ?? [200, 400, 800, 1600]
  const py = params.pythonExecutable || process.env['PORTOLAN_PYTHON_BIN'] || 'python'
  const benchScript = `
import json, sys, time
code = sys.argv[1]
fn_name = sys.argv[2]
sizes = json.loads(sys.argv[3])
ns = {}
try:
    exec(compile(code, "<bench>", "exec"), ns, ns)
    fn = ns[fn_name]
    timings = []
    for n in sizes:
        arr = list(range(n))
        t0 = time.perf_counter()
        fn(arr, -999999)
        dt = (time.perf_counter() - t0) * 1000.0
        timings.append({"n": n, "durationMs": round(dt, 4)})
    print(json.dumps({"timings": timings}))
except Exception:
    print(json.dumps({"timings": []}))
`
  return new Promise((resolve) => {
    const child = spawn(
      py,
      ['-I', '-S', '-c', benchScript, params.code, params.functionName, JSON.stringify(sizes)],
      { stdio: ['ignore', 'pipe', 'ignore'], timeout: 4000 }
    )
    let out = ''
    child.stdout.on('data', (d: Buffer) => (out += d.toString('utf8')))
    child.on('error', () => resolve({ timings: [], ratio: null }))
    child.on('close', () => {
      try {
        const parsed = JSON.parse(out.trim() || '{}') as { timings?: { n: number; durationMs: number }[] }
        const timings = parsed.timings ?? []
        if (timings.length >= 2) {
          const prev = timings[timings.length - 2]!.durationMs
          const last = timings[timings.length - 1]!.durationMs
          const ratio = prev > 0.05 ? Number((last / prev).toFixed(2)) : null
          resolve({ timings, ratio })
        } else {
          resolve({ timings, ratio: null })
        }
      } catch {
        resolve({ timings: [], ratio: null })
      }
    })
  })
}

export function detectMistakesFromExecution(
  code: string,
  execResult: DsaExecutionResult
): MistakeCategory[] {
  const mistakes = new Set<MistakeCategory>()
  if (execResult.securityRejected) return []

  for (const r of execResult.results) {
    if (!r.passed) {
      if (r.error) {
        if (/IndexError/i.test(r.error)) mistakes.add('OFF_BY_ONE')
        else if (/RecursionError/i.test(r.error)) mistakes.add('MISSING_BASE_CASE')
        else if (/AttributeError.*NoneType/i.test(r.error)) mistakes.add('UNSAFE_POINTER_ASSUMPTION')
        else if (/SyntaxError|TypeError|NameError/i.test(r.error)) mistakes.add('SYNTAX_OR_RUNTIME_ERROR')
      } else if (r.isEdgeCase) {
        mistakes.add('INCORRECT_STATE_INIT')
      } else {
        mistakes.add('INCORRECT_LOOP_BOUNDARY')
      }
    }
  }

  return Array.from(mistakes)
}

export async function analyzeSolutionAndCoach(params: {
  problem: DsaProblem
  code: string
  execResult: DsaExecutionResult
  runScalingBench?: boolean
}): Promise<{
  complexity: ComplexityObservation
  mistakes: MistakeCategory[]
  mentorFeedback: string
  optimizationRecommended: boolean
}> {
  const astInfo = await inspectPythonAst(params.code)
  const mistakes = detectMistakesFromExecution(params.code, params.execResult)

  let timings: { n: number; durationMs: number }[] = []
  let ratio: number | null = null
  if (params.runScalingBench && params.execResult.passed) {
    const bench = await runEmpiricalScaling({
      code: params.code,
      functionName: params.problem.functionName,
    })
    timings = bench.timings
    ratio = bench.ratio
  }

  let heuristicCategory: ComplexityObservation['heuristicCategory'] = 'INCONCLUSIVE'
  if (ratio !== null) {
    if (ratio >= 3.2) heuristicCategory = 'QUADRATIC_OR_HIGHER'
    else if (ratio >= 1.5) heuristicCategory = 'LINEAR_OR_NLOGN'
    else heuristicCategory = 'CONSTANT_OR_LOG'
  } else if (astInfo.maxLoopDepth >= 2) {
    heuristicCategory = 'QUADRATIC_OR_HIGHER'
  }

  const complexity: ComplexityObservation = {
    astObservations: astInfo.observations,
    observedTimings: timings,
    empiricalGrowthRatio: ratio,
    heuristicCategory,
    disclaimer:
      'Structural AST cues and small-N empirical timings are heuristic observations, not a formal asymptotic proof.',
  }

  if (!params.execResult.passed) {
    return {
      complexity,
      mistakes,
      optimizationRecommended: false,
      mentorFeedback:
        mistakes.length > 0
          ? `Correctness comes first: ${params.execResult.passedCount}/${params.execResult.totalCount} tests passed. Detected pattern(s): ${mistakes.join(', ')}. Inspect the failing edge case before optimizing.`
          : `Correctness comes first: ${params.execResult.passedCount}/${params.execResult.totalCount} tests passed.`,
    }
  }

  const optimalIsLinearOrBetter = /^O\((1|log n|n)\)/i.test(params.problem.complexityDiscussion.optimalTime)
  const optimizationRecommended =
    optimalIsLinearOrBetter &&
    (heuristicCategory === 'QUADRATIC_OR_HIGHER' || astInfo.maxLoopDepth >= 2)

  if (optimizationRecommended) {
    return {
      complexity,
      mistakes: ['REPEATED_REDUNDANT_SEARCH'],
      optimizationRecommended: true,
      mentorFeedback: [
        `Your solution is functionally correct (${params.execResult.passedCount}/${params.execResult.totalCount} tests passed)!`,
        ratio !== null
          ? `Empirical scaling check showed T(2N)/T(N) ≈ ${ratio}x, suggesting repeated work as input grows.`
          : `Structural inspection noticed nested loops (depth ${astInfo.maxLoopDepth}).`,
        `Target optimal complexity: ${params.problem.complexityDiscussion.optimalTime} time, ${params.problem.complexityDiscussion.optimalSpace} space.`,
        `Question: What data structure or state could eliminate the inner repeated lookup? (${params.problem.complexityDiscussion.notes})`,
      ].join(' '),
    }
  }

  return {
    complexity,
    mistakes,
    optimizationRecommended: false,
    mentorFeedback: `All ${params.execResult.passedCount}/${params.execResult.totalCount} tests passed! Optimal target is ${params.problem.complexityDiscussion.optimalTime} time, ${params.problem.complexityDiscussion.optimalSpace} space.`,
  }
}
