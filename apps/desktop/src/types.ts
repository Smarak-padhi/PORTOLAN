/**
 * GRAVITAS D0/D1 — Desktop Shell Types & IPC Protocol Contracts
 *
 * Core architectural invariants:
 * - DESKTOP_UI != KERNEL
 * - RENDERER != PRIVILEGED_KERNEL
 * - UI != CANONICAL_STATE
 * - MAIN != CANONICAL_STATE_AUTHORITY
 * - RENDERER_LIFETIME != KERNEL_CANONICAL_LIFETIME
 * - ROLE != EXECUTOR != HARNESS != MODEL != PROVIDER != GATEWAY != PROCESS
 * - WORKER_SUCCESS != VERIFIED_SUCCESS
 * - TOOL_SUCCESS != VERIFIED_SUCCESS
 * - VERIFICATION_PASS != HUMAN_APPROVAL
 * - HASH != SIGNATURE
 * - HASH != EXTERNAL_TRUST
 * - HASH != IMMUTABILITY
 * - EVIDENCE_BUNDLE != TRUSTED_EVIDENCE
 * - HUMAN_APPROVAL != AUTO_MERGE / AUTO_DEPLOY / AUTO_RELEASE
 */

import type {
  DoctorReport,
  PersonaArchetype,
  PhoneSyncPlatform,
  InboxVerificationState,
  OnboardingPreferences,
} from '@gravitas/core'
import type {
  CourseRecord,
  DocumentExtractionStatus,
  CourseDocumentRecord,
  DocumentChunkRecord,
  ExtractedPage,
  ExtractionResult,
  SearchResultItem,
  CourseSearchResult,
  CreateCourseInput,
  IngestDocumentInput,
  SearchDocumentsInput,
  UpdateCourseInput,
  CourseWithStats,
  StudentMilestoneItem,
  AssignmentStatus,
  StudentAssignmentPlan,
  SaveAssignmentPlanInput,
  FilePickerResult,
} from './ingestion/types.js'
import type { DiscoveredAcademicSubject } from './ingestion/academicDiscovery.js'
export type { DiscoveredAcademicSubject } from './ingestion/academicDiscovery.js'
import type { DocumentIngestionResult } from './ingestion/documentIngestionService.js'
import type {
  EvidenceClassification,
  EvidenceItem,
  DeliverableItem,
  RequirementItem,
  ConstraintItem,
  ConceptItem,
  PrerequisiteItem,
  MilestoneItem,
  AmbiguityItem,
  AssignmentOverview,
  AssignmentAnalysis,
  AnalyzeAssignmentInput,
  AssignmentAnalysisResult,
} from './analyzer/types.js'
import type {
  TutorHelpLevel,
  TutorContextAnchorType,
  TutorContextAnchor,
  TutorCitation,
  TutorQueryInput,
  TutorQueryResult,
  TutorErrorCode,
  TutorMessage,
} from './tutor/types.js'
import type {
  LibraryFileType,
  LibraryScanStatus,
  LibraryExtractionStatus,
  LibraryFolderRoot,
  LibraryFileRecord,
  LibraryDocumentChunk,
  LibraryScanPreview,
  LibraryScanProgress,
  LibrarySearchQuery,
  LibrarySearchResultItem,
  LibrarySearchResult,
  ListFilesFilter,
  ListFilesResult,
  FolderSelectResult,
  FileActionResult,
  LibraryBridgeApi,
  IntegrityCheckResult,
  DuplicateGroup,
  RelinkFolderResult,
} from './library/types.js'
export type {
  IntegrityCheckResult,
  DuplicateGroup,
  RelinkFolderResult,
} from './library/types.js'
export type {
  DatabaseBackupResult,
  DatabaseRestoreResult,
} from './assistant/ideasVault.js'
import type {
  DatabaseBackupResult,
  DatabaseRestoreResult,
} from './assistant/ideasVault.js'
import type {
  UnifiedResultType,
  UnifiedSearchItem,
  UnifiedSearchResult,
  UnifiedSearchQuery,
} from './search/index.js'
export type {
  UnifiedResultType,
  UnifiedSearchItem,
  UnifiedSearchResult,
  UnifiedSearchQuery,
} from './search/index.js'
import type {
  ActivityType,
  RecentActivityItem,
  IncompleteMilestoneSummary,
  ResumeLearningContext,
  RecordActivityInput,
} from './activity/index.js'
export type {
  ActivityType,
  RecentActivityItem,
  IncompleteMilestoneSummary,
  ResumeLearningContext,
  RecordActivityInput,
} from './activity/index.js'

export type {
  RelationshipOrigin,
  ReviewState,
  ConnectionTier,
  SuggestionStatus,
  DiscoverySourceKind,
  TopicOccurrence,
  TopicCategory,
  DiscoveredTopic,
  SuggestionEvidenceItem,
  ConnectionSuggestion,
  CrossCourseConcept,
  CreateSuggestionInput,
  ListSuggestionsFilter,
} from './discovery/types.js'
import type {
  TopicCategory,
  DiscoveredTopic,
  ConnectionSuggestion,
  CrossCourseConcept,
  ListSuggestionsFilter,
} from './discovery/types.js'
export type {
  LearningSessionMode,
  LearningSessionStatus,
  LearningSessionEntryPointType,
  GroundingBasis,
  SourceReference,
  LearningSessionRecord,
  LearningSessionMessageRecord,
  CreateSessionInput,
  UpdateSessionInput,
  AssembledContextItem,
  AssembledLearningContext,
  QuerySessionInput,
  QuerySessionResult,
  SaveSessionNoteInput,
} from './tutor/sessionTypes.js'
import type {
  LearningSessionMode,
  LearningSessionStatus,
  LearningSessionEntryPointType,
  GroundingBasis,
  SourceReference,
  LearningSessionRecord,
  LearningSessionMessageRecord,
  CreateSessionInput,
  UpdateSessionInput,
  AssembledContextItem,
  AssembledLearningContext,
  QuerySessionInput,
  QuerySessionResult,
  SaveSessionNoteInput,
} from './tutor/sessionTypes.js'
export type {
  DoctorReport,
  PersonaArchetype,
  PhoneSyncPlatform,
  InboxVerificationState,
  OnboardingPreferences,
  CourseRecord,
  DocumentExtractionStatus,
  CourseDocumentRecord,
  DocumentChunkRecord,
  ExtractedPage,
  ExtractionResult,
  SearchResultItem,
  CourseSearchResult,
  CreateCourseInput,
  UpdateCourseInput,
  CourseWithStats,
  StudentMilestoneItem,
  AssignmentStatus,
  StudentAssignmentPlan,
  SaveAssignmentPlanInput,
  FilePickerResult,
  IngestDocumentInput,
  SearchDocumentsInput,
  DocumentIngestionResult,
  EvidenceClassification,
  EvidenceItem,
  DeliverableItem,
  RequirementItem,
  ConstraintItem,
  ConceptItem,
  PrerequisiteItem,
  MilestoneItem,
  AmbiguityItem,
  AssignmentOverview,
  AssignmentAnalysis,
  AnalyzeAssignmentInput,
  AssignmentAnalysisResult,
  TutorHelpLevel,
  TutorContextAnchorType,
  TutorContextAnchor,
  TutorCitation,
  TutorQueryInput,
  TutorQueryResult,
  TutorErrorCode,
  TutorMessage,
  LibraryFileType,
  LibraryScanStatus,
  LibraryExtractionStatus,
  LibraryFolderRoot,
  LibraryFileRecord,
  LibraryDocumentChunk,
  LibraryScanPreview,
  LibraryScanProgress,
  LibrarySearchQuery,
  LibrarySearchResultItem,
  LibrarySearchResult,
  ListFilesFilter,
  ListFilesResult,
  FolderSelectResult,
  FileActionResult,
  LibraryBridgeApi,
}

export const D0_PROTOCOL_VERSION = 'd0.1'
export const D1_PROTOCOL_VERSION = 'd1.0'
export const D2_PROTOCOL_VERSION = 'd2.0'
export const D3_PROTOCOL_VERSION = 'd3.0'
export const D4_PROTOCOL_VERSION = 'd4.0'

export type DesktopLifecycleState =
  | 'WINDOW_OPEN'
  | 'WINDOW_HIDDEN'
  | 'WINDOW_DESTROYED'
  | 'BACKGROUND_ACTIVE'
  | 'QUIT_REQUESTED'
  | 'KERNEL_STOPPING'
  | 'APP_EXITING'

export type KernelLifecycleStatus =
  | 'NOT_STARTED'
  | 'STARTING'
  | 'READY'
  | 'DEGRADED'
  | 'OFFLINE'
  | 'FAILED'
  | 'STOPPING'
  | 'STOPPED'

// ─── Main <-> Kernel Host Protocol Messages ────────────────────────────────

export interface BaseProtocolMessage {
  readonly protocolVersion: string
  readonly timestamp: string
}

export interface HelloMessage extends BaseProtocolMessage {
  readonly type: 'HELLO'
  readonly kernelPid: number
  readonly kernelInstanceId?: string
  readonly nodeVersion: string
  readonly electronVersion?: string
}

export interface HealthRequest extends BaseProtocolMessage {
  readonly type: 'HEALTH_REQUEST'
  readonly requestId: string
}

export interface HealthResponse extends BaseProtocolMessage {
  readonly type: 'HEALTH_RESPONSE'
  readonly requestId: string
  readonly status: KernelLifecycleStatus
  readonly kernelPid: number
  readonly nodeVersion: string
  readonly activeSessionCount: number
  readonly schemaVersion: number
  readonly startedAt: string
  readonly safeDiagnosticContext?: string
}

export interface SnapshotRequest extends BaseProtocolMessage {
  readonly type: 'SNAPSHOT_REQUEST'
  readonly requestId: string
}

export interface DesktopWorkSessionSummary {
  readonly id: string
  readonly status: string
  readonly taskCount: number
  readonly activeJobCount: number
  readonly createdAt: string
  readonly revision?: number
}

export interface DesktopKernelSnapshot {
  readonly canonicalAuthority: 'KERNEL_UTILITY_PROCESS'
  readonly projectionTimestamp: string
  readonly totalSessions: number
  readonly sessions: readonly DesktopWorkSessionSummary[]
}

export interface SnapshotResponse extends BaseProtocolMessage {
  readonly type: 'SNAPSHOT_RESPONSE'
  readonly requestId: string
  readonly snapshot: DesktopKernelSnapshot
}

export interface ShutdownRequest extends BaseProtocolMessage {
  readonly type: 'SHUTDOWN_REQUEST'
  readonly requestId: string
}

export interface ShutdownAck extends BaseProtocolMessage {
  readonly type: 'SHUTDOWN_ACK'
  readonly requestId: string
}

export interface KernelErrorMessage extends BaseProtocolMessage {
  readonly type: 'KERNEL_ERROR'
  readonly errorCode: string
  readonly safeMessage: string
  readonly correlationId?: string
}

// ─── D1 Projection Models ───────────────────────────────────────────────────

export interface OverviewProjection {
  readonly kernelStatus: KernelLifecycleStatus
  readonly activeWorkSessionsCount: number
  readonly activeRunsCount: number
  readonly activeTasksCount: number
  readonly waitingApprovalCount: number
  readonly failedOrRecoveryCount: number
  readonly runningExecutionsCount: number
  readonly blockedAuthorityCount: number
  readonly blockedCostCount: number
  readonly generatedAt: string
  readonly canonicalRevision: number
  readonly recentActivitySummary: readonly string[]
}

export interface WorkHierarchyTaskItem {
  readonly id: string
  readonly runId: string
  readonly workSessionId: string
  readonly title: string
  readonly state: string
  readonly assignedRoleId: string
  readonly requiresApproval: boolean
  readonly createdAt: string
  readonly updatedAt: string
  readonly revision: number
}

export interface WorkHierarchyRunItem {
  readonly id: string
  readonly workSessionId: string
  readonly goal: string
  readonly state: string
  readonly createdAt: string
  readonly tasks: readonly WorkHierarchyTaskItem[]
  readonly revision: number
}

export interface WorkHierarchySessionItem {
  readonly id: string
  readonly state: string
  readonly revision: number
  readonly createdAt: string
  readonly updatedAt: string
  readonly runs: readonly WorkHierarchyRunItem[]
}

export interface WorkHierarchyProjection {
  readonly canonicalAuthority: 'KERNEL_UTILITY_PROCESS'
  readonly generatedAt: string
  readonly sessions: readonly WorkHierarchySessionItem[]
}

export interface TaskDetailProjection {
  readonly task: WorkHierarchyTaskItem
  readonly causalChain: {
    readonly workSessionId: string
    readonly runId: string
    readonly taskId: string
    readonly parentTaskId?: string
  }
  readonly executionContext?: {
    readonly executorId: string
    readonly roleId: string
    readonly harnessId: string
    readonly status: string
  }
  readonly workerResult?: {
    readonly resultSummary: string
    readonly outputText: string
    readonly completedAt: string
  }
  readonly verificationRef?: {
    readonly planId: string
    readonly verdict: string
  }
}

