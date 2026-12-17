/**
 * Shared Opportunity Intelligence, Hackathon Radar & Career Foundations Domain Contracts
 *
 * Pure, zero-dependency TypeScript contracts for Portolan.
 * Compatible with HACKATHON RADAR v1.0 RadarFeedEnvelope and Portolan v2.0 normalized schema.
 */

// ── Legacy v1.0 HACKATHON RADAR Compatibility Types ───────────────────────────

export type RadarOpportunityKind =
  | 'HACKATHON'
  | 'CONTEST'
  | 'INTERNSHIP'
  | 'JOB'
  | 'RESEARCH'
  | 'OPEN_SOURCE'
  | 'SCHOLARSHIP'

export interface RadarSourceProvenance {
  readonly sourceName: string
  readonly sourceUrl: string
  readonly fetchedAt: string
  readonly isSimulated?: boolean
}

export interface RadarEligibility {
  readonly locations: readonly string[]
  readonly remoteAllowed: boolean
  readonly studentEligible: boolean
  readonly graduationYears?: readonly number[]
  readonly requiredSkills: readonly string[]
}

export interface RadarOpportunity {
  readonly id: string
  readonly title: string
  readonly organizer: string
  readonly kind: RadarOpportunityKind
  readonly summary: string
  readonly url: string
  readonly deadlineIso?: string
  readonly startIso?: string
  readonly prizeOrCompensation?: string
  readonly tags: readonly string[]
  readonly eligibility: RadarEligibility
  readonly deterministicScore?: number
  readonly provenance: RadarSourceProvenance
}

// ── Normalized Phase 5 Opportunity Model ──────────────────────────────────────

export type OpportunityKind =
  | 'HACKATHON'
  | 'INTERNSHIP'
  | 'GRADUATE_JOB'
  | 'RESEARCH_INTERNSHIP'
  | 'FELLOWSHIP'
  | 'SCHOLARSHIP'
  | 'OPEN_SOURCE_PROGRAM'
  | 'TECHNICAL_COMPETITION'
  | 'WORKSHOP'
  | 'CONFERENCE'
  | 'MENTORSHIP_PROGRAM'

export type OpportunityLifecycleStatus = 'ACTIVE' | 'EXPIRED' | 'REMOVED' | 'UNKNOWN'

export type ApplicationStatus =
  | 'DISCOVERED'
  | 'SAVED'
  | 'CONSIDERING'
  | 'PREPARING'
  | 'APPLIED'
  | 'INTERVIEWING'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'WITHDRAWN'
  | 'EXPIRED'
  | 'ARCHIVED'

export interface OpportunityEligibilityFacts {
  readonly locations: readonly string[]
  readonly remoteAllowed: boolean
  readonly studentEligible?: boolean
  readonly graduationYears?: readonly number[]
  readonly degreeLevels?: readonly string[]
  readonly workAuthorizationNotes?: string
  readonly requiredSkills: readonly string[]
  readonly preferredSkills?: readonly string[]
}

/**
 * Facts directly observed from the upstream source or user-supplied official listing.
 */
export interface OpportunitySourceFacts {
  readonly title: string
  readonly organizer: string
  readonly kind: OpportunityKind
  readonly summary: string
  readonly canonicalUrl: string
  readonly officialSourceUrl?: string
  readonly deadlineIso?: string
  readonly deadlineTimezone?: string
  readonly startIso?: string
  readonly endIso?: string
  readonly locationText?: string
  readonly isRemote: boolean
  readonly compensationOrPrize?: string
  readonly feeRequired?: boolean
  readonly feeAmountText?: string
  readonly personalDataRequested?: readonly string[]
  readonly cohortYear?: number
  readonly tags: readonly string[]
  readonly rawRequirements?: readonly string[]
  readonly eligibility: OpportunityEligibilityFacts
}

/**
 * Attributes inferred deterministically by Portolan (never presented as source facts).
 */
