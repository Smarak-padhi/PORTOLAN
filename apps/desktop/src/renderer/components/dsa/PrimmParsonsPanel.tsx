import React, { useEffect, useState } from 'react'
import type { DsaProblem } from '@portolan/domain'

interface PrimmParsonsPanelProps {
  problem: DsaProblem
  onActivityComplete?: (kind: 'primm' | 'parsons', passed: boolean) => void
}

export const PrimmParsonsPanel: React.FC<PrimmParsonsPanelProps> = ({
  problem,
  onActivityComplete,
}) => {
  const [prediction, setPrediction] = useState('')
  const [primmChecked, setPrimmChecked] = useState<boolean | null>(null)
  const [blocks, setBlocks] = useState<string[]>([])
  const [parsonsChecked, setParsonsChecked] = useState<boolean | null>(null)

  useEffect(() => {
    setPrediction('')
    setPrimmChecked(null)
    setParsonsChecked(null)
    if (problem.parsons) {
      const copy = [...problem.parsons.orderedLines, ...problem.parsons.distractorLines]
      if (copy.length > 1) {
        const first = copy.shift()!
        copy.push(first)
      }
      setBlocks(copy)
    } else {
      setBlocks([])
    }
  }, [problem])

  const moveBlock = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= blocks.length) return
    const next = [...blocks]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    setBlocks(next)
    setParsonsChecked(null)
  }

  const checkPrimm = () => {
    if (!problem.primmPredict) return
    const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase()
    const ok = norm(prediction) === norm(problem.primmPredict.expectedOutput)
    setPrimmChecked(ok)
    onActivityComplete?.('primm', ok)
  }

  const checkParsons = () => {
    if (!problem.parsons) return
    const expected = problem.parsons.orderedLines
    const ok =
      blocks.length >= expected.length &&
      expected.every((line, idx) => blocks[idx] === line)
    setParsonsChecked(ok)
    onActivityComplete?.('parsons', ok)
  }

  if (!problem.primmPredict && !problem.parsons) {
    return (
      <div className="text-xs p-3 rounded border" style={{ borderColor: 'var(--border-subtle, #334155)' }}>
        No PRIMM prediction or Parsons block puzzle attached to this problem. Use the code editor and tests directly.
      </div>
    )
  }

  return (
    <div className="space-y-3 text-xs" data-testid="dsa-primm-parsons">
      {problem.primmPredict && (
        <div className="rounded border p-3 space-y-2" style={{ borderColor: 'var(--border-subtle, #334155)' }}>
          <div className="font-semibold">PRIMM — {problem.primmPredict.question}</div>
          <pre
            className="p-2 rounded font-mono text-[11px] overflow-x-auto"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.7)' }}
          >
            {problem.primmPredict.codeSnippet}
          </pre>
          <div className="flex gap-2">
            <input
              type="text"
              aria-label="Predicted output"
              value={prediction}
              onChange={(e) => {
                setPrediction(e.target.value)
                setPrimmChecked(null)
              }}
              placeholder="Type exact predicted output..."
              className="flex-1 rounded border px-2 py-1 bg-transparent"
              style={{ borderColor: 'var(--border-subtle, #334155)' }}
            />
            <button
              type="button"
              onClick={checkPrimm}
              className="px-2.5 py-1 rounded border font-medium"
              style={{ borderColor: '#38bdf8', color: '#38bdf8' }}
            >
              Check Prediction
            </button>
          </div>
          {primmChecked !== null && (
            <div style={{ color: primmChecked ? '#4ade80' : '#f87171' }}>
              {primmChecked
                ? `Correct! ${problem.primmPredict.explanation}`
                : `Expected "${problem.primmPredict.expectedOutput}". ${problem.primmPredict.explanation}`}
            </div>
          )}
        </div>
      )}

      {problem.parsons && (
        <div className="rounded border p-3 space-y-2" style={{ borderColor: 'var(--border-subtle, #334155)' }}>
          <div className="font-semibold">Parsons Problem — {problem.parsons.prompt}</div>
          <div className="space-y-1">
            {blocks.map((block, idx) => (
              <div
                key={`${idx}-${block}`}
                className="flex items-center justify-between gap-2 rounded border px-2 py-1 font-mono text-[11px]"
                style={{ borderColor: 'var(--border-subtle, #334155)' }}
              >
                <span className="truncate">{block}</span>
                <div className="flex gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={`Move block ${idx + 1} up`}
                    disabled={idx === 0}
                    onClick={() => moveBlock(idx, -1)}
                    className="px-1.5 py-0.5 rounded border disabled:opacity-40"
                    style={{ borderColor: 'var(--border-subtle, #334155)' }}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`Move block ${idx + 1} down`}
                    disabled={idx === blocks.length - 1}
                    onClick={() => moveBlock(idx, 1)}
                    className="px-1.5 py-0.5 rounded border disabled:opacity-40"
                    style={{ borderColor: 'var(--border-subtle, #334155)' }}
                  >
                    ↓
                  </button>
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={checkParsons}
            className="px-2.5 py-1 rounded border font-medium"
            style={{ borderColor: '#38bdf8', color: '#38bdf8' }}
          >
            Verify Block Order
          </button>
          {parsonsChecked !== null && (
            <div style={{ color: parsonsChecked ? '#4ade80' : '#f87171' }}>
              {parsonsChecked
                ? 'Block order matches the reference algorithm!'
                : 'Not quite in execution order yet — trace loop/base-case ordering and try again.'}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
