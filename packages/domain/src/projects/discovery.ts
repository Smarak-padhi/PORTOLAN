/**
 * Portolan Project Studio — Deterministic Personalized Discovery & Calibration
 *
 * Personalizes project recommendations using Engineering Passport,
 * demonstrated skills, solved DSA problems, time/budget constraints, and existing projects.
 */

import { STARTER_PROJECT_CATALOGUE } from './catalogue.js'
import type {
  DiscoveryContext,
  PersonalizedProjectRecommendation,
  ProjectDifficulty,
  ProjectDossier,
  ProjectVariationKind,
} from './types.js'

const DIFFICULTY_RANK: Record<ProjectDifficulty, number> = {
  BEGINNER: 0,
  INTERMEDIATE: 1,
  ADVANCED: 2,
  RESEARCH: 3,
}

const STRONG_LEVELS = new Set(['INDEPENDENTLY_DEMONSTRATED', 'EXPLAINED', 'RETAINED', 'APPLIED_UNFAMILIAR'])

function estimateLearnerReadiness(context: DiscoveryContext): ProjectDifficulty {
  const strongSkills = context.demonstratedSkills.filter((s) => STRONG_LEVELS.has(s.effectiveLevel)).length
  const dsaCount = context.solvedDsaProblemIds.length
  const combined = strongSkills + Math.floor(dsaCount / 2)

  if (combined >= 8) return 'RESEARCH'
  if (combined >= 5) return 'ADVANCED'
  if (combined >= 2) return 'INTERMEDIATE'
  return 'BEGINNER'
}

export function calibrateProjectDifficulty(
  dossier: ProjectDossier,
  context: DiscoveryContext
): { calibratedDifficulty: ProjectDifficulty; recommendedVariation: ProjectVariationKind; note: string } {
  const readiness = estimateLearnerReadiness(context)
  const readinessRank = DIFFICULTY_RANK[readiness]
  const dossierRank = DIFFICULTY_RANK[dossier.difficulty]
  const hours = Math.max(1, context.weeklyAvailableHours || 5)

  if (dossierRank > readinessRank + 1) {
    return {
      calibratedDifficulty: dossier.difficulty,
      recommendedVariation: 'LEARNING',
      note: 'Stretch project — start with the LEARNING variation to build prerequisites safely.',
    }
  }

  if (hours < 5 || dossierRank > readinessRank) {
    return {
      calibratedDifficulty: dossier.difficulty,
      recommendedVariation: 'LEARNING',
      note: 'Calibrated to LEARNING scope to fit current weekly time budget.',
    }
  }

  if (readinessRank >= dossierRank + 1 && hours >= 10) {
    return {
      calibratedDifficulty: dossier.difficulty,
      recommendedVariation: 'AMBITIOUS',
      note: 'Your demonstrated mastery and time budget support the AMBITIOUS variation.',
    }
  }

  return {
    calibratedDifficulty: dossier.difficulty,
    recommendedVariation: 'PORTFOLIO',
    note: 'Well-matched for the PORTFOLIO variation.',
  }
}

function isZeroCostCompatible(dossier: ProjectDossier): boolean {
  const text = dossier.hardwareCostConstraints.toLowerCase()
  return text.includes('zero cost') || text.includes('$0')
}

export function personalizeProjectDiscovery(
  context: DiscoveryContext,
  catalogue: readonly ProjectDossier[] = STARTER_PROJECT_CATALOGUE
): PersonalizedProjectRecommendation[] {
  const existingSet = new Set(context.existingProjectIds)
  const solvedDsaSet = new Set(context.solvedDsaProblemIds)
  const strongSkillIds = new Set(
    context.demonstratedSkills
      .filter((s) => STRONG_LEVELS.has(s.effectiveLevel))
      .map((s) => s.skillId.toLowerCase())
  )
  const normalizedInterests = context.interests.map((i) => i.trim().toLowerCase()).filter(Boolean)
  const normalizedDomain = (context.engineeringDomain || '').trim().toLowerCase()
  const readinessRank = DIFFICULTY_RANK[estimateLearnerReadiness(context)]

  const filtered = catalogue.filter((d) => {
    if (context.disciplineFilter && context.disciplineFilter !== 'ALL' && d.discipline !== context.disciplineFilter) {
      return false
    }
    if (context.targetDifficulty && d.difficulty !== context.targetDifficulty) {
      return false
    }
    if (context.budgetConstraint === 'ZERO' && !isZeroCostCompatible(d)) {
      return false
    }
    return true
  })

  const recommendations: PersonalizedProjectRecommendation[] = filtered.map((dossier) => {
    let score = 50
    const reasons: string[] = []

    if (existingSet.has(dossier.id)) {
      score -= 25
      reasons.push('Already started or in your project studio')
    }

    if (
      normalizedDomain &&
      (dossier.discipline.toLowerCase().includes(normalizedDomain) ||
        dossier.tags.some((t) => normalizedDomain.includes(t.toLowerCase())) ||
        dossier.relatedConcepts.some((c) => normalizedDomain.includes(c.toLowerCase())))
    ) {
      score += 18
      reasons.push(`Aligns with Engineering Passport domain (${context.engineeringDomain})`)
    }

    const interestMatches = normalizedInterests.filter(
      (interest) =>
        dossier.title.toLowerCase().includes(interest) ||
        dossier.problem.toLowerCase().includes(interest) ||
        dossier.tags.some((t) => t.toLowerCase().includes(interest)) ||
        dossier.relatedConcepts.some((c) => c.toLowerCase().includes(interest))
    )
    if (interestMatches.length > 0) {
      score += Math.min(20, interestMatches.length * 8)
      reasons.push(`Matches interests: ${interestMatches.slice(0, 3).join(', ')}`)
    }

    const dsaMatches = dossier.dsaTransferLinks.filter((l) => solvedDsaSet.has(l.problemId))
    const dsaBridgeReady = dsaMatches.length > 0
    if (dsaBridgeReady) {
      score += 12
      reasons.push(
        `Theory-to-Project Bridge: applies solved DSA (${dsaMatches.map((m) => m.problemId).join(', ')})`
      )
    }

    const missingPrerequisites = dossier.prerequisites.filter(
      (pre) => !strongSkillIds.has(pre.toLowerCase())
    )
    if (missingPrerequisites.length === 0) {
      score += 10
      reasons.push('All prerequisites demonstrated')
    } else if (missingPrerequisites.length <= 2) {
      score += 2
    } else {
      score -= 8
    }

    const diffGap = Math.abs(DIFFICULTY_RANK[dossier.difficulty] - readinessRank)
    if (diffGap === 0) {
      score += 12
      reasons.push('Calibrated to your current engineering readiness')
    } else if (diffGap === 1) {
      score += 5
    } else {
      score -= 10
    }

    const calibration = calibrateProjectDifficulty(dossier, context)
    if (reasons.length === 0) {
      reasons.push(calibration.note)
    }

    return {
      dossier,
      score,
      calibratedDifficulty: calibration.calibratedDifficulty,
      recommendedVariation: calibration.recommendedVariation,
      reasons,
      missingPrerequisites,
      dsaBridgeReady,
    }
  })

  return recommendations.sort((a, b) => b.score - a.score || a.dossier.title.localeCompare(b.dossier.title))
}