export interface ExecutionItem {
  readonly executionId: string
  readonly taskId: string
  readonly roleId: string
  readonly executorId: string
  readonly harnessId: string
  readonly surface: string
  readonly provider: string
  readonly model: string
  readonly processId: string
  readonly qualificationStatus: 'QUALIFIED' | 'DISCOVERED' | 'NOT_QUALIFIED'
  readonly readinessStatus: 'READY' | 'NOT_READY'
  readonly costEligibility: 'FREE_OPEN_SOURCE_LOCAL' | 'OPERATOR_INCLUDED_ACCOUNT' | 'UNKNOWN_COST' | 'PAID_BLOCKED'
  readonly dispatchAuthorization: 'AUTHORIZED' | 'DENIED'
  readonly grantedCapabilities: readonly string[]
  readonly status: 'RUNNING' | 'COMPLETED' | 'FAILED' | 'BLOCKED'
  readonly startedAt: string
  readonly completedAt?: string
  readonly boundedOutput: string
}

export interface ExecutionProjection {
  readonly generatedAt: string
  readonly executions: readonly ExecutionItem[]
}

export interface VerificationCriterionProjection {
  readonly criterionId: string
  readonly revision: number
  readonly label: string
  readonly kind: string
  readonly author: string
}

export interface VerificationProjection {
  readonly planId: string
  readonly taskId: string
  readonly workSessionId: string
  readonly runId: string
  readonly criteria: readonly VerificationCriterionProjection[]
  readonly verifierAssignmentsCount: number
  readonly findingsSummary: readonly string[]
  readonly verdict: 'VERIFIED_PASS' | 'INCONCLUSIVE' | 'FAIL'
  readonly workerReportedStatus: string
  readonly supervisorSessionStatus: string
  readonly independenceClass: 'STRUCTURAL' | 'NOT_PROVEN'
  readonly humanApprovalState: 'WAITING_FOR_HUMAN_APPROVAL' | 'HUMAN_APPROVED' | 'HUMAN_REJECTED' | 'NOT_REQUIRED'
  readonly limitations: readonly string[]
  readonly unknowns: readonly string[]
  readonly trustStatus: 'NOT_TRUSTED_EVIDENCE'
  readonly manifestCoreDigest: {
    readonly algorithm: 'sha256'
    readonly digestHex: string
    readonly semantics: 'CHANGE_DETECTION_RELATIVE_TO_REFERENCE_DIGEST'
    readonly isDigitalSignature: false
    readonly confersExternalTrust: false
    readonly confersImmutability: false
  }
  readonly generatedAt: string
  readonly revision: number
}

export interface ApprovalQueueItem {
  readonly queueItemId: string
  readonly itemType: 'VERIFICATION_GATE' | 'ARCHITECTURE_DECISION' | 'RECOVERY_GATE'
  readonly targetId: string // e.g. planId, arenaId, or sessionId
  readonly currentRevision: number
  readonly sourceWorkSessionId: string
  readonly sourceRunId?: string
  readonly sourceTaskId?: string
  readonly technicalOutcome: string
  readonly reportVerdict?: string
  readonly limitations: readonly string[]
  readonly unknowns: readonly string[]
  readonly requestedAction: string
  readonly consequences: string
  readonly status: 'WAITING_APPROVAL' | 'APPROVED' | 'REJECTED'
  readonly createdAt: string
}

export interface ApprovalQueueProjection {
  readonly generatedAt: string
  readonly totalPending: number
  readonly items: readonly ApprovalQueueItem[]
}

export interface SystemProjection {
  readonly supervisorStatus: KernelLifecycleStatus
  readonly kernelStatus: KernelLifecycleStatus
  readonly kernelPid: number
  readonly mainPid: number
  readonly protocolVersion: string
  readonly electronVersion: string
  readonly nodeVersion: string
  readonly dataRootSanitized: string
  readonly schemaVersion: number
  readonly activeHarnessCount: number
  readonly harnessReadinessSummary: Readonly<Record<string, string>>
  readonly toolRegistrySummary: readonly string[]
  readonly costPolicySummary: {
    readonly defaultTier: 'FREE_OPEN_SOURCE_LOCAL'
    readonly paidFallbackPermitted: false
    readonly autonomousPaymentAuthority: false
  }
  readonly modelIntelligenceSummary?: {
    readonly providerStatus: 'AVAILABLE' | 'AUTH_REQUIRED' | 'UNCONFIGURED'
    readonly qualifiedModelsCount: number
    readonly qualifiedModelIds: readonly string[]
    readonly candidateModelsCount?: number
    readonly candidateModelIds?: readonly string[]
    readonly defaultModel: string
    readonly costPolicy: string
    readonly outOfPocketUsd: number
    readonly paidFallbackPermitted: false
  } | undefined
  readonly onboardingSummary?: {
    readonly completed: boolean
    readonly operatingMode: 'DETERMINISTIC_ONLY' | 'ASSISTED'
    readonly selectedHarnesses: readonly string[]
    readonly providerConfigured: boolean
    readonly isPortableDataRoot: boolean
  } | undefined
  readonly recentErrors: readonly string[]
}

export interface ActivityEventItem {
  readonly sequenceNumber: number
  readonly eventId: string
  readonly aggregateType: string
  readonly aggregateId: string
  readonly eventType: string
  readonly occurredAt: string
  readonly summary: string
}

export interface ActivityProjection {
  readonly generatedAt: string
  readonly events: readonly ActivityEventItem[]
}

// ─── Operator Intent Contracts ──────────────────────────────────────────────

export type OperatorActorKind = 'HUMAN_OPERATOR'

export interface OperatorActor {
  readonly kind: OperatorActorKind
  readonly operatorId: string
}

export interface RecordHumanDecisionIntent {
  readonly intentType: 'RECORD_HUMAN_DECISION'
  readonly actor: OperatorActor
  readonly targetId: string // planId or queueItemId
  readonly decision: 'APPROVED' | 'REJECTED'
  readonly rationale: string
  readonly expectedRevision?: number
  readonly correlationId: string
  readonly timestamp: string
}

export interface CancelTaskIntent {
  readonly intentType: 'CANCEL_TASK'
  readonly actor: OperatorActor
  readonly targetId: string // taskId
  readonly expectedRevision?: number
  readonly reason: string
  readonly correlationId: string
  readonly timestamp: string
}

export interface RefreshProjectionIntent {
  readonly intentType: 'REFRESH_PROJECTION'
  readonly actor: OperatorActor
  readonly targetId: string // projection name or all
  readonly correlationId: string
  readonly timestamp: string
}

export type OperatorIntent =
  | RecordHumanDecisionIntent
  | CancelTaskIntent
  | RefreshProjectionIntent

export interface IntentResult {
  readonly correlationId: string
  readonly success: boolean
  readonly targetId: string
  readonly intentType: string
  readonly newRevision?: number
  readonly status: 'ACCEPTED' | 'REJECTED' | 'CONFLICT' | 'DENIED'
  readonly safeMessage: string
  /** Invariants verified in result */
  readonly authorizesMerge: false
  readonly authorizesRelease: false
  readonly authorizesDeploy: false
}

// ─── D1 IPC Messages (Main <-> Kernel) ───────────────────────────────────────

export interface D1GetOverviewRequest extends BaseProtocolMessage {
  readonly type: 'GET_OVERVIEW_REQUEST'
  readonly requestId: string
}

export interface D1GetOverviewResponse extends BaseProtocolMessage {
  readonly type: 'GET_OVERVIEW_RESPONSE'
  readonly requestId: string
  readonly projection: OverviewProjection
}

export interface D1GetWorkHierarchyRequest extends BaseProtocolMessage {
  readonly type: 'GET_WORK_HIERARCHY_REQUEST'
  readonly requestId: string
}

export interface D1GetWorkHierarchyResponse extends BaseProtocolMessage {
  readonly type: 'GET_WORK_HIERARCHY_RESPONSE'
  readonly requestId: string
  readonly projection: WorkHierarchyProjection
}

export interface D1GetTaskDetailRequest extends BaseProtocolMessage {
  readonly type: 'GET_TASK_DETAIL_REQUEST'
  readonly requestId: string
  readonly taskId: string
}

export interface D1GetTaskDetailResponse extends BaseProtocolMessage {
  readonly type: 'GET_TASK_DETAIL_RESPONSE'
  readonly requestId: string
  readonly projection: TaskDetailProjection | null
}

export interface D1GetExecutionRequest extends BaseProtocolMessage {
  readonly type: 'GET_EXECUTION_REQUEST'
  readonly requestId: string
}

export interface D1GetExecutionResponse extends BaseProtocolMessage {
  readonly type: 'GET_EXECUTION_RESPONSE'
  readonly requestId: string
  readonly projection: ExecutionProjection
}

export interface D1GetVerificationRequest extends BaseProtocolMessage {
  readonly type: 'GET_VERIFICATION_REQUEST'
  readonly requestId: string
  readonly planId?: string
}

export interface D1GetVerificationResponse extends BaseProtocolMessage {
  readonly type: 'GET_VERIFICATION_RESPONSE'
  readonly requestId: string
  readonly projection: VerificationProjection | null
}

export interface D1GetApprovalQueueRequest extends BaseProtocolMessage {
  readonly type: 'GET_APPROVAL_QUEUE_REQUEST'
  readonly requestId: string
}

export interface D1GetApprovalQueueResponse extends BaseProtocolMessage {
  readonly type: 'GET_APPROVAL_QUEUE_RESPONSE'
  readonly requestId: string
  readonly projection: ApprovalQueueProjection
}

export interface D1GetSystemRequest extends BaseProtocolMessage {
  readonly type: 'GET_SYSTEM_REQUEST'
  readonly requestId: string
}

export interface D1GetSystemResponse extends BaseProtocolMessage {
  readonly type: 'GET_SYSTEM_RESPONSE'
  readonly requestId: string
  readonly projection: SystemProjection
}

export interface D1GetActivityRequest extends BaseProtocolMessage {
  readonly type: 'GET_ACTIVITY_REQUEST'
  readonly requestId: string
}

export interface D1GetActivityResponse extends BaseProtocolMessage {
  readonly type: 'GET_ACTIVITY_RESPONSE'
  readonly requestId: string
  readonly projection: ActivityProjection
}

export interface D1OperatorIntentRequest extends BaseProtocolMessage {
  readonly type: 'OPERATOR_INTENT_REQUEST'
  readonly requestId: string
  readonly intent: OperatorIntent
}

export interface D1OperatorIntentResponse extends BaseProtocolMessage {
  readonly type: 'OPERATOR_INTENT_RESPONSE'
  readonly requestId: string
  readonly result: IntentResult
}

export interface ConfigureProviderRequest extends BaseProtocolMessage {
  readonly type: 'CONFIGURE_PROVIDER_REQUEST'
  readonly requestId: string
  readonly expectedKernelPid?: number
  readonly expectedKernelInstanceId?: string
  readonly kernelInstanceId?: string
  readonly op: 'CONFIGURE' | 'REVOKE'
  readonly generation: number
  readonly providerId: 'nvidia-nim'
  readonly apiKey: string
}

export interface ConfigureProviderResponse extends BaseProtocolMessage {
  readonly type: 'CONFIGURE_PROVIDER_RESPONSE'
  readonly requestId: string
  readonly kernelPid: number
  readonly kernelInstanceId: string
  readonly op: 'CONFIGURE' | 'REVOKE'
  readonly generation: number
  readonly success: boolean
  readonly providerId: 'nvidia-nim'
  readonly maskedHandle: string
  readonly status: 'METADATA_VALIDATED' | 'AUTH_REQUIRED'
  readonly error?: string
}

export interface DesktopModelDispatchPayload {
  readonly workSessionId?: string | undefined
  readonly modelId?: string | undefined
  readonly prompt: string
  readonly messages?: readonly { readonly role: 'system' | 'user' | 'assistant'; readonly content: string }[] | undefined
  readonly maxTokens?: number | undefined
  readonly temperature?: number | undefined
  readonly timeoutMs?: number | undefined
}

export interface DesktopModelDispatchResult {
  readonly success: boolean
  readonly workSessionId: string
  readonly runId: string
  readonly taskId: string
  readonly executionId: string
  readonly provider: string
  readonly requestedModel: string
  readonly actualModel: string
  readonly terminationStatus: 'COMPLETED' | 'ERROR' | 'TIMED_OUT' | 'CANCELLED'
  readonly outputContent?: string | undefined
  readonly errorTaxonomy?: string | undefined
  readonly errorMessage?: string | undefined
  readonly tokenUsage?: {
    readonly promptTokens: number
    readonly completionTokens: number
    readonly totalTokens: number
  } | undefined
}

export interface SpecialistDispatchPayload {
  readonly specialistId: 'grav' | 'ada' | 'pixel' | 'cipher' | 'scout'
  readonly message: string
  readonly conversationHistory?: readonly { readonly role: 'user' | 'assistant'; readonly content: string }[] | undefined
  readonly preferredModel?: string | undefined
  readonly localUrl?: string | undefined
}