export interface OpportunityInferredAttributes {
  readonly inferredSkills: readonly string[]
  readonly inferredDomains: readonly string[]
  readonly difficultyEstimate: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'UNKNOWN'
  readonly confidenceScore: number // 0..1
  readonly inferenceNotes: readonly string[]
}

/**
 * User-authored annotations & manual overrides (never overwritten by sync).
 */
export interface OpportunityUserInfo {
  readonly userNotes: string
  readonly customTags: readonly string[]
  readonly customDeadlineIso?: string
  readonly manualEligibilityOverride?: EligibilityStatus
  readonly userPriority?: 'HIGH' | 'MEDIUM' | 'LOW'
}

export interface OpportunitySourceReference {
  readonly sourceId: string
  readonly sourceName: string
  readonly sourceUrl: string
  readonly externalId?: string
  readonly fetchedAt: string
  readonly contentHash?: string
  readonly observedDeadlineIso?: string
}

export interface OpportunityProvenance {
  readonly identityKey: string
  readonly primarySourceId: string
  readonly primarySourceName: string
  readonly sourceReferences: readonly OpportunitySourceReference[]
  readonly firstSeenAt: string
  readonly fetchedAt: string
  readonly updatedAt: string
  readonly contentHash: string
  readonly isSimulated?: boolean
}

export interface OpportunityFreshness {
  readonly lastCheckedAt: string
  readonly lastChangedAt: string
  readonly isStale: boolean
  readonly staleReason?: string
  readonly status: OpportunityLifecycleStatus
}

export type TrustWarningSeverity = 'INFO' | 'WARNING' | 'CRITICAL'

export type TrustWarningCode =
  | 'EXPIRED_LISTING'
  | 'REMOVED_LISTING'
  | 'CONFLICTING_DEADLINE'
  | 'MISSING_OFFICIAL_SOURCE_LINK'
  | 'UNVERIFIED_ORGANIZATION'
  | 'SUSPICIOUS_FEE_REQUEST'
  | 'SENSITIVE_PERSONAL_DATA_REQUEST'
  | 'STALE_CACHE_DATA'
  | 'INCOMPLETE_ELIGIBILITY_FACTS'

export interface TrustWarning {
  readonly code: TrustWarningCode
  readonly severity: TrustWarningSeverity
  readonly message: string
  readonly field?: string
}

export interface OpportunityUncertainty {
  readonly missingFields: readonly string[]
  readonly conflictingFields: readonly string[]
  readonly trustWarnings: readonly TrustWarning[]
}

export interface Opportunity {
  readonly id: string
  readonly sourceFacts: OpportunitySourceFacts
  readonly inferredAttributes: OpportunityInferredAttributes
  readonly userProvidedInfo: OpportunityUserInfo
  readonly provenance: OpportunityProvenance
  readonly freshness: OpportunityFreshness
  readonly uncertainty: OpportunityUncertainty
}

// ── Versioned Feed Envelope (v1.0 & v2.0) ─────────────────────────────────────

export interface RadarFeedEnvelope {
  readonly schemaVersion: '1.0' | '2.0'
  readonly generatedAt: string
  readonly sourceSystem:
    | 'HACKATHON_RADAR'
    | 'ATS_ADAPTER'
    | 'CONTEST_ADAPTER'
    | 'PORTOLAN_EXPORT'
    | 'MANUAL_IMPORT'
  readonly opportunities: readonly RadarOpportunity[]
  readonly normalizedOpportunities?: readonly Opportunity[]
}

// ── Material Change Audit Log ─────────────────────────────────────────────────

export interface OpportunityChangeLogEntry {
  readonly id: string
  readonly opportunityId: string
  readonly field: string
  readonly previousValue: string
  readonly newValue: string
  readonly sourceId: string
  readonly detectedAt: string
}

// ── Source Adapters & Health ──────────────────────────────────────────────────

export type RadarSourceKind =
  | 'HACKATHON_RADAR_ENVELOPE'
  | 'GREENHOUSE_ATS'
  | 'LEVER_ATS'
  | 'ASHBY_ATS'
  | 'CODEFORCES_CONTEST'
  | 'RSS_ATOM_FEED'
  | 'JSON_FEED'
  | 'MANUAL_IMPORT'

