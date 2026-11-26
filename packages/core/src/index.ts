/**
 * @gravitas/core — Public Export Boundary
 *
 * Domain contracts, FSM, dependency evaluation, execution contracts,
 * prompt composition boundary, and event models.
 */

// Package version
export const GRAVITAS_VERSION = '0.0.1' as const

// Domain errors
export {
  InvalidStateTransitionError,
  ContractValidationError,
  DependencyEvaluationError,
} from './errors.js'

// Domain types
export type {
  TaskState,
  AgentRole,
  AcceptanceCriterion,
  EvidenceRequirement,
  TaskDependency,
  Task,
  RunStatus,
  Run,
  ExecutionContract,
  GravitasEventType,
  GravitasEvent,
  CapabilityDomain,
  AgentCapability,
  BrowserQaActionType,
  BrowserQaActionNavigate,
  BrowserQaActionClick,
  BrowserQaActionFill,
  BrowserQaActionAssertVisible,
  BrowserQaActionAssertText,
  BrowserQaActionScreenshot,
  BrowserQaAction,
  BrowserQaContract,
  BrowserQaObservation,
  BrowserQaStepResult,
  BrowserQaResult,
} from './types.js'

// Task FSM
export {
  TERMINAL_STATES,
  SUCCESSFUL_TERMINAL_STATES,
  FAILED_TERMINAL_STATES,
  ALLOWED_TRANSITIONS,
  canTransition,
  isTerminalState,
  isSuccessfulState,
  isFailedState,
  transitionTask,
  type TransitionOptions,
  type TransitionTaskOptions,
  type TaskTransitionResult,
} from './fsm.js'

// Dependency evaluation
export {
  DEFAULT_SATISFYING_STATES,
  isDependencySatisfied,
  isDependencyBroken,
  evaluateTaskReadiness,
  resolveInitialTaskState,
  computeTopologicalRanks,
  type TaskWithDependencies,
  type TaskReadinessStatus,
  type TaskReadinessEvaluation,
} from './dependencies.js'

// Execution Contract
export {
  createExecutionContract,
  validateExecutionContract,
  type ExecutionContractInput,
  type ContractValidationResult,
} from './contract.js'

// Prompt composition
export {
  CANONICAL_PROMPT_LAYER_ORDER,
  composePrompt,
  type PromptLayerName,
  type PromptLayersInput,
  type CompiledPrompt,
} from './prompt.js'

// Event model
export {
  generateEventId,
  createGravitasEvent,
  createRunCreatedEvent,
  createTaskCreatedEvent,
  createTaskStateChangedEvent,
  createExecutionContractCreatedEvent,
  createRunStateChangedEvent,
  createWorkerStartedEvent,
  createWorkerFinishedEvent,
  createVerificationStartedEvent,
  createVerificationFinishedEvent,
  createEvidenceCreatedEvent,
  createApprovalRequiredEvent,
  createTaskApprovedEvent,
  createTaskRejectedEvent,
  createRunCompletedEvent,
  createRunFailedEvent,
  createRunPlanCreatedEvent,
  createTaskReadyEvent,
  createTaskScheduledEvent,
  createTaskResultMaterializedEvent,
  createTaskCompositionConflictEvent,
  createBrowserQaStartedEvent,
  createBrowserQaCompletedEvent,
  createBrowserQaFailedEvent,
  createRouteSelectedEvent,
  createGatewayRouteStartedEvent,
  createGatewayRouteCompletedEvent,
  createGatewayRouteFailedEvent,
  createProviderFallbackOccurredEvent,
  createTransportFallbackOccurredEvent,
  InMemoryEventCollector,
} from './events.js'

// Notification boundary
export {
  deriveNotificationFromEvent,
  type NotificationSeverity,
  type GravitasNotification,
  type NotificationAdapter,
} from './notifications.js'

// Canonical Reasoning Role Runtime Contract (Wave 12E)
export {
  CANONICAL_ROLE_DEFINITIONS,
  CANONICAL_ROLES,
  CANONICAL_ROLE_IDS,
  CANONICAL_DETERMINISTIC_SERVICES,
  isCanonicalRoleId,
  getCanonicalRole,
  checkReviewerIndependence,
  assertIntegratorAuthority,
  resolveHarnessForRole,
  type AgentRoleId,
  type DepartmentId,
  type AuthorityClass,
  type RoleDescriptor,
  type TaskRoleRequirement,
  type RoleAssignmentSource,
  type RoleAssignment,
  type HarnessSelectionReasonCode,
  type HarnessSelection,
  type AvailableHarnessInfo,
  type DeterministicServiceId,
  type DeterministicServiceDescriptor,
} from './roles.js'

