/**
 * Shared 8-Stage Adaptive Assistance & Anti-Dependency Policy
 *
 * Pure domain logic with zero external dependencies.
 */

import type { AssistanceLevel } from './types.js'

export type AssistanceStage = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

export type AssistanceInteractionPreference =
  | 'GUIDED_SOCRATIC'
  | 'DIRECT_TEACHING'
  | 'MENTORING'
  | 'INDEPENDENT_PRACTICE'

export interface AssistanceStageSpec {
  readonly stage: AssistanceStage
  readonly name: string
  readonly description: string
  readonly recordedAssistanceLevel: AssistanceLevel
}

export const ASSISTANCE_LADDER: readonly AssistanceStageSpec[] = [
  {
    stage: 1,
    name: 'Prompt Attempt',
    description: 'Ask the student to make an initial attempt or state a hypothesis.',
    recordedAssistanceLevel: 0,
  },
  {
    stage: 2,
    name: 'Identify Reasoning',
    description: 'Surface the student’s current mental model and locate the exact gap.',
    recordedAssistanceLevel: 0,
  },
  {
    stage: 3,
    name: 'Micro-Nudge',
    description: 'Provide a minimal directional hint without revealing the solution.',
    recordedAssistanceLevel: 1,
  },
  {
    stage: 4,
    name: 'Explain Concept',
    description: 'Explain the relevant underlying principle grounded in course material.',
    recordedAssistanceLevel: 1,
  },
  {
    stage: 5,
    name: 'Suggest Strategy',
    description: 'Propose candidate approaches or data structures without writing the answer.',
    recordedAssistanceLevel: 2,
  },
  {
    stage: 6,
    name: 'Partial Scaffolding',
    description: 'Provide faded worked steps or Parsons blocks for the student to complete.',
    recordedAssistanceLevel: 2,
  },
  {
    stage: 7,
    name: 'Full Solution',
    description: 'Explain the complete solution clearly when explicitly requested.',
    recordedAssistanceLevel: 3,
  },
  {
    stage: 8,
    name: 'Independent Transfer',
    description: 'Offer a new, unfamiliar transfer problem to verify genuine understanding.',
    recordedAssistanceLevel: 0,
  },
]

export function getAssistanceStageSpec(stage: AssistanceStage): AssistanceStageSpec {
  const found = ASSISTANCE_LADDER[stage - 1]
  if (found) return found
  return {
    stage: 1,
    name: 'Prompt Attempt',
    description: 'Ask the student to make an initial attempt or state a hypothesis.',
    recordedAssistanceLevel: 0,
  }
}

export function selectNextAssistanceStage(params: {
  currentStage: AssistanceStage
  preference: AssistanceInteractionPreference
  requestedDirectSolution?: boolean
  attemptSubmitted?: boolean
  independentPracticeMode?: boolean
}): AssistanceStageSpec {
  if (params.independentPracticeMode) {
    return getAssistanceStageSpec(1)
  }
  if (params.requestedDirectSolution) {
    return getAssistanceStageSpec(7)
  }
  if (params.preference === 'DIRECT_TEACHING' && params.currentStage < 4) {
    return getAssistanceStageSpec(4)
  }
  if (params.preference === 'INDEPENDENT_PRACTICE') {
    return getAssistanceStageSpec(params.currentStage === 7 ? 8 : 1)
  }
  if (params.currentStage === 7) {
    return getAssistanceStageSpec(8)
  }
  const next = Math.min(7, params.currentStage + (params.attemptSubmitted ? 1 : 0)) as AssistanceStage
  return getAssistanceStageSpec(next)
}