export interface SpecialistDispatchResult {
  readonly success: boolean
  readonly specialistId: 'grav' | 'ada' | 'pixel' | 'cipher' | 'scout'
  readonly content: string
  readonly mode: 'LOCAL_INFERENCE' | 'CLOUD_INFERENCE' | 'OFFLINE_DETERMINISTIC'
  readonly provider: string
  readonly model: string
  readonly latencyMs: number
  readonly providerUnavailableMessage?: string | undefined
  readonly tokenUsage?: {
    readonly promptTokens: number
    readonly completionTokens: number
    readonly totalTokens: number
  } | undefined
}

export interface DeepDiscoveryWorkflowPayload {
  readonly action: 'START' | 'GENERATE_SPECS' | 'CHECK_APPROVAL' | 'APPROVE' | 'EXECUTE'
  readonly projectSlug?: string | undefined
  readonly interviewAnswers?: {
    readonly topic?: string | undefined
    readonly vision?: string | undefined
    readonly references?: readonly string[] | undefined
    readonly typography?: { readonly bodyFont?: string | undefined; readonly headingFont?: string | undefined } | undefined
    readonly colors?: { readonly background?: string | undefined; readonly text?: string | undefined; readonly accent?: string | undefined; readonly contrastRatio?: number | undefined } | undefined
    readonly layout?: { readonly mode?: string | undefined; readonly maxContentWidth?: string | undefined } | undefined
    readonly animation?: { readonly spring?: string | undefined; readonly reducedMotionSupported?: boolean | undefined } | undefined
    readonly features?: readonly string[] | undefined
    readonly constraints?: readonly string[] | undefined
    readonly verificationCommand?: string | undefined
  } | undefined
  readonly approval?: {
    readonly revisionHash: string
    readonly reviewer?: string | undefined
    readonly notes?: string | undefined
  } | undefined
}

export interface DeepDiscoveryWorkflowResult {
  readonly success: boolean
  readonly action: string
  readonly projectSlug: string
  readonly status: string
  readonly message: string
  readonly revisionHash?: string | undefined
  readonly questions?: readonly string[] | undefined
  readonly receipt?: any | undefined
  readonly grant?: any | undefined
  readonly filesCreated?: readonly string[] | undefined
}

export interface DispatchModelRequest extends BaseProtocolMessage {
  readonly type: 'DISPATCH_MODEL_REQUEST'
  readonly requestId: string
  readonly workSessionId?: string | undefined
  readonly modelId?: string | undefined
  readonly prompt: string
  readonly messages?: readonly { readonly role: 'system' | 'user' | 'assistant'; readonly content: string }[] | undefined
  readonly maxTokens?: number | undefined
  readonly temperature?: number | undefined
  readonly timeoutMs?: number | undefined
}

import {
  CANONICAL_VAULT_DOC_TYPES,
  MAX_VAULT_CONTENT_BYTES,
} from './assistant/ideasVault.js'
import type {
  IdeaRecord,
  KnowledgeCollection,
  KnowledgeTaskStatus,
  KnowledgeLinkRecord,
  StudySubjectSummary,
  KnowledgeFilterInput,
  MarkdownExportResult,
  SaveIdeaInput,
  UpdateIdeaInput,
  DeleteIdeaResult,
  WorkspaceCollection,
  WorkspaceNodeType,
  WorkspaceNode,
  CreateWorkspaceNodeInput,
  UpdateWorkspaceNodeInput,
  DeleteWorkspaceNodeResult,
  WorkspaceFileReference,
  LinkFileReferenceInput,
  LinkFileReferenceResult,
  RelinkFileReferenceInput,
  VerifiedWorkspaceContext,
  SaveDocumentInput,
  GetDocumentInput,
  ListDocumentsInput,
  ListRevisionsInput,
  GetRevisionInput,
  RestoreRevisionInput,
  VaultDocumentRecord,
  VaultRevisionRecord,
  CanonicalVaultDocType,
  VaultAuthorType,
  VaultLastModifiedBy,
  VaultErrorCode,
} from './assistant/ideasVault.js'
import type {
  AssistantIntentKind,
} from './assistant/commandParser.js'
import type {
  AppLaunchResult,
  NotepadAutomationResult,
} from './assistant/appLauncher.js'
import type {
  VoiceSttStatusProjection,
  PttSessionStartResult,
  PttTranscriptionResult,
} from './assistant/voiceStt.js'
import type {
  AssistantCapabilityRecord,
  ImprovementProposal,
  CapabilityFeedbackItem,
} from './assistant/capabilityRegistry.js'
import type {
  SemesterSubjectCode,
  SubjectSectionBucket,
  SemesterSubjectRecord,
  SubjectSectionEntryRecord,
  SubjectWorkspaceProjection,
  InboxSourceKind,
  InboxImportStatus,
  ExtractionReviewStatus,
  InboxConfigRecord,
  InboxImportRecord,
  AssignmentDraftRecord,
  InboxScanResult,
} from './assistant/icloudInbox.js'
import type {
  StudyAssignmentStatus,
  StudyAssignmentRecord,
  AssignmentReminderRecord,
  StudyAnswerRecord,
  PrepareAnswerDraftResult,
  ReminderEvaluationResult,
  SessionBriefingResult,
} from './assistant/studyGuardian.js'

export type {
  IdeaRecord,
  KnowledgeCollection,
  KnowledgeTaskStatus,
  KnowledgeLinkRecord,
  StudySubjectSummary,
  KnowledgeFilterInput,
  MarkdownExportResult,
  SaveIdeaInput,
  UpdateIdeaInput,
  DeleteIdeaResult,
  WorkspaceCollection,
  WorkspaceNodeType,
  WorkspaceNode,
  CreateWorkspaceNodeInput,
  UpdateWorkspaceNodeInput,
  DeleteWorkspaceNodeResult,
  AssistantIntentKind,
  AppLaunchResult,
  NotepadAutomationResult,
  VoiceSttStatusProjection,
  PttSessionStartResult,
  PttTranscriptionResult,
  AssistantCapabilityRecord,
  ImprovementProposal,
  CapabilityFeedbackItem,
  SemesterSubjectCode,
  SubjectSectionBucket,
  SemesterSubjectRecord,
  SubjectSectionEntryRecord,
  SubjectWorkspaceProjection,
  InboxSourceKind,
  InboxImportStatus,
  ExtractionReviewStatus,
  InboxConfigRecord,
  InboxImportRecord,
  AssignmentDraftRecord,
  InboxScanResult,
  StudyAssignmentStatus,
  StudyAssignmentRecord,
  AssignmentReminderRecord,
  StudyAnswerRecord,
  PrepareAnswerDraftResult,
  ReminderEvaluationResult,
  SessionBriefingResult,
  SaveDocumentInput,
  GetDocumentInput,
  ListDocumentsInput,
  ListRevisionsInput,
  GetRevisionInput,
  RestoreRevisionInput,
  VaultDocumentRecord,
  VaultRevisionRecord,
  CanonicalVaultDocType,
  VaultAuthorType,
  VaultLastModifiedBy,
  VaultErrorCode,
}

export {
  CANONICAL_VAULT_DOC_TYPES,
  MAX_VAULT_CONTENT_BYTES,
}

import type { PersonaSetupResult } from './assistant/onboardingService.js'
export type { PersonaSetupResult }

export interface InboxVerificationResult {
  readonly state: InboxVerificationState
  readonly folderPath: string | null
  readonly isAccessible: boolean
  readonly fileCount: number
  readonly importedCount: number
  readonly hasCrossDeviceEvidence: boolean
  readonly evidenceSummary?: string | undefined
  readonly message: string
}

export interface FirstSuccessResult {
  readonly success: boolean
  readonly action: 'SAVE_IDEA' | 'CREATE_TASK' | 'IMPORT_ASSIGNMENT' | 'EXPLORE_SAMPLE'
  readonly createdItemId: string
  readonly itemTitle: string
  readonly collection: string
  readonly persisted: boolean
  readonly message: string
}

export interface DispatchModelResponse extends BaseProtocolMessage, DesktopModelDispatchResult {
  readonly type: 'DISPATCH_MODEL_RESPONSE'
  readonly requestId: string
}

export interface D1ProjectionUpdatedNotification extends BaseProtocolMessage {
  readonly type: 'PROJECTION_UPDATED'
  readonly projectionType: string
}

// ─── V1-F-01 / V1-F-02 Floating Companion & Knowledge Hub IPC Contracts ──────

export type CompanionVisualState =
  | 'IDLE'
  | 'LISTENING'
  | 'PROCESSING'
  | 'SUCCESS'
  | 'ERROR'
  | 'CANCELLED'

export interface AssistantCommandPayload {
  readonly commandId?: string | undefined
  readonly input: string
  readonly saveApproved?: boolean | undefined
  readonly targetAssignmentId?: string | undefined
}

export interface AssistantCommandResult {
  readonly commandId: string
  readonly workSessionId: string
  readonly runId: string
  readonly taskId: string
  readonly intentKind: AssistantIntentKind
  readonly status: 'SUCCESS' | 'ERROR' | 'CANCELLED' | 'CONFIRMATION_REQUIRED' | 'CLARIFICATION_REQUIRED'
  readonly terminalState: 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | 'WAITING_CONFIRMATION'
  readonly message: string
  readonly savedIdea?: IdeaRecord | undefined
  readonly ideas?: readonly IdeaRecord[] | undefined
  readonly launchedApp?: AppLaunchResult | undefined
  readonly notepadAutomation?: NotepadAutomationResult | undefined
  readonly linkedRecord?: KnowledgeLinkRecord | undefined
  readonly markdownExport?: MarkdownExportResult | undefined
  readonly improvementProposal?: ImprovementProposal | undefined
  readonly pendingDeleteIdea?: IdeaRecord | undefined
  readonly pendingApprovalCommand?: string | undefined
  readonly assignments?: readonly StudyAssignmentRecord[] | undefined
  readonly updatedAssignment?: StudyAssignmentRecord | undefined
  readonly clarificationCandidates?: readonly StudyAssignmentRecord[] | undefined
  readonly entertainmentAction?: { readonly service: string; readonly url: string; readonly displayName: string } | undefined
}

export interface ExecuteAssistantCommandRequest extends BaseProtocolMessage {
  readonly type: 'EXECUTE_ASSISTANT_COMMAND_REQUEST'
  readonly requestId: string
  readonly commandId?: string | undefined
  readonly input: string
  readonly saveApproved?: boolean | undefined
  readonly targetAssignmentId?: string | undefined
}

export interface ExecuteAssistantCommandResponse extends BaseProtocolMessage {
  readonly type: 'EXECUTE_ASSISTANT_COMMAND_RESPONSE'
  readonly requestId: string
  readonly result: AssistantCommandResult
}

export interface CancelAssistantCommandResult {
  readonly cancelled: boolean
  readonly commandId: string
  readonly terminalState: 'CANCELLED'
  readonly message: string
}

export interface CancelAssistantCommandRequest extends BaseProtocolMessage {
  readonly type: 'CANCEL_ASSISTANT_COMMAND_REQUEST'
  readonly requestId: string
  readonly commandId?: string | undefined
}

export interface CancelAssistantCommandResponse extends BaseProtocolMessage {
  readonly type: 'CANCEL_ASSISTANT_COMMAND_RESPONSE'
  readonly requestId: string
  readonly result: CancelAssistantCommandResult
}

export type IdeasVaultRequestPayload =
  | { readonly action: 'SAVE'; readonly input: SaveIdeaInput }
  | { readonly action: 'LIST'; readonly filter?: KnowledgeFilterInput | undefined }
  | { readonly action: 'SEARCH'; readonly query: string }
  | { readonly action: 'GET'; readonly id: string }
  | { readonly action: 'UPDATE'; readonly input: UpdateIdeaInput }
  | { readonly action: 'DELETE'; readonly id: string; readonly confirmed: boolean }
  | { readonly action: 'COMPLETE_TASK'; readonly id: string; readonly completed: boolean }
  | {
      readonly action: 'LINK_ITEMS'
      readonly sourceId: string
      readonly targetId: string
      readonly relationship?: string | undefined
    }
  | { readonly action: 'UNLINK_ITEMS'; readonly sourceId: string; readonly targetId: string }
  | { readonly action: 'LIST_SUBJECTS' }
  | { readonly action: 'EXPORT_MARKDOWN'; readonly targetDirectory?: string | undefined }
  | { readonly action: 'IMPORT_MARKDOWN'; readonly markdownContent: string }
  | { readonly action: 'CREATE_WORKSPACE_NODE'; readonly input: CreateWorkspaceNodeInput }
  | { readonly action: 'GET_WORKSPACE_NODE'; readonly id: string }
  | {
      readonly action: 'LIST_WORKSPACE_NODES'
      readonly collection?: WorkspaceCollection | undefined
      readonly includeArchived?: boolean | undefined
    }
  | { readonly action: 'UPDATE_WORKSPACE_NODE'; readonly input: UpdateWorkspaceNodeInput }
  | { readonly action: 'MOVE_WORKSPACE_NODE'; readonly id: string; readonly newParentId: string | null }
  | { readonly action: 'ARCHIVE_WORKSPACE_NODE'; readonly id: string; readonly archived?: boolean | undefined }
  | { readonly action: 'DELETE_WORKSPACE_NODE'; readonly id: string; readonly confirmed: boolean }
  | { readonly action: 'LINK_FILE_REFERENCE'; readonly input: LinkFileReferenceInput }
  | { readonly action: 'GET_FILE_REFERENCE'; readonly nodeId: string }
  | { readonly action: 'VERIFY_FILE_REFERENCE'; readonly nodeId: string }
  | { readonly action: 'RELINK_FILE_REFERENCE'; readonly input: RelinkFileReferenceInput }
  | { readonly action: 'RESOLVE_WORKSPACE_CONTEXT'; readonly nodeId: string }
  | { readonly action: 'PROJECT_VAULT_SAVE_DOCUMENT'; readonly input: SaveDocumentInput }
  | { readonly action: 'PROJECT_VAULT_GET_DOCUMENT'; readonly input: GetDocumentInput }
  | { readonly action: 'PROJECT_VAULT_LIST_DOCUMENTS'; readonly input: ListDocumentsInput }
  | { readonly action: 'PROJECT_VAULT_LIST_REVISIONS'; readonly input: ListRevisionsInput }
  | { readonly action: 'PROJECT_VAULT_GET_REVISION'; readonly input: GetRevisionInput }
  | { readonly action: 'PROJECT_VAULT_RESTORE_REVISION'; readonly input: RestoreRevisionInput }

