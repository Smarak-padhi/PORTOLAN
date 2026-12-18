/**
 * Portolan Phase 3/4 — Optimization Mentor & Hybrid Complexity Analyzer
 *
 * Combines:
 * 1. Python AST structural observations (never claiming exact Big-O from loop count alone)
 * 2. Empirical doubling benchmark T(2N)/T(N) on reproducible synthetic inputs via SandboxedPythonRunner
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
import { SandboxedPythonRunner, type PythonCodeOrigin } from './sandboxedPythonRunner.js'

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

const PROBLEM_INPUT_GENERATORS: Record<string, string> = {
  'sum-of-evens': 'list(range(n)),',
  'prefix-sums': 'list(range(n)),',
  'max-element-index': 'list(range(n)),',
  'product-except-self': '[(1 if i % 2 == 0 else -1) for i in range(n)],',
  'reverse-linked-values': 'list(range(n)),',
  'single-number-xor': 'list(range(n)),',
  'daily-temperatures': 'list(range(n, 0, -1)),',
  'jump-game-reach': '[1] * n,',
  'two-sum': 'list(range(n)), -999999',
  'two-sum-sorted': 'list(range(n)), -999999',
  'binary-search': 'list(range(n)), -999999',
  'rotate-array-k': 'list(range(n)), max(1, n // 3)',
  'max-subarray-k': 'list(range(n)), max(1, n // 4)',
  'kth-largest': 'list(range(n)), max(1, n // 2)',
  'count-vowels': '"aeioubcdfg" * max(1, n // 10),',
  'valid-palindrome': '"a,b." * max(1, n // 4),',
  'longest-unique-substring': '"".join(chr(97 + (i % 26)) for i in range(n)),',
  'valid-parentheses': '"(" * (n // 2) + ")" * (n // 2),',
  'detect-cycle-index': 'list(range(n)), n // 2',
  'tree-max-depth': 'list(range(1, n + 1)),',
  'validate-bst': 'list(range(1, n + 1)),',
  'connected-components': 'n, [[i, i + 1] for i in range(max(0, n - 1))]',
  'applied-dependency-cycle': 'n, [[i + 1, i] for i in range(max(0, n - 1))]',
  'union-find-connectivity': 'n, [["union", i, (i + 1) % max(1, n)] for i in range(n)] + [["connected", 0, max(0, n - 1)]]',
  'non-overlapping-intervals': '[[i, i + 2] for i in range(n)],',
  'applied-opportunity-ranking': '[[f"op_{i}", (i * 7) % 100, (i % 30) + 1] for i in range(n)],',
  'applied-deadline-scheduler': '[[f"t_{i}", (i % 20) + 1, i % 10] for i in range(n)], max(1, n // 4)',
  'applied-duplicate-hackathon': '[[f"Project {i}", f"https://github.com/org/repo_{i % max(1, n // 2)}"] for i in range(n)],',
  'applied-inverted-index': '[f"alpha beta gamma_{i % 50}" for i in range(n)], "alpha beta"',
  'trie-prefix-match': '[f"word_{i}" for i in range(n)], [f"word_{i % 10}" for i in range(max(1, n // 4))]',
  'climbing-stairs': 'n,',
  'coin-change-min': '[1, 2, 5], n',
  'recursive-power': '1.0001, n',
  'count-set-bits': 'n,',
  'flatten-nested-list': '[[i, [i + 1]] for i in range(n)],',
  'subsets-all': 'list(range(min(n, 10))),',
  'combination-sum': '[2, 3, 5], min(n, 15)',
}

export function getInputGeneratorForProblem(problemId?: string): string | null {
  if (!problemId) return 'list(range(n)), -999999'
  return PROBLEM_INPUT_GENERATORS[problemId] ?? null
}

function computeGrowthRatio(timings: readonly { n: number; durationMs: number }[]): number | null {
  if (timings.length < 2) return null
  const prev = timings[timings.length - 2]!.durationMs
  const last = timings[timings.length - 1]!.durationMs
  let ratio = prev >= 0.2 ? Number((last / prev).toFixed(2)) : null
  if (timings.length >= 3) {
    const prev2 = timings[timings.length - 3]!.durationMs
    if (prev2 >= 0.2 && last >= 3.0) {
      const fourXRatio = last / prev2
      if (fourXRatio >= 11.0 && (ratio === null || ratio < 3.2)) {
        ratio = Number(Math.sqrt(fourXRatio).toFixed(2))
      }
    }
  }
  return ratio
}

export async function runEmpiricalScaling(params: {
  code: string
  functionName: string
  problemId?: string
  sizes?: readonly number[]
  repetitions?: number
  pythonExecutable?: string
  runner?: SandboxedPythonRunner
  trustedLocalCodeOptIn?: boolean
  codeOrigin?: PythonCodeOrigin
}): Promise<{ timings: { n: number; durationMs: number }[]; ratio: number | null }> {
  const inputGeneratorExpr = getInputGeneratorForProblem(params.problemId)
  if (!inputGeneratorExpr) {
    return { timings: [], ratio: null }
  }

  const sizes = params.sizes ?? [200, 400, 800, 1600]
  const runner =
    params.runner ??
    new SandboxedPythonRunner({
      pythonExecutable: params.pythonExecutable,
      trustedLocalCodeOptIn: params.trustedLocalCodeOptIn === true,
    })

  const runOnce = () =>
    runner.executeBenchmark({
      code: params.code,
      functionName: params.functionName,
      inputGeneratorExpr,
      sizes,
      repetitions: params.repetitions ?? 7,
      trustedLocalCodeOptIn: params.trustedLocalCodeOptIn,
      codeOrigin: params.codeOrigin,
    })

  const first = await runOnce()
  let timings = first.timings
  let ratio = computeGrowthRatio(timings)

  // Under parallel CPU contention, a single OS scheduling spike on N=800 can depress
  // T(2N)/T(N) into the borderline zone. Re-sample 2 more runs and take per-N medians.
  const lastDuration = timings.length > 0 ? timings[timings.length - 1]!.durationMs : 0
  if (timings.length >= 2 && ratio !== null && ratio >= 1.8 && ratio < 3.2 && lastDuration >= 2.5) {
    const [second, third] = await Promise.all([runOnce(), runOnce()])
    const validRuns = [first.timings, second.timings, third.timings].filter(
      (t) => t.length === timings.length
    )
    if (validRuns.length === 3) {
      timings = timings.map((entry, idx) => {
        const samples = validRuns.map((r) => r[idx]!.durationMs).sort((a, b) => a - b)
        return { n: entry.n, durationMs: samples[1]! }
      })
      ratio = computeGrowthRatio(timings)
    }
  }

  return { timings, ratio }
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
  runner?: SandboxedPythonRunner
  trustedLocalCodeOptIn?: boolean
  codeOrigin?: PythonCodeOrigin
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
      problemId: params.problem.id,
      runner: params.runner,
      trustedLocalCodeOptIn: params.trustedLocalCodeOptIn,
      codeOrigin: params.codeOrigin,
    })
    timings = bench.timings
    ratio = bench.ratio
  }

  let heuristicCategory: ComplexityObservation['heuristicCategory'] = 'INCONCLUSIVE'
  const lastDurationMs = timings.length > 0 ? timings[timings.length - 1]!.durationMs : 0
  if (ratio !== null) {
    if (ratio >= 3.2 && lastDurationMs >= 3.0) heuristicCategory = 'QUADRATIC_OR_HIGHER'
    else if (ratio >= 1.5) heuristicCategory = 'LINEAR_OR_NLOGN'
    else heuristicCategory = 'CONSTANT_OR_LOG'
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
    heuristicCategory === 'QUADRATIC_OR_HIGHER'

  if (optimizationRecommended) {
    return {
      complexity,
      mistakes: ['REPEATED_REDUNDANT_SEARCH'],
      optimizationRecommended: true,
      mentorFeedback: [
        `Your solution is functionally correct (${params.execResult.passedCount}/${params.execResult.totalCount} tests passed)!`,
        `Empirical scaling check showed median T(2N)/T(N) ≈ ${ratio}x, suggesting repeated work as input grows.`,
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