export type SourceOperationalState =
  | 'ACTIVE_VERIFIED'
  | 'ACTIVE_UNVERIFIED'
  | 'RATE_LIMITED'
  | 'DISABLED'
  | 'TEMPORARILY_UNAVAILABLE'
  | 'BLOCKED_SSRF'

export interface RadarSourceConfig {
  readonly id: string
  readonly name: string
  readonly kind: RadarSourceKind
  readonly url: string
  readonly enabled: boolean
  readonly rateLimitMs: number
  readonly maxItems?: number
  readonly defaultOpportunityKind?: OpportunityKind
  readonly createdAt: string
  readonly updatedAt: string
}

export interface RadarSourceHealth {
  readonly sourceId: string
  readonly enabled: boolean
  readonly operationalState: SourceOperationalState
  readonly lastAttemptAt?: string
  readonly lastSuccessAt?: string
  readonly lastError?: string
  readonly consecutiveFailures: number
  readonly etag?: string
  readonly lastModified?: string
  readonly cachedCount: number
  readonly rateLimitMs: number
  readonly nextAllowedSyncAt?: string
}

// ── Opportunity Matching Contracts ────────────────────────────────────────────

export type EligibilityStatus = 'ELIGIBLE' | 'UNKNOWN_ELIGIBILITY' | 'INELIGIBLE'

export interface LearnerSkillEvidenceInput {
  readonly skillId: string
  readonly skillName: string
  readonly effectiveLevel: string
  readonly verifiedLevel: string
  readonly unassistedPassCount: number
}

export interface LearnerProjectInput {
  readonly id: string
  readonly title: string
  readonly discipline: string
  readonly status: string
  readonly provenance: 'INDEPENDENT' | 'MENTORED' | 'CODE_GEN_ASSISTED'
  readonly techStack: readonly string[]
  readonly completedMilestones: number
  readonly totalMilestones: number
}

export interface LearnerOpportunityProfile {
  readonly engineeringDomain?: string
  readonly graduationYear?: number
  readonly degreeLevel?: string
  readonly preferredLocations: readonly string[]
  readonly remoteOnly?: boolean
  readonly interests: readonly string[]
  readonly selfReportedSkills: readonly string[]
  readonly weeklyAvailableHours: number
  readonly evidenceSummaries: readonly LearnerSkillEvidenceInput[]
  readonly solvedDsaTopics: readonly string[]
  readonly solvedDsaCount: number
  readonly projects: readonly LearnerProjectInput[]
  readonly preferredKinds?: readonly OpportunityKind[]
}

export interface MatchSupportingEvidence {
  readonly label: string
  readonly sourceKind: 'INDEPENDENT_EVIDENCE' | 'GUIDED_EVIDENCE' | 'PROJECT' | 'DSA' | 'SELF_REPORTED'
  readonly detail: string
}

export interface OpportunityMatchResult {
  readonly opportunityId: string
  readonly eligibilityStatus: EligibilityStatus
  readonly suitabilityScore: number // 0..100 deterministic suitability, NOT hiring probability
  readonly explainableReasons: readonly string[]
  readonly missingPrerequisites: readonly string[]
  readonly prepSteps: readonly string[]
  readonly supportingEvidence: readonly MatchSupportingEvidence[]
  readonly uncertainties: readonly string[]
  readonly exclusionReasons: readonly string[]
}

// ── Readiness & Reverse Roadmapping Contracts ─────────────────────────────────

export type ReadinessTargetSurface = 'DSA' | 'COURSES' | 'PROJECTS' | 'RADAR'

export interface PrepSprintTask {
  readonly id: string
  readonly title: string
  readonly rationale: string
  readonly targetSurface: ReadinessTargetSurface
  readonly estimatedHours: number
  readonly priority: 'HIGH' | 'MEDIUM' | 'LOW'
  readonly completed: boolean
}