export interface IdeasVaultOperationRequest extends BaseProtocolMessage {
  readonly type: 'IDEAS_VAULT_REQUEST'
  readonly requestId: string
  readonly payload: IdeasVaultRequestPayload
}

export interface IdeasVaultOperationResult {
  readonly success: boolean
  readonly action: IdeasVaultRequestPayload['action']
  readonly idea?: IdeaRecord | null | undefined
  readonly ideas?: readonly IdeaRecord[] | undefined
  readonly subjects?: readonly StudySubjectSummary[] | undefined
  readonly linkRecord?: KnowledgeLinkRecord | undefined
  readonly markdownExport?: MarkdownExportResult | undefined
  readonly deleteResult?: DeleteIdeaResult | undefined
  readonly workspaceNode?: WorkspaceNode | null | undefined
  readonly workspaceNodes?: readonly WorkspaceNode[] | undefined
  readonly deleteWorkspaceNodeResult?: DeleteWorkspaceNodeResult | undefined
  readonly fileReference?: WorkspaceFileReference | null | undefined
  readonly linkFileReferenceResult?: LinkFileReferenceResult | undefined
  readonly verifiedContext?: VerifiedWorkspaceContext | null | undefined
  readonly vaultDocument?: VaultDocumentRecord | null | undefined
  readonly vaultDocuments?: readonly VaultDocumentRecord[] | undefined
  readonly vaultRevision?: VaultRevisionRecord | null | undefined
  readonly vaultRevisions?: readonly VaultRevisionRecord[] | undefined
  readonly vaultErrorCode?: VaultErrorCode | undefined
  readonly errorMessage?: string | undefined
}

export interface IdeasVaultOperationResponse extends BaseProtocolMessage {
  readonly type: 'IDEAS_VAULT_RESPONSE'
  readonly requestId: string
  readonly result: IdeasVaultOperationResult
}

export type StudyGuardianRequestPayload =
  | { readonly action: 'LIST_SEMESTER_SUBJECTS' }
  | { readonly action: 'GET_SUBJECT_WORKSPACE'; readonly subjectCodeOrQuery: string }
  | {
      readonly action: 'UPDATE_SEMESTER_SUBJECT'
      readonly code: string
      readonly name?: string | undefined
      readonly credits?: number | undefined
      readonly keywords?: readonly string[] | undefined
      readonly notes?: string | undefined
    }
  | {
      readonly action: 'ADD_SUBJECT_ENTRY'
      readonly subjectCode: string
      readonly bucket: SubjectSectionBucket
      readonly title: string
      readonly originalContent: string
      readonly generatedOrEditedContent?: string | null | undefined
      readonly linkedAssignmentId?: string | null | undefined
      readonly attachmentPath?: string | null | undefined
    }
  | { readonly action: 'GET_INBOX_CONFIG' }
  | {
      readonly action: 'SET_INBOX_FOLDER'
      readonly folderPath: string
      readonly startWatcher?: boolean | undefined
      readonly maxFileSizeBytes?: number | undefined
    }
  | { readonly action: 'SCAN_INBOX'; readonly customFolderPath?: string | undefined }
  | { readonly action: 'LIST_INBOX_IMPORTS' }
  | { readonly action: 'LIST_ASSIGNMENT_DRAFTS' }
  | {
      readonly action: 'CONFIRM_ASSIGNMENT'
      readonly draftId?: string | undefined
      readonly title?: string | undefined
      readonly confirmedSubjectCode: string
      readonly confirmedDueDate: string
      readonly teacherInstructions?: string | undefined
      readonly subtasks?: readonly string[] | undefined
      readonly reminderIntervalMinutes?: number | undefined
      readonly quietHoursStart?: string | undefined
      readonly quietHoursEnd?: string | undefined
    }
  | {
      readonly action: 'LIST_ASSIGNMENTS'
      readonly subjectCode?: string | undefined
      readonly status?: StudyAssignmentStatus | undefined
      readonly unfinishedOnly?: boolean | undefined
    }
  | { readonly action: 'LIST_DUE_THIS_WEEK' }
  | {
      readonly action: 'UPDATE_PROGRESS'
      readonly assignmentId: string
      readonly progressPercent: number
    }
  | { readonly action: 'COMPLETE_ASSIGNMENT'; readonly assignmentId: string }
  | {
      readonly action: 'CONFIGURE_REMINDER'
      readonly assignmentId: string
      readonly reminderIntervalMinutes?: number | undefined
      readonly snoozedUntil?: string | null | undefined
      readonly paused?: boolean | undefined
      readonly quietHoursStart?: string | undefined
      readonly quietHoursEnd?: string | undefined
    }
  | {
      readonly action: 'EVALUATE_REMINDERS'
      readonly referenceTimeIso?: string | undefined
      readonly ignoreQuietHours?: boolean | undefined
    }
  | { readonly action: 'LIST_REMINDER_HISTORY'; readonly assignmentId?: string | undefined }
  | {
      readonly action: 'GET_SESSION_BRIEFING'
      readonly trigger?: 'APP_STARTUP' | 'WINDOWS_SESSION_ACTIVE' | undefined
    }
  | { readonly action: 'PREPARE_ANSWER_DRAFT'; readonly assignmentId: string }
  | {
      readonly action: 'SAVE_STUDY_ANSWER'
      readonly assignmentId: string
      readonly answerDraftText: string
      readonly title?: string | undefined
    }
  | {
      readonly action: 'LIST_STUDY_ANSWERS'
      readonly assignmentId?: string | undefined
      readonly subjectCode?: string | undefined
    }
  | {
      readonly action: 'CREATE_SEMESTER_SUBJECT'
      readonly code: string
      readonly name?: string | undefined
      readonly credits?: number | undefined
      readonly keywords?: readonly string[] | undefined
      readonly notes?: string | undefined
    }
  | {
      readonly action: 'APPLY_PERSONA_SETUP'
      readonly persona: PersonaArchetype
      readonly customSubjects?: readonly string[] | undefined
      readonly useSevenSubjectTemplate?: boolean | undefined
    }
  | {
      readonly action: 'TEST_INBOX_SETUP'
      readonly folderPath?: string | undefined
      readonly checkType?: 'folder_only' | 'full_scan' | undefined
    }
  | {
      readonly action: 'EXECUTE_FIRST_SUCCESS'
      readonly successAction: 'SAVE_IDEA' | 'CREATE_TASK' | 'IMPORT_ASSIGNMENT' | 'EXPLORE_SAMPLE'
      readonly title?: string | undefined
      readonly text?: string | undefined
      readonly subjectCode?: string | undefined
      readonly dueDate?: string | undefined
    }
  | { readonly action: 'RESET_ONBOARDING' }

export interface StudyGuardianOperationRequest extends BaseProtocolMessage {
  readonly type: 'STUDY_GUARDIAN_REQUEST'
  readonly requestId: string
  readonly payload: StudyGuardianRequestPayload
}

export interface StudyGuardianOperationResult {
  readonly success: boolean
  readonly action: StudyGuardianRequestPayload['action']
  readonly semesterSubjects?: readonly SemesterSubjectRecord[] | undefined
  readonly subjectRecord?: SemesterSubjectRecord | undefined
  readonly subjectWorkspace?: SubjectWorkspaceProjection | undefined
  readonly subjectEntry?: SubjectSectionEntryRecord | undefined
  readonly inboxConfig?: InboxConfigRecord | undefined
  readonly inboxScan?: InboxScanResult | undefined
  readonly inboxImports?: readonly InboxImportRecord[] | undefined
  readonly assignmentDrafts?: readonly AssignmentDraftRecord[] | undefined
  readonly assignment?: StudyAssignmentRecord | undefined
  readonly assignments?: readonly StudyAssignmentRecord[] | undefined
  readonly reminderEvaluation?: ReminderEvaluationResult | undefined
  readonly reminderHistory?: readonly AssignmentReminderRecord[] | undefined
  readonly sessionBriefing?: SessionBriefingResult | undefined
  readonly answerDraftResult?: PrepareAnswerDraftResult | undefined
  readonly studyAnswer?: StudyAnswerRecord | undefined
  readonly studyAnswers?: readonly StudyAnswerRecord[] | undefined
  readonly personaSetupResult?: PersonaSetupResult | undefined
  readonly inboxVerificationResult?: InboxVerificationResult | undefined
  readonly firstSuccessResult?: FirstSuccessResult | undefined
  readonly errorMessage?: string | undefined
}

export interface StudyGuardianOperationResponse extends BaseProtocolMessage {
  readonly type: 'STUDY_GUARDIAN_RESPONSE'
  readonly requestId: string
  readonly result: StudyGuardianOperationResult
}

export type VoicePttRequestPayload =
  | { readonly action: 'STATUS' }
  | { readonly action: 'START'; readonly userInitiated: boolean }
  | { readonly action: 'STOP'; readonly pttSessionId: string; readonly audioSampleBase64?: string | undefined }
  | { readonly action: 'CANCEL' }

export interface VoicePttRequest extends BaseProtocolMessage {
  readonly type: 'VOICE_PTT_REQUEST'
  readonly requestId: string
  readonly payload: VoicePttRequestPayload
}

export interface VoicePttOperationResult {
  readonly action: VoicePttRequestPayload['action']
  readonly statusProjection: VoiceSttStatusProjection
  readonly startResult?: PttSessionStartResult | undefined
  readonly transcriptionResult?: PttTranscriptionResult | undefined
}

export interface VoicePttResponse extends BaseProtocolMessage {
  readonly type: 'VOICE_PTT_RESPONSE'
  readonly requestId: string
  readonly result: VoicePttOperationResult
}

export type CapabilityRegistryRequestPayload =
  | { readonly action: 'LIST' }
  | {
      readonly action: 'FEEDBACK'
      readonly capabilityId: string
      readonly rating: 'POSITIVE' | 'NEGATIVE'
      readonly comment: string
    }

export interface CapabilityRegistryRequest extends BaseProtocolMessage {
  readonly type: 'CAPABILITY_REGISTRY_REQUEST'
  readonly requestId: string
  readonly payload: CapabilityRegistryRequestPayload
}

export interface CapabilityRegistryResult {
  readonly capabilities: readonly AssistantCapabilityRecord[]
  readonly proposals: readonly ImprovementProposal[]
  readonly recordedFeedback?: CapabilityFeedbackItem | undefined
}

export interface CapabilityRegistryResponse extends BaseProtocolMessage {
  readonly type: 'CAPABILITY_REGISTRY_RESPONSE'
  readonly requestId: string
  readonly result: CapabilityRegistryResult
}

export type D1MainToKernelMessage =
  | HealthRequest
  | SnapshotRequest
  | ShutdownRequest
  | D1GetOverviewRequest
  | D1GetWorkHierarchyRequest
  | D1GetTaskDetailRequest
  | D1GetExecutionRequest
  | D1GetVerificationRequest
  | D1GetApprovalQueueRequest
  | D1GetSystemRequest
  | D1GetActivityRequest
  | D1OperatorIntentRequest
  | ConfigureProviderRequest
  | DispatchModelRequest
  | ExecuteAssistantCommandRequest
  | CancelAssistantCommandRequest
  | IdeasVaultOperationRequest
  | StudyGuardianOperationRequest
  | VoicePttRequest
  | CapabilityRegistryRequest

export type D1KernelToMainMessage =
  | HelloMessage
  | HealthResponse
  | SnapshotResponse
  | ShutdownAck
  | KernelErrorMessage
  | D1GetOverviewResponse
  | D1GetWorkHierarchyResponse
  | D1GetTaskDetailResponse
  | D1GetExecutionResponse
  | D1GetVerificationResponse
  | D1GetApprovalQueueResponse
  | D1GetSystemResponse
  | D1GetActivityResponse
  | D1OperatorIntentResponse
  | D1ProjectionUpdatedNotification
  | ConfigureProviderResponse
  | DispatchModelResponse
  | ExecuteAssistantCommandResponse
  | CancelAssistantCommandResponse
  | IdeasVaultOperationResponse
  | StudyGuardianOperationResponse
  | VoicePttResponse
  | CapabilityRegistryResponse