// Canonical Task Handoff, Artifact Custody & Review/Integration Model (Wave 12F)
export {
  createTaskHandoff,
  validateArtifactCustody,
  createArtifactRef,
  type HandoffKind,
  type HandoffState,
  type HandoffReasonCode,
  type TaskHandoff,
  type TaskArtifactRef,
  type ReviewVerdict,
  type ReviewFinding,
  type IndependentReviewResult,
  type IntegrationDisposition,
  type IntegrationPreparationResult,
} from './handoff.js'

// Canonical Personal OS Background Job & Notification Kernel (Wave 12I)
export {
  type JobDefinitionStatus,
  type JobRunStatus,
  type BackgroundJobKind,
  type JobErrorCode,
  type ManualTrigger,
  type OneTimeTrigger,
  type IntervalTrigger,
  type CronTrigger,
  type UnsupportedTrigger,
  type JobTrigger,
  type EmitNotificationAction,
  type RepositoryCheckAction,
  type FileOperationAction,
  type NoopAction,
  type InvokeRoleAction,
  type ConnectorReadAction,
  type JobAction,
  type JobAuthorityClass,
  type AutonomyLevel,
  type JobExecutionBudget,
  type RetryPolicy,
  type QuietHoursWindow,
  type JobNotificationPolicy,
  type BackgroundJob,
  type JobRunAttempt,
  type JobRun,
  type NotificationDeliveryState,
  type PersonalOsNotification,
  type Clock,
  SystemClock,
  FakeClock,
} from './jobs.js'

// Canonical Personal OS Capability & Connector Kernel (Wave 12J)
export {
  type ContextDomain,
  type ConnectorId,
  type ConnectorAccountId,
  type ConnectorProviderId,
  type ConnectorStatus,
  type ConnectorCapabilityId,
  type ConnectorCapability,
  type ConnectorDescriptor,
  type ConnectorAccount,
  type ConnectorActor,
  type ConnectorExecutionRequest,
  type ConnectorErrorCode,
  type ConnectorErrorPayload,
  ConnectorError,
  type ConnectorExecutionResult,
  type CalendarSummary,
  type CalendarEventSummary,
  type CalendarEventsQuery,
  type CalendarEventsPage,
} from './connectors.js'

// Kernel exports
export type {
  K5ReceiptRecord,
  DurableModelObservation,
  DurableModelObservationStore,
} from './kernel/persistence/sqliteWriter.js'
export {
  SqliteWriter,
  K5_AUTHORITY_BRAND,
} from './kernel/persistence/sqliteWriter.js'

// Portable runtime paths
export {
  type PortolanPaths,
  type GravitasPaths,
  PathResolutionError,
  validateSafeDirectoryPath,
  hasPopulatedDatabase,
  resolvePortolanDataRoot,
  resolveGravitasDataRoot,
  resolvePortolanPaths,
  resolveGravitasPaths,
  testDataRootWritable,
  ensureDataRootDirectories,
} from './paths.js'

// Configuration and first-run onboarding
export {
  type GravitasOperatingMode,
  type PersonaArchetype,
  type PhoneSyncPlatform,
  type InboxVerificationState,
  type OnboardingStep,
  type OnboardingPreferences,
  type OnboardingState,
  type GravitasConfig,
  getDefaultOnboardingState,
  getDefaultGravitasConfig,
  loadGravitasConfig,
  saveGravitasConfig,
  readGravitasConfig,
  writeGravitasConfig,
} from './config.js'

// System & environment diagnostics (Doctor)
export {
  type DiagnosticSeverity,
  type DiagnosticStatus,
  type DiagnosticCheckResult,
  type DoctorReport,
  type RunDoctorOptions,
  GravitasDoctor,
  runGravitasDoctor,
} from './doctor.js'

// Phase 05 Intelligent Runtime & Deep Discovery Exports
export * from './intelligent-runtime/InAppReliabilityLoop.js'
export * from './intelligent-runtime/DeepDiscoveryEngine.js'
export * from './intelligent-runtime/path-security.js'

// Deterministic Output Sanitizer
export {
  sanitizeOutput,
  sanitizeSubprocessEnv,
  DEFAULT_MAX_OUTPUT_BYTES,
} from './sanitizer.js'

// Local Student Profile Registry
export {
  type LocalProfileRecord,
  type LocalProfilesManifest,
  isValidProfileId,
  loadProfilesManifest,
  saveProfilesManifest,
  LocalProfileRegistry,
} from './profiles.js'


