/**
 * GRAVITAS D0/D1 — Preload Bridge
 *
 * Exposes a narrow typed API on window.gravitasDesktop via contextBridge.
 *
 * Invariants:
 * - PRELOAD EXPOSES ALLOWLISTED API ONLY
 * - ZERO DIRECT ACCESS TO IPCRenderer, PROCESS, REQUIRE, FS, CHILD_PROCESS, OR SQLITE
 * - NO GENERIC DISPATCH / NO EXECUTE STRING / NO RUN PROMPT
 */

import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type {
  GravitasDesktopBridge,
  HealthProjection,
  DesktopKernelSnapshot,
  KernelLifecycleStatus,
  SafeDesktopError,
  OverviewProjection,
  WorkHierarchyProjection,
  TaskDetailProjection,
  ExecutionProjection,
  VerificationProjection,
  ApprovalQueueProjection,
  SystemProjection,
  ActivityProjection,
  OperatorIntent,
  IntentResult,
  DesktopModelDispatchPayload,
  DesktopModelDispatchResult,
  SpecialistDispatchPayload,
  SpecialistDispatchResult,
  DeepDiscoveryWorkflowPayload,
  DeepDiscoveryWorkflowResult,
  PreviewTaskContextInput,
  PreviewTaskContextResult,
  ExportTaskBriefInput,
  ExportTaskBriefResult,
  OllamaStreamStartRequest,
  OllamaStreamCancelRequest,
  OllamaStreamStartResponse,
  OllamaStreamCancelResponse,
  OllamaStreamEvent,
  OllamaBridgeApi,
  CourseRecord,
  CourseDocumentRecord,
  CreateCourseInput,
  IngestDocumentInput,
  SearchDocumentsInput,
  CourseSearchResult,
  DocumentIngestionResult,
  AssignmentAnalysis,
  AnalyzeAssignmentInput,
  AssignmentAnalysisResult,
  UpdateCourseInput,
  CourseWithStats,
  DocumentChunkRecord,
  StudentAssignmentPlan,
  SaveAssignmentPlanInput,
  FilePickerResult,
  TutorQueryInput,
  TutorQueryResult,
  DiscoveredAcademicSubject,
  LibraryFolderRoot,
  LibraryScanPreview,
  LibraryScanProgress,
  LibrarySearchQuery,
  LibrarySearchResult,
  ListFilesFilter,
  ListFilesResult,
  FolderSelectResult,
  FileActionResult,
  LibraryBridgeApi,
  IntegrityCheckResult,
  DuplicateGroup,
  RelinkFolderResult,
  UnifiedSearchQuery,
  UnifiedSearchResult,
  RecordActivityInput,
  RecentActivityItem,
  ResumeLearningContext,
} from '../types.js'

const libraryBridge: LibraryBridgeApi = {
  selectFolder: async (): Promise<FolderSelectResult> => {
    return ipcRenderer.invoke('gravitas:library-select-folder')
  },
  previewFolder: async (folderPath: string): Promise<LibraryScanPreview> => {
    return ipcRenderer.invoke('gravitas:library-preview-folder', folderPath)
  },
  addFolder: async (folderPath: string, displayName?: string, courseId?: string | null): Promise<LibraryFolderRoot> => {
    return ipcRenderer.invoke('gravitas:library-add-folder', { folderPath, displayName, courseId })
  },
  updateFolderCourse: async (rootId: string, courseId: string | null): Promise<boolean> => {
    return ipcRenderer.invoke('gravitas:library-update-folder-course', { rootId, courseId })
  },
  relinkFolder: async (rootId: string, newPath: string): Promise<RelinkFolderResult> => {
    return ipcRenderer.invoke('gravitas:library-relink-folder', { rootId, newPath })
  },
  checkIntegrity: async (rootId?: string): Promise<IntegrityCheckResult> => {
    return ipcRenderer.invoke('gravitas:library-check-integrity', rootId)
  },
  getDuplicates: async (): Promise<readonly DuplicateGroup[]> => {
    return ipcRenderer.invoke('gravitas:library-get-duplicates')
  },
  removeFolder: async (rootId: string): Promise<boolean> => {
    return ipcRenderer.invoke('gravitas:library-remove-folder', rootId)
  },
  listFolders: async (): Promise<readonly LibraryFolderRoot[]> => {
    return ipcRenderer.invoke('gravitas:library-list-folders')
  },
  startScan: async (rootId: string): Promise<FileActionResult> => {
    return ipcRenderer.invoke('gravitas:library-start-scan', rootId)
  },
  cancelScan: async (rootId: string): Promise<boolean> => {
    return ipcRenderer.invoke('gravitas:library-cancel-scan', rootId)
  },
  listFiles: async (filter?: ListFilesFilter): Promise<ListFilesResult> => {
    return ipcRenderer.invoke('gravitas:library-list-files', filter)
  },
  search: async (query: LibrarySearchQuery): Promise<LibrarySearchResult> => {
    return ipcRenderer.invoke('gravitas:library-search', query)
  },
  openFile: async (filePath: string): Promise<FileActionResult> => {
    return ipcRenderer.invoke('gravitas:library-open-file', filePath)
  },
  revealFile: async (filePath: string): Promise<FileActionResult> => {
    return ipcRenderer.invoke('gravitas:library-reveal-file', filePath)
  },
  onScanProgress: (callback: (progress: LibraryScanProgress) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: LibraryScanProgress) => {
      callback(progress)
    }
    ipcRenderer.on('gravitas:library-scan-progress', listener)
    return () => {
      ipcRenderer.removeListener('gravitas:library-scan-progress', listener)
    }
  },
}

const ollamaBridge: OllamaBridgeApi = {
  startStream: async (req: OllamaStreamStartRequest): Promise<OllamaStreamStartResponse> => {
    return ipcRenderer.invoke('gravitas:ollama-stream-start', req)
  },
  cancelStream: async (req: OllamaStreamCancelRequest): Promise<OllamaStreamCancelResponse> => {
    return ipcRenderer.invoke('gravitas:ollama-stream-cancel', req)
  },
  onStreamEvent: (callback: (event: OllamaStreamEvent) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, streamEvent: OllamaStreamEvent) => {
      callback(streamEvent)
    }
    ipcRenderer.on('gravitas:ollama-stream-event', listener)
    return () => {
      ipcRenderer.removeListener('gravitas:ollama-stream-event', listener)
    }
  },
}