export type MainToKernelMessage = D1MainToKernelMessage
export type KernelToMainMessage = D1KernelToMainMessage

// ─── Renderer-Facing Projections & Preload Bridge ──────────────────────────

export interface HealthProjection {
  readonly status: KernelLifecycleStatus
  readonly desktopRuntime: 'Electron'
  readonly protocolVersion: string
  readonly kernelPid: number
  readonly mainPid: number
  readonly nodeVersion: string
  readonly activeSessionCount: number
  readonly safeDiagnostic?: string
}

export interface SafeDesktopError {
  readonly code: string
  readonly message: string
}

export interface OnboardingStateProjection {
  readonly completed: boolean
  readonly completedAt?: string | undefined
  readonly step: string
  readonly operatingMode: 'DETERMINISTIC_ONLY' | 'ASSISTED'
  readonly selectedHarnesses: readonly string[]
  readonly providerConfigured: boolean
  readonly dataRoot: string
  readonly isTest?: boolean | undefined
  readonly preferences?: OnboardingPreferences | undefined
}

export interface SaveOnboardingPayload {
  readonly completed: boolean
  readonly step?: string | undefined
  readonly operatingMode?: 'DETERMINISTIC_ONLY' | 'ASSISTED' | undefined
  readonly selectedHarnesses?: readonly string[] | undefined
  readonly preferences?: OnboardingPreferences | undefined
}

export interface ConfigureProviderPayload {
  readonly providerId: 'nvidia-nim'
  readonly apiKey: string
}

export interface ConfigureProviderResult {
  readonly success: boolean
  readonly providerId: string
  readonly maskedHandle: string
  readonly status: 'METADATA_VALIDATED' | 'AUTH_REQUIRED'
}

/**
 * Allowlisted Preload API exposed on `window.portolanDesktop` and `window.gravitasDesktop`.
 * Strictly typed, zero direct Node/IPC primitive exposure.
 */
export interface PortolanDesktopBridge {
  getHealth(): Promise<HealthProjection>
  getSnapshot(): Promise<DesktopKernelSnapshot>
  getOverview(): Promise<OverviewProjection>
  getWorkHierarchy(): Promise<WorkHierarchyProjection>
  getTaskDetail(taskId: string): Promise<TaskDetailProjection | null>
  getExecution(): Promise<ExecutionProjection>
  getVerification(planId?: string): Promise<VerificationProjection | null>
  getApprovalQueue(): Promise<ApprovalQueueProjection>
  getSystem(): Promise<SystemProjection>
  getActivity(): Promise<ActivityProjection>
  submitIntent(intent: OperatorIntent): Promise<IntentResult>
  getOnboarding(): Promise<OnboardingStateProjection>
  saveOnboarding(payload: SaveOnboardingPayload): Promise<boolean>
  runDoctor(): Promise<DoctorReport>
  configureProvider(payload: ConfigureProviderPayload): Promise<ConfigureProviderResult>
  dispatchModel(payload: DesktopModelDispatchPayload): Promise<DesktopModelDispatchResult>
  dispatchSpecialist?(payload: SpecialistDispatchPayload): Promise<SpecialistDispatchResult>
  executeDeepDiscoveryWorkflow?(payload: DeepDiscoveryWorkflowPayload): Promise<DeepDiscoveryWorkflowResult>
  restartKernel(): Promise<boolean>
  requestHideWindow(): Promise<void>
  requestQuitApplication(): Promise<void>
  onKernelStatus(callback: (status: KernelLifecycleStatus) => void): () => void
  onKernelError(callback: (err: SafeDesktopError) => void): () => void
  onProjectionUpdate(callback: (projectionType: string) => void): () => void

  // V1-F-01 / V1-F-02 Floating Companion, Knowledge Hub, Voice PTT & Supervised Capabilities
  executeAssistantCommand?(payload: AssistantCommandPayload): Promise<AssistantCommandResult>
  cancelAssistantCommand?(commandId?: string): Promise<CancelAssistantCommandResult>
  saveIdea?(input: SaveIdeaInput): Promise<IdeaRecord>
  listIdeas?(filter?: KnowledgeFilterInput): Promise<readonly IdeaRecord[]>
  searchIdeas?(query: string): Promise<readonly IdeaRecord[]>
  getIdea?(id: string): Promise<IdeaRecord | null>
  updateIdea?(input: UpdateIdeaInput): Promise<IdeaRecord>
  deleteIdea?(id: string, confirmed: boolean): Promise<DeleteIdeaResult>
  completeTask?(id: string, completed: boolean): Promise<IdeaRecord>
  linkKnowledgeItems?(sourceId: string, targetId: string, relationship?: string): Promise<KnowledgeLinkRecord>
  unlinkKnowledgeItems?(sourceId: string, targetId: string): Promise<boolean>
  listKnowledgeLinks?(filter?: KnowledgeFilterInput): Promise<readonly KnowledgeLinkRecord[]>
  listStudySubjects?(): Promise<readonly StudySubjectSummary[]>
  exportKnowledgeMarkdown?(targetDirectory?: string): Promise<MarkdownExportResult>
  importKnowledgeMarkdown?(markdownContent: string): Promise<IdeaRecord>
  createWorkspaceNode?(input: CreateWorkspaceNodeInput): Promise<WorkspaceNode>
  getWorkspaceNode?(id: string): Promise<WorkspaceNode | null>
  listWorkspaceNodes?(collection?: WorkspaceCollection, includeArchived?: boolean): Promise<readonly WorkspaceNode[]>
  updateWorkspaceNode?(input: UpdateWorkspaceNodeInput): Promise<WorkspaceNode>
  moveWorkspaceNode?(id: string, newParentId: string | null): Promise<WorkspaceNode>
  archiveWorkspaceNode?(id: string, archived?: boolean): Promise<WorkspaceNode>
  deleteWorkspaceNode?(id: string, confirmed: boolean): Promise<DeleteWorkspaceNodeResult>
  linkFileReference?(input: LinkFileReferenceInput): Promise<LinkFileReferenceResult>
  getFileReference?(nodeId: string): Promise<WorkspaceFileReference | null>
  verifyFileReference?(nodeId: string): Promise<WorkspaceFileReference | null>
  relinkFileReference?(nodeId: string, newPath: string): Promise<WorkspaceFileReference>
  openFileLocation?(targetPath: string): Promise<{ success: boolean; targetPath: string }>
  resolveWorkspaceContext?(nodeId: string): Promise<VerifiedWorkspaceContext | null>
  getPathForFile?(file: File): string
  getVoiceSttStatus?(): Promise<VoiceSttStatusProjection>
  startPushToTalk?(userInitiated: boolean): Promise<PttSessionStartResult>
  stopPushToTalk?(pttSessionId: string, audioSampleBase64?: string): Promise<PttTranscriptionResult>
  cancelPushToTalk?(): Promise<VoiceSttStatusProjection>
  getAssistantCapabilities?(): Promise<CapabilityRegistryResult>
  submitCapabilityFeedback?(capabilityId: string, rating: 'POSITIVE' | 'NEGATIVE', comment: string): Promise<CapabilityRegistryResult>
  executeStudyGuardianOperation?(payload: StudyGuardianRequestPayload): Promise<StudyGuardianOperationResult>
  selectInboxFolder?(): Promise<{ readonly selected: boolean; readonly folderPath: string | null }>
  toggleCompanionWindow?(): Promise<{ visible: boolean }>
  hideCompanionWindow?(): Promise<{ visible: boolean }>
  showMainWindow?(target?: { surface: string; targetId?: string; tab?: string; assignmentId?: string }): Promise<{ visible: boolean }>
  onNavigateTarget?(callback: (target: { surface: string; targetId?: string; tab?: string; assignmentId?: string }) => void): () => void
  setTheme?(theme: 'light' | 'dark'): Promise<{ success: boolean }>
  onThemeChanged?(callback: (theme: 'light' | 'dark') => void): () => void
  openApprovedExternal?(url: string): Promise<{ readonly success: boolean; readonly url: string; readonly error?: string }>

  // Project Memory Vault (M1-A3)
  saveVaultDocument(input: SaveDocumentInput): Promise<VaultDocumentRecord>
  getVaultDocument(input: GetDocumentInput): Promise<VaultDocumentRecord | null>
  listVaultDocuments(input: ListDocumentsInput): Promise<readonly VaultDocumentRecord[]>
  listVaultRevisions(input: ListRevisionsInput): Promise<readonly VaultRevisionRecord[]>
  getVaultRevision(input: GetRevisionInput): Promise<VaultRevisionRecord | null>
  restoreVaultRevision(input: RestoreRevisionInput): Promise<VaultDocumentRecord>

  // Multi-Agent Continuity & Assisted Fallback (M2-F1 / M2-F3)
  prepareHandoffPreview?(input: PrepareHandoffPreviewInput): Promise<HandoffPreviewPayload>
  exportHandoffBundle?(input: ExportHandoffBundleInput): Promise<ExportHandoffBundleResult>
  reconcileHandoff?(input: ReconcileHandoffInput): Promise<ReconcileHandoffResult>
  getContinuityStatus?(input: GetContinuityStatusInput): Promise<ContinuityStatusResult>
  getContinuityDiff?(input: GetContinuityDiffInput): Promise<ContinuityDiffResult>
  acceptContinuation?(input: AcceptContinuationInput): Promise<AcceptContinuationResult>
  discardContinuation?(input: DiscardContinuationInput): Promise<DiscardContinuationResult>

  // Multi-Repository Workspace Discovery & Repository Binding (M3-A2)
  getWorkspaceRepositoryBinding?(input: GetRepositoryBindingInput): Promise<WorkspaceRepositoryBinding | null>
  getWorkspaceRepositoryStatus?(input: GetRepositoryStatusInput): Promise<WorkspaceRepositoryStatusResult>
  selectRepositoryFolder?(): Promise<SelectRepositoryFolderResult>
  bindWorkspaceRepository?(input: BindRepositoryInput): Promise<WorkspaceRepositoryBinding>
  relinkWorkspaceRepository?(input: RelinkRepositoryInput): Promise<RelinkRepositoryResult>
  unbindWorkspaceRepository?(input: UnbindRepositoryInput): Promise<UnbindRepositoryResult>

  // Task Context Preview & Export (M3-C2-B1)
  previewTaskContext?(input: PreviewTaskContextInput): Promise<PreviewTaskContextResult>
  exportTaskBrief?(input: ExportTaskBriefInput): Promise<ExportTaskBriefResult>

  // Local Ollama Streaming (Review 008 / 009)
  readonly ollama?: OllamaBridgeApi

  // Course Document Ingestion & Search Foundation (REBASE-IMPLEMENTATION-001)
  createCourse?(input: CreateCourseInput): Promise<CourseRecord>
  listCourses?(): Promise<CourseRecord[]>
  getCourse?(id: string): Promise<CourseRecord | null>
  deleteCourse?(id: string): Promise<boolean>
  ingestCourseDocument?(input: IngestDocumentInput): Promise<DocumentIngestionResult>
  listCourseDocuments?(courseId?: string): Promise<CourseDocumentRecord[]>
  getCourseDocument?(id: string): Promise<CourseDocumentRecord | null>
  readDocumentBinary?(documentId: string): Promise<{ success: boolean; data?: Uint8Array; error?: string }>
  deleteCourseDocument?(id: string): Promise<boolean>
  searchCourseDocuments?(input: SearchDocumentsInput): Promise<CourseSearchResult>

  // Assignment Breaker Engine & Grounded Analysis (REBASE-IMPLEMENTATION-002)
  analyzeAssignment?(input: AnalyzeAssignmentInput): Promise<AssignmentAnalysisResult>
  getAssignmentAnalysis?(documentId: string): Promise<AssignmentAnalysis | null>
  deleteAssignmentAnalysis?(documentId: string): Promise<boolean>

  // First Student Workflow — Courses, Assignment Breakdown & Milestones (REBASE-IMPLEMENTATION-003)
  updateCourse?(id: string, updates: UpdateCourseInput): Promise<CourseRecord>
  listCoursesWithStats?(): Promise<CourseWithStats[]>
  pickPdfFile?(): Promise<FilePickerResult>
  getDocumentChunks?(documentId: string): Promise<DocumentChunkRecord[]>
  saveAssignmentPlan?(input: SaveAssignmentPlanInput): Promise<StudentAssignmentPlan>
  getAssignmentPlan?(documentId: string): Promise<StudentAssignmentPlan | null>
  deleteAssignmentPlan?(documentId: string): Promise<boolean>

  // Socratic Tutor & Contextual Progressive Assistance (REBASE-IMPLEMENTATION-005)
  queryTutor?(input: TutorQueryInput): Promise<TutorQueryResult>
  cancelTutorQuery?(requestId: string): Promise<boolean>

