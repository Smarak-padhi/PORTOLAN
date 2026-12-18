import React, { useEffect, useMemo, useState } from 'react'

export type VisualizerKind =
  | 'array'
  | 'sorting'
  | 'binary-search'
  | 'stack-queue'
  | 'linked-list'
  | 'recursion'
  | 'tree'
  | 'graph'
  | 'dp'

export interface TraceStep {
  label: string
  values: Array<string | number>
  activeIndices: number[]
  secondaryIndices?: number[]
  pointers?: Record<number, string>
  variables?: Record<string, string | number>
  auxLabel?: string
  auxValues?: Array<string | number>
  explanation: string
}

export interface CuratedVisualization {
  kind: VisualizerKind
  title: string
  subtitle: string
  steps: TraceStep[]
}

export const CURATED_VISUALIZATIONS: Record<VisualizerKind, CuratedVisualization> = {
  array: {
    kind: 'array',
    title: 'Array Traversal & Two-Pass Prefix',
    subtitle: 'Curated reference trace (not student code execution)',
    steps: [
      {
        label: 'Init',
        values: [2, 4, 1, 7],
        activeIndices: [0],
        auxLabel: 'runningSum',
        auxValues: [2],
        explanation: 'Start at index 0 with runningSum = 2.',
      },
      {
        label: 'Step 1',
        values: [2, 4, 1, 7],
        activeIndices: [1],
        auxLabel: 'runningSum',
        auxValues: [2, 6],
        explanation: 'Add nums[1] = 4 -> prefix sum is 6.',
      },
      {
        label: 'Step 2',
        values: [2, 4, 1, 7],
        activeIndices: [2],
        auxLabel: 'runningSum',
        auxValues: [2, 6, 7],
        explanation: 'Add nums[2] = 1 -> prefix sum is 7.',
      },
      {
        label: 'Step 3',
        values: [2, 4, 1, 7],
        activeIndices: [3],
        auxLabel: 'runningSum',
        auxValues: [2, 6, 7, 14],
        explanation: 'Add nums[3] = 7 -> final prefix sum is 14 in O(n) time.',
      },
    ],
  },
  sorting: {
    kind: 'sorting',
    title: 'Insertion Sort Pass',
    subtitle: 'Curated reference trace (not student code execution)',
    steps: [
      {
        label: 'Start',
        values: [5, 2, 4, 1],
        activeIndices: [1],
        secondaryIndices: [0],
        explanation: 'Take key = 2 at index 1 and compare with sorted prefix [5].',
      },
      {
        label: 'Insert 2',
        values: [2, 5, 4, 1],
        activeIndices: [0],
        secondaryIndices: [1],
        explanation: 'Shift 5 right and place 2 at index 0.',
      },
      {
        label: 'Insert 4',
        values: [2, 4, 5, 1],
        activeIndices: [1],
        secondaryIndices: [2],
        explanation: 'Take key = 4, shift 5 right, insert 4 at index 1.',
      },
      {
        label: 'Insert 1',
        values: [1, 2, 4, 5],
        activeIndices: [0],
        secondaryIndices: [1, 2, 3],
        explanation: 'Take key = 1, shift [2, 4, 5] right, insert 1 at index 0. Sorted!',
      },
    ],
  },
  'binary-search': {
    kind: 'binary-search',
    title: 'Binary Search (target = 13)',
    subtitle: 'Curated reference trace (not student code execution)',
    steps: [
      {
        label: 'lo=0, hi=6',
        values: [1, 4, 7, 10, 13, 18, 21],
        activeIndices: [3],
        secondaryIndices: [0, 6],
        explanation: 'mid = 3 (value 10 < 13). Discard left half; set lo = 4.',
      },
      {
        label: 'lo=4, hi=6',
        values: [1, 4, 7, 10, 13, 18, 21],
        activeIndices: [5],
        secondaryIndices: [4, 6],
        explanation: 'mid = 5 (value 18 > 13). Discard right half; set hi = 4.',
      },
      {
        label: 'lo=4, hi=4',
        values: [1, 4, 7, 10, 13, 18, 21],
        activeIndices: [4],
        explanation: 'mid = 4 (value 13 == 13). Found target at index 4 in 3 probes.',
      },
    ],
  },
  'stack-queue': {
    kind: 'stack-queue',
    title: 'Monotonic Stack / Bracket Matcher',
    subtitle: 'Curated reference trace (not student code execution)',
    steps: [
      {
        label: 'Read "("',
        values: ['(', '[', ']', ')'],
        activeIndices: [0],
        auxLabel: 'stack',
        auxValues: ['('],
        explanation: 'Push opening "(" onto stack.',
      },
      {
        label: 'Read "["',
        values: ['(', '[', ']', ')'],
        activeIndices: [1],
        auxLabel: 'stack',
        auxValues: ['(', '['],
        explanation: 'Push opening "[" onto stack.',
      },
      {
        label: 'Read "]"',
        values: ['(', '[', ']', ')'],
        activeIndices: [2],
        auxLabel: 'stack',
        auxValues: ['('],
        explanation: 'Matches top "[" -> pop "[".',
      },
      {
        label: 'Read ")"',
        values: ['(', '[', ']', ')'],
        activeIndices: [3],
        auxLabel: 'stack',
        auxValues: [],
        explanation: 'Matches top "(" -> pop "(". Stack empty -> valid.',
      },
    ],
  },
  'linked-list': {
    kind: 'linked-list',
    title: 'In-Place Linked List Reversal',
    subtitle: 'Curated reference trace (not student code execution)',
    steps: [
      {
        label: 'prev=null, curr=1',
        values: ['1 → 2 → 3 → null'],
        activeIndices: [0],
        explanation: 'Save nxt = 2, point 1.next = null, advance prev=1, curr=2.',
      },
      {
        label: 'prev=1, curr=2',
        values: ['null ← 1', '2 → 3 → null'],
        activeIndices: [1],
        explanation: 'Save nxt = 3, point 2.next = 1, advance prev=2, curr=3.',
      },
      {
        label: 'prev=3, curr=null',
        values: ['null ← 1 ← 2 ← 3'],
        activeIndices: [0],
        explanation: 'Point 3.next = 2. curr is null -> return prev (node 3).',
      },
    ],
  },
  recursion: {
    kind: 'recursion',
    title: 'Recursion Call Stack (factorial(3))',
    subtitle: 'Curated reference trace (not student code execution)',
    steps: [
      {
        label: 'Push f(3)',
        values: ['f(3) waits for 3 * f(2)'],
        activeIndices: [0],
        explanation: 'f(3) calls f(2) before it can multiply.',
      },
      {
        label: 'Push f(2) -> f(1)',
        values: ['f(3)', 'f(2)', 'f(1) base=1'],
        activeIndices: [2],
        explanation: 'f(1) hits base case and returns 1.',
      },
      {
        label: 'Unwind f(2)',
        values: ['f(3)', 'f(2) = 2*1 = 2'],
        activeIndices: [1],
        explanation: 'f(2) receives 1 and returns 2 to f(3).',
      },
      {
        label: 'Unwind f(3)',
        values: ['f(3) = 3*2 = 6'],
        activeIndices: [0],
        explanation: 'f(3) receives 2 and returns 6.',
      },
    ],
  },
  tree: {
    kind: 'tree',
    title: 'Binary Tree Level-Order BFS',
    subtitle: 'Curated reference trace (not student code execution)',
    steps: [
      {
        label: 'Level 0',
        values: ['[10]'],
        activeIndices: [0],
        auxLabel: 'queue',
        auxValues: [5, 15],
        explanation: 'Pop 10, record level [10], enqueue children 5 and 15.',
      },
      {
        label: 'Level 1',
        values: ['[10]', '[5, 15]'],
        activeIndices: [1],
        auxLabel: 'queue',
        auxValues: [2, 7, 20],
        explanation: 'Process level size 2: pop 5 and 15, enqueue [2, 7, 20].',
      },
      {
        label: 'Level 2',
        values: ['[10]', '[5, 15]', '[2, 7, 20]'],
        activeIndices: [2],
        auxLabel: 'queue',
        auxValues: [],
        explanation: 'Process remaining 3 leaves. Queue empty -> BFS complete.',
      },
    ],
  },
  graph: {
    kind: 'graph',
    title: 'Graph BFS Shortest Path (from A)',
    subtitle: 'Curated reference trace (not student code execution)',
    steps: [
      {
        label: 'Visit A (d=0)',
        values: ['A:0', 'B:?', 'C:?', 'D:?'],
        activeIndices: [0],
        auxLabel: 'queue',
        auxValues: ['B', 'C'],
        explanation: 'Mark A visited at distance 0; enqueue neighbors B and C.',
      },
      {
        label: 'Visit B, C (d=1)',
        values: ['A:0', 'B:1', 'C:1', 'D:?'],
        activeIndices: [1, 2],
        auxLabel: 'queue',
        auxValues: ['D'],
        explanation: 'Pop B and C (distance 1); discover D from B.',
      },
      {
        label: 'Visit D (d=2)',
        values: ['A:0', 'B:1', 'C:1', 'D:2'],
        activeIndices: [3],
        auxLabel: 'queue',
        auxValues: [],
        explanation: 'Pop D at distance 2. All reachable nodes visited.',
      },
    ],
  },
  dp: {
    kind: 'dp',
    title: '1D Dynamic Programming (Climbing Stairs n=4)',
    subtitle: 'Curated reference trace (not student code execution)',
    steps: [
      {
        label: 'Base cases',
        values: [1, 1, '?', '?', '?'],
        activeIndices: [0, 1],
        explanation: 'dp[0] = 1, dp[1] = 1 (one way to stand at step 0 or 1).',
      },
      {
        label: 'dp[2]',
        values: [1, 1, 2, '?', '?'],
        activeIndices: [2],
        secondaryIndices: [0, 1],
        explanation: 'dp[2] = dp[1] + dp[0] = 1 + 1 = 2.',
      },
      {
        label: 'dp[3]',
        values: [1, 1, 2, 3, '?'],
        activeIndices: [3],
        secondaryIndices: [1, 2],
        explanation: 'dp[3] = dp[2] + dp[1] = 2 + 1 = 3.',
      },
      {
        label: 'dp[4]',
        values: [1, 1, 2, 3, 5],
        activeIndices: [4],
        secondaryIndices: [2, 3],
        explanation: 'dp[4] = dp[3] + dp[2] = 3 + 2 = 5 distinct ways.',
      },
    ],
  },
}

