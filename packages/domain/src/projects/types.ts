/**
 * Portolan Project Studio — Pure Domain Types
 *
 * Strictly zero Electron, Node.js, SQLite, or vendor AI SDK dependencies.
 */

export type ProjectDiscipline =
  | 'CS'
  | 'AI_ML'
  | 'DATA_SCIENCE'
  | 'CYBERSECURITY'
  | 'IOT_EMBEDDED'
  | 'ELECTRONICS'
  | 'WEB_MOBILE'
  | (string & {})

export type ProjectDifficulty = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'RESEARCH'

export type ProjectVariationKind = 'LEARNING' | 'PORTFOLIO' | 'AMBITIOUS'

export interface ProjectVariation {
  readonly kind: ProjectVariationKind
  readonly summary: string
  readonly scopeAdjustments: readonly string[]
  readonly estimatedHours: readonly [number, number]
  readonly deliverable: string
}

export interface DsaTransferLink {
  readonly problemId: string
  readonly concept: string
  readonly applicationNote: string
}

export interface ProjectDossier {
  readonly id: string
  readonly title: string
  readonly discipline: ProjectDiscipline
  readonly difficulty: ProjectDifficulty
  readonly difficultyRationale: string
  readonly problem: string
  readonly intendedUsers: string
  readonly motivation: string
  readonly learningOutcomes: readonly string[]
  readonly prerequisites: readonly string[]
  readonly effortHoursRange: readonly [number, number]
  readonly hardwareCostConstraints: string
  readonly extensions: readonly string[]
  readonly evaluationCriteria: readonly string[]
  readonly risks: readonly string[]
  readonly relatedConcepts: readonly string[]
  readonly dsaTransferLinks: readonly DsaTransferLink[]
  readonly variations: Readonly<Record<ProjectVariationKind, ProjectVariation>>
  readonly tags: readonly string[]
  readonly metadata?: Readonly<Record<string, string>>
}

export interface DiscoveryContext {
  readonly engineeringDomain?: string
  readonly interests: readonly string[]
  readonly weeklyAvailableHours: number
  readonly budgetConstraint?: 'ZERO' | 'LOW' | 'FLEXIBLE'
  readonly demonstratedSkills: readonly {
    readonly skillId: string
    readonly skillName: string
    readonly effectiveLevel: string
  }[]
  readonly solvedDsaProblemIds: readonly string[]
  readonly existingProjectIds: readonly string[]
  readonly targetDifficulty?: ProjectDifficulty
  readonly disciplineFilter?: string
}

export interface PersonalizedProjectRecommendation {
  readonly dossier: ProjectDossier
  readonly score: number
  readonly calibratedDifficulty: ProjectDifficulty
  readonly reasons: readonly string[]
  readonly recommendedVariation: ProjectVariationKind
  readonly missingPrerequisites: readonly string[]
  readonly dsaBridgeReady: boolean
}

// ── Slice B: Engineering Design Mentor ──────────────────────────────────────

export type DesignMentorStepKind =
  | 'CLARIFY_PROBLEM'
  | 'USERS_AND_CONSTRAINTS'
  | 'FUNCTIONAL_AND_NFRS'
  | 'VIABLE_APPROACHES'
  | 'STUDENT_CHOICE_AND_RATIONALE'
  | 'TRADEOFFS'
  | 'COUNTERFACTUAL_CONSTRAINT'
  | 'DECISION_REVISION'
  | 'RECORD_ADR'
  | 'COMPLETE'

export type DesignMentorMode = 'MENTORSHIP' | 'CONSULTING'

export interface ArchitectureApproach {
  readonly id: string
  readonly name: string
  readonly summary: string
  readonly bestWhen: string
  readonly tradeoffs: readonly string[]
  readonly avoidsStackBiasNote: string
}

export interface AdrAlternative {
  readonly name: string
  readonly pros: readonly string[]
  readonly cons: readonly string[]
}

export interface AdrRevisionEntry {
  readonly revisedAt: string
  readonly previousApproach: string
  readonly newApproach: string
  readonly trigger: string
  readonly reasoning: string
}

export interface ArchitectureDecisionRecord {
  readonly id: string
  readonly projectId: string
  readonly title: string
  readonly status: 'PROPOSED' | 'ACCEPTED' | 'REVISED' | 'SUPERSEDED'
  readonly constraints: readonly string[]
  readonly alternativesConsidered: readonly AdrAlternative[]
  readonly chosenApproach: string
  readonly studentReasoning: string
  readonly tradeoffs: readonly string[]
  readonly consequences: readonly string[]
  readonly counterfactualPrompt?: string
  readonly counterfactualRevision?: string
  readonly revisionHistory: readonly AdrRevisionEntry[]
  readonly createdAt: string
  readonly updatedAt: string
}