  // Personal Academic Environment (G3-PERSONAL-ACADEMIC-ENVIRONMENT-001)
  discoverAcademicSubjects?(customRoots?: string[]): Promise<DiscoveredAcademicSubject[]>
  linkCourseFolder?(courseId: string, folderPath: string): Promise<CourseRecord>

  // Personal Library Subsystem (G3-PERSONAL-LIBRARY-IMPLEMENTATION-001)
  readonly library?: LibraryBridgeApi

  // Unified Search (Phase 4)
  searchUnified?(query: UnifiedSearchQuery): Promise<UnifiedSearchResult>

  // Recent Activity & Resume Workflow (Phase 5)
  recordActivity?(input: RecordActivityInput): Promise<RecentActivityItem>
  listRecentActivity?(limit?: number): Promise<RecentActivityItem[]>
  getResumeLearningContext?(): Promise<ResumeLearningContext>

  // Knowledge Discovery & Suggestions (Phase 2-4)
  discoverTopics?(options?: { minOccurrences?: number; courseId?: string }): Promise<DiscoveredTopic[]>
  listDiscoveredTopics?(category?: TopicCategory): Promise<DiscoveredTopic[]>
  generateConnectionSuggestions?(options?: { minConfidence?: number; courseId?: string }): Promise<ConnectionSuggestion[]>
  listConnectionSuggestions?(filter?: ListSuggestionsFilter): Promise<ConnectionSuggestion[]>
  acceptConnectionSuggestion?(id: string, customRelationship?: string): Promise<{ success: boolean; linkId?: string; error?: string }>
  dismissConnectionSuggestion?(id: string): Promise<{ success: boolean; error?: string }>
  getCrossCourseConcepts?(): Promise<CrossCourseConcept[]>

  // Learning Sessions & Socratic Tutoring (Work Loop 010)
  createLearningSession?(input: CreateSessionInput): Promise<LearningSessionRecord>
  getLearningSession?(id: string): Promise<LearningSessionRecord | null>
  listLearningSessions?(filter?: { courseId?: string; status?: LearningSessionStatus; limit?: number }): Promise<LearningSessionRecord[]>
  updateLearningSession?(id: string, input: UpdateSessionInput): Promise<LearningSessionRecord | null>
  deleteLearningSession?(id: string): Promise<boolean>
  getLearningSessionMessages?(sessionId: string): Promise<LearningSessionMessageRecord[]>
  queryLearningSession?(input: QuerySessionInput): Promise<QuerySessionResult>
  saveSessionNote?(input: SaveSessionNoteInput): Promise<{ success: boolean; noteId: string }>

  // Data Sovereignty & Backup (Work Loop 012)
  backupDatabase?(targetDirectory?: string): Promise<DatabaseBackupResult>
  restoreDatabase?(backupPath: string, options?: { verifyManifest?: boolean; manifestPath?: string }): Promise<DatabaseRestoreResult>

  // Local Profiles & Personal Compass (Product Evolution 016)
  listLocalProfiles?(): Promise<readonly import('@gravitas/core').LocalProfileRecord[]>
  getActiveLocalProfile?(): Promise<import('@gravitas/core').LocalProfileRecord>
  createLocalProfile?(input: { displayName: string; avatarColor?: string }): Promise<import('@gravitas/core').LocalProfileRecord>
  switchLocalProfile?(profileId: string): Promise<import('@gravitas/core').LocalProfileRecord>
  getPersonalCompass?(): Promise<import('./compass/personalCompassStorage.js').PersonalCompassProfile>
  savePersonalCompass?(input: import('./compass/personalCompassStorage.js').SavePersonalCompassInput): Promise<import('./compass/personalCompassStorage.js').PersonalCompassProfile>
  resetPersonalCompass?(section: import('./compass/personalCompassStorage.js').CompassResetSection): Promise<import('./compass/personalCompassStorage.js').PersonalCompassProfile>
  exportPersonalCompass?(): Promise<string>
  getLocalAiStatus?(): Promise<{
    readonly daemonAvailable: boolean
    readonly models: readonly string[]
    readonly configuredModel: string
    readonly error?: string
  }>

  // FSRS Spaced Repetition Flashcards
  listFlashcards?(filter?: { subject?: string; courseId?: string }): Promise<import('./flashcards/flashcardService.js').FlashcardRecord[]>
  listDueFlashcards?(): Promise<import('./flashcards/flashcardService.js').FlashcardRecord[]>
  createFlashcard?(input: import('./flashcards/flashcardService.js').CreateFlashcardInput): Promise<import('./flashcards/flashcardService.js').FlashcardRecord>
  editFlashcard?(id: string, updates: import('./flashcards/flashcardService.js').EditFlashcardInput): Promise<import('./flashcards/flashcardService.js').FlashcardRecord>
  reviewFlashcard?(id: string, rating: import('./flashcards/flashcardService.js').FlashcardRating): Promise<import('./flashcards/flashcardService.js').FlashcardReviewResult>
  deleteFlashcard?(id: string): Promise<boolean>

  // Opt-In Local PDF OCR
  ocrReindexDocument?(documentId: string): Promise<{ success: boolean; extractedChars: number; status: string; errorMessage?: string }>

  // Learning Evidence Engine (Phase 2)
  listSkillEvidence?(): Promise<readonly import('@portolan/domain').SkillEvidenceSummary[]>
  listSkillAbilities?(skillId?: string): Promise<readonly import('@portolan/domain').DemonstratedAbility[]>
  recordEvidenceAttempt?(input: import('@portolan/domain').DemonstratedAbility): Promise<{ inserted: boolean; id: string }>
  overrideSkillEvidence?(input: {
    skillId: string
    overriddenLevel: import('@portolan/domain').LearningEvidenceLevel
    reason: string
  }): Promise<import('@portolan/domain').EvidenceOverrideRecord>
  revertEvidenceOverride?(overrideId: string): Promise<boolean>

  // Daily Compass (Phase 2 Slice 3 + Phase 7 Slice 3)
  getDailyCompass?(options?: {
    availableMinutesToday?: number
  }): Promise<import('@portolan/domain').DailyCompassSummary>
  setDailyCompassDisposition?(
    itemId: string,
    disposition: import('@portolan/domain').CompassDisposition
  ): Promise<Record<string, import('@portolan/domain').CompassDisposition>>

  // Mode 3 BYOK AI Gateway (Phase 2 Slice 5)
  getByokAiStatus?(): Promise<readonly import('@portolan/domain').AiProviderHealth[]>
  configureByokAiProvider?(input: {
    providerId: string
    apiKey?: string
    consentGranted?: boolean
  }): Promise<{ providerId: string; consentGranted: boolean; hasCredential: boolean }>
  clearByokAiProvider?(providerId: string): Promise<boolean>

  // Phase 11B & 11C — Unified Production AI Gateway & Sign in with ChatGPT
  aiGetState?(): Promise<{
    settings: import('@portolan/domain').AiProviderProfileSettings
    providers: readonly import('@portolan/domain').AiProviderHealth[]
    usageSummary: import('@portolan/domain').AiUsageSummary
    siwcStatus: import('@gravitas/gateways').SiwcPublicStatus
    safeStorageAvailable: boolean
  }>
  aiUpdateSettings?(input: {
    activeProviderId?: import('@portolan/domain').AiProviderId
    activeModelId?: string
    monthlySpendLimitUsd?: number | null
    sessionSpendLimitUsd?: number | null
    allowExplicitFallback?: boolean
    consentByProvider?: Partial<Record<import('@portolan/domain').AiProviderId, boolean>>
  }): Promise<import('@portolan/domain').AiProviderProfileSettings>
  aiSetConsent?(providerId: import('@portolan/domain').AiProviderId, granted: boolean): Promise<import('@portolan/domain').AiProviderProfileSettings>
  aiConfigureByok?(input: {
    providerId: string
    apiKey?: string
    consentGranted?: boolean
  }): Promise<{ providerId: string; consentGranted: boolean; hasCredential: boolean; safeStorageAvailable: boolean }>
  aiClearByok?(providerId: string): Promise<boolean>
  aiTestConnection?(providerId: import('@portolan/domain').AiProviderId): Promise<{
    providerId: import('@portolan/domain').AiProviderId
    ok: boolean
    message: string
    health: import('@portolan/domain').AiProviderHealth
  }>
  aiSiwcConnect?(): Promise<import('@gravitas/gateways').SiwcPublicStatus>
  aiSiwcDisconnect?(): Promise<import('@gravitas/gateways').SiwcPublicStatus>
  aiSiwcRefresh?(): Promise<import('@gravitas/gateways').SiwcPublicStatus>
  aiUsageList?(limit?: number): Promise<{
    summary: import('@portolan/domain').AiUsageSummary
    recent: readonly import('@portolan/domain').AiUsageRecord[]
  }>
  aiSetMultimodalConsent?(granted: boolean): Promise<import('@portolan/domain').AiProviderProfileSettings>
  aiAnalyzeMultimodal?(input: {
    prompt: string
    images: readonly {
      mimeType: 'image/png' | 'image/jpeg' | 'image/webp'
      dataBase64: string
      label?: string
    }[]
    providerId?: import('@portolan/domain').AiProviderId
    modelId?: string
    multimodalConsent?: boolean
    documentId?: string
    pageNumber?: number
  }): Promise<import('@portolan/domain').AiResponse & { documentId?: string; pageNumber?: number }>
  dsaGetCurriculum?(): Promise<any>
  dsaGetDraft?(problemId: string): Promise<{ code: string | null }>
  dsaSaveDraft?(problemId: string, code: string): Promise<{ ok: boolean }>
  dsaRunCode?(problemId: string, code: string, timeoutMs?: number, trustedLocalCodeOptIn?: boolean): Promise<any>
  dsaSubmitAttempt?(input: {
    problemId: string
    code: string
    assistanceLevel: number
    trustedLocalCodeOptIn?: boolean
  }): Promise<any>
  dsaGetDisclosure?(problemId: string): Promise<any>
  dsaRecordDisclosure?(input: {
    problemId: string
    assistanceLevel: number
    hintsRevealed?: number
    solutionRevealed?: boolean
  }): Promise<any>
  dsaListAttempts?(problemId?: string): Promise<any[]>
  dsaListMistakes?(): Promise<any[]>
  dsaListReviews?(): Promise<{ due: any[]; all: any[] }>
  dsaReviewFsrs?(problemId: string, title: string, grade: 1 | 2 | 3 | 4): Promise<any>
  dsaListExternal?(): Promise<any[]>
  dsaSaveExternal?(input: any): Promise<any>
  dsaDeleteExternal?(id: string): Promise<{ ok: boolean }>
  dsaFetchCodeforces?(handle: string): Promise<any[]>

  // ── Project Studio (Phase 4) ──
  projectsDiscover?(input?: {
    disciplineFilter?: string
    targetDifficulty?: string
    budgetConstraint?: 'ZERO' | 'LOW' | 'FLEXIBLE'
  }): Promise<any>
  projectsList?(): Promise<{ projects: any[]; rescue: any[] }>
  projectsGet?(projectId: string): Promise<any>
  projectsCreateFromDossier?(input: {
    dossierId: string
    variation?: 'LEARNING' | 'PORTFOLIO' | 'AMBITIOUS'
    provenance?: 'INDEPENDENT' | 'MENTORED' | 'CODE_GEN_ASSISTED'
  }): Promise<any>
  projectsCreateCustom?(input: {
    title: string
    discipline?: string
    difficulty?: string
    problemSummary?: string
    provenance?: string
  }): Promise<any>
  projectsCompleteMilestone?(input: {
    projectId: string
    milestoneId: string
    evidenceRef: string
    manualVerificationConfirmed: boolean
    aiAssistedOnly?: boolean
  }): Promise<any>
  projectsRecordRetrospective?(input: {
    projectId: string
    whatWorked: string
    whatBroke: string
    architecturalLessons: string
    nextTimeChange: string
  }): Promise<any>
  projectsDelete?(projectId: string): Promise<{ deleted: boolean }>
  projectsMentorStart?(input: {
    projectId: string
    mode: 'MENTORSHIP' | 'CONSULTING'
    problemStatement: string
    discipline: string
    usersAndConstraints?: string[]
  }): Promise<any>
  projectsMentorAdvance?(input: Record<string, unknown>): Promise<any>
  projectsAdrRevise?(input: {
    projectId: string
    adrId: string
    newApproach: string
    trigger: string
    reasoning: string
  }): Promise<any>
  projectsRepoIndex?(projectId: string, repoPath: string): Promise<any>
  projectsRepoCancel?(projectId: string): Promise<{ cancelled: boolean }>
  projectsRepoLearn?(projectId: string): Promise<any>
  projectsDefenseQuestions?(projectId: string, difficulty?: string): Promise<any[]>
  projectsDefenseAssess?(projectId: string, questionId: string, responseText: string): Promise<any>
  projectsPortfolioGet?(projectId: string): Promise<any>
  projectsPortfolioSaveNotes?(projectId: string, notes: string): Promise<{ ok: boolean }>