export function pickVisualizerForTopic(topicId: string): VisualizerKind {
  if (topicId.includes('sort') || topicId === 'searching-sorting') return 'sorting'
  if (topicId === 'two-pointers' || topicId === 'sliding-window') return 'binary-search'
  if (topicId === 'stacks-queues') return 'stack-queue'
  if (topicId === 'linked-lists') return 'linked-list'
  if (topicId === 'recursion' || topicId === 'backtracking') return 'recursion'
  if (topicId === 'trees-bst' || topicId === 'heaps') return 'tree'
  if (topicId === 'graphs' || topicId === 'union-find') return 'graph'
  if (topicId === 'dynamic-programming' || topicId === 'greedy') return 'dp'
  return 'array'
}

interface AlgorithmVisualizerProps {
  initialKind?: VisualizerKind
  traceSource?: 'reference' | 'student'
  customSteps?: TraceStep[]
  customTitle?: string
}

const btnStyle: React.CSSProperties = {
  padding: '5px 10px',
  borderRadius: '6px',
  border: '1px solid var(--portolan-border-muted)',
  backgroundColor: 'var(--portolan-bg-elevated)',
  color: 'var(--portolan-text-primary)',
  cursor: 'pointer',
  fontSize: '12px',
}

export const AlgorithmVisualizer: React.FC<AlgorithmVisualizerProps> = ({
  initialKind = 'array',
  traceSource = 'reference',
  customSteps,
  customTitle,
}) => {
  const [kind, setKind] = useState<VisualizerKind>(initialKind)
  const [stepIdx, setStepIdx] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speedMs, setSpeedMs] = useState(1100)

  useEffect(() => {
    setKind(initialKind)
    setStepIdx(0)
    setPlaying(false)
  }, [initialKind])

  const viz = useMemo(() => {
    const base = CURATED_VISUALIZATIONS[kind]
    if (customSteps && customSteps.length > 0) {
      return {
        ...base,
        title: customTitle ?? base.title,
        subtitle:
          traceSource === 'student'
            ? 'Student-submitted execution trace'
            : 'Curated reference demonstration (not student code execution)',
        steps: customSteps,
      }
    }
    return base
  }, [kind, customSteps, customTitle, traceSource])
  const current = viz.steps[Math.min(stepIdx, viz.steps.length - 1)]

  const derivedVariables = useMemo(() => {
    const vars: Record<string, string | number> = {
      step: `${stepIdx + 1}/${viz.steps.length}`,
      ...(current.variables ?? {}),
    }
    if (current.activeIndices.length > 0 && vars.active === undefined) {
      vars.activeIdx = current.activeIndices.join(', ')
    }
    if (current.auxLabel && current.auxValues && vars[current.auxLabel] === undefined) {
      vars[current.auxLabel] = `[${current.auxValues.map(String).join(', ')}]`
    }
    return vars
  }, [current, stepIdx, viz.steps.length])

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      setStepIdx((prev) => {
        if (prev + 1 >= viz.steps.length) {
          setPlaying(false)
          return prev
        }
        return prev + 1
      })
    }, speedMs)
    return () => window.clearInterval(timer)
  }, [playing, speedMs, viz.steps.length])

  return (
    <div
      data-testid="dsa-algorithm-visualizer"
      style={{
        borderRadius: '8px',
        border: '1px solid var(--portolan-border-muted)',
        backgroundColor: 'var(--portolan-bg-surface)',
        padding: '14px',
        fontSize: '12px',
        color: 'var(--portolan-text-primary)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 600, fontSize: '14px', color: 'var(--portolan-text-primary)' }}>{viz.title}</span>
            <span
              data-testid="visualizer-trace-source-badge"
              style={{
                fontSize: '10.5px',
                fontFamily: 'var(--portolan-font-mono)',
                padding: '2px 7px',
                borderRadius: '999px',
                border: `1px solid ${traceSource === 'student' ? 'var(--portolan-accent-success)' : 'var(--portolan-accent-brass)'}`,
                color: traceSource === 'student' ? 'var(--portolan-accent-success)' : 'var(--portolan-accent-brass)',
                backgroundColor: traceSource === 'student' ? 'var(--portolan-accent-telemetry-bg)' : 'var(--portolan-accent-brass-light)',
              }}
            >
              {traceSource === 'student' ? 'Student Execution Trace' : 'Curated Reference Demo'}
            </span>
          </div>
          <div style={{ fontSize: '11px', color: 'var(--portolan-text-muted)', marginTop: '2px' }}>{viz.subtitle}</div>
        </div>
        <select
          aria-label="Select algorithm visualization"
          value={kind}
          onChange={(e) => {
            setKind(e.target.value as VisualizerKind)
            setStepIdx(0)
            setPlaying(false)
          }}
          style={{
            borderRadius: '6px',
            border: '1px solid var(--portolan-border-muted)',
            padding: '4px 8px',
            fontSize: '12px',
            backgroundColor: 'var(--portolan-bg-main)',
            color: 'var(--portolan-text-primary)',
          }}
        >
          <option value="array">Array & Prefix</option>
          <option value="sorting">Sorting</option>
          <option value="binary-search">Binary Search</option>
          <option value="stack-queue">Stack & Queue</option>
          <option value="linked-list">Linked List</option>
          <option value="recursion">Recursion Stack</option>
          <option value="tree">Tree BFS</option>
          <option value="graph">Graph BFS</option>
          <option value="dp">Dynamic Programming</option>
        </select>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', margin: '12px 0 8px' }} role="list" aria-label="Algorithm state cells">
        {current.values.map((val, idx) => {
          const isActive = current.activeIndices.includes(idx)
          const isSecondary = current.secondaryIndices?.includes(idx) ?? false
          const pointerLabel =
            current.pointers?.[idx] ??
            (isActive ? 'ptr' : isSecondary ? 'cmp' : null)
          return (
            <div
              key={`${idx}-${String(val)}`}
              role="listitem"
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '4px',
                minWidth: '42px',
              }}
            >
              <span
                style={{
                  minHeight: '15px',
                  fontSize: '10px',
                  fontFamily: 'var(--portolan-font-mono)',
                  fontWeight: 600,
                  color: isActive ? 'var(--portolan-accent-telemetry)' : 'var(--portolan-accent-warning)',
                  opacity: pointerLabel ? 1 : 0,
                  transform: pointerLabel ? 'translateY(0px)' : 'translateY(-3px)',
                  transition: 'opacity 180ms ease, transform 180ms ease',
                }}
              >
                {pointerLabel ?? '·'}
              </span>
              <div
                style={{
                  width: '100%',
                  textAlign: 'center',
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: `1.5px solid ${isActive ? 'var(--portolan-accent-telemetry)' : isSecondary ? 'var(--portolan-accent-warning)' : 'var(--portolan-border-muted)'}`,
                  backgroundColor: isActive
                    ? 'var(--portolan-accent-telemetry-bg)'
                    : isSecondary
                    ? 'var(--portolan-accent-brass-light)'
                    : 'var(--portolan-bg-elevated)',
                  fontFamily: 'var(--portolan-font-mono)',
                  fontWeight: isActive ? 700 : 500,
                  color: 'var(--portolan-text-primary)',
                  transition: 'background-color 180ms ease, border-color 180ms ease, transform 180ms ease',
                  transform: isActive ? 'translateY(-2px)' : 'translateY(0px)',
                }}
              >
                {String(val)}
              </div>
              <span
                style={{
                  fontSize: '10px',
                  fontFamily: 'var(--portolan-font-mono)',
                  color: 'var(--portolan-text-muted)',
                }}
              >
                [{idx}]
              </span>
            </div>
          )
        })}
      </div>

      <div
        data-testid="visualizer-variable-inspector"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '8px',
          marginBottom: '8px',
          padding: '6px 8px',
          borderRadius: '6px',
          backgroundColor: 'var(--portolan-bg-main)',
          border: '1px solid var(--portolan-border-hairline)',
          fontFamily: 'var(--portolan-font-mono)',
          fontSize: '11px',
          color: 'var(--portolan-text-secondary)',
        }}
      >
        <strong style={{ color: 'var(--portolan-text-primary)' }}>Variables:</strong>
        {Object.entries(derivedVariables).map(([k, v]) => (
          <span key={k}>
            {k}=<span style={{ color: 'var(--portolan-accent-telemetry)' }}>{String(v)}</span>
          </span>
        ))}
      </div>

      <p
        aria-live="polite"
        style={{
          margin: '0 0 10px 0',
          padding: '8px 10px',
          borderRadius: '6px',
          backgroundColor: 'var(--portolan-bg-elevated)',
          color: 'var(--portolan-text-primary)',
        }}
      >
        <strong>
          Step {stepIdx + 1}/{viz.steps.length} ({current.label}):
        </strong>{' '}
        {current.explanation}
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
        <button
          type="button"
          onClick={() => {
            setPlaying(false)
            setStepIdx((s) => Math.max(0, s - 1))
          }}
          disabled={stepIdx === 0}
          style={{ ...btnStyle, opacity: stepIdx === 0 ? 0.45 : 1 }}
        >
          Prev
        </button>
        <button
          type="button"
          onClick={() => {
            if (stepIdx + 1 >= viz.steps.length) setStepIdx(0)
            setPlaying((p) => !p)
          }}
          style={{ ...btnStyle, borderColor: 'var(--portolan-accent-telemetry)', color: 'var(--portolan-accent-telemetry)', fontWeight: 600 }}
        >
          {playing ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          onClick={() => {
            setPlaying(false)
            setStepIdx((s) => Math.min(viz.steps.length - 1, s + 1))
          }}
          disabled={stepIdx >= viz.steps.length - 1}
          style={{ ...btnStyle, opacity: stepIdx >= viz.steps.length - 1 ? 0.45 : 1 }}
        >
          Next
        </button>
        <button
          type="button"
          onClick={() => {
            setStepIdx(0)
            setPlaying(true)
          }}
          style={btnStyle}
        >
          Replay
        </button>
        <button
          type="button"
          onClick={() => {
            setPlaying(false)
            setStepIdx(0)
          }}
          style={btnStyle}
        >
          Reset
        </button>
        <label style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px' }}>
          Speed
          <select
            aria-label="Visualization speed"
            value={speedMs}
            onChange={(e) => setSpeedMs(Number(e.target.value))}
            style={{
              borderRadius: '6px',
              border: '1px solid var(--portolan-border-muted)',
              padding: '3px 6px',
              backgroundColor: 'var(--portolan-bg-main)',
              color: 'var(--portolan-text-primary)',
            }}
          >
            <option value={1600}>0.7x</option>
            <option value={1100}>1.0x</option>
            <option value={600}>1.8x</option>
          </select>
        </label>
      </div>
    </div>
  )
}
