import { DSA_CURRICULUM_TOPICS } from './curriculum.js'
import type { DsaProblem, DsaTopic } from './types.js'

export interface DsaCurriculumPack {
  readonly packId: string
  readonly version: string
  readonly title: string
  readonly description: string
  readonly license: string
  readonly topics: readonly DsaTopic[]
  readonly problems: readonly DsaProblem[]
}

export interface DsaCurriculumPackValidationResult {
  readonly valid: boolean
  readonly errors: readonly string[]
  readonly topicCount: number
  readonly problemCount: number
}

export function validateDsaCurriculumPack(
  pack: DsaCurriculumPack
): DsaCurriculumPackValidationResult {
  const errors: string[] = []
  if (!pack.packId?.trim()) errors.push('packId is required')
  if (!pack.version?.trim()) errors.push('version is required')
  if (!pack.title?.trim()) errors.push('title is required')
  if (!Array.isArray(pack.topics) || pack.topics.length === 0) {
    errors.push('topics must be a non-empty array')
  }
  if (!Array.isArray(pack.problems) || pack.problems.length === 0) {
    errors.push('problems must be a non-empty array')
  }

  const topicIds = new Set<string>()
  for (const t of pack.topics ?? []) {
    if (!t.id?.trim()) {
      errors.push('Every topic must have a non-empty id')
      continue
    }
    if (topicIds.has(t.id)) {
      errors.push(`Duplicate topic id: ${t.id}`)
    }
    topicIds.add(t.id)
  }

  const knownTopics = new Set<string>([
    ...topicIds,
    ...DSA_CURRICULUM_TOPICS.map((t) => t.id),
  ])

  const problemIds = new Set<string>()
  for (const p of pack.problems ?? []) {
    if (!p.id?.trim()) {
      errors.push('Every problem must have a non-empty id')
      continue
    }
    if (problemIds.has(p.id)) {
      errors.push(`Duplicate problem id: ${p.id}`)
    }
    problemIds.add(p.id)
    if (!knownTopics.has(p.topicId)) {
      errors.push(`Problem ${p.id} references unknown topicId: ${p.topicId}`)
    }
    if (!p.functionName?.trim()) {
      errors.push(`Problem ${p.id} is missing functionName`)
    }
    if (!p.referenceSolutionPython?.trim()) {
      errors.push(`Problem ${p.id} is missing referenceSolutionPython`)
    }
    if (!Array.isArray(p.testCases) || p.testCases.length === 0) {
      errors.push(`Problem ${p.id} must have at least one testCase`)
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    topicCount: pack.topics?.length ?? 0,
    problemCount: pack.problems?.length ?? 0,
  }
}

export const DSA_PROBLEMS_EXPANSION: readonly DsaProblem[] = [
  // 1. Programming Fundamentals — Single-pass tracking
  {
    id: 'second-largest-distinct',
    topicId: 'programming-fundamentals',
    title: 'Second Largest Distinct Integer',
    difficulty: 'BEGINNER',
    prerequisites: [],
    learningObjective: 'Track top-two distinct values in one pass without sorting.',
    statement:
      'Given an integer list `nums`, return the second largest distinct integer, or `None` if fewer than 2 distinct values exist.',
    inputContract: 'nums: list[int]',
    outputContract: 'int | None',
    constraints: ['0 <= len(nums) <= 10^5'],
    examples: [{ input: 'nums = [4, 9, 9, 2, 7]', output: '7' }],
    edgeCases: ['Empty or single-element list', 'All elements equal'],
    progressiveHints: [
      'Maintain `first` and `second` initialized to `None`.',
      'Skip values equal to `first` when updating `second`.',
    ],
    functionName: 'second_largest',
    starterCodePython: 'def second_largest(nums):\n    pass\n',
    referenceSolutionPython:
      'def second_largest(nums):\n    first = None\n    second = None\n    for x in nums:\n        if first is None or x > first:\n            if first is not None and x != first:\n                second = first\n            first = x\n        elif x != first and (second is None or x > second):\n            second = x\n    return second\n',
    explanation: 'A single O(n) pass updates the largest and second-largest distinct values.',
    complexityDiscussion: { optimalTime: 'O(n)', optimalSpace: 'O(1)', notes: 'Avoids O(n log n) sort.' },
    testCases: [
      { id: 't1', description: 'Duplicates at max', args: [[4, 9, 9, 2, 7]], expected: 7 },
      { id: 't2', description: 'All equal', args: [[5, 5, 5]], expected: null, isEdgeCase: true },
      { id: 't3', description: 'Negative numbers', args: [[-10, -3, -7]], expected: -7, isEdgeCase: true },
    ],
  },
  // 2. Conditionals & Loops
  {
    id: 'fizz-buzz-sequence',
    topicId: 'programming-fundamentals',
    title: 'FizzBuzz Sequence',
    difficulty: 'BEGINNER',
    prerequisites: [],
    learningObjective: 'Order conditional branches from most specific to least specific.',
    statement:
      'Given integer `n >= 0`, return a list of strings for `1..n` where multiples of 15 become `"FizzBuzz"`, multiples of 3 become `"Fizz"`, multiples of 5 become `"Buzz"`, and others become their decimal string.',
    inputContract: 'n: int',
    outputContract: 'list[str]',
    constraints: ['0 <= n <= 10^4'],
    examples: [{ input: 'n = 5', output: '["1", "2", "Fizz", "4", "Buzz"]' }],
    edgeCases: ['n = 0 returns []', 'Multiples of both 3 and 5'],
    progressiveHints: ['Check divisibility by 15 before 3 or 5.'],
    functionName: 'fizz_buzz',
    starterCodePython: 'def fizz_buzz(n):\n    pass\n',
    referenceSolutionPython:
      'def fizz_buzz(n):\n    out = []\n    for i in range(1, n + 1):\n        if i % 15 == 0:\n            out.append("FizzBuzz")\n        elif i % 3 == 0:\n            out.append("Fizz")\n        elif i % 5 == 0:\n            out.append("Buzz")\n        else:\n            out.append(str(i))\n    return out\n',
    explanation: 'Checking i % 15 first ensures multiples of both 3 and 5 are not shadowed.',
    complexityDiscussion: { optimalTime: 'O(n)', optimalSpace: 'O(n)', notes: 'Output list has length n.' },
    testCases: [
      { id: 't1', description: 'Up to 5', args: [5], expected: ['1', '2', 'Fizz', '4', 'Buzz'] },
      { id: 't2', description: 'n = 0', args: [0], expected: [], isEdgeCase: true },
      { id: 't3', description: 'Includes 15', args: [15], expected: ['1', '2', 'Fizz', '4', 'Buzz', 'Fizz', '7', '8', 'Fizz', 'Buzz', '11', 'Fizz', '13', '14', 'FizzBuzz'] },
    ],
  },
  // 3. Functions & Modular Decomposition
  {
    id: 'gcd-euclid',
    topicId: 'programming-fundamentals',
    title: 'Greatest Common Divisor (Euclid)',
    difficulty: 'BEGINNER',
    prerequisites: [],
    learningObjective: 'Implement a pure mathematical helper function using Euclidean remainder reduction.',
    statement: 'Given two non-negative integers `a` and `b`, return their greatest common divisor.',
    inputContract: 'a: int, b: int',
    outputContract: 'int',
    constraints: ['0 <= a, b <= 10^9'],
    examples: [{ input: 'a = 48, b = 18', output: '6' }],
    edgeCases: ['One argument is 0', 'Both arguments are 0 -> 0', 'Coprime inputs -> 1'],
    progressiveHints: ['Repeatedly replace `(a, b)` with `(b, a % b)` until `b == 0`.'],
    functionName: 'gcd_euclid',
    starterCodePython: 'def gcd_euclid(a, b):\n    pass\n',
    referenceSolutionPython:
      'def gcd_euclid(a, b):\n    a = abs(a)\n    b = abs(b)\n    while b != 0:\n        a, b = b, a % b\n    return a\n',
    explanation: 'The Euclidean algorithm reduces the pair in O(log(min(a, b))) steps.',
    complexityDiscussion: { optimalTime: 'O(log(min(a, b)))', optimalSpace: 'O(1)', notes: 'Iterative loop uses constant stack.' },
    testCases: [
      { id: 't1', description: 'Standard pair', args: [48, 18], expected: 6 },
      { id: 't2', description: 'Zero input', args: [0, 17], expected: 17, isEdgeCase: true },
      { id: 't3', description: 'Coprime', args: [35, 64], expected: 1 },
    ],
  },
  // 4. Linked-List Prerequisites (Ordered Sequence Merge)
  {
    id: 'merge-sorted-lists',
    topicId: 'linked-lists',
    title: 'Merge Two Sorted Lists',
    difficulty: 'BEGINNER',
    prerequisites: ['two-pointers'],
    learningObjective: 'Master the two-cursor merge step used in linked-list merging and merge sort.',
    statement: 'Given two sorted integer lists `a` and `b`, return a single sorted list containing all elements.',
    inputContract: 'a: list[int], b: list[int]',
    outputContract: 'list[int]',
    constraints: ['0 <= len(a), len(b) <= 10^4'],
    examples: [{ input: 'a = [1, 3, 5], b = [2, 3, 6]', output: '[1, 2, 3, 3, 5, 6]' }],
    edgeCases: ['One list empty', 'Duplicate values across lists'],
    progressiveHints: ['Advance two indices `i` and `j`, appending the smaller element each step.'],
    functionName: 'merge_sorted',
    starterCodePython: 'def merge_sorted(a, b):\n    pass\n',
    referenceSolutionPython:
      'def merge_sorted(a, b):\n    out = []\n    i = 0\n    j = 0\n    while i < len(a) and j < len(b):\n        if a[i] <= b[j]:\n            out.append(a[i])\n            i += 1\n        else:\n            out.append(b[j])\n            j += 1\n    while i < len(a):\n        out.append(a[i])\n        i += 1\n    while j < len(b):\n        out.append(b[j])\n        j += 1\n    return out\n',
    explanation: 'Two-cursor linear merge preserves sorted order in O(n + m) time.',
    complexityDiscussion: { optimalTime: 'O(n + m)', optimalSpace: 'O(n + m)', notes: 'Each element is visited once.' },
    testCases: [
      { id: 't1', description: 'Interleaved lists', args: [[1, 3, 5], [2, 3, 6]], expected: [1, 2, 3, 3, 5, 6] },
      { id: 't2', description: 'One empty', args: [[], [4, 7]], expected: [4, 7], isEdgeCase: true },
      { id: 't3', description: 'Both empty', args: [[], []], expected: [], isEdgeCase: true },
    ],
  },
  // 5. Stacks & Queues
  {
    id: 'evaluate-rpn',
    topicId: 'stacks-queues',
    title: 'Evaluate Reverse Polish Notation',
    difficulty: 'INTERMEDIATE',
    prerequisites: ['arrays-strings'],
    learningObjective: 'Evaluate postfix expressions using an operand stack.',
    statement:
      'Given a list of tokens in Reverse Polish Notation supporting `+`, `-`, `*`, `/` (integer division truncating toward zero), return the evaluated integer.',
    inputContract: 'tokens: list[str]',
    outputContract: 'int',
    constraints: ['1 <= len(tokens) <= 10^4'],
    examples: [{ input: 'tokens = ["2", "1", "+", "3", "*"]', output: '9' }],
    edgeCases: ['Negative numbers', 'Division truncating toward zero (e.g. -3 / 2 -> -1)'],
    progressiveHints: ['Push integers onto a stack; pop `b` then `a` when encountering an operator.'],
    functionName: 'eval_rpn',
    starterCodePython: 'def eval_rpn(tokens):\n    pass\n',
    referenceSolutionPython:
      'def eval_rpn(tokens):\n    stack = []\n    for tok in tokens:\n        if tok in ("+", "-", "*", "/"):\n            b = stack.pop()\n            a = stack.pop()\n            if tok == "+":\n                stack.append(a + b)\n            elif tok == "-":\n                stack.append(a - b)\n            elif tok == "*":\n                stack.append(a * b)\n            else:\n                stack.append(int(a / b))\n        else:\n            stack.append(int(tok))\n    return stack[0]\n',
    explanation: 'Postfix evaluation needs no parentheses because operator order is explicit on the stack.',
    complexityDiscussion: { optimalTime: 'O(n)', optimalSpace: 'O(n)', notes: 'Single pass over tokens.' },
    testCases: [
      { id: 't1', description: '(2 + 1) * 3', args: [['2', '1', '+', '3', '*']], expected: 9 },
      { id: 't2', description: 'Truncating division', args: [['4', '-3', '/']], expected: -1, isEdgeCase: true },
      { id: 't3', description: 'Single literal', args: [['42']], expected: 42, isEdgeCase: true },
    ],
  },
  // 6. Trees & BSTs
  {
    id: 'level-order-traversal',
    topicId: 'trees-bsts',
    title: 'Binary Tree Level-Order Traversal',
    difficulty: 'INTERMEDIATE',
    prerequisites: ['stacks-queues'],
    learningObjective: 'Perform breadth-first traversal grouped by tree depth.',
    statement:
      'Given a binary tree represented as nested dicts `{"val": int, "left": node | None, "right": node | None}` (or `None` for empty), return a list of levels `list[list[int]]`.',
    inputContract: 'root: dict | None',
    outputContract: 'list[list[int]]',
    constraints: ['0 <= nodes <= 10^4'],
    examples: [{ input: 'root = {"val": 3, "left": {"val": 9, "left": None, "right": None}, "right": {"val": 20, "left": None, "right": None}}', output: '[[3], [9, 20]]' }],
    edgeCases: ['Empty tree None -> []', 'Skewed single-child tree'],
    progressiveHints: ['Use `collections.deque` and snapshot `len(q)` at the start of each level.'],
    functionName: 'level_order',
    starterCodePython: 'def level_order(root):\n    pass\n',
    referenceSolutionPython:
      'from collections import deque\ndef level_order(root):\n    if root is None:\n        return []\n    q = deque([root])\n    levels = []\n    while q:\n        level_size = len(q)\n        level = []\n        for _ in range(level_size):\n            node = q.popleft()\n            level.append(node["val"])\n            if node.get("left") is not None:\n                q.append(node["left"])\n            if node.get("right") is not None:\n                q.append(node["right"])\n        levels.append(level)\n    return levels\n',
    explanation: 'Snapshotting the queue length per iteration groups nodes by exact depth.',
    complexityDiscussion: { optimalTime: 'O(n)', optimalSpace: 'O(n)', notes: 'Queue holds at most one level.' },
    testCases: [
      {
        id: 't1',
        description: 'Two-level tree',
        args: [{ val: 3, left: { val: 9, left: null, right: null }, right: { val: 20, left: null, right: null } }],
        expected: [[3], [9, 20]],
      },
      { id: 't2', description: 'Empty tree', args: [null], expected: [], isEdgeCase: true },
    ],
  },
  // 7. Union-Find
  {
    id: 'redundant-connection',
    topicId: 'union-find',
    title: 'Find Redundant Cycle Edge',
    difficulty: 'ADVANCED',
    prerequisites: ['graphs'],
    learningObjective: 'Detect the first undirected edge that creates a cycle using Disjoint Set Union.',
    statement:
      'Given `edges` of 1-indexed nodes `1..n` forming a tree plus one extra edge, return the edge `[u, v]` that creates a cycle when processed in order.',
    inputContract: 'edges: list[list[int]]',
    outputContract: 'list[int]',
    constraints: ['3 <= len(edges) <= 10^4'],
    examples: [{ input: 'edges = [[1, 2], [1, 3], [2, 3]]', output: '[2, 3]' }],
    edgeCases: ['Minimum 3-node triangle', 'Cycle formed at the last edge'],
    progressiveHints: ['If `find(u) == find(v)` before unioning, `[u, v]` is the redundant edge.'],
    functionName: 'find_redundant_edge',
    starterCodePython: 'def find_redundant_edge(edges):\n    pass\n',
    referenceSolutionPython:
      'def find_redundant_edge(edges):\n    n = len(edges)\n    parent = list(range(n + 1))\n    def find(x):\n        while parent[x] != x:\n            parent[x] = parent[parent[x]]\n            x = parent[x]\n        return x\n    for u, v in edges:\n        ru = find(u)\n        rv = find(v)\n        if ru == rv:\n            return [u, v]\n        parent[ru] = rv\n    return []\n',
    explanation: 'Path-halving Union-Find checks cycle formation in near-O(1) amortized time per edge.',
    complexityDiscussion: { optimalTime: 'O(n * alpha(n))', optimalSpace: 'O(n)', notes: 'Inverse Ackermann amortized factor.' },
    testCases: [
      { id: 't1', description: 'Triangle', args: [[[1, 2], [1, 3], [2, 3]]], expected: [2, 3] },
      { id: 't2', description: '4-node cycle', args: [[[1, 2], [2, 3], [3, 4], [1, 4], [1, 5]]], expected: [1, 4] },
    ],
  },
  // 8. Bit Manipulation
  {
    id: 'power-of-two-bits',
    topicId: 'bit-manipulation',
    title: 'Power of Two Bit Check',
    difficulty: 'BEGINNER',
    prerequisites: ['programming-fundamentals'],
    learningObjective: 'Use `n & (n - 1)` bit-clearing to test powers of two in O(1) time.',
    statement: 'Given an integer `n`, return `True` if `n` is a power of two (`2^k` for `k >= 0`), else `False`.',
    inputContract: 'n: int',
    outputContract: 'bool',
    constraints: ['-2^31 <= n <= 2^31 - 1'],
    examples: [{ input: 'n = 16', output: 'True' }],
    edgeCases: ['n <= 0 must return False', 'n = 1 is 2^0 -> True'],
    progressiveHints: ['A positive power of two has exactly one set bit, so `n & (n - 1) == 0`.'],
    functionName: 'is_power_of_two',
    starterCodePython: 'def is_power_of_two(n):\n    pass\n',
    referenceSolutionPython:
      'def is_power_of_two(n):\n    return n > 0 and (n & (n - 1)) == 0\n',
    explanation: 'Subtracting 1 flips the lowest set bit and all trailing zeros; ANDing yields 0 iff only one bit was set.',
    complexityDiscussion: { optimalTime: 'O(1)', optimalSpace: 'O(1)', notes: 'Single bitwise operation.' },
    testCases: [
      { id: 't1', description: 'Power of two', args: [16], expected: true },
      { id: 't2', description: 'n = 1', args: [1], expected: true, isEdgeCase: true },
      { id: 't3', description: 'Zero and negative', args: [0], expected: false, isEdgeCase: true },
      { id: 't4', description: 'Non-power', args: [18], expected: false },
    ],
  },
  // 9. Dynamic Programming
  {
    id: 'house-robber',
    topicId: 'dynamic-programming',
    title: 'Maximum Non-Adjacent Sum',
    difficulty: 'INTERMEDIATE',
    prerequisites: ['recursion'],
    learningObjective: 'Compress 1D DP state transitions to O(1) auxiliary space.',
    statement: 'Given a list of non-negative integers `nums`, return the maximum sum of elements with no two adjacent indices.',
    inputContract: 'nums: list[int]',
    outputContract: 'int',
    constraints: ['0 <= len(nums) <= 10^4'],
    examples: [{ input: 'nums = [2, 7, 9, 3, 1]', output: '12', explanation: '2 + 9 + 1 = 12' }],
    edgeCases: ['Empty list -> 0', 'Single element -> nums[0]'],
    progressiveHints: ['At each index, choose `max(prev1, prev2 + x)`.'],
    functionName: 'max_non_adjacent_sum',
    starterCodePython: 'def max_non_adjacent_sum(nums):\n    pass\n',
    referenceSolutionPython:
      'def max_non_adjacent_sum(nums):\n    prev2 = 0\n    prev1 = 0\n    for x in nums:\n        cur = prev1 if prev1 > prev2 + x else prev2 + x\n        prev2 = prev1\n        prev1 = cur\n    return prev1\n',
    explanation: 'Rolling two-variable DP computes the optimum in O(n) time and O(1) space.',
    complexityDiscussion: { optimalTime: 'O(n)', optimalSpace: 'O(1)', notes: 'Only two prior states are needed.' },
    testCases: [
      { id: 't1', description: 'Standard array', args: [[2, 7, 9, 3, 1]], expected: 12 },
      { id: 't2', description: 'Empty list', args: [[]], expected: 0, isEdgeCase: true },
      { id: 't3', description: 'Single item', args: [[5]], expected: 5, isEdgeCase: true },
    ],
  },
  // 10. Dynamic Programming (Patience / Binary Search)
  {
    id: 'longest-increasing-subseq',
    topicId: 'dynamic-programming',
    title: 'Longest Strictly Increasing Subsequence Length',
    difficulty: 'INTERMEDIATE',
    prerequisites: ['searching-sorting'],
    learningObjective: 'Optimize LIS from O(n^2) DP to O(n log n) tail-array binary search.',
    statement: 'Given an integer list `nums`, return the length of the longest strictly increasing subsequence.',
    inputContract: 'nums: list[int]',
    outputContract: 'int',
    constraints: ['0 <= len(nums) <= 10^4'],
    examples: [{ input: 'nums = [10, 9, 2, 5, 3, 7, 101, 18]', output: '4' }],
    edgeCases: ['Empty list -> 0', 'Strictly decreasing -> 1', 'Duplicates require strictly <'],
    progressiveHints: ['Maintain `tails[k]` = smallest tail of any increasing subsequence of length `k + 1`, updating via `bisect_left`.'],
    functionName: 'length_of_lis',
    starterCodePython: 'def length_of_lis(nums):\n    pass\n',
    referenceSolutionPython:
      'from bisect import bisect_left\ndef length_of_lis(nums):\n    tails = []\n    for x in nums:\n        idx = bisect_left(tails, x)\n        if idx == len(tails):\n            tails.append(x)\n        else:\n            tails[idx] = x\n    return len(tails)\n',
    explanation: 'Patience-sorting tails array maintains invariant monotonicity in O(n log n) time.',
    complexityDiscussion: { optimalTime: 'O(n log n)', optimalSpace: 'O(n)', notes: 'Avoids nested O(n^2) DP scan.' },
    testCases: [
      { id: 't1', description: 'Mixed sequence', args: [[10, 9, 2, 5, 3, 7, 101, 18]], expected: 4 },
      { id: 't2', description: 'All equal', args: [[7, 7, 7, 7]], expected: 1, isEdgeCase: true },
      { id: 't3', description: 'Empty list', args: [[]], expected: 0, isEdgeCase: true },
    ],
  },
  // 11. Backtracking
  {
    id: 'generate-parentheses',
    topicId: 'backtracking',
    title: 'Generate Balanced Parentheses',
    difficulty: 'INTERMEDIATE',
    prerequisites: ['recursion'],
    learningObjective: 'Prune invalid recursion branches early using open/close counts.',
    statement: 'Given `n >= 0`, return all combinations of `n` pairs of balanced parentheses in lexicographical order.',
    inputContract: 'n: int',
    outputContract: 'list[str]',
    constraints: ['0 <= n <= 6'],
    examples: [{ input: 'n = 2', output: '["(())", "()()"]' }],
    edgeCases: ['n = 0 returns [""]', 'n = 1 returns ["()"]'],
    progressiveHints: ['Add `"("` if `open_count < n`, and `")"` if `close_count < open_count`.'],
    functionName: 'generate_parentheses',
    starterCodePython: 'def generate_parentheses(n):\n    pass\n',
    referenceSolutionPython:
      'def generate_parentheses(n):\n    res = []\n    buf = []\n    def backtrack(open_c, close_c):\n        if len(buf) == 2 * n:\n            res.append("".join(buf))\n            return\n        if open_c < n:\n            buf.append("(")\n            backtrack(open_c + 1, close_c)\n            buf.pop()\n        if close_c < open_c:\n            buf.append(")")\n            backtrack(open_c, close_c + 1)\n            buf.pop()\n    backtrack(0, 0)\n    return res\n',
    explanation: 'Pruning ensures only valid Catalan prefixes are explored.',
    complexityDiscussion: { optimalTime: 'O(4^n / sqrt(n))', optimalSpace: 'O(n)', notes: 'Catalan number of valid strings.' },
    testCases: [
      { id: 't1', description: 'n = 2', args: [2], expected: ['(())', '()()'] },
      { id: 't2', description: 'n = 3', args: [3], expected: ['((()))', '(()())', '(())()', '()(())', '()()()'] },
      { id: 't3', description: 'n = 0', args: [0], expected: [''], isEdgeCase: true },
    ],
  },
]