  // ── Opportunity Radar (Phase 5) ──
  radarListOpportunities?(filter?: { kind?: string; search?: string; eligibility?: string }): Promise<{ items: any[] }>
  radarGetOpportunity?(opportunityId: string): Promise<any>
  radarImportEnvelope?(jsonText: string): Promise<{ addedCount: number; mergedCount: number; totalCount: number }>
  radarImportManual?(input: {
    title: string
    organizer?: string
    kind?: string
    url: string
    summary?: string
    deadlineIso?: string
    deadlineTimezone?: string
    locationText?: string
    isRemote?: boolean
    compensationOrPrize?: string
    requiredSkills?: string[]
    tags?: string[]
  }): Promise<any>
  radarExportEnvelope?(): Promise<any>
  radarListSources?(): Promise<{ config: any; health: any }[]>
  radarSaveSource?(input: {
    id?: string
    name: string
    kind: string
    url: string
    enabled?: boolean
    rateLimitMs?: number
    defaultOpportunityKind?: string
  }): Promise<{ config: any; health: any }>
  radarToggleSource?(sourceId: string, enabled: boolean): Promise<{ config: any; health: any }>
  radarSyncSources?(sourceId?: string): Promise<any[]>
  radarCancelSync?(): Promise<boolean>
  radarUpdateApplication?(input: {
    opportunityId: string
    status?: string
    confirmedByUser?: boolean
    notes?: string
    nextActionDateIso?: string
    checklist?: { id: string; label: string; completed: boolean }[]
  }): Promise<any>
  radarExportIcs?(opportunityId: string): Promise<string>
  radarSaveHackathonWorkspace?(workspace: any): Promise<any>
  radarExportHackathonBrief?(opportunityId: string): Promise<string>
  radarBuildRoadmap?(input: {
    opportunityId?: string
    targetTitle?: string
    targetKind?: string
    targetDateIso?: string
    requiredSkills?: string[]
  }): Promise<any>
  radarSaveRoadmap?(roadmap: any): Promise<any>
  radarListRoadmaps?(): Promise<any[]>
  radarCareerFoundations?(): Promise<any>

  // ── Phase 6: Portolan Career ──────────────────────────────────────────────
  careerOverview?(): Promise<any>
  careerRecommendRoles?(input?: {
    interests?: string[]
    academicYear?: string
    discipline?: string
    weeklyHours?: number
  }): Promise<any[]>
  careerBuildRoadmap?(input: {
    roleId: string
    goalKind?: string
    targetTimeline?: string
    weeklyHours?: number
    notes?: string
  }): Promise<any>
  careerSaveRoadmap?(input: { goal?: any; roadmap: any }): Promise<any>
  careerPauseResumeRoadmap?(roadmapId: string, action?: 'PAUSE' | 'RESUME'): Promise<any>
  careerUpdateMilestoneStatus?(roadmapId: string, milestoneId: string, status: string): Promise<any>
  careerSaveClaim?(input: {
    id?: string
    section?: string
    statement: string
    provenance?: string
    sourceRef?: string
    verifiedByStudent?: boolean
    reason?: string
  }): Promise<any>
  careerConfirmClaim?(claimId: string): Promise<any>
  careerDeleteClaim?(claimId: string): Promise<{ deleted: boolean }>
  careerImportVerifiedClaims?(): Promise<{ importedCount: number; skippedCount: number; claims: any[] }>
  careerUntrustedPreviewImport?(rawContent: string, format: string): Promise<any>
  careerCommitImportedClaims?(claims: any[], confirmedByStudent: boolean): Promise<any[]>
  careerSaveResumeVersion?(input?: {
    label?: string
    templateId?: string
    targetRoleTitle?: string
    opportunityId?: string
    claimIds?: string[]
    notes?: string
  }): Promise<any>
  careerExportJsonResume?(versionId?: string): Promise<any>
  careerExportPdfResume?(input?: {
    versionId?: string
    templateId?: string
    fileName?: string
    includeUnverified?: boolean
  }): Promise<any>
  careerAnalyzeJobAlignment?(input: {
    opportunityId?: string
    roleTitle?: string
    companyName?: string
    jobDescriptionText?: string
  }): Promise<any>
  careerApproveTailoringDiff?(input: {
    label?: string
    roleTitle?: string
    opportunityId?: string
    approvedEntries: { claimId: string; proposedStatement: string; approved: boolean }[]
  }): Promise<any>
  careerInterviewCatalog?(): Promise<any>
  careerInterviewStart?(input: {
    roleId?: string
    mode: string
    practiceMode: string
    questionCount?: number
  }): Promise<any>
  careerInterviewSubmitAnswer?(input: {
    sessionId: string
    questionId: string
    responseText: string
    assistanceLevel?: number
  }): Promise<any>
  careerRunSqlExercise?(exerciseId: string, studentSql: string): Promise<any>

  // Phase 7: Universal Companion & Personal Memory
  companionQuery?(input: {
    query: string
    maxItems?: number
    maxChars?: number
    destination?: import('@portolan/domain').PromptDestination
    allowAiSynthesis?: boolean
  }): Promise<any>
  companionGetState?(input?: {
    focusNodeId?: string
    maxDepth?: number
    maxNodes?: number
    includeInferred?: boolean
  }): Promise<any>
  companionSaveMemory?(input: {
    id?: string
    category: import('@portolan/domain').PersonalMemoryCategory
    content: string
    scope?: import('@portolan/domain').PersonalMemoryScope
    sensitivity?: import('@portolan/domain').PersonalMemorySensitivity
    retentionPolicy?: import('@portolan/domain').PersonalMemoryRetentionPolicy
    sourceRef?: string
    disabled?: boolean
  }): Promise<import('@portolan/domain').PersonalMemoryRecord>
  companionCorrectMemory?(input: {
    id: string
    content: string
    category?: import('@portolan/domain').PersonalMemoryCategory
    scope?: import('@portolan/domain').PersonalMemoryScope
  }): Promise<import('@portolan/domain').PersonalMemoryRecord | null>
  companionDeleteMemory?(id: string): Promise<{ deleted: boolean }>
  companionToggleMemoryCategory?(
    category: import('@portolan/domain').PersonalMemoryCategory,
    disabled: boolean
  ): Promise<{ category: import('@portolan/domain').PersonalMemoryCategory; disabled: boolean; updatedAt: string }>
  companionClearTempMemory?(): Promise<{ clearedCount: number }>
  companionExportMemories?(): Promise<{
    exportedAt: string
    memories: readonly import('@portolan/domain').PersonalMemoryRecord[]
    disabledCategories: readonly import('@portolan/domain').PersonalMemoryCategory[]
  }>
  companionRespondCollision?(
    collisionId: string,
    decision: 'ACCEPTED' | 'DISMISSED'
  ): Promise<import('@portolan/domain').KnowledgeCollision | null>
  companionRunWorkflow?(
    kind: 'EXAM_PREP' | 'THEORY_TO_PROJECT' | 'OPPORTUNITY_PREP' | 'RESUME_TO_INTERVIEW' | 'WEEKLY_REFLECTION',
    params?: Record<string, unknown>
  ): Promise<any>
  companionExecuteTool?(input: {
    toolId: string
    userApproved?: boolean
    externalConsentGranted?: boolean
    requestedByModel?: boolean
    args?: Record<string, unknown>
  }): Promise<{
    executed: boolean
    decision: import('@portolan/domain').ToolAuthorizationDecision
    result?: unknown
  }>
  academicParseSyllabusPreview?(input: {
    rawText: string
    courseCode?: string
    courseName?: string
    university?: string
    programme?: string
    semester?: string
  }): Promise<import('@portolan/domain').SyllabusImportPreview>
  academicSaveSyllabus?(syllabus: import('@portolan/domain').UniversitySyllabus): Promise<import('@portolan/domain').UniversitySyllabus>
  academicListSyllabi?(): Promise<import('@portolan/domain').UniversitySyllabus[]>
  academicDeleteSyllabus?(id: string): Promise<{ deleted: boolean }>
  academicBuildUnitPlan?(syllabusId: string, unitNumber: number): Promise<import('@portolan/domain').UnitStudySequence>
  academicDiscoverResources?(input: {
    discoveryId?: string
    sourceKind: import('@portolan/domain').ResourceSourceKind
    target: string
    allowedLocalRoot?: string
  }): Promise<import('@portolan/domain').ResourceImportPreview>
  academicCancelDiscovery?(discoveryId?: string): Promise<{ cancelled: boolean }>
  academicApproveResources?(input: {
    items: import('@portolan/domain').DiscoveredResourceItem[]
    courseId?: string
    indexLocalFiles?: boolean
  }): Promise<{ saved: import('@portolan/domain').DiscoveredResourceItem[]; duplicateCount: number }>
  academicListResources?(): Promise<import('@portolan/domain').DiscoveredResourceItem[]>
  academicDeleteResource?(id: string): Promise<{ deleted: boolean }>
  academicGdriveStatus?(): Promise<any>
  academicGdriveConnect?(input?: { accountHint?: string; liveAuthorized?: boolean }): Promise<any>
  academicGdriveRevoke?(): Promise<any>
  academicGdriveOauthStart?(input: { clientId: string; accountHint?: string }): Promise<any>
  academicImportResourcePack?(input: { pack: unknown; approved?: boolean; courseId?: string }): Promise<any>
  academicPyqParseImport?(input: {
    rawText: string
    title?: string
    courseCode?: string
    examYear?: string
    semester?: string
    sourceRef?: string
    syllabusId?: string
    save?: boolean
  }): Promise<{ paper: import('@portolan/domain').PyqPaper; frequency: import('@portolan/domain').PyqTopicFrequency[] }>
  academicPyqList?(): Promise<{
    papers: import('@portolan/domain').PyqPaper[]
    frequency: import('@portolan/domain').PyqTopicFrequency[]
    practice: { practicePrompts: import('@portolan/domain').PyqPracticePrompt[]; flashcards: any[] }
  }>
  academicPyqCorrectQuestion?(input: {
    paperId: string
    questionId: string
    text?: string
    marks?: number | null
    unitNumber?: number | null
    unitTitle?: string
  }): Promise<{ paper: import('@portolan/domain').PyqPaper; frequency: import('@portolan/domain').PyqTopicFrequency[] }>
  academicPyqDelete?(id: string): Promise<{ deleted: boolean }>
  academicPyqGenerateFlashcards?(input?: { unitNumber?: number; topic?: string }): Promise<{ createdCount: number }>
  academicRescueGet?(): Promise<any>
  academicRescueSave?(input: { enabled: boolean; paused?: boolean; exams: any[] }): Promise<any>
}

/** Legacy alias for backward compatibility across existing tests and components */
export type GravitasDesktopBridge = PortolanDesktopBridge

// ── Multi-Agent Continuity Contracts (M2-F1) ──

export interface HandoffUntrackedFile {
  readonly path: string
  readonly sha256: string
}

export interface HandoffVaultSlice {
  readonly docType: CanonicalVaultDocType
  readonly revisionNumber: number
  readonly contentSha256: string
  readonly content: string
}

export interface GravitasHandoffManifest {
  readonly schemaVersion: 'gravitas.handoff.v1'
  readonly manifestId: string
  readonly createdAt: string
  readonly expiresAt?: string | undefined
  readonly project: {
    readonly projectNodeId: string
    readonly projectTitle: string
    readonly repositoryRoot: string
    readonly activeBranch: string
  }
  readonly milestone: {
    readonly milestoneId: string
    readonly authorizedObjective: string
    readonly priorTaskId: string
    readonly sourceAgentId: string
    readonly sourceRoleId: string
    readonly interruptionReason: ContinuityInterruptionReason
  }
  readonly verifiedFacts: {
    readonly baseSha: string
    readonly headSha: string
    readonly workingTreeClean: boolean
    readonly stagedDiffSha256: string | null
    readonly unstagedDiffSha256: string | null
    readonly untrackedFiles: readonly HandoffUntrackedFile[]
    readonly compositeTreeHash: string
    readonly lastPassedVerificationPlanId?: string | undefined
    readonly lastPassedReceiptId?: string | undefined
  }
  readonly agentClaims: readonly {
    readonly claimId: string
    readonly reportingAgentId: string
    readonly statement: string
    readonly unverifiedRationale: string
  }[]
  readonly unresolvedAssumptions: readonly {
    readonly assumptionId: string
    readonly category: string
    readonly description: string
    readonly blockerSeverity: string
  }[]
  readonly boundaries: {
    readonly allowedPaths: readonly string[]
    readonly forbiddenPaths: readonly string[]
    readonly networkAccessPermitted: boolean
    readonly maxByteMutationBudget: number
    readonly requiredVerificationPlanId: string
  }
  readonly nextAction: {
    readonly goalStatement: string
    readonly targetTaskId: string
    readonly exactNextRecommendedAction: string
    readonly verificationCommands: readonly string[]
    readonly stopConditions: readonly string[]
  }
  readonly vaultSlices: readonly HandoffVaultSlice[]
  readonly integrity: {
    readonly manifestSha256: string
    readonly fileHashes: Record<string, string>
  }
}

