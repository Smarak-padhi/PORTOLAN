import React, { useEffect, useState } from 'react'
import type { DsaProblem } from '@portolan/domain'

interface PrimmParsonsPanelProps {
  problem: DsaProblem
  onActivityComplete?: (kind: 'primm' | 'parsons', passed: boolean) => void
}

const cardStyle: React.CSSProperties = {
  borderRadius: '8px',
  border: '1px solid var(--portolan-border-muted)',
  backgroundColor: 'var(--portolan-bg-surface)',
  padding: '14px',
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  color: 'var(--portolan-text-primary)',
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
              fontFamily: 'var(--portolan-font-mono)',
              fontSize: '11px',
              overflowX: 'auto',
              backgroundColor: 'var(--portolan-bg-code)',
              border: '1px solid var(--portolan-border-code)',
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
                border: '1px solid var(--portolan-border-muted)',
                padding: '6px 8px',
                backgroundColor: 'var(--portolan-bg-main)',
                color: 'var(--portolan-text-primary)',
              }}
            />
            <button
              type="button"
              onClick={checkPrimm}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                border: '1px solid var(--portolan-accent-telemetry)',
                backgroundColor: 'var(--portolan-accent-telemetry-bg)',
                color: 'var(--portolan-accent-telemetry)',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              Check Prediction
            </button>
          </div>
          {primmChecked !== null && (
            <div style={{ color: primmChecked ? 'var(--portolan-accent-success)' : 'var(--portolan-accent-danger)' }}>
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
                  border: '1px solid var(--portolan-border-muted)',
                  padding: '6px 8px',
                  fontFamily: 'var(--portolan-font-mono)',
                  fontSize: '11px',
                  backgroundColor: 'var(--portolan-bg-elevated)',
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{block}</span>
                <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                  <button
                    type="button"
                    aria-label={`Move block ${idx + 1} up`}
                    disabled={idx === 0}
                    onClick={() => moveBlock(idx, -1)}
                    style={{ padding: '2px 6px', borderRadius: '4px', border: '1px solid var(--portolan-border-muted)', backgroundColor: 'var(--portolan-bg-main)', color: 'var(--portolan-text-primary)', cursor: 'pointer', opacity: idx === 0 ? 0.4 : 1 }}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`Move block ${idx + 1} down`}
                    disabled={idx === blocks.length - 1}
                    onClick={() => moveBlock(idx, 1)}
                    style={{ padding: '2px 6px', borderRadius: '4px', border: '1px solid var(--portolan-border-muted)', backgroundColor: 'var(--portolan-bg-main)', color: 'var(--portolan-text-primary)', cursor: 'pointer', opacity: idx === blocks.length - 1 ? 0.4 : 1 }}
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
              border: '1px solid var(--portolan-accent-telemetry)',
              backgroundColor: 'var(--portolan-accent-telemetry-bg)',
              color: 'var(--portolan-accent-telemetry)',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            Verify Block Order
          </button>
          {parsonsChecked !== null && (
            <div style={{ color: parsonsChecked ? 'var(--portolan-accent-success)' : 'var(--portolan-accent-danger)' }}>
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