export interface DesignMentorSession {
  readonly id: string
  readonly projectId: string
  readonly mode: DesignMentorMode
  readonly currentStepIndex: number
  readonly currentStep: DesignMentorStepKind
  readonly problemStatement: string
  readonly discipline: ProjectDiscipline
  readonly usersAndConstraints: readonly string[]
  readonly functionalRequirements: readonly string[]
  readonly nonFunctionalRequirements: readonly string[]
  readonly viableApproaches: readonly ArchitectureApproach[]
  readonly chosenApproachId?: string
  readonly studentRationale?: string
  readonly identifiedTradeoffs: readonly string[]
  readonly counterfactualPrompt?: string
  readonly counterfactualResponse?: string
  readonly skippedSteps: readonly DesignMentorStepKind[]
  readonly adrId?: string
  readonly updatedAt: string
}

// ── Slice C: Project Execution & Milestone Planning ─────────────────────────

export type ProjectStatus =
  | 'DISCOVERY'
  | 'DESIGNING'
  | 'ACTIVE'
  | 'STALLED'
  | 'COMPLETED'
  | 'ARCHIVED'

export type ProjectProvenance = 'INDEPENDENT' | 'MENTORED' | 'CODE_GEN_ASSISTED'

export interface ProjectRequirement {
  readonly id: string
  readonly title: string
  readonly kind: 'FUNCTIONAL' | 'NON_FUNCTIONAL'
  readonly priority: 'MUST' | 'SHOULD' | 'COULD'
  readonly acceptanceCriteria: readonly string[]
  readonly verified: boolean
}

export interface ProjectMilestone {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly status: 'TODO' | 'IN_PROGRESS' | 'DONE' | 'BLOCKED'
  readonly dependsOn: readonly string[]
  readonly acceptanceCriteria: readonly string[]
  readonly evidenceRef?: string
  readonly completedManuallyAt?: string
  readonly aiAssistedOnly?: boolean
}

export interface LearningPrerequisite {
  readonly id: string
  readonly conceptTitle: string
  readonly skillId?: string
  readonly dsaProblemId?: string
  readonly status: 'PENDING' | 'READY' | 'MASTERED'
}

export interface ProjectRisk {
  readonly id: string
  readonly description: string
  readonly likelihood: 'LOW' | 'MEDIUM' | 'HIGH'
  readonly impact: 'LOW' | 'MEDIUM' | 'HIGH'
  readonly mitigation: string
  readonly status: 'OPEN' | 'MITIGATED'
}

export interface TechDebtItem {
  readonly id: string
  readonly title: string
  readonly area: string
  readonly severity: 'LOW' | 'MEDIUM' | 'HIGH'
  readonly status: 'OPEN' | 'RESOLVED'
  readonly notes?: string
}

export interface ProjectRetrospective {
  readonly whatWorked: string
  readonly whatBroke: string
  readonly architecturalLessons: string
  readonly nextTimeChange: string
  readonly recordedAt: string
}

export interface StudioProjectRecord {
  readonly id: string
  readonly title: string
  readonly discipline: ProjectDiscipline
  readonly difficulty: ProjectDifficulty
  readonly status: ProjectStatus
  readonly variation: ProjectVariationKind
  readonly dossierId?: string
  readonly attachedRepoPath?: string
  readonly provenance: ProjectProvenance
  readonly problemSummary: string
  readonly requirements: readonly ProjectRequirement[]
  readonly milestones: readonly ProjectMilestone[]
  readonly learningPrerequisites: readonly LearningPrerequisite[]
  readonly risks: readonly ProjectRisk[]
  readonly techDebt: readonly TechDebtItem[]
  readonly testingStrategy: string
  readonly retrospective?: ProjectRetrospective
  readonly createdAt: string
  readonly updatedAt: string
  readonly lastActivityAt: string
}

export interface ProjectRescueDiagnosis {
  readonly projectId: string
  readonly projectTitle: string
  readonly daysInactive: number
  readonly stalledReason: string
  readonly nextManageableAction: string
  readonly blockedMilestoneId?: string
  readonly missingPrerequisite?: string
}

// ── Slice D & E: Repository Intelligence & Interactive Codebase Learning ────

export type RepoFactConfidence = 'VERIFIED_FACT' | 'HEURISTIC_INTERPRETATION'

export interface RepoCitation {
  readonly filePath: string
  readonly lineStart?: number
  readonly lineEnd?: number
  readonly snippet?: string
}

export interface RepoSymbol {
  readonly name: string
  readonly kind: 'FUNCTION' | 'CLASS' | 'INTERFACE' | 'EXPORT' | 'ROUTE' | 'COMPONENT'
  readonly filePath: string
  readonly line: number
}