export type ContinuityInterruptionReason =
  | 'RATE_LIMIT_EXCEEDED'
  | 'SESSION_EXPIRED'
  | 'MODEL_UNAVAILABLE'
  | 'OWNER_MANUAL_SWITCH'
  | 'UNFINISHED_CHECKPOINT'

export interface HandoffPreviewPayload {
  readonly manifest: GravitasHandoffManifest
  readonly stateToken: string
  readonly previewNonce: string
  readonly redactedManifestJson: string
  readonly promptText: string
  readonly codebuffKnowledgeMd: string
  readonly bundleDestinationPath: string
  readonly recommendedLaunchCommand: string
  readonly warnings: readonly string[]
  readonly fileInventory: readonly {
    readonly path: string
    readonly sizeBytes: number
    readonly sha256: string
  }[]
}

export interface PrepareHandoffPreviewInput {
  readonly projectNodeId: string
  readonly milestoneId?: string | undefined
  readonly interruptionReason?: ContinuityInterruptionReason | undefined
  readonly targetProvider?: 'freebuff' | 'codebuff' | 'generic' | undefined
  readonly allowedPaths?: readonly string[] | undefined
  readonly targetGoal?: string | undefined
}

export interface ExportHandoffBundleInput {
  readonly projectNodeId: string
  readonly stateToken: string
  readonly previewNonce: string
  readonly manifest: GravitasHandoffManifest
  readonly targetProvider?: 'freebuff' | 'codebuff' | 'generic' | undefined
}

export interface ExportHandoffBundleResult {
  readonly success: boolean
  readonly manifestId: string
  readonly bundleDirectory: string
  readonly filesWritten: readonly string[]
  readonly launchSnippet: string
  readonly exportedAt: string
}

export interface ReconcileHandoffInput {
  readonly projectNodeId: string
  readonly manifestId: string
}

export interface ReconcileHandoffResult {
  readonly success: boolean
  readonly manifestId: string
  readonly baselineMatch: boolean
  readonly modifiedFiles: readonly string[]
  readonly unexpectedChanges: readonly string[]
  readonly passedVerification: boolean
  readonly receiptId?: string | undefined
  readonly snapshotDigest?: string | undefined
  readonly receiptHmac?: string | undefined
  readonly message: string
}

export interface ActiveHandoffSummary {
  readonly manifestId: string
  readonly createdAt: string
  readonly milestoneId: string
  readonly authorizedObjective: string
  readonly targetProvider: string
  readonly allowedPaths: readonly string[]
  readonly headSha: string
  readonly baseSha: string
  readonly isDrifted: boolean
  readonly hasReceipt: boolean
  readonly receiptId?: string | undefined
  readonly snapshotDigest?: string | undefined
  readonly requiresReverification?: boolean | undefined
}

export interface GetContinuityStatusInput {
  readonly projectNodeId: string
}

export interface ContinuityStatusResult {
  readonly projectNodeId: string
  readonly isEligible: boolean
  readonly activeBranch: string
  readonly currentHeadSha: string
  readonly workingTreeClean: boolean
  readonly modifiedFilesCount: number
  readonly hasActiveHandoff: boolean
  readonly activeHandoff?: ActiveHandoffSummary | undefined
  readonly warnings: readonly string[]
}

export interface GetContinuityDiffInput {
  readonly projectNodeId: string
  readonly manifestId: string
}

export interface ContinuityFileDiff {
  readonly path: string
  readonly status: 'MODIFIED' | 'ADDED' | 'DELETED' | 'UNTRACKED' | 'RENAMED'
  readonly isBinary: boolean
  readonly isTruncated: boolean
  readonly oldSizeBytes?: number | undefined
  readonly newSizeBytes?: number | undefined
  readonly diffText: string
}

export interface ContinuityDiffResult {
  readonly success: boolean
  readonly manifestId: string
  readonly projectNodeId: string
  readonly currentHeadSha: string
  readonly isVerifiedSnapshot: boolean
  readonly snapshotDigest?: string | undefined
  readonly verifiedSnapshotDigest?: string | undefined
  readonly requiresReverification?: boolean | undefined
  readonly files: readonly ContinuityFileDiff[]
  readonly totalFilesCount: number
  readonly isAggregateTruncated: boolean
  readonly warnings: readonly string[]
  readonly error?: string | undefined
}

export type ContinuityDecisionState = 'ISSUED' | 'CONSUMED_ACCEPTED' | 'CONSUMED_DISCARDED'

export interface AcceptContinuationInput {
  readonly projectNodeId: string
  readonly manifestId: string
  readonly receiptId: string
  readonly confirmationToken?: string | undefined
}

export interface AcceptContinuationResult {
  readonly success: boolean
  readonly manifestId: string
  readonly receiptId: string
  readonly projectNodeId: string
  readonly snapshotDigest: string
  readonly state: 'CONSUMED_ACCEPTED'
  readonly decidedAt: string
  readonly codeApplied: false
  readonly message: string
}

export interface DiscardContinuationInput {
  readonly projectNodeId: string
  readonly manifestId: string
  readonly receiptId?: string | undefined
  readonly confirmationToken?: string | undefined
}

export interface DiscardContinuationResult {
  readonly success: boolean
  readonly manifestId: string
  readonly receiptId?: string | undefined
  readonly projectNodeId: string
  readonly state: 'CONSUMED_DISCARDED'
  readonly decidedAt: string
  readonly codeApplied: false
  readonly message: string
}

// ── Multi-Repository Workspace Discovery & Repository Binding Contracts (M3-A2) ──

export interface WorkspaceRepositoryBinding {
  readonly id: string
  readonly projectNodeId: string
  readonly repoPath: string
  readonly canonicalRoot: string
  readonly gitCommonDir: string
  readonly initialHeadSha: string
  readonly activeBranch: string
  readonly boundAt: string
  readonly lastSyncedAt: string
}

export interface ValidatedRepoContext {
  readonly bindingId: string
  readonly projectNodeId: string
  readonly repoPath: string
  readonly canonicalRoot: string
  readonly gitCommonDir: string
  readonly initialHeadSha: string
  readonly activeBranch: string
  readonly currentHeadSha: string
  readonly isClean?: boolean | undefined
}

export interface ContinuityAssessmentResult {
  readonly isSafeForLifecycleChange: boolean
  readonly canRelinkOrUnbind?: boolean | undefined
  readonly reason?: string | undefined
  readonly code?: string | undefined
  readonly activeHandoffsCount: number
  readonly pendingReceiptsCount: number
  readonly consumedDecisionsCount: number
  readonly orphanedReceiptsCount: number
  readonly activeHandoffCount?: number | undefined
  readonly issuedReceiptCount?: number | undefined
  readonly consumedDecisionCount?: number | undefined
  readonly orphanedReceiptCount?: number | undefined
  readonly warnings?: string[] | undefined
}

export interface GetRepositoryBindingInput {
  readonly projectNodeId: string
}

export interface GetRepositoryStatusInput {
  readonly projectNodeId: string
}

export interface WorkspaceRepositoryStatusResult {
  readonly bound: boolean
  readonly projectNodeId: string
  readonly status?: 'BOUND' | 'STALE' | 'INVALID' | 'UNBOUND' | undefined
  readonly repoPath?: string | undefined
  readonly canonicalRoot?: string | undefined
  readonly activeBranch?: string | undefined
  readonly headSha?: string | undefined
  readonly isClean?: boolean | undefined
  readonly warnings: readonly string[]
  readonly error?: string | undefined
}

export interface SelectRepositoryFolderResult {
  readonly selected: boolean
  readonly folderPath: string | null
  readonly canonicalPath?: string | undefined
  readonly activeBranch?: string | undefined
  readonly headSha?: string | undefined
  readonly isClean?: boolean | undefined
  readonly canceled?: boolean | undefined
  readonly error?: string | undefined
  readonly code?: string | undefined
}

export interface BindRepositoryInput {
  readonly projectNodeId: string
  readonly repoPath: string
}

export interface RelinkRepositoryInput {
  readonly projectNodeId: string
  readonly newRepoPath: string
}

export interface RelinkRepositoryResult {
  readonly success: boolean
  readonly projectNodeId: string
  readonly previousRepoPath?: string | undefined
  readonly newRepoPath?: string | undefined
  readonly canonicalRoot?: string | undefined
  readonly canceled?: boolean | undefined
  readonly blocked?: boolean | undefined
  readonly code?: string | undefined
  readonly message?: string | undefined
}

export interface UnbindRepositoryInput {
  readonly projectNodeId: string
  readonly confirmed?: boolean | undefined
}

export interface UnbindRepositoryResult {
  readonly success: boolean
  readonly projectNodeId: string
  readonly previousRepoPath?: string | undefined
  readonly canceled?: boolean | undefined
  readonly blocked?: boolean | undefined
  readonly code?: string | undefined
  readonly message?: string | undefined
}

// ── Task Context Preview & Export Contracts (M3-C2-B1) ──

export interface PreviewTaskContextInput {
  readonly projectNodeId: string
  readonly vaultDocTypes?: readonly string[] | undefined
  readonly repositoryRelativePaths?: readonly string[] | undefined
  readonly taskTitle?: string | undefined
  readonly taskInstructions?: string | undefined
}

export interface TaskContextSourceDescriptorDto {
  readonly sourceType: 'vault' | 'repository'
  readonly identifier: string
  readonly rawBytes: number
  readonly scrubbedBytes: number
  readonly rawSha256: string
  readonly scrubbedSha256: string
  readonly redactionsCount: number
  readonly revisionNumber?: number | undefined
  readonly scrubbedContent: string
}

export interface RedactionSummaryDto {
  readonly totalRedactions: number
  readonly categories: {
    readonly apiKeys: number
    readonly tokensJwt: number
    readonly dbUrls: number
    readonly userProfiles: number
  }
}

export interface PreviewTaskContextResult {
  readonly schemaVersion: string
  readonly redactionPolicyVersion: string
  readonly projectNodeId: string
  readonly repository: {
    readonly bindingId: string
    readonly repoPath: string
    readonly canonicalRoot: string
    readonly activeBranch: string
    readonly currentHeadSha: string
  }
  readonly taskTitle: string
  readonly taskInstructions: string
  readonly sources: readonly TaskContextSourceDescriptorDto[]
  readonly selectedCounts: {
    readonly vaultDocs: number
    readonly repoFiles: number
    readonly totalSources: number
  }
  readonly previewMarkdown: string
  readonly redactionSummary: RedactionSummaryDto
  readonly aggregateBytes: number
  readonly sourceDigest: string
  readonly stateToken: string
  readonly previewNonce: string
  readonly warnings: readonly string[]
  readonly assembledAt: string
}

export interface ExportTaskBriefInput {
  readonly projectNodeId: string
  readonly previewNonce: string
  readonly stateToken: string
}

export interface ExportTaskBriefResult {
  readonly success: true
  readonly taskId: string
  readonly projectNodeId: string
  readonly relativeBundleDirectory: string
  readonly snapshotDigest: string
  readonly scrubbedBundleDigest: string
  readonly publicationStatus: 'PUBLISHED'
  readonly redactionSummary: RedactionSummaryDto
  readonly filesExported: number
  readonly exportedAt: string
}

// ── Local Ollama Streaming Contracts (G3-IMPLEMENT-OLLAMA-STREAM-001) ──

export interface OllamaStreamStartRequest {
  readonly requestId: string
  readonly messages: readonly {
    readonly role: 'system' | 'user' | 'assistant'
    readonly content: string
  }[]
  readonly model?: string
}

export interface OllamaStreamCancelRequest {
  readonly requestId: string
}

export interface OllamaStreamStartResponse {
  readonly requestId: string
  readonly accepted: true
}

export interface OllamaStreamCancelResponse {
  readonly requestId: string
  readonly cancelled: boolean
}

export type OllamaStreamErrorCode =
  | 'VALIDATION_FAILED'
  | 'STREAM_ALREADY_ACTIVE'
  | 'DAEMON_UNAVAILABLE'
  | 'MODEL_NOT_FOUND'
  | 'TIMEOUT'
  | 'MALFORMED_STREAM'
  | 'OUTPUT_LIMIT'
  | 'CANCELLED'
  | 'INTERNAL_ERROR'

export type OllamaStreamEvent =
  | { readonly requestId: string; readonly sequence: number; readonly type: 'delta'; readonly delta: string }
  | { readonly requestId: string; readonly sequence: number; readonly type: 'complete' }
  | { readonly requestId: string; readonly sequence: number; readonly type: 'error'; readonly errorCode: OllamaStreamErrorCode }

export interface OllamaBridgeApi {
  startStream(req: OllamaStreamStartRequest): Promise<OllamaStreamStartResponse>
  cancelStream(req: OllamaStreamCancelRequest): Promise<OllamaStreamCancelResponse>
  onStreamEvent(callback: (event: OllamaStreamEvent) => void): () => void
}

declare global {
  interface Window {
    portolanDesktop?: PortolanDesktopBridge
    gravitasDesktop?: GravitasDesktopBridge
    electronAPI?: {
      readonly ollama: OllamaBridgeApi
    }
  }
}
