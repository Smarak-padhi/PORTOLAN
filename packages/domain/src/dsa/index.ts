export * from './types.js'
export * from './curriculum.js'
export * from './mistakeIntelligence.js'
export {
  DSA_PROBLEMS_EXPANSION,
  validateDsaCurriculumPack,
  type DsaCurriculumPack,
  type DsaCurriculumPackValidationResult,
} from './problemsExpansion.js'

import { DSA_PROBLEMS_FOUNDATIONS } from './problemsFoundations.js'
import { DSA_PROBLEMS_PATTERNS } from './problemsPatterns.js'
import { DSA_PROBLEMS_EXPANSION } from './problemsExpansion.js'
import type { DsaProblem } from './types.js'

export const DSA_PROBLEMS: readonly DsaProblem[] = [
  ...DSA_PROBLEMS_FOUNDATIONS,
  ...DSA_PROBLEMS_PATTERNS,
  ...DSA_PROBLEMS_EXPANSION,
]

export function getDsaProblemById(id: string): DsaProblem | undefined {
  return DSA_PROBLEMS.find((p) => p.id === id)
}

export function getDsaProblemsByTopic(topicId: string): readonly DsaProblem[] {
  return DSA_PROBLEMS.filter((p) => p.topicId === topicId)
}
