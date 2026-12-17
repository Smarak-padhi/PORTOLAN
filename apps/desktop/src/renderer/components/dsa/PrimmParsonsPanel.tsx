import React, { useEffect, useState } from 'react'
import type { DsaProblem } from '@portolan/domain'

interface PrimmParsonsPanelProps {
  problem: DsaProblem
  onActivityComplete?: (kind: 'primm' | 'parsons', passed: boolean) => void
}

const cardStyle: React.CSSProperties = {
  borderRadius: '8px',
  border: '1px solid #334155',
  backgroundColor: 'rgba(15, 23, 42, 0.75)',
  padding: '14px',
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  color: '#e2e8f0',
  fontSize: '12px',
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
      <div style={cardStyle}>
        No PRIMM prediction or Parsons block puzzle attached to this problem. Use the code editor and tests directly.
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }} data-testid="dsa-primm-parsons">
      {problem.primmPredict && (
        <div style={cardStyle}>
          <div style={{ fontWeight: 600 }}>PRIMM — {problem.primmPredict.question}</div>
          <pre
            style={{
              margin: 0,
              padding: '8px',
              borderRadius: '6px',
              fontFamily: 'monospace',
              fontSize: '11px',
              overflowX: 'auto',
              backgroundColor: 'rgba(2, 6, 23, 0.8)',
            }}
          >
            {problem.primmPredict.codeSnippet}
          </pre>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              type="text"
              aria-label="Predicted output"
              value={prediction}
              onChange={(e) => {
                setPrediction(e.target.value)
                setPrimmChecked(null)
              }}
              placeholder="Type exact predicted output..."
              style={{
                flex: 1,
                borderRadius: '6px',
                border: '1px solid #334155',
                padding: '6px 8px',
                backgroundColor: '#0f172a',
                color: '#f8fafc',
              }}
            />
            <button
              type="button"
              onClick={checkPrimm}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                border: '1px solid #38bdf8',
                backgroundColor: 'rgba(56, 189, 248, 0.12)',
                color: '#38bdf8',
                cursor: 'pointer',
                fontWeight: 600,
              }}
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
        <div style={cardStyle}>
          <div style={{ fontWeight: 600 }}>Parsons Problem — {problem.parsons.prompt}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {blocks.map((block, idx) => (
              <div
                key={`${idx}-${block}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  borderRadius: '6px',
                  border: '1px solid #334155',
                  padding: '6px 8px',
                  fontFamily: 'monospace',
                  fontSize: '11px',
                  backgroundColor: 'rgba(30, 41, 59, 0.5)',
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{block}</span>
                <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                  <button
                    type="button"
                    aria-label={`Move block ${idx + 1} up`}
                    disabled={idx === 0}
                    onClick={() => moveBlock(idx, -1)}
                    style={{ padding: '2px 6px', borderRadius: '4px', border: '1px solid #334155', backgroundColor: '#0f172a', color: '#e2e8f0', cursor: 'pointer', opacity: idx === 0 ? 0.4 : 1 }}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`Move block ${idx + 1} down`}
                    disabled={idx === blocks.length - 1}
                    onClick={() => moveBlock(idx, 1)}
                    style={{ padding: '2px 6px', borderRadius: '4px', border: '1px solid #334155', backgroundColor: '#0f172a', color: '#e2e8f0', cursor: 'pointer', opacity: idx === blocks.length - 1 ? 0.4 : 1 }}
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
            style={{
              alignSelf: 'flex-start',
              padding: '6px 12px',
              borderRadius: '6px',
              border: '1px solid #38bdf8',
              backgroundColor: 'rgba(56, 189, 248, 0.12)',
              color: '#38bdf8',
              cursor: 'pointer',
              fontWeight: 600,
            }}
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