const bridge: GravitasDesktopBridge = {
  getHealth: async (): Promise<HealthProjection> => {
    return ipcRenderer.invoke('gravitas:get-health')
  },

  getSnapshot: async (): Promise<DesktopKernelSnapshot> => {
    return ipcRenderer.invoke('gravitas:get-snapshot')
  },

  getOverview: async (): Promise<OverviewProjection> => {
    return ipcRenderer.invoke('gravitas:get-overview')
  },

  getWorkHierarchy: async (): Promise<WorkHierarchyProjection> => {
    return ipcRenderer.invoke('gravitas:get-work-hierarchy')
  },

  getTaskDetail: async (taskId: string): Promise<TaskDetailProjection | null> => {
    return ipcRenderer.invoke('gravitas:get-task-detail', taskId)
  },

  getExecution: async (): Promise<ExecutionProjection> => {
    return ipcRenderer.invoke('gravitas:get-execution')
  },

  getVerification: async (planId?: string): Promise<VerificationProjection | null> => {
    return ipcRenderer.invoke('gravitas:get-verification', planId)
  },

  getApprovalQueue: async (): Promise<ApprovalQueueProjection> => {
    return ipcRenderer.invoke('gravitas:get-approval-queue')
  },

  getSystem: async (): Promise<SystemProjection> => {
    return ipcRenderer.invoke('gravitas:get-system')
  },

  getActivity: async (): Promise<ActivityProjection> => {
    return ipcRenderer.invoke('gravitas:get-activity')
  },

  submitIntent: async (intent: OperatorIntent): Promise<IntentResult> => {
    return ipcRenderer.invoke('gravitas:submit-intent', intent)
  },

  getOnboarding: async () => {
    return ipcRenderer.invoke('gravitas:get-onboarding')
  },

  saveOnboarding: async (payload) => {
    return ipcRenderer.invoke('gravitas:save-onboarding', payload)
  },

  runDoctor: async () => {
    return ipcRenderer.invoke('gravitas:run-doctor')
  },

  configureProvider: async (payload) => {
    return ipcRenderer.invoke('gravitas:configure-provider', payload)
  },

  dispatchModel: async (payload: DesktopModelDispatchPayload): Promise<DesktopModelDispatchResult> => {
    return ipcRenderer.invoke('gravitas:dispatch-model', payload)
  },

  dispatchSpecialist: async (payload: SpecialistDispatchPayload): Promise<SpecialistDispatchResult> => {
    return ipcRenderer.invoke('gravitas:dispatch-specialist', payload)
  },

  executeDeepDiscoveryWorkflow: async (payload: DeepDiscoveryWorkflowPayload): Promise<DeepDiscoveryWorkflowResult> => {
    return ipcRenderer.invoke('gravitas:deep-discovery-workflow', payload)
  },

  restartKernel: async (): Promise<boolean> => {
    return ipcRenderer.invoke('gravitas:restart-kernel')
  },

  requestHideWindow: async (): Promise<void> => {
    return ipcRenderer.invoke('gravitas:hide-window')
  },

  requestQuitApplication: async (): Promise<void> => {
    return ipcRenderer.invoke('gravitas:quit-app')
  },

  onKernelStatus: (callback: (status: KernelLifecycleStatus) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, status: KernelLifecycleStatus) => {
      callback(status)
    }
    ipcRenderer.on('gravitas:kernel-status', handler)
    return () => {
      ipcRenderer.removeListener('gravitas:kernel-status', handler)
    }
  },

  onKernelError: (callback: (err: SafeDesktopError) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, err: SafeDesktopError) => {
      callback(err)
    }
    ipcRenderer.on('gravitas:kernel-error', handler)
    return () => {
      ipcRenderer.removeListener('gravitas:kernel-error', handler)
    }
  },

  onProjectionUpdate: (callback: (projectionType: string) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, projectionType: string) => {
      callback(projectionType)
    }
    ipcRenderer.on('gravitas:projection-update', handler)
    return () => {
      ipcRenderer.removeListener('gravitas:projection-update', handler)
    }
  },

  // V1-F-01 / V1-F-02 Floating Companion & Unified Knowledge Hub
  executeAssistantCommand: async (payload) => {
    return ipcRenderer.invoke('gravitas:assistant-command', payload)
  },

  cancelAssistantCommand: async (commandId?: string) => {
    return ipcRenderer.invoke('gravitas:assistant-cancel', commandId)
  },

  saveIdea: async (input) => {
    return ipcRenderer.invoke('gravitas:vault-save-idea', input)
  },

  listIdeas: async (filter) => {
    return ipcRenderer.invoke('gravitas:vault-list-ideas', filter)
  },

  searchIdeas: async (query: string) => {
    return ipcRenderer.invoke('gravitas:vault-search-ideas', query)
  },

  getIdea: async (id: string) => {
    return ipcRenderer.invoke('gravitas:vault-get-idea', id)
  },

  updateIdea: async (input) => {
    return ipcRenderer.invoke('gravitas:vault-update-idea', input)
  },

  deleteIdea: async (id: string, confirmed: boolean) => {
    return ipcRenderer.invoke('gravitas:vault-delete-idea', { id, confirmed })
  },

  completeTask: async (id: string, completed: boolean) => {
    return ipcRenderer.invoke('gravitas:vault-complete-task', { id, completed })
  },

  linkKnowledgeItems: async (sourceId: string, targetId: string, relationship?: string) => {
    return ipcRenderer.invoke('gravitas:vault-link-items', { sourceId, targetId, relationship })
  },

  unlinkKnowledgeItems: async (sourceId: string, targetId: string) => {
    return ipcRenderer.invoke('gravitas:vault-unlink-items', { sourceId, targetId })
  },

  listStudySubjects: async () => {
    return ipcRenderer.invoke('gravitas:vault-list-subjects')
  },

  exportKnowledgeMarkdown: async (targetDirectory?: string) => {
    return ipcRenderer.invoke('gravitas:vault-export-markdown', targetDirectory)
  },

  importKnowledgeMarkdown: async (markdownContent: string) => {
    return ipcRenderer.invoke('gravitas:vault-import-markdown', markdownContent)
  },

  createWorkspaceNode: async (input) => {
    return ipcRenderer.invoke('gravitas:workspace-create-node', input)
  },

  getWorkspaceNode: async (id: string) => {
    return ipcRenderer.invoke('gravitas:workspace-get-node', id)
  },

  listWorkspaceNodes: async (collection, includeArchived) => {
    return ipcRenderer.invoke('gravitas:workspace-list-nodes', { collection, includeArchived })
  },

  updateWorkspaceNode: async (input) => {
    return ipcRenderer.invoke('gravitas:workspace-update-node', input)
  },

  moveWorkspaceNode: async (id: string, newParentId: string | null) => {
    return ipcRenderer.invoke('gravitas:workspace-move-node', { id, newParentId })
  },

  archiveWorkspaceNode: async (id: string, archived?: boolean) => {
    return ipcRenderer.invoke('gravitas:workspace-archive-node', { id, archived })
  },

  deleteWorkspaceNode: async (id: string, confirmed: boolean) => {
    return ipcRenderer.invoke('gravitas:workspace-delete-node', { id, confirmed })
  },

  linkFileReference: async (input: any) => {
    return ipcRenderer.invoke('gravitas:workspace-link-file-reference', input)
  },

  getFileReference: async (nodeId: string) => {
    return ipcRenderer.invoke('gravitas:workspace-get-file-reference', nodeId)
  },

  verifyFileReference: async (nodeId: string) => {
    return ipcRenderer.invoke('gravitas:workspace-verify-file-reference', nodeId)
  },

  relinkFileReference: async (nodeId: string, newPath: string) => {
    return ipcRenderer.invoke('gravitas:workspace-relink-file-reference', { nodeId, newPath })
  },

  openFileLocation: async (targetPath: string) => {
    return ipcRenderer.invoke('gravitas:workspace-open-file-location', targetPath)
  },

  resolveWorkspaceContext: async (nodeId: string) => {
    return ipcRenderer.invoke('gravitas:workspace-resolve-context', nodeId)
  },

  getPathForFile: (file: File) => {
    try {
      if (webUtils && typeof webUtils.getPathForFile === 'function') {
        return webUtils.getPathForFile(file)
      }
    } catch {}
    return (file as any).path || ''
  },

  getVoiceSttStatus: async () => {
    return ipcRenderer.invoke('gravitas:voice-ptt-status')
  },

  startPushToTalk: async (userInitiated: boolean) => {
    return ipcRenderer.invoke('gravitas:voice-ptt-start', userInitiated)
  },

  stopPushToTalk: async (pttSessionId: string, audioSampleBase64?: string) => {
    return ipcRenderer.invoke('gravitas:voice-ptt-stop', { pttSessionId, audioSampleBase64 })
  },

  cancelPushToTalk: async () => {
    return ipcRenderer.invoke('gravitas:voice-ptt-cancel')
  },

  getAssistantCapabilities: async () => {
    return ipcRenderer.invoke('gravitas:assistant-capabilities')
  },

  submitCapabilityFeedback: async (capabilityId: string, rating: 'POSITIVE' | 'NEGATIVE', comment: string) => {
    return ipcRenderer.invoke('gravitas:assistant-feedback', { capabilityId, rating, comment })
  },

  executeStudyGuardianOperation: async (payload) => {
    return ipcRenderer.invoke('gravitas:study-guardian-op', payload)
  },

  selectInboxFolder: async () => {
    return ipcRenderer.invoke('gravitas:select-inbox-folder')
  },

  toggleCompanionWindow: async () => {
    return ipcRenderer.invoke('gravitas:toggle-companion')
  },

  hideCompanionWindow: async () => {
    return ipcRenderer.invoke('gravitas:hide-companion')
  },

  showMainWindow: async (target?: { surface: string; targetId?: string; tab?: string; assignmentId?: string }) => {
    return ipcRenderer.invoke('gravitas:show-main-window', target)
  },

  onNavigateTarget: (callback: (target: { surface: string; targetId?: string; tab?: string; assignmentId?: string }) => void) => {
    const sub = (_event: any, target: { surface: string; targetId?: string; tab?: string; assignmentId?: string }) => callback(target)
    ipcRenderer.on('gravitas:navigate-target', sub)
    return () => {
      ipcRenderer.removeListener('gravitas:navigate-target', sub)
    }
  },

  setTheme: async (theme: 'light' | 'dark') => {
    return ipcRenderer.invoke('gravitas:set-theme', theme)
  },

  onThemeChanged: (callback: (theme: 'light' | 'dark') => void) => {
    const sub = (_event: any, theme: 'light' | 'dark') => callback(theme)
    ipcRenderer.on('gravitas:theme-changed', sub)
    return () => {
      ipcRenderer.removeListener('gravitas:theme-changed', sub)
    }
  },

  openApprovedExternal: async (url: string) => {
    return ipcRenderer.invoke('gravitas:open-approved-external', url)
  },

  // Project Memory Vault (M1-A3)
  saveVaultDocument: async (input) => {
    return ipcRenderer.invoke('gravitas:vault-save-document', input)
  },
  getVaultDocument: async (input) => {
    return ipcRenderer.invoke('gravitas:vault-get-document', input)
  },
  listVaultDocuments: async (input) => {
    return ipcRenderer.invoke('gravitas:vault-list-documents', input)
  },
  listVaultRevisions: async (input) => {
    return ipcRenderer.invoke('gravitas:vault-list-revisions', input)
  },
  getVaultRevision: async (input) => {
    return ipcRenderer.invoke('gravitas:vault-get-revision', input)
  },
  restoreVaultRevision: async (input) => {
    return ipcRenderer.invoke('gravitas:vault-restore-revision', input)
  },

  // Multi-Agent Continuity & Assisted Fallback (M2-F1)
  prepareHandoffPreview: async (input) => {
    return ipcRenderer.invoke('gravitas:continuity-prepare-preview', input)
  },
  exportHandoffBundle: async (input) => {
    return ipcRenderer.invoke('gravitas:continuity-export-bundle', input)
  },
  reconcileHandoff: async (input) => {
    return ipcRenderer.invoke('gravitas:continuity-reconcile', input)
  },
  getContinuityStatus: async (input) => {
    return ipcRenderer.invoke('gravitas:continuity-get-status', input)
  },
  getContinuityDiff: async (input) => {
    return ipcRenderer.invoke('gravitas:continuity-get-diff', input)
  },
  acceptContinuation: async (input) => {
    return ipcRenderer.invoke('gravitas:continuity-accept-continuation', input)
  },
  discardContinuation: async (input) => {
    return ipcRenderer.invoke('gravitas:continuity-discard-continuation', input)
  },

  // Multi-Repository Workspace Discovery & Repository Binding (M3-A2)
  getWorkspaceRepositoryBinding: async (input) => {
    return ipcRenderer.invoke('gravitas:workspace-get-repository-binding', input)
  },
  getWorkspaceRepositoryStatus: async (input) => {
    return ipcRenderer.invoke('gravitas:workspace-get-repository-status', input)
  },
  selectRepositoryFolder: async () => {
    return ipcRenderer.invoke('gravitas:workspace-select-repository-folder', {})
  },
  bindWorkspaceRepository: async (input) => {
    return ipcRenderer.invoke('gravitas:workspace-bind-repository', input)
  },
  relinkWorkspaceRepository: async (input) => {
    return ipcRenderer.invoke('gravitas:workspace-relink-repository', input)
  },
  unbindWorkspaceRepository: async (input) => {
    return ipcRenderer.invoke('gravitas:workspace-unbind-repository', input)
  },

  // Task Context Preview & Export (M3-C2-B1)
  previewTaskContext: async (input: PreviewTaskContextInput): Promise<PreviewTaskContextResult> => {
    return ipcRenderer.invoke('gravitas:task-preview-context', input)
  },
  exportTaskBrief: async (input: ExportTaskBriefInput): Promise<ExportTaskBriefResult> => {
    return ipcRenderer.invoke('gravitas:task-export-brief', input)
  },

  // Local Ollama Streaming (Review 008 / 009)
  ollama: ollamaBridge,

  // Course Document Ingestion & Search Foundation (REBASE-IMPLEMENTATION-001)
  createCourse: async (input: CreateCourseInput): Promise<CourseRecord> => {
    return ipcRenderer.invoke('gravitas:courses-create', input)
  },
  listCourses: async (): Promise<CourseRecord[]> => {
    return ipcRenderer.invoke('gravitas:courses-list')
  },
  getCourse: async (id: string): Promise<CourseRecord | null> => {
    return ipcRenderer.invoke('gravitas:courses-get', id)
  },
  deleteCourse: async (id: string): Promise<boolean> => {
    return ipcRenderer.invoke('gravitas:courses-delete', id)
  },
  ingestCourseDocument: async (input: IngestDocumentInput): Promise<DocumentIngestionResult> => {
    return ipcRenderer.invoke('gravitas:documents-ingest', input)
  },
  listCourseDocuments: async (courseId?: string): Promise<CourseDocumentRecord[]> => {
    return ipcRenderer.invoke('gravitas:documents-list', courseId)
  },
  getCourseDocument: async (id: string): Promise<CourseDocumentRecord | null> => {
    return ipcRenderer.invoke('gravitas:documents-get', id)
  },
  readDocumentBinary: async (documentId: string): Promise<{ success: boolean; data?: Uint8Array; error?: string }> => {
    return ipcRenderer.invoke('gravitas:documents-read-binary', documentId)
  },
  deleteCourseDocument: async (id: string): Promise<boolean> => {
    return ipcRenderer.invoke('gravitas:documents-delete', id)
  },
  searchCourseDocuments: async (input: SearchDocumentsInput): Promise<CourseSearchResult> => {
    return ipcRenderer.invoke('gravitas:documents-search', input)
  },

  // Assignment Breaker Engine & Grounded Analysis (REBASE-IMPLEMENTATION-002)
  analyzeAssignment: async (input: AnalyzeAssignmentInput): Promise<AssignmentAnalysisResult> => {
    return ipcRenderer.invoke('gravitas:assignment-analyze', input)
  },
  getAssignmentAnalysis: async (documentId: string): Promise<AssignmentAnalysis | null> => {
    return ipcRenderer.invoke('gravitas:assignment-get-analysis', documentId)
  },
  deleteAssignmentAnalysis: async (documentId: string): Promise<boolean> => {
    return ipcRenderer.invoke('gravitas:assignment-delete-analysis', documentId)
  },

  // First Student Workflow — Courses, Assignment Breakdown & Milestones (REBASE-IMPLEMENTATION-003)
  updateCourse: async (id: string, updates: UpdateCourseInput): Promise<CourseRecord> => {
    return ipcRenderer.invoke('gravitas:courses-update', { id, updates })
  },
  listCoursesWithStats: async (): Promise<CourseWithStats[]> => {
    return ipcRenderer.invoke('gravitas:courses-list-with-stats')
  },
  pickPdfFile: async (): Promise<FilePickerResult> => {
    return ipcRenderer.invoke('gravitas:documents-pick-file')
  },
  getDocumentChunks: async (documentId: string): Promise<DocumentChunkRecord[]> => {
    return ipcRenderer.invoke('gravitas:documents-get-chunks', documentId)
  },
  saveAssignmentPlan: async (input: SaveAssignmentPlanInput): Promise<StudentAssignmentPlan> => {
    return ipcRenderer.invoke('gravitas:assignment-plan-save', input)
  },
  getAssignmentPlan: async (documentId: string): Promise<StudentAssignmentPlan | null> => {
    return ipcRenderer.invoke('gravitas:assignment-plan-get', documentId)
  },
  deleteAssignmentPlan: async (documentId: string): Promise<boolean> => {
    return ipcRenderer.invoke('gravitas:assignment-plan-delete', documentId)
  },

  // Socratic Tutor & Contextual Progressive Assistance (REBASE-IMPLEMENTATION-005)
  queryTutor: async (input: TutorQueryInput): Promise<TutorQueryResult> => {
    return ipcRenderer.invoke('gravitas:tutor-query', input)
  },
  cancelTutorQuery: async (requestId: string): Promise<boolean> => {
    return ipcRenderer.invoke('gravitas:tutor-cancel', { requestId })
  },

  // Learning Sessions & Socratic Tutoring (Work Loop 010)
  createLearningSession: async (input: any): Promise<any> => {
    return ipcRenderer.invoke('gravitas:learning-session-create', input)
  },
  getLearningSession: async (id: string): Promise<any> => {
    return ipcRenderer.invoke('gravitas:learning-session-get', { id })
  },
  listLearningSessions: async (filter?: any): Promise<any> => {
    return ipcRenderer.invoke('gravitas:learning-session-list', filter)
  },
  updateLearningSession: async (id: string, input: any): Promise<any> => {
    return ipcRenderer.invoke('gravitas:learning-session-update', { id, input })
  },
  deleteLearningSession: async (id: string): Promise<any> => {
    return ipcRenderer.invoke('gravitas:learning-session-delete', { id })
  },
  getLearningSessionMessages: async (sessionId: string): Promise<any> => {
    return ipcRenderer.invoke('gravitas:learning-session-messages', { sessionId })
  },
  queryLearningSession: async (input: any): Promise<any> => {
    return ipcRenderer.invoke('gravitas:learning-session-query', input)
  },
  saveSessionNote: async (input: any): Promise<any> => {
    return ipcRenderer.invoke('gravitas:learning-session-save-note', input)
  },

  // Personal Academic Environment (G3-PERSONAL-ACADEMIC-ENVIRONMENT-001)
  discoverAcademicSubjects: async (customRoots?: string[]): Promise<DiscoveredAcademicSubject[]> => {
    return ipcRenderer.invoke('gravitas:courses-discover-subjects', customRoots)
  },
  linkCourseFolder: async (courseId: string, folderPath: string): Promise<CourseRecord> => {
    return ipcRenderer.invoke('gravitas:courses-link-folder', { courseId, folderPath })
  },

  // Personal Library Subsystem (G3-PERSONAL-LIBRARY-IMPLEMENTATION-001)
  library: libraryBridge,

  // Unified Search (Phase 4)
  searchUnified: async (query: UnifiedSearchQuery): Promise<UnifiedSearchResult> => {
    return ipcRenderer.invoke('gravitas:unified-search', query)
  },

  // Recent Activity & Resume Workflow (Phase 5)
  recordActivity: async (input: RecordActivityInput): Promise<RecentActivityItem> => {
    return ipcRenderer.invoke('gravitas:recent-activity-record', input)
  },
  listRecentActivity: async (limit?: number): Promise<RecentActivityItem[]> => {
    return ipcRenderer.invoke('gravitas:recent-activity-list', limit)
  },
  getResumeLearningContext: async (): Promise<ResumeLearningContext> => {
    return ipcRenderer.invoke('gravitas:recent-resume-context')
  },

  // Knowledge Discovery & Suggestions (Phase 2-4)
  discoverTopics: async (options?: { minOccurrences?: number; courseId?: string }) => {
    return ipcRenderer.invoke('gravitas:discovery-discover-topics', options)
  },
  listDiscoveredTopics: async (category?: any) => {
    return ipcRenderer.invoke('gravitas:discovery-list-topics', category)
  },
  generateConnectionSuggestions: async (options?: { minConfidence?: number; courseId?: string }) => {
    return ipcRenderer.invoke('gravitas:discovery-generate-suggestions', options)
  },
  listConnectionSuggestions: async (filter?: any) => {
    return ipcRenderer.invoke('gravitas:discovery-list-suggestions', filter)
  },
  acceptConnectionSuggestion: async (id: string, customRelationship?: string) => {
    return ipcRenderer.invoke('gravitas:discovery-accept-suggestion', { id, customRelationship })
  },
  dismissConnectionSuggestion: async (id: string) => {
    return ipcRenderer.invoke('gravitas:discovery-dismiss-suggestion', id)
  },
  getCrossCourseConcepts: async () => {
    return ipcRenderer.invoke('gravitas:discovery-cross-course')
  },

  // Data Sovereignty & Backup (Work Loop 012)
  backupDatabase: async (targetDirectory?: string) => {
    return ipcRenderer.invoke('gravitas:backup-database', targetDirectory)
  },
  restoreDatabase: async (backupPath: string, options?: { verifyManifest?: boolean; manifestPath?: string }) => {
    return ipcRenderer.invoke('gravitas:restore-database', { backupPath, options })
  },

  // Local Profiles & Personal Compass (Product Evolution 016)
  listLocalProfiles: async () => {
    return ipcRenderer.invoke('gravitas:profiles-list')
  },
  getActiveLocalProfile: async () => {
    return ipcRenderer.invoke('gravitas:profiles-active')
  },
  createLocalProfile: async (input: { displayName: string; avatarColor?: string }) => {
    return ipcRenderer.invoke('gravitas:profiles-create', input)
  },
  switchLocalProfile: async (profileId: string) => {
    return ipcRenderer.invoke('gravitas:profiles-switch', profileId)
  },
  getPersonalCompass: async () => {
    return ipcRenderer.invoke('gravitas:compass-get')
  },
  savePersonalCompass: async (input: any) => {
    return ipcRenderer.invoke('gravitas:compass-save', input)
  },
  resetPersonalCompass: async (section: any) => {
    return ipcRenderer.invoke('gravitas:compass-reset', section)
  },
  exportPersonalCompass: async () => {
    return ipcRenderer.invoke('gravitas:compass-export')
  },
  getLocalAiStatus: async () => {
    return ipcRenderer.invoke('gravitas:ollama-status')
  },
  listFlashcards: async (filter?: { subject?: string; courseId?: string }) => {
    return ipcRenderer.invoke('gravitas:flashcards-list', filter)
  },
  listDueFlashcards: async () => {
    return ipcRenderer.invoke('gravitas:flashcards-due')
  },
  createFlashcard: async (input: any) => {
    return ipcRenderer.invoke('gravitas:flashcards-create', input)
  },
  editFlashcard: async (id: string, updates: { front?: string; back?: string; subject?: string }) => {
    return ipcRenderer.invoke('gravitas:flashcards-edit', { id, updates })
  },
  reviewFlashcard: async (id: string, rating: 'again' | 'hard' | 'good' | 'easy') => {
    return ipcRenderer.invoke('gravitas:flashcards-review', { id, rating })
  },
  deleteFlashcard: async (id: string) => {
    return ipcRenderer.invoke('gravitas:flashcards-delete', id)
  },
  ocrReindexDocument: async (documentId: string) => {
    return ipcRenderer.invoke('gravitas:document-ocr-reindex', { documentId })
  },
  listSkillEvidence: async () => {
    return ipcRenderer.invoke('gravitas:evidence-list')
  },
  listSkillAbilities: async (skillId?: string) => {
    return ipcRenderer.invoke('gravitas:evidence-abilities', skillId)
  },
  recordEvidenceAttempt: async (input: any) => {
    return ipcRenderer.invoke('gravitas:evidence-record', input)
  },
  overrideSkillEvidence: async (input: { skillId: string; overriddenLevel: string; reason: string }) => {
    return ipcRenderer.invoke('gravitas:evidence-override', input)
  },
  revertEvidenceOverride: async (overrideId: string) => {
    return ipcRenderer.invoke('gravitas:evidence-revert', overrideId)
  },
  getDailyCompass: async (options?: { availableMinutesToday?: number }) => {
    return ipcRenderer.invoke('gravitas:daily-compass-get', options)
  },
  setDailyCompassDisposition: async (
    itemId: string,
    disposition: 'PENDING' | 'ACCEPTED' | 'COMPLETED' | 'DISMISSED' | 'POSTPONED' | 'PRIORITIZED'
  ) => {
    return ipcRenderer.invoke('gravitas:daily-compass-disposition', { itemId, disposition })
  },
  getByokAiStatus: async () => {
    return ipcRenderer.invoke('gravitas:ai-byok-status')
  },
  configureByokAiProvider: async (input: { providerId: string; apiKey?: string; consentGranted?: boolean }) => {
    return ipcRenderer.invoke('gravitas:ai-byok-configure', input)
  },
  clearByokAiProvider: async (providerId: string) => {
    return ipcRenderer.invoke('gravitas:ai-byok-clear', providerId)
  },
  aiGetState: async () => ipcRenderer.invoke('portolan:ai:get-state'),
  aiUpdateSettings: async (input: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:ai:update-settings', input),
  aiSetConsent: async (providerId: string, granted: boolean) =>
    ipcRenderer.invoke('portolan:ai:set-consent', { providerId, granted }),
  aiConfigureByok: async (input: { providerId: string; apiKey?: string; consentGranted?: boolean }) =>
    ipcRenderer.invoke('portolan:ai:configure-byok', input),
  aiClearByok: async (providerId: string) => ipcRenderer.invoke('portolan:ai:clear-byok', providerId),
  aiTestConnection: async (providerId: string) => ipcRenderer.invoke('portolan:ai:test-connection', providerId),
  aiSiwcConnect: async () => ipcRenderer.invoke('portolan:ai:siwc-connect'),
  aiSiwcDisconnect: async () => ipcRenderer.invoke('portolan:ai:siwc-disconnect'),
  aiSiwcRefresh: async () => ipcRenderer.invoke('portolan:ai:siwc-refresh'),
  aiUsageList: async (limit?: number) => ipcRenderer.invoke('portolan:ai:usage-list', limit),
  aiSetMultimodalConsent: async (granted: boolean) =>
    ipcRenderer.invoke('portolan:ai:set-multimodal-consent', { granted }),
  aiAnalyzeMultimodal: async (input: {
    prompt: string
    images: readonly {
      mimeType: 'image/png' | 'image/jpeg' | 'image/webp'
      dataBase64: string
      label?: string
    }[]
    providerId?: string
    modelId?: string
    multimodalConsent?: boolean
    documentId?: string
    pageNumber?: number
  }) => ipcRenderer.invoke('portolan:ai:analyze-multimodal', input),
  dsaGetCurriculum: async () => ipcRenderer.invoke('portolan:dsa:get-curriculum'),
  dsaGetDraft: async (problemId: string) =>
    ipcRenderer.invoke('portolan:dsa:get-draft', { problemId }),
  dsaSaveDraft: async (problemId: string, code: string) =>
    ipcRenderer.invoke('portolan:dsa:save-draft', { problemId, code }),
  dsaRunCode: async (problemId: string, code: string, timeoutMs?: number, trustedLocalCodeOptIn?: boolean) =>
    ipcRenderer.invoke('portolan:dsa:run-code', { problemId, code, timeoutMs, trustedLocalCodeOptIn }),
  dsaSubmitAttempt: async (input: {
    problemId: string
    code: string
    assistanceLevel: number
    trustedLocalCodeOptIn?: boolean
  }) => ipcRenderer.invoke('portolan:dsa:submit-attempt', input),
  dsaGetDisclosure: async (problemId: string) =>
    ipcRenderer.invoke('portolan:dsa:get-disclosure', { problemId }),
  dsaRecordDisclosure: async (input: {
    problemId: string
    assistanceLevel: number
    hintsRevealed?: number
    solutionRevealed?: boolean
  }) => ipcRenderer.invoke('portolan:dsa:record-disclosure', input),
  dsaListAttempts: async (problemId?: string) =>
    ipcRenderer.invoke('portolan:dsa:list-attempts', { problemId }),
  dsaListMistakes: async () => ipcRenderer.invoke('portolan:dsa:list-mistakes'),
  dsaListReviews: async () => ipcRenderer.invoke('portolan:dsa:list-reviews'),
  dsaReviewFsrs: async (problemId: string, title: string, grade: 1 | 2 | 3 | 4) =>
    ipcRenderer.invoke('portolan:dsa:review-fsrs', { problemId, title, grade }),
  dsaListExternal: async () => ipcRenderer.invoke('portolan:dsa:list-external'),
  dsaSaveExternal: async (input: {
    id?: string
    platform: string
    title: string
    externalId?: string
    url: string
    topicId: string
    status?: string
    notes?: string
    userCode?: string
  }) => ipcRenderer.invoke('portolan:dsa:save-external', input),
  dsaDeleteExternal: async (id: string) =>
    ipcRenderer.invoke('portolan:dsa:delete-external', { id }),
  dsaFetchCodeforces: async (handle: string) =>
    ipcRenderer.invoke('portolan:dsa:fetch-codeforces', { handle }),

  // ── Project Studio (Phase 4) ──
  projectsDiscover: async (input?: {
    disciplineFilter?: string
    targetDifficulty?: string
    budgetConstraint?: 'ZERO' | 'LOW' | 'FLEXIBLE'
  }) => ipcRenderer.invoke('portolan:projects:discover', input ?? {}),
  projectsList: async () => ipcRenderer.invoke('portolan:projects:list'),
  projectsGet: async (projectId: string) => ipcRenderer.invoke('portolan:projects:get', { projectId }),
  projectsCreateFromDossier: async (input: {
    dossierId: string
    variation?: 'LEARNING' | 'PORTFOLIO' | 'AMBITIOUS'
    provenance?: 'INDEPENDENT' | 'MENTORED' | 'CODE_GEN_ASSISTED'
  }) => ipcRenderer.invoke('portolan:projects:create-from-dossier', input),
  projectsCreateCustom: async (input: {
    title: string
    discipline?: string
    difficulty?: string
    problemSummary?: string
    provenance?: string
  }) => ipcRenderer.invoke('portolan:projects:create-custom', input),
  projectsCompleteMilestone: async (input: {
    projectId: string
    milestoneId: string
    evidenceRef: string
    manualVerificationConfirmed: boolean
    aiAssistedOnly?: boolean
  }) => ipcRenderer.invoke('portolan:projects:complete-milestone', input),
  projectsRecordRetrospective: async (input: {
    projectId: string
    whatWorked: string
    whatBroke: string
    architecturalLessons: string
    nextTimeChange: string
  }) => ipcRenderer.invoke('portolan:projects:record-retrospective', input),
  projectsDelete: async (projectId: string) =>
    ipcRenderer.invoke('portolan:projects:delete', { projectId }),
  projectsMentorStart: async (input: {
    projectId: string
    mode: 'MENTORSHIP' | 'CONSULTING'
    problemStatement: string
    discipline: string
    usersAndConstraints?: string[]
  }) => ipcRenderer.invoke('portolan:projects:mentor-start', input),
  projectsMentorAdvance: async (input: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:projects:mentor-advance', input),
  projectsAdrRevise: async (input: {
    projectId: string
    adrId: string
    newApproach: string
    trigger: string
    reasoning: string
  }) => ipcRenderer.invoke('portolan:projects:adr-revise', input),
  projectsRepoIndex: async (projectId: string, repoPath: string) =>
    ipcRenderer.invoke('portolan:projects:repo-index', { projectId, repoPath }),
  projectsRepoCancel: async (projectId: string) =>
    ipcRenderer.invoke('portolan:projects:repo-cancel', { projectId }),
  projectsRepoLearn: async (projectId: string) =>
    ipcRenderer.invoke('portolan:projects:repo-learn', { projectId }),
  projectsDefenseQuestions: async (projectId: string, difficulty?: string) =>
    ipcRenderer.invoke('portolan:projects:defense-questions', { projectId, difficulty }),
  projectsDefenseAssess: async (projectId: string, questionId: string, responseText: string) =>
    ipcRenderer.invoke('portolan:projects:defense-assess', { projectId, questionId, responseText }),
  projectsPortfolioGet: async (projectId: string) =>
    ipcRenderer.invoke('portolan:projects:portfolio-get', { projectId }),
  projectsPortfolioSaveNotes: async (projectId: string, notes: string) =>
    ipcRenderer.invoke('portolan:projects:portfolio-save-notes', { projectId, notes }),

  // ── Opportunity Radar (Phase 5) ──
  radarListOpportunities: async (filter?: { kind?: string; search?: string; eligibility?: string }) =>
    ipcRenderer.invoke('portolan:radar:list-opportunities', filter ?? {}),
  radarGetOpportunity: async (opportunityId: string) =>
    ipcRenderer.invoke('portolan:radar:get-opportunity', { opportunityId }),
  radarImportEnvelope: async (jsonText: string) =>
    ipcRenderer.invoke('portolan:radar:import-envelope', { jsonText }),
  radarImportManual: async (input: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:radar:import-manual', input),
  radarExportEnvelope: async () =>
    ipcRenderer.invoke('portolan:radar:export-envelope'),
  radarListSources: async () =>
    ipcRenderer.invoke('portolan:radar:list-sources'),
  radarSaveSource: async (input: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:radar:save-source', input),
  radarToggleSource: async (sourceId: string, enabled: boolean) =>
    ipcRenderer.invoke('portolan:radar:toggle-source', { sourceId, enabled }),
  radarSyncSources: async (sourceId?: string) =>
    ipcRenderer.invoke('portolan:radar:sync-sources', { sourceId }),
  radarCancelSync: async () =>
    ipcRenderer.invoke('portolan:radar:cancel-sync'),
  radarUpdateApplication: async (input: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:radar:update-application', input),
  radarExportIcs: async (opportunityId: string) =>
    ipcRenderer.invoke('portolan:radar:export-ics', { opportunityId }),
  radarSaveHackathonWorkspace: async (workspace: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:radar:save-hackathon-workspace', workspace),
  radarExportHackathonBrief: async (opportunityId: string) =>
    ipcRenderer.invoke('portolan:radar:export-hackathon-brief', { opportunityId }),
  radarBuildRoadmap: async (input: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:radar:build-roadmap', input),
  radarSaveRoadmap: async (roadmap: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:radar:save-roadmap', roadmap),
  radarListRoadmaps: async () =>
    ipcRenderer.invoke('portolan:radar:list-roadmaps'),
  radarCareerFoundations: async () =>
    ipcRenderer.invoke('portolan:radar:career-foundations'),

  // ── Phase 6: Portolan Career ──────────────────────────────────────────────
  careerOverview: async () =>
    ipcRenderer.invoke('portolan:career:overview'),
  careerRecommendRoles: async (input?: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:career:recommend-roles', input ?? {}),
  careerBuildRoadmap: async (input: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:career:build-roadmap', input),
  careerSaveRoadmap: async (input: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:career:save-roadmap', input),
  careerPauseResumeRoadmap: async (roadmapId: string, action?: 'PAUSE' | 'RESUME') =>
    ipcRenderer.invoke('portolan:career:pause-resume-roadmap', { roadmapId, action }),
  careerUpdateMilestoneStatus: async (roadmapId: string, milestoneId: string, status: string) =>
    ipcRenderer.invoke('portolan:career:update-milestone-status', { roadmapId, milestoneId, status }),
  careerSaveClaim: async (input: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:career:save-claim', input),
  careerConfirmClaim: async (claimId: string) =>
    ipcRenderer.invoke('portolan:career:confirm-claim', { claimId }),
  careerDeleteClaim: async (claimId: string) =>
    ipcRenderer.invoke('portolan:career:delete-claim', { claimId }),
  careerImportVerifiedClaims: async () =>
    ipcRenderer.invoke('portolan:career:import-verified-claims'),
  careerUntrustedPreviewImport: async (rawContent: string, format: string) =>
    ipcRenderer.invoke('portolan:career:untrusted-preview-import', { rawContent, format }),
  careerCommitImportedClaims: async (claims: unknown[], confirmedByStudent: boolean) =>
    ipcRenderer.invoke('portolan:career:commit-imported-claims', { claims, confirmedByStudent }),
  careerSaveResumeVersion: async (input?: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:career:save-resume-version', input ?? {}),
  careerExportJsonResume: async (versionId?: string) =>
    ipcRenderer.invoke('portolan:career:export-json-resume', { versionId }),
  careerExportPdfResume: async (input?: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:career:export-pdf-resume', input ?? {}),
  careerAnalyzeJobAlignment: async (input: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:career:analyze-job-alignment', input),
  careerApproveTailoringDiff: async (input: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:career:approve-tailoring-diff', input),
  careerInterviewCatalog: async () =>
    ipcRenderer.invoke('portolan:career:interview-catalog'),
  careerInterviewStart: async (input: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:career:interview-start', input),
  careerInterviewSubmitAnswer: async (input: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:career:interview-submit-answer', input),
  careerRunSqlExercise: async (exerciseId: string, studentSql: string) =>
    ipcRenderer.invoke('portolan:career:run-sql-exercise', { exerciseId, studentSql }),

  // ── Phase 7: Universal Companion & Personal Memory ────────────────────────
  companionQuery: async (input: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:companion:query', input),
  companionGetState: async (input?: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:companion:get-state', input ?? {}),
  companionSaveMemory: async (input: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:companion:save-memory', input),
  companionCorrectMemory: async (input: {
    id: string
    content: string
    category?: string
    scope?: string
  }) => ipcRenderer.invoke('portolan:companion:correct-memory', input),
  companionDeleteMemory: async (id: string) =>
    ipcRenderer.invoke('portolan:companion:delete-memory', { id }),
  companionToggleMemoryCategory: async (category: string, disabled: boolean) =>
    ipcRenderer.invoke('portolan:companion:toggle-memory-category', { category, disabled }),
  companionClearTempMemory: async () =>
    ipcRenderer.invoke('portolan:companion:clear-temp-memory'),
  companionExportMemories: async () =>
    ipcRenderer.invoke('portolan:companion:export-memories'),
  companionRespondCollision: async (collisionId: string, decision: 'ACCEPTED' | 'DISMISSED') =>
    ipcRenderer.invoke('portolan:companion:respond-collision', { collisionId, decision }),
  companionRunWorkflow: async (kind: string, params?: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:companion:run-workflow', { kind, params: params ?? {} }),
  companionExecuteTool: async (input: Record<string, unknown>) =>
    ipcRenderer.invoke('portolan:companion:execute-tool', input),
  academicParseSyllabusPreview: async (input: {
    rawText: string
    courseCode?: string
    courseName?: string
    university?: string
    programme?: string
    semester?: string
  }) => ipcRenderer.invoke('portolan:academic:parse-syllabus-preview', input),
  academicSaveSyllabus: async (syllabus: any) =>
    ipcRenderer.invoke('portolan:academic:save-syllabus', syllabus),
  academicListSyllabi: async () =>
    ipcRenderer.invoke('portolan:academic:list-syllabi'),
  academicDeleteSyllabus: async (id: string) =>
    ipcRenderer.invoke('portolan:academic:delete-syllabus', { id }),
  academicBuildUnitPlan: async (syllabusId: string, unitNumber: number) =>
    ipcRenderer.invoke('portolan:academic:build-unit-plan', { syllabusId, unitNumber }),
  academicDiscoverResources: async (input: {
    discoveryId?: string
    sourceKind: string
    target: string
    allowedLocalRoot?: string
  }) => ipcRenderer.invoke('portolan:academic:discover-resources', input),
  academicCancelDiscovery: async (discoveryId?: string) =>
    ipcRenderer.invoke('portolan:academic:cancel-discovery', { discoveryId }),
  academicApproveResources: async (input: {
    items: unknown[]
    courseId?: string
    indexLocalFiles?: boolean
  }) => ipcRenderer.invoke('portolan:academic:approve-resources', input),
  academicListResources: async () =>
    ipcRenderer.invoke('portolan:academic:list-resources'),
  academicDeleteResource: async (id: string) =>
    ipcRenderer.invoke('portolan:academic:delete-resource', { id }),
  academicGdriveStatus: async () =>
    ipcRenderer.invoke('portolan:academic:gdrive-status'),
  academicGdriveConnect: async (input?: { accountHint?: string; liveAuthorized?: boolean }) =>
    ipcRenderer.invoke('portolan:academic:gdrive-connect', input ?? {}),
  academicGdriveRevoke: async () =>
    ipcRenderer.invoke('portolan:academic:gdrive-revoke'),
  academicGdriveOauthStart: async (input: { clientId: string; accountHint?: string }) =>
    ipcRenderer.invoke('portolan:academic:gdrive-oauth-start', input),
  academicImportResourcePack: async (input: { pack: unknown; approved?: boolean; courseId?: string }) =>
    ipcRenderer.invoke('portolan:academic:import-resource-pack', input),
  academicPyqParseImport: async (input: {
    rawText: string
    title?: string
    courseCode?: string
    examYear?: string
    semester?: string
    sourceRef?: string
    syllabusId?: string
    save?: boolean
  }) => ipcRenderer.invoke('portolan:academic:pyq-parse-import', input),
  academicPyqList: async () =>
    ipcRenderer.invoke('portolan:academic:pyq-list'),
  academicPyqCorrectQuestion: async (input: {
    paperId: string
    questionId: string
    text?: string
    marks?: number | null
    unitNumber?: number | null
    unitTitle?: string
  }) => ipcRenderer.invoke('portolan:academic:pyq-correct-question', input),
  academicPyqDelete: async (id: string) =>
    ipcRenderer.invoke('portolan:academic:pyq-delete', { id }),
  academicPyqGenerateFlashcards: async (input?: { unitNumber?: number; topic?: string }) =>
    ipcRenderer.invoke('portolan:academic:pyq-generate-flashcards', input ?? {}),
  academicRescueGet: async () =>
    ipcRenderer.invoke('portolan:academic:rescue-get'),
  academicRescueSave: async (input: { enabled: boolean; paused?: boolean; exams: unknown[] }) =>
    ipcRenderer.invoke('portolan:academic:rescue-save', input),
}

contextBridge.exposeInMainWorld('portolanDesktop', bridge)
contextBridge.exposeInMainWorld('gravitasDesktop', bridge)
contextBridge.exposeInMainWorld('electronAPI', {
  ollama: ollamaBridge,
})