export interface RepoComponent {
  readonly name: string
  readonly rootPath: string
  readonly role: string
  readonly confidence: RepoFactConfidence
  readonly citations: readonly RepoCitation[]
}

export interface RepoManifestSummary {
  readonly filePath: string
  readonly kind: string
  readonly dependencies: readonly string[]
  readonly devDependencies: readonly string[]
}

export interface RepoGitMetadata {
  readonly isGitRepo: boolean
  readonly branch?: string
  readonly headCommit?: string
  readonly commitCountEstimate?: number
}

export interface RepoIndexSummary {
  readonly id: string
  readonly projectId: string
  readonly repoPath: string
  readonly indexedAt: string
  readonly isStale: boolean
  readonly staleReason?: string
  readonly languages: readonly { readonly language: string; readonly fileCount: number }[]
  readonly frameworks: readonly {
    readonly name: string
    readonly evidence: string
    readonly confidence: RepoFactConfidence
  }[]
  readonly manifests: readonly RepoManifestSummary[]
  readonly entryPoints: readonly {
    readonly filePath: string
    readonly reason: string
    readonly confidence: RepoFactConfidence
  }[]
  readonly components: readonly RepoComponent[]
  readonly tests: readonly string[]
  readonly docs: readonly string[]
  readonly symbols: readonly RepoSymbol[]
  readonly gitMetadata?: RepoGitMetadata
  readonly stats: {
    readonly filesScanned: number
    readonly filesSkippedSecret: number
    readonly filesSkippedLimit: number
    readonly totalBytesRead: number
    readonly truncated: boolean
  }
  readonly warnings: readonly string[]
}

export type CodebaseWalkthroughQuestionId =
  | 'APP_START'
  | 'REQUEST_FLOW'
  | 'MODULE_SEPARATION'
  | 'DATA_PERSISTENCE'
  | 'FAILURE_HANDLING'
  | 'DEPENDENCY_IMPACT'
  | 'SCALING'
  | 'SECURITY_ASSUMPTIONS'

export interface CodebaseWalkthroughAnswer {
  readonly questionId: CodebaseWalkthroughQuestionId
  readonly question: string
  readonly answer: string
  readonly confidence: RepoFactConfidence
  readonly citations: readonly RepoCitation[]
}

export interface CodeTourStep {
  readonly file: string
  readonly line: number
  readonly description: string
  readonly title?: string
}

export interface CodeTour {
  readonly $schema: string
  readonly title: string
  readonly description: string
  readonly steps: readonly CodeTourStep[]
}

export interface ImplementationBrief {
  readonly projectTitle: string
  readonly repoPath: string
  readonly generatedAt: string
  readonly verifiedFacts: readonly string[]
  readonly targetMilestones: readonly string[]
  readonly activeAdrs: readonly string[]
  readonly constraints: readonly string[]
  readonly promptInjectionBoundaryNote: string
  readonly markdown: string
}

// ── Slice F: Project Defense & Engineering Portfolio ────────────────────────

export type DefenseTopic =
  | 'PROBLEM_SELECTION'
  | 'ADRS'
  | 'ALGORITHMS'
  | 'TRADEOFFS'
  | 'DB_DESIGN'
  | 'SECURITY'
  | 'FAILURE_SCENARIOS'
  | 'TESTING'
  | 'SCALABILITY'
  | 'IMPROVEMENTS'

export interface DefenseQuestion {
  readonly id: string
  readonly topic: DefenseTopic
  readonly difficulty: ProjectDifficulty
  readonly prompt: string
  readonly rubricFocus: readonly string[]
  readonly groundedIn: readonly string[]
}

export interface DefenseAssessment {
  readonly id: string
  readonly projectId: string
  readonly questionId: string
  readonly topic: DefenseTopic
  readonly difficulty: ProjectDifficulty
  readonly responseText: string
  readonly conceptualScore: number
  readonly reasoningScore: number
  readonly tradeoffScore: number
  readonly implementationScore: number
  readonly independentJudgmentScore: number
  readonly weaknessIdentified: string
  readonly overallVerdict: 'STRONG' | 'DEVELOPING' | 'NEEDS_DEPTH'
  readonly feedback: string
  readonly provenance: ProjectProvenance
  readonly assessedAt: string
}

export interface ProjectPortfolioRecord {
  readonly projectId: string
  readonly title: string
  readonly discipline: ProjectDiscipline
  readonly difficulty: ProjectDifficulty
  readonly provenance: ProjectProvenance
  readonly problemSummary: string
  readonly verifiedMilestonesCompleted: number
  readonly totalMilestones: number
  readonly adrCount: number
  readonly defenseSessionsCompleted: number
  readonly averageDefenseScore: number | null
  readonly keyDecisions: readonly string[]
  readonly verifiedEvidenceRefs: readonly string[]
  readonly editableNotes: string
  readonly exportedAt: string
}