export interface ReadinessAssessment {
  readonly opportunityId: string
  readonly readinessBand: 'READY_TO_APPLY' | 'CLOSE_WITH_PREP' | 'FOUNDATION_BUILDING' | 'ELIGIBILITY_BLOCKED'
  readonly readinessScore: number // 0..100
  readonly coveredSkills: readonly string[]
  readonly gapSkills: readonly string[]
  readonly unverifiedClaims: readonly string[]
  readonly summary: string
}

export interface PreparationSprintPlan {
  readonly opportunityId: string
  readonly opportunityTitle: string
  readonly totalEstimatedHours: number
  readonly weeksAvailable: number
  readonly tasks: readonly PrepSprintTask[]
}

export interface ReverseRoadmapMilestone {
  readonly id: string
  readonly order: number
  readonly title: string
  readonly description: string
  readonly targetSurface: ReadinessTargetSurface
  readonly estimatedHours: number
  readonly userAdjustedHours?: number
  readonly isUserAdjustable: true
  readonly dependencies: readonly string[]
  readonly status: 'TODO' | 'IN_PROGRESS' | 'DONE'
}

export interface ReverseRoadmap {
  readonly id: string
  readonly opportunityId?: string
  readonly targetTitle: string
  readonly targetKind: OpportunityKind
  readonly targetDateIso?: string
  readonly weeklyAvailableHours: number
  readonly totalEstimatedHours: number
  readonly milestones: readonly ReverseRoadmapMilestone[]
  readonly createdAt: string
  readonly updatedAt: string
}

// ── Application Lifecycle & Hackathon Command Center ──────────────────────────

export interface ApplicationStatusTransition {
  readonly from: ApplicationStatus | null
  readonly to: ApplicationStatus
  readonly changedAt: string
  readonly note?: string
  readonly confirmedByUser: boolean
}

export interface ChecklistItem {
  readonly id: string
  readonly label: string
  readonly completed: boolean
}

export interface ApplicationRecord {
  readonly opportunityId: string
  readonly status: ApplicationStatus
  readonly statusHistory: readonly ApplicationStatusTransition[]
  readonly checklist: readonly ChecklistItem[]
  readonly confirmedByUser: boolean
  readonly confirmedSubmittedAt?: string
  readonly nextActionDateIso?: string
  readonly notes: string
  readonly updatedAt: string
}

export interface HackathonWorkspaceState {
  readonly opportunityId: string
  readonly rulesSummary: string
  readonly eligibilityNotes: string
  readonly registrationChecklist: readonly ChecklistItem[]
  readonly teamSkillsChecklist: readonly ChecklistItem[]
  readonly linkedProjectId?: string
  readonly submissionChecklist: readonly ChecklistItem[]
  readonly pitchChecklist: readonly ChecklistItem[]
  readonly retrospective: string
  readonly updatedAt: string
}

// ── Phase 6 Career Foundations & Resume Vault Provenance Contracts ────────────

export type CareerClaimProvenance =
  | 'VERIFIED_PROJECT_FACT'
  | 'INDEPENDENTLY_DEMONSTRATED_SKILL'
  | 'GUIDED_OR_AI_ASSISTED'
  | 'UNVERIFIED_SELF_REPORTED'

export interface CareerArtifactEntry {
  readonly id: string
  readonly title: string
  readonly category: 'PROJECT' | 'SKILL' | 'DSA' | 'OPPORTUNITY_APPLICATION'
  readonly provenance: CareerClaimProvenance
  readonly evidenceDetail: string
  readonly sourceRef: string
  readonly verifiedAt?: string
}

export interface CareerFoundationsSeed {
  readonly generatedAt: string
  readonly verifiedProjectFacts: readonly CareerArtifactEntry[]
  readonly demonstratedSkills: readonly CareerArtifactEntry[]
  readonly aiAssistedOrGuidedWork: readonly CareerArtifactEntry[]
  readonly unverifiedClaims: readonly CareerArtifactEntry[]
  readonly integrityNotice: string
}
