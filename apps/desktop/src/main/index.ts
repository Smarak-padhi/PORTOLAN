/**
 * GRAVITAS D0/D1 — Electron Main Process Entry Point
 *
 * Implements security baseline:
 * - nodeIntegration: false
 * - contextIsolation: true
 * - sandbox: true
 * - webSecurity: true
 * - will-navigate blocked
 * - windowOpenHandler denied
 * - CSP: default-src 'self', no unsafe-eval, no remote scripts
 */

import { app, BrowserWindow, ipcMain, utilityProcess, session, Tray, Menu, nativeImage, globalShortcut, dialog, powerMonitor, shell } from 'electron'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join, resolve, basename, isAbsolute } from 'node:path'
import { existsSync, lstatSync, realpathSync, readFileSync, statSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { DesktopSupervisor } from './supervisor.js'
import { resolvePortolanDataRoot, resolveGravitasDataRoot, LocalProfileRegistry } from '@gravitas/core'
import { PersonalCompassStorage, type SavePersonalCompassInput, type CompassResetSection } from '../compass/personalCompassStorage.js'
import {
  CANONICAL_VAULT_DOC_TYPES,
  MAX_VAULT_CONTENT_BYTES,
  type KernelLifecycleStatus,
  type SafeDesktopError,
  type OperatorIntent,
  type DesktopLifecycleState,
  type StudyGuardianRequestPayload,
  type CanonicalVaultDocType,
  type SaveDocumentInput,
  type GetDocumentInput,
  type ListDocumentsInput,
  type ListRevisionsInput,
  type GetRevisionInput,
  type RestoreRevisionInput,
  type VaultErrorCode,
  type PrepareHandoffPreviewInput,
  type ExportHandoffBundleInput,
  type ReconcileHandoffInput,
  type BindRepositoryInput,
  type RelinkRepositoryInput,
  type RelinkRepositoryResult,
  type UnbindRepositoryInput,
  type UnbindRepositoryResult,
  type GetRepositoryBindingInput,
  type GetRepositoryStatusInput,
  type SelectRepositoryFolderResult,
  type PreviewTaskContextInput,
  type PreviewTaskContextResult,
  type ExportTaskBriefInput,
  type ExportTaskBriefResult,
  type OllamaStreamStartRequest,
  type OllamaStreamCancelRequest,
  type OllamaStreamStartResponse,
  type OllamaStreamCancelResponse,
  type OllamaStreamEvent,
  type OllamaStreamErrorCode,
} from '../types.js'
import { LocalOllamaAdapter, LocalOllamaStreamError } from '@gravitas/gateways'
import {
  TaskContextAssembler,
  TaskContextError,
  type TaskContextPreviewPayload,
  type TaskContextVaultReader,
  type TaskContextRepoBindingService,
} from '../task-context.js'
import {
  TaskExportService,
  TaskExportAuthorizationManager,
  TaskExportError,
  type TaskExportAuthorizationTicket,
} from '../task-export.js'
import { VaultError, IdeasVaultStore } from '../assistant/ideasVault.js'
import {
  RepositoryBindingService,
  RepositoryBindingError,
  type WorkspaceRepositoryBinding,
  type WorkspaceRepositoryStatusResult,
} from '../repository-binding.js'
import {
  DocumentIngestionService,
  discoverAcademicSubjects,
  type DiscoveredAcademicSubject,
  type CourseRecord,
  type CourseDocumentRecord,
  type CreateCourseInput,
  type UpdateCourseInput,
  type CourseWithStats,
  type DocumentChunkRecord,
  type StudentAssignmentPlan,
  type SaveAssignmentPlanInput,
  type FilePickerResult,
  type IngestDocumentInput,
  type SearchDocumentsInput,
  type CourseSearchResult,
  type DocumentIngestionResult,
} from '../ingestion/index.js'
import {
  AssignmentBreakerEngine,
  type AssignmentAnalysis,
  type AnalyzeAssignmentInput,
  type AssignmentAnalysisResult,
  type AssignmentAnalysisLlmClient,
} from '../analyzer/index.js'
import {
  SocraticTutorEngine,
  type TutorQueryInput,
  type TutorQueryResult,
  type TutorHelpLevel,
} from '../tutor/index.js'
import { FlashcardService } from '../flashcards/flashcardService.js'
import { extractPdfWithOcr } from '../ingestion/ocrService.js'
import {
  LibraryService,
  LibraryStorage,
  type LibraryFolderRoot,
  type LibraryScanPreview,
  type LibraryScanProgress,
  type LibrarySearchQuery,
  type LibrarySearchResult,
  type ListFilesFilter,
  type ListFilesResult,
  type FolderSelectResult,
  type FileActionResult,
} from '../library/index.js'
import {
  UnifiedSearchService,
  type UnifiedSearchQuery,
  type UnifiedSearchResult,
} from '../search/index.js'
import {
  RecentActivityService,
  type RecentActivityItem,
  type RecordActivityInput,
  type ResumeLearningContext,
} from '../activity/index.js'
import {
  DiscoveryStorage,
  TopicDiscoveryService,
  ConnectionSuggestionService,
} from '../discovery/index.js'
import { DesktopContinuityManager, ContinuityError } from './continuity.js'

const __dirname = dirname(fileURLToPath(import.meta.url))

export function resolveContinuityRepoRoot(): string {
  const envVal = process.env.GRAVITAS_REPO_ROOT
  if (envVal === undefined) {
    return process.cwd()
  }

  if (process.env.GRAVITAS_TEST_MODE !== '1') {
    throw new Error('GRAVITAS_REPO_ROOT override is only permitted when GRAVITAS_TEST_MODE=1')
  }

  const trimmed = envVal.trim()
  if (!trimmed) {
    throw new Error('GRAVITAS_REPO_ROOT cannot be empty or whitespace')
  }

  const resolved = resolve(trimmed)
  if (!existsSync(resolved)) {
    throw new Error(`GRAVITAS_REPO_ROOT directory does not exist: ${resolved}`)
  }

  const stat = lstatSync(resolved)
  if (stat.isSymbolicLink()) {
    throw new Error(`GRAVITAS_REPO_ROOT cannot be a symbolic link: ${resolved}`)
  }
  if (!stat.isDirectory()) {
    throw new Error(`GRAVITAS_REPO_ROOT is not a directory: ${resolved}`)
  }

  const canonical = realpathSync(resolved)

  // Guard against pointing to the protected host repository
  const protectedHostRoots = [
    realpathSync(process.cwd()),
  ]
  try {
    protectedHostRoots.push(realpathSync(resolve(__dirname, '../../../..')))
  } catch {}

  const canonicalLower = canonical.toLowerCase()
  for (const hostRoot of protectedHostRoots) {
    if (canonicalLower === hostRoot.toLowerCase()) {
      throw new Error(`GRAVITAS_REPO_ROOT cannot point to protected host repository: ${canonical}`)
    }
  }

  return canonical
}

export function resolveContinuityUserDataDir(): string | undefined {
  const envVal = process.env.PORTOLAN_USER_DATA_DIR || process.env.GRAVITAS_USER_DATA_DIR
  if (envVal && envVal.trim()) {
    return resolve(envVal.trim())
  }
  return undefined
}

export function resetContinuityManager(
  customRoot?: string,
  customUserData?: string,
  customBindingService?: RepositoryBindingService
): DesktopContinuityManager {
  continuityManager = new DesktopContinuityManager({
    repoRoot: customRoot ?? resolveContinuityRepoRoot(),
    userDataDir: customUserData ?? resolveContinuityUserDataDir(),
    bindingService: customBindingService ?? activeRepositoryBindingService ?? undefined,
  })
  return continuityManager
}

let activeRepositoryBindingService: RepositoryBindingService | null = null

export function getRepositoryBindingService(customDataRoot?: string): RepositoryBindingService {
  if (activeRepositoryBindingService) {
    return activeRepositoryBindingService
  }
  const dataRoot = customDataRoot || getActiveProfileDataRoot()
  const vaultStore = new IdeasVaultStore(dataRoot)
  activeRepositoryBindingService = new RepositoryBindingService(vaultStore)
  return activeRepositoryBindingService
}

export function resetRepositoryBindingService(service?: RepositoryBindingService | null): void {
  activeRepositoryBindingService = service ?? null
  if (service && continuityManager) {
    continuityManager.setBindingService(service)
  }
}

export function getBaseDataRoot(): string {
  return process.env['PORTOLAN_DATA_ROOT'] || process.env['GRAVITAS_DATA_ROOT'] || resolvePortolanDataRoot().dataRoot
}

export function getActiveProfileDataRoot(): string {
  const baseRoot = getBaseDataRoot()
  try {
    return new LocalProfileRegistry(baseRoot).getActiveProfile().dataRoot
  } catch {
    return baseRoot
  }
}

let activePersonalCompassStorage: PersonalCompassStorage | null = null

export function getPersonalCompassStorage(customDataRoot?: string): PersonalCompassStorage {
  if (activePersonalCompassStorage && !customDataRoot) {
    return activePersonalCompassStorage
  }
  const ingestionSvc = getDocumentIngestionService(customDataRoot)
  const storage = new PersonalCompassStorage(ingestionSvc.getStorage().getDatabase())
  if (!customDataRoot) {
    activePersonalCompassStorage = storage
  }
  return storage
}

export function resetAllProfileBoundServices(): void {
  try {
    activeDocumentIngestionService?.getStorage().close()
  } catch {}
  try {
    activeLibraryService?.getStorage().close()
  } catch {}
  activeDocumentIngestionService = null
  activeAssignmentBreakerEngine = null
  activeSocraticTutorEngine = null
  activeLibraryService = null
  activeUnifiedSearchService = null
  activeRecentActivityService = null
  activeDiscoveryStorage = null
  activeTopicDiscoveryService = null
  activeConnectionSuggestionService = null
  activePersonalCompassStorage = null
  activeRepositoryBindingService = null
}

let activeDocumentIngestionService: DocumentIngestionService | null = null

export function getDocumentIngestionService(customDataRoot?: string): DocumentIngestionService {
  if (activeDocumentIngestionService) {
    return activeDocumentIngestionService
  }
  const dataRoot = customDataRoot || getActiveProfileDataRoot()
  activeDocumentIngestionService = new DocumentIngestionService(dataRoot)
  return activeDocumentIngestionService
}

export function resetDocumentIngestionService(service?: DocumentIngestionService | null): void {
  activeDocumentIngestionService = service ?? null
}

let activeAssignmentBreakerEngine: AssignmentBreakerEngine | null = null

export function getAssignmentBreakerEngine(
  customDataRoot?: string,
  llmClient?: AssignmentAnalysisLlmClient
): AssignmentBreakerEngine {
  if (activeAssignmentBreakerEngine && !llmClient) {
    return activeAssignmentBreakerEngine
  }
  const ingestionSvc = getDocumentIngestionService(customDataRoot)
  activeAssignmentBreakerEngine = new AssignmentBreakerEngine(ingestionSvc.getStorage(), llmClient)
  return activeAssignmentBreakerEngine
}

export function resetAssignmentBreakerEngine(engine?: AssignmentBreakerEngine | null): void {
  activeAssignmentBreakerEngine = engine ?? null
}

let activeSocraticTutorEngine: SocraticTutorEngine | null = null

export function getSocraticTutorEngine(
  customDataRoot?: string,
  llmClient?: AssignmentAnalysisLlmClient
): SocraticTutorEngine {
  if (activeSocraticTutorEngine && !llmClient) {
    return activeSocraticTutorEngine
  }
  const ingestionSvc = getDocumentIngestionService(customDataRoot)
  activeSocraticTutorEngine = new SocraticTutorEngine(ingestionSvc.getStorage(), llmClient)
  return activeSocraticTutorEngine
}

export function resetSocraticTutorEngine(engine?: SocraticTutorEngine | null): void {
  activeSocraticTutorEngine = engine ?? null
}

const activeTutorQueries = new Map<string, AbortController>()

export function clearActiveTutorQueries(): void {
  for (const controller of activeTutorQueries.values()) {
    try {
      controller.abort()
    } catch {}
  }
  activeTutorQueries.clear()
}

let activeLibraryService: LibraryService | null = null

export function getLibraryService(customDataRoot?: string): LibraryService {
  if (activeLibraryService) {
    return activeLibraryService
  }
  const dataRoot = customDataRoot || getActiveProfileDataRoot()
  const storage = new LibraryStorage(dataRoot)
  activeLibraryService = new LibraryService(storage)
  return activeLibraryService
}

export function resetLibraryService(service?: LibraryService | null): void {
  activeLibraryService = service ?? null
}

let activeUnifiedSearchService: UnifiedSearchService | null = null

export function getUnifiedSearchService(customDataRoot?: string): UnifiedSearchService {
  if (activeUnifiedSearchService) {
    return activeUnifiedSearchService
  }
  const libSvc = getLibraryService(customDataRoot)
  activeUnifiedSearchService = new UnifiedSearchService(libSvc.getStorage().getDatabase())
  return activeUnifiedSearchService
}

export function resetUnifiedSearchService(service?: UnifiedSearchService | null): void {
  activeUnifiedSearchService = service ?? null
}

let activeRecentActivityService: RecentActivityService | null = null

export function getRecentActivityService(customDataRoot?: string): RecentActivityService {
  if (activeRecentActivityService) {
    return activeRecentActivityService
  }
  const libSvc = getLibraryService(customDataRoot)
  activeRecentActivityService = new RecentActivityService(libSvc.getStorage().getDatabase())
  return activeRecentActivityService
}

export function resetRecentActivityService(service?: RecentActivityService | null): void {
  activeRecentActivityService = service ?? null
}

let activeFlashcardService: FlashcardService | null = null

export function getFlashcardService(customDataRoot?: string): FlashcardService {
  if (activeFlashcardService) {
    return activeFlashcardService
  }
  const libSvc = getLibraryService(customDataRoot)
  activeFlashcardService = new FlashcardService(libSvc.getStorage().getDatabase())
  return activeFlashcardService
}

let activeDiscoveryStorage: DiscoveryStorage | null = null
let activeTopicDiscoveryService: TopicDiscoveryService | null = null
let activeConnectionSuggestionService: ConnectionSuggestionService | null = null

export function getDiscoveryStorage(customDataRoot?: string): DiscoveryStorage {
  if (activeDiscoveryStorage) return activeDiscoveryStorage
  const libSvc = getLibraryService(customDataRoot)
  activeDiscoveryStorage = new DiscoveryStorage(libSvc.getStorage().getDatabase())
  return activeDiscoveryStorage
}

export function resetDiscoveryStorage(storage?: DiscoveryStorage | null): void {
  activeDiscoveryStorage = storage ?? null
}

export function getTopicDiscoveryService(customDataRoot?: string): TopicDiscoveryService {
  if (activeTopicDiscoveryService) return activeTopicDiscoveryService
  const storage = getDiscoveryStorage(customDataRoot)
  const libSvc = getLibraryService(customDataRoot)
  activeTopicDiscoveryService = new TopicDiscoveryService(libSvc.getStorage().getDatabase(), storage)
  return activeTopicDiscoveryService
}

export function resetTopicDiscoveryService(service?: TopicDiscoveryService | null): void {
  activeTopicDiscoveryService = service ?? null
}

export function getConnectionSuggestionService(customDataRoot?: string): ConnectionSuggestionService {
  if (activeConnectionSuggestionService) return activeConnectionSuggestionService
  const storage = getDiscoveryStorage(customDataRoot)
  const topicSvc = getTopicDiscoveryService(customDataRoot)
  const libSvc = getLibraryService(customDataRoot)
  activeConnectionSuggestionService = new ConnectionSuggestionService(
    libSvc.getStorage().getDatabase(),
    storage,
    topicSvc
  )
  return activeConnectionSuggestionService
}

export function resetConnectionSuggestionService(service?: ConnectionSuggestionService | null): void {
  activeConnectionSuggestionService = service ?? null
}

export let continuityManager = new DesktopContinuityManager({
  repoRoot: resolveContinuityRepoRoot(),
  userDataDir: resolveContinuityUserDataDir(),
})
export const PRELOAD_PATH = join(__dirname, '../preload/index.cjs')
export const RENDERER_HTML_PATH = join(__dirname, '../renderer/index.html')
export const COMPANION_HTML_PATH = join(__dirname, '../renderer/companion.html')
export const KERNEL_HOST_PATH = join(__dirname, '../kernel-host/index.mjs')
export const TRAY_ICON_PATH = join(__dirname, '../../assets/tray-icon.png')
export const APP_ICON_PATH = join(__dirname, '../../assets/icon.png')

export const DEFAULT_COMPANION_SHORTCUT = 'CommandOrControl+Shift+Space'
export const FALLBACK_COMPANION_SHORTCUT = 'Alt+Shift+G'

let mainWindow: BrowserWindow | null = null
let companionWindow: BrowserWindow | null = null
let supervisor: DesktopSupervisor | null = null
let tray: Tray | null = null
let isQuittingApp = false
let lifecycleState: DesktopLifecycleState = 'WINDOW_OPEN'
let registeredCompanionShortcut: string | null = null

export function getLifecycleState(): DesktopLifecycleState {
  return lifecycleState
}

export function setLifecycleState(state: DesktopLifecycleState): void {
  lifecycleState = state
}

export function getCompanionWindow(): BrowserWindow | null {
  return companionWindow
}

export function getRegisteredCompanionShortcut(): string | null {
  return registeredCompanionShortcut
}

export function configureSecurityPolicies(): void {
  // 1. Content Security Policy header enforcement
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; font-src 'self';",
        ],
      },
    })
  })
}

export function createDesktopWindow(): BrowserWindow {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (!mainWindow.isVisible()) {
      mainWindow.show()
    }
    if (mainWindow.isMinimized()) {
      mainWindow.restore()
    }
    mainWindow.focus()
    setLifecycleState('WINDOW_OPEN')
    return mainWindow
  }

  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    title: 'Portolan — Personal Academic & Knowledge Environment',
    icon: APP_ICON_PATH,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      preload: PRELOAD_PATH,
    },
  })

  // 2. Strict navigation policy: block all in-app navigation away from canonical application document
  win.webContents.on('will-navigate', (event, url) => {
    try {
      const allowedUrl = pathToFileURL(RENDERER_HTML_PATH).href
      if (url !== allowedUrl) {
        event.preventDefault()
      }
    } catch {
      event.preventDefault()
    }
  })

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  // Wave D2 Deterministic Close Policy: Close hides window instead of destroying application
  win.on('close', (event) => {
    if (!isQuittingApp) {
      event.preventDefault()
      win.hide()
      setLifecycleState('WINDOW_HIDDEN')
    }
  })

  win.loadFile(RENDERER_HTML_PATH)
  win.once('ready-to-show', () => {
    win.show()
    setLifecycleState('WINDOW_OPEN')
  })

  mainWindow = win
  return win
}

/**
 * V1-F-01: Creates or returns the small, draggable, always-on-top Floating Desktop Companion window.
 */
export function createCompanionWindow(showImmediately = false): BrowserWindow {
  if (companionWindow && !companionWindow.isDestroyed()) {
    if (showImmediately) {
      companionWindow.show()
      companionWindow.focus()
    }
    return companionWindow
  }

  const win = new BrowserWindow({
    width: 420,
    height: 560,
    minWidth: 340,
    minHeight: 420,
    frame: false,
    alwaysOnTop: true,
    resizable: true,
    skipTaskbar: false,
    show: false,
    title: 'Portolan Companion',
    icon: APP_ICON_PATH,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      preload: PRELOAD_PATH,
    },
  })

  win.setAlwaysOnTop(true, 'floating')

  win.webContents.on('will-navigate', (event, url) => {
    try {
      const allowedUrl = pathToFileURL(COMPANION_HTML_PATH).href
      if (url !== allowedUrl) {
        event.preventDefault()
      }
    } catch {
      event.preventDefault()
    }
  })

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  win.on('close', (event) => {
    if (!isQuittingApp) {
      event.preventDefault()
      win.hide()
    }
  })

  win.loadFile(COMPANION_HTML_PATH)
  win.once('ready-to-show', () => {
    if (showImmediately) {
      win.show()
      win.focus()
    }
  })

  companionWindow = win
  return win
}

export function showCompanionWindow(): BrowserWindow {
  const win = createCompanionWindow(true)
  if (!win.isDestroyed()) {
    win.show()
    win.focus()
    win.webContents.send('gravitas:projection-update', 'IDEAS_VAULT')
  }
  return win
}

export function hideCompanionWindow(): void {
  if (companionWindow && !companionWindow.isDestroyed() && companionWindow.isVisible()) {
    companionWindow.hide()
  }
}

export function toggleCompanionWindow(): { visible: boolean; window: BrowserWindow } {
  if (companionWindow && !companionWindow.isDestroyed() && companionWindow.isVisible()) {
    companionWindow.hide()
    return { visible: false, window: companionWindow }
  }
  const win = showCompanionWindow()
  return { visible: true, window: win }
}

export function registerCompanionShortcut(
  shortcut: string = DEFAULT_COMPANION_SHORTCUT,
  onTrigger?: () => void
): boolean {
  try {
    if (!globalShortcut || typeof globalShortcut.register !== 'function') {
      return false
    }
    const handler = onTrigger ?? (() => {
      toggleCompanionWindow()
    })
    let ok = globalShortcut.register(shortcut, handler)
    if (ok) {
      registeredCompanionShortcut = shortcut
      return true
    }
    if (shortcut !== FALLBACK_COMPANION_SHORTCUT) {
      ok = globalShortcut.register(FALLBACK_COMPANION_SHORTCUT, handler)
      if (ok) {
        registeredCompanionShortcut = FALLBACK_COMPANION_SHORTCUT
        return true
      }
    }
    return false
  } catch {
    return false
  }
}

export function unregisterCompanionShortcuts(): void {
  try {
    if (globalShortcut && typeof globalShortcut.unregisterAll === 'function') {
      globalShortcut.unregisterAll()
    }
  } catch {}
  registeredCompanionShortcut = null
}

export function restoreCommandCenter(): BrowserWindow {
  const win = createDesktopWindow()
  if (win && !win.isDestroyed()) {
    win.show()
    win.focus()
    setLifecycleState('WINDOW_OPEN')
    // Trigger fresh projection request for restored window
    win.webContents.send('gravitas:projection-update', 'OVERVIEW')
  }
  return win
}

export function hideCommandCenter(): void {
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
    mainWindow.hide()
    setLifecycleState('WINDOW_HIDDEN')
  }
}

export async function quitDesktopApp(): Promise<void> {
  if (isQuittingApp) {
    return
  }
  isQuittingApp = true
  setLifecycleState('QUIT_REQUESTED')

  unregisterCompanionShortcuts()

  if (supervisor && supervisor.getStatus() !== 'STOPPED') {
    setLifecycleState('KERNEL_STOPPING')
    await supervisor.shutdown()
  }

  if (companionWindow && !companionWindow.isDestroyed()) {
    companionWindow.destroy()
    companionWindow = null
  }

  if (tray) {
    tray.destroy()
    tray = null
  }

  setLifecycleState('APP_EXITING')
  app.exit(0)
}

export function updateTrayMenu(statusText: string = 'READY'): void {
  if (!tray) return

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Toggle Floating Companion (Ctrl+Shift+Space)',
      click: () => {
        toggleCompanionWindow()
      },
    },
    {
      label: 'Open Command Center',
      click: () => {
        restoreCommandCenter()
      },
    },
    { type: 'separator' },
    {
      label: `Kernel Status: ${statusText}`,
      enabled: false,
    },
    { type: 'separator' },
    {
      label: 'Quit Portolan',
      click: () => {
        quitDesktopApp()
      },
    },
  ])

  tray.setToolTip(`Portolan — Status: ${statusText}`)
  tray.setContextMenu(contextMenu)
}

export function createDesktopTray(): Tray | null {
  try {
    let icon: Electron.NativeImage
    try {
      icon = nativeImage.createFromPath(TRAY_ICON_PATH)
      if (icon.isEmpty()) {
        icon = nativeImage.createEmpty()
      }
    } catch {
      icon = nativeImage.createEmpty()
    }

    const t = new Tray(icon)
    t.on('double-click', () => {
      restoreCommandCenter()
    })

    tray = t
    updateTrayMenu('STARTING')
    return t
  } catch (err) {
    console.error('Tray creation failed:', err)
    return null
  }
}

function isAuthorizedWindowFrame(
  event: Electron.IpcMainInvokeEvent,
  targetWindow: BrowserWindow | null,
  expectedHtmlPath: string
): boolean {
  if (!targetWindow || targetWindow.isDestroyed()) {
    return false
  }
  if (!event.sender || event.sender !== targetWindow.webContents) {
    return false
  }
  if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame) {
    return false
  }
  if (event.senderFrame.parent !== null) {
    return false
  }
  try {
    const allowedUrl = pathToFileURL(expectedHtmlPath).href
    if (event.senderFrame.url !== allowedUrl) {
      return false
    }
  } catch {
    return false
  }
  return true
}

export function isAuthorizedRestartCaller(
  event: Electron.IpcMainInvokeEvent,
  activeWindow: BrowserWindow | null,
  activeCompanionWindow?: BrowserWindow | null
): boolean {
  if (isAuthorizedWindowFrame(event, activeWindow, RENDERER_HTML_PATH)) {
    return true
  }
  if (isAuthorizedWindowFrame(event, activeWindow, COMPANION_HTML_PATH)) {
    return true
  }
  if (activeCompanionWindow && isAuthorizedWindowFrame(event, activeCompanionWindow, COMPANION_HTML_PATH)) {
    return true
  }
  return false
}

export function validateOllamaStreamSender(
  event: Electron.IpcMainInvokeEvent,
  targetWindow: BrowserWindow | null,
  companionWindow?: BrowserWindow | null
): { valid: true } | { valid: false; code: string; message: string } {
  if (
    !event.sender ||
    ((!targetWindow || event.sender !== targetWindow.webContents) &&
      (!companionWindow || event.sender !== companionWindow.webContents))
  ) {
    return {
      valid: false,
      code: 'ERR_UNAUTHORIZED_SENDER',
      message: 'Sender is not an authorized window WebContents',
    }
  }
  if (event.sender.isDestroyed() || (event.sender as any).isCrashed?.()) {
    return {
      valid: false,
      code: 'ERR_SENDER_DESTROYED',
      message: 'Sender WebContents is destroyed or crashed',
    }
  }
  if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame) {
    return {
      valid: false,
      code: 'ERR_SUBFRAME_DISALLOWED',
      message: 'Subframes and worker contexts are disallowed',
    }
  }
  if (event.senderFrame.parent !== null) {
    return {
      valid: false,
      code: 'ERR_NESTED_FRAME_DISALLOWED',
      message: 'Nested frames are disallowed',
    }
  }
  try {
    const allowedRendererUrl = pathToFileURL(RENDERER_HTML_PATH).href
    const allowedCompanionUrl = pathToFileURL(COMPANION_HTML_PATH).href
    if (
      event.senderFrame.url !== allowedRendererUrl &&
      event.senderFrame.url !== allowedCompanionUrl
    ) {
      return {
        valid: false,
        code: 'ERR_UNTRUSTED_ORIGIN',
        message: 'Sender frame URL does not match authorized local file',
      }
    }
  } catch {
    return {
      valid: false,
      code: 'ERR_UNTRUSTED_ORIGIN',
      message: 'Failed to validate frame URL',
    }
  }
  return { valid: true }
}

export type OllamaStreamLifecycleState =
  | 'ACCEPTED'
  | 'STREAMING'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'FAILED'

export interface ActiveOllamaStreamSession {
  readonly requestId: string
  readonly senderWebContents: Electron.WebContents
  readonly abortController: AbortController
  state: OllamaStreamLifecycleState
  sequence: number
  outputBytes: number
  terminalEmitted: boolean
  readonly startedAt: number
}

const activeOllamaStreams = new Map<string, ActiveOllamaStreamSession>()

export function getActiveOllamaStreamsCount(): number {
  return activeOllamaStreams.size
}

export function getActiveOllamaStream(requestId: string): ActiveOllamaStreamSession | undefined {
  return activeOllamaStreams.get(requestId)
}

export function clearActiveOllamaStreams(): void {
  for (const session of activeOllamaStreams.values()) {
    try {
      session.abortController.abort()
    } catch {}
  }
  activeOllamaStreams.clear()
}

export type VaultIpcChannel =
  | 'gravitas:vault-save-document'
  | 'gravitas:vault-get-document'
  | 'gravitas:vault-list-documents'
  | 'gravitas:vault-list-revisions'
  | 'gravitas:vault-get-revision'
  | 'gravitas:vault-restore-revision'

export function sanitizeVaultError(err: unknown): Error {
  if (err instanceof ContinuityError) {
    const safeErr = new Error(err.message)
    ;(safeErr as any).code = err.code
    delete (safeErr as any).stack
    return safeErr
  }
  if (err instanceof RepositoryBindingError) {
    const safeErr = new Error(err.message)
    ;(safeErr as any).code = err.code
    delete (safeErr as any).stack
    return safeErr
  }
  if (err instanceof VaultError) {
    let msg = err.message
    if (/([A-Za-z]:\\[\w.-]+|\/[\w.-]+|ideas-vault\.db|SQLITE_|syntax error)/i.test(msg)) {
      msg = 'An unexpected storage error occurred while processing the memory vault operation.'
    }
    const safeErr = new Error(msg)
    ;(safeErr as any).code = err.code
    Object.assign(safeErr, err.details)
    ;(safeErr as any).message = msg
    delete (safeErr as any).stack
    return safeErr
  }
  if (err && typeof err === 'object') {
    const code = (err as any).code
    const rawMsg = String((err as any).message || '')
    const leaksSystemDetails = /([A-Za-z]:\\[\w.-]+|\/[\w.-]+|ideas-vault\.db|SQLITE_|syntax error)/i.test(rawMsg)
    const safeMessage = leaksSystemDetails
      ? 'An unexpected storage error occurred while processing the memory vault operation.'
      : rawMsg || 'A vault error occurred.'
    const safeErr = new Error(safeMessage)
    ;(safeErr as any).code = typeof code === 'string' ? code : 'TRANSACTION_FAILED'
    delete (safeErr as any).stack
    return safeErr
  }
  const safeErr = new Error('An unexpected storage error occurred while processing the memory vault operation.')
  ;(safeErr as any).code = 'TRANSACTION_FAILED'
  delete (safeErr as any).stack
  return safeErr
}

export function validateVaultIpcPayload<T = any>(channel: VaultIpcChannel, input: unknown): T {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new VaultError({
      code: 'INVALID_INPUT',
      message: 'Vault IPC payload must be a non-null object.',
    })
  }

  // Reject prototype keys
  const forbiddenKeys = ['__proto__', 'constructor', 'prototype']
  for (const key of forbiddenKeys) {
    if (Object.prototype.hasOwnProperty.call(input, key) || Object.getOwnPropertyNames(input).includes(key)) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: `Forbidden prototype key detected: "${key}".`,
      })
    }
  }

  // Check all enumerable keys against allowed keys per channel
  const allowedKeysMap: Record<VaultIpcChannel, readonly string[]> = {
    'gravitas:vault-save-document': [
      'projectNodeId',
      'docType',
      'content',
      'expectedRevisionNumber',
      'authorType',
      'authorIdentity',
      'authorId',
      'changeSummary',
    ],
    'gravitas:vault-get-document': ['projectNodeId', 'docType'],
    'gravitas:vault-list-documents': ['projectNodeId'],
    'gravitas:vault-list-revisions': ['projectNodeId', 'documentId', 'limit', 'offset'],
    'gravitas:vault-get-revision': ['projectNodeId', 'revisionId'],
    'gravitas:vault-restore-revision': [
      'projectNodeId',
      'documentId',
      'sourceRevisionNumber',
      'expectedCurrentRevisionNumber',
      'reason',
      'authorIdentity',
    ],
  }

  const normalizedChannel = (channel.startsWith('portolan:') ? channel.replace(/^portolan:/, 'gravitas:') : channel) as VaultIpcChannel
  const allowedKeys = allowedKeysMap[normalizedChannel]
  if (!allowedKeys) {
    throw new VaultError({
      code: 'INVALID_INPUT',
      message: `Unknown IPC channel: ${channel}`,
    })
  }

  const keys = Object.keys(input)
  for (const k of keys) {
    if (!allowedKeys.includes(k)) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: `Unknown property in IPC payload: "${k}".`,
      })
    }
  }

  const p = input as Record<string, any>

  // 1. projectNodeId is required on 100% of operations
  if (
    typeof p.projectNodeId !== 'string' ||
    p.projectNodeId.trim().length === 0 ||
    p.projectNodeId.length > 128 ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(p.projectNodeId)
  ) {
    throw new VaultError({
      code: 'INVALID_PROJECT_NODE',
      message: `Invalid projectNodeId: "${String(p.projectNodeId)}". Must be alphanumeric string up to 128 chars.`,
      projectNodeId: String(p.projectNodeId),
    })
  }

  // 2. Channel-specific validations
  switch (channel) {
    case 'gravitas:vault-save-document': {
      // docType must be one of the 7 canonical filenames
      if (typeof p.docType !== 'string' || !(CANONICAL_VAULT_DOC_TYPES as readonly string[]).includes(p.docType)) {
        throw new VaultError({
          code: 'UNSUPPORTED_DOCUMENT_TYPE',
          message: `Unsupported canonical document type: "${String(p.docType)}". Must be one of: ${CANONICAL_VAULT_DOC_TYPES.join(', ')}`,
          docType: String(p.docType),
        })
      }

      // content must be string and byte length <= MAX_VAULT_CONTENT_BYTES
      if (typeof p.content !== 'string') {
        throw new VaultError({
          code: 'INVALID_INPUT',
          message: 'Document content must be a string.',
        })
      }
      const byteLength = Buffer.byteLength(p.content.replace(/\r\n/g, '\n'), 'utf-8')
      if (byteLength > MAX_VAULT_CONTENT_BYTES) {
        throw new VaultError({
          code: 'CONTENT_TOO_LARGE',
          message: `Document content size (${byteLength} bytes) exceeds maximum permitted limit (${MAX_VAULT_CONTENT_BYTES} bytes / 2 MiB).`,
          maxAllowedBytes: MAX_VAULT_CONTENT_BYTES,
          actualBytes: byteLength,
        })
      }

      // expectedRevisionNumber: null or non-negative integer <= 1,000,000
      if (p.expectedRevisionNumber !== null && p.expectedRevisionNumber !== undefined) {
        if (
          !Number.isInteger(p.expectedRevisionNumber) ||
          p.expectedRevisionNumber < 0 ||
          p.expectedRevisionNumber > 1_000_000
        ) {
          throw new VaultError({
            code: 'INVALID_INPUT',
            message: 'expectedRevisionNumber must be null or a non-negative integer <= 1,000,000.',
          })
        }
      }

      // authorType: if provided, only 'OWNER' is permitted from renderer IPC.
      // Renderer cannot self-attest 'AI_ACCEPTED', and 'SYSTEM_IMPORT' is strictly barred.
      if (p.authorType !== undefined && p.authorType !== null) {
        if (p.authorType === 'SYSTEM_IMPORT') {
          throw new VaultError({
            code: 'INVALID_INPUT',
            message: 'SYSTEM_IMPORT authorType is strictly barred from renderer IPC.',
          })
        }
        if (p.authorType === 'AI_ACCEPTED') {
          throw new VaultError({
            code: 'INVALID_INPUT',
            message:
              'AI_ACCEPTED authorType is barred from renderer IPC without an independent trusted approval mechanism.',
          })
        }
        if (p.authorType !== 'OWNER') {
          throw new VaultError({
            code: 'INVALID_INPUT',
            message: `Unsupported authorType: "${String(p.authorType)}". Only 'OWNER' is permitted from renderer IPC.`,
          })
        }
      }

      // string length bounds
      if (p.changeSummary !== undefined && p.changeSummary !== null) {
        if (typeof p.changeSummary !== 'string' || p.changeSummary.length > 1024) {
          throw new VaultError({
            code: 'INVALID_INPUT',
            message: 'changeSummary must be a string up to 1024 characters.',
          })
        }
      }
      if (p.authorIdentity !== undefined && p.authorIdentity !== null) {
        if (typeof p.authorIdentity !== 'string' || p.authorIdentity.length > 128) {
          throw new VaultError({
            code: 'INVALID_INPUT',
            message: 'authorIdentity must be a string up to 128 characters.',
          })
        }
      }
      if (p.authorId !== undefined && p.authorId !== null) {
        if (typeof p.authorId !== 'string' || p.authorId.length > 128) {
          throw new VaultError({
            code: 'INVALID_INPUT',
            message: 'authorId must be a string up to 128 characters.',
          })
        }
      }
      break
    }

    case 'gravitas:vault-get-document': {
      if (typeof p.docType !== 'string' || !(CANONICAL_VAULT_DOC_TYPES as readonly string[]).includes(p.docType)) {
        throw new VaultError({
          code: 'UNSUPPORTED_DOCUMENT_TYPE',
          message: `Unsupported canonical document type: "${String(p.docType)}". Must be one of: ${CANONICAL_VAULT_DOC_TYPES.join(', ')}`,
          docType: String(p.docType),
        })
      }
      break
    }

    case 'gravitas:vault-list-documents': {
      break
    }

    case 'gravitas:vault-list-revisions': {
      if (typeof p.documentId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(p.documentId)) {
        throw new VaultError({
          code: 'INVALID_INPUT',
          message: 'documentId must be a valid non-empty identifier string.',
        })
      }
      if (p.limit !== undefined && p.limit !== null) {
        if (!Number.isInteger(p.limit) || p.limit < 1 || p.limit > 1000) {
          throw new VaultError({
            code: 'INVALID_INPUT',
            message: 'limit must be an integer between 1 and 1000.',
          })
        }
      }
      if (p.offset !== undefined && p.offset !== null) {
        if (!Number.isInteger(p.offset) || p.offset < 0) {
          throw new VaultError({
            code: 'INVALID_INPUT',
            message: 'offset must be a non-negative integer.',
          })
        }
      }
      break
    }

    case 'gravitas:vault-get-revision': {
      if (typeof p.revisionId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(p.revisionId)) {
        throw new VaultError({
          code: 'INVALID_INPUT',
          message: 'revisionId must be a valid non-empty identifier string.',
        })
      }
      break
    }

    case 'gravitas:vault-restore-revision': {
      if (typeof p.documentId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(p.documentId)) {
        throw new VaultError({
          code: 'INVALID_INPUT',
          message: 'documentId must be a valid non-empty identifier string.',
        })
      }
      if (!Number.isInteger(p.sourceRevisionNumber) || p.sourceRevisionNumber < 1) {
        throw new VaultError({
          code: 'INVALID_INPUT',
          message: 'sourceRevisionNumber must be an integer >= 1.',
        })
      }
      if (!Number.isInteger(p.expectedCurrentRevisionNumber) || p.expectedCurrentRevisionNumber < 1) {
        throw new VaultError({
          code: 'INVALID_INPUT',
          message: 'expectedCurrentRevisionNumber must be an integer >= 1.',
        })
      }
      if (p.reason !== undefined && p.reason !== null) {
        if (typeof p.reason !== 'string' || p.reason.length > 1024) {
          throw new VaultError({
            code: 'INVALID_INPUT',
            message: 'reason must be a string up to 1024 characters.',
          })
        }
      }
      if (p.authorIdentity !== undefined && p.authorIdentity !== null) {
        if (typeof p.authorIdentity !== 'string' || p.authorIdentity.length > 128) {
          throw new VaultError({
            code: 'INVALID_INPUT',
            message: 'authorIdentity must be a string up to 128 characters.',
          })
        }
      }
      break
    }
  }

  return input as T
}

const MANIFEST_ID_PATTERN = /^mft-[a-f0-9]{8}-[a-f0-9]{3}$/
const RECEIPT_ID_PATTERN = /^rcpt-[a-f0-9]{8}$/

export function validateContinuityIpcPayload(channel: string, input: unknown): any {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new VaultError({
      code: 'INVALID_INPUT',
      message: 'Continuity IPC payload must be a non-null object.',
    })
  }

  // Reject prototype-pollution attempts
  if (Object.getPrototypeOf(input) !== Object.prototype && Object.getPrototypeOf(input) !== null) {
    throw new VaultError({
      code: 'INVALID_INPUT',
      message: 'Forbidden prototype inheritance in Continuity IPC payload.',
    })
  }
  const ownProps = Object.getOwnPropertyNames(input)
  for (const prop of ownProps) {
    if (prop === '__proto__' || prop === 'constructor' || prop === 'prototype') {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: `Forbidden prototype property in Continuity IPC payload: "${prop}".`,
      })
    }
  }

  const allowedKeysMap: Record<string, readonly string[]> = {
    'gravitas:continuity-prepare-preview': [
      'projectNodeId',
      'milestoneId',
      'interruptionReason',
      'targetProvider',
      'allowedPaths',
      'targetGoal',
    ],
    'gravitas:continuity-export-bundle': [
      'projectNodeId',
      'stateToken',
      'previewNonce',
      'manifest',
      'targetProvider',
    ],
    'gravitas:continuity-reconcile': ['projectNodeId', 'manifestId'],
    'gravitas:continuity-get-status': ['projectNodeId'],
    'gravitas:continuity-get-diff': ['projectNodeId', 'manifestId'],
    'gravitas:continuity-accept-continuation': [
      'projectNodeId',
      'manifestId',
      'receiptId',
      'confirmationToken',
    ],
    'gravitas:continuity-discard-continuation': [
      'projectNodeId',
      'manifestId',
      'receiptId',
      'confirmationToken',
    ],
  }

  const normalizedChannel = (channel.startsWith('portolan:') ? channel.replace(/^portolan:/, 'gravitas:') : channel) as VaultIpcChannel
  const allowedKeys = allowedKeysMap[normalizedChannel]
  if (!allowedKeys) {
    throw new VaultError({
      code: 'INVALID_INPUT',
      message: `Unknown Continuity IPC channel: ${channel}`,
    })
  }

  const p = input as Record<string, any>
  for (const k of Object.keys(p)) {
    if (!allowedKeys.includes(k)) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: `Unknown property in Continuity IPC payload: "${k}".`,
      })
    }
  }

  if (
    typeof p.projectNodeId !== 'string' ||
    p.projectNodeId.trim().length === 0 ||
    p.projectNodeId.length > 128 ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(p.projectNodeId)
  ) {
    throw new VaultError({
      code: 'INVALID_PROJECT_NODE',
      message: `Invalid projectNodeId: "${String(p.projectNodeId)}".`,
    })
  }

  if (channel === 'gravitas:continuity-export-bundle') {
    if (typeof p.stateToken !== 'string' || p.stateToken.length !== 64) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'stateToken must be a valid 64-character hex string.',
      })
    }
    if (typeof p.previewNonce !== 'string' || p.previewNonce.trim().length === 0) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'previewNonce must be a non-empty string.',
      })
    }
    if (!p.manifest || typeof p.manifest !== 'object' || !p.manifest.manifestId) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'manifest must be a valid manifest object containing manifestId.',
      })
    }
  }

  if (channel === 'gravitas:continuity-reconcile' || channel === 'gravitas:continuity-get-diff') {
    if (typeof p.manifestId !== 'string' || !MANIFEST_ID_PATTERN.test(p.manifestId)) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: `Invalid manifestId: "${String(p.manifestId)}". Must match production format mft-xxxxxxxx-xxx.`,
      })
    }
  }

  if (channel === 'gravitas:continuity-accept-continuation') {
    if (typeof p.manifestId !== 'string' || !MANIFEST_ID_PATTERN.test(p.manifestId)) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: `Invalid manifestId: "${String(p.manifestId)}". Must match production format mft-xxxxxxxx-xxx.`,
      })
    }
    if (typeof p.receiptId !== 'string' || !RECEIPT_ID_PATTERN.test(p.receiptId)) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: `Invalid receiptId: "${String(p.receiptId)}". Must match production format rcpt-xxxxxxxx.`,
      })
    }
    if (
      p.confirmationToken !== undefined &&
      (typeof p.confirmationToken !== 'string' ||
        p.confirmationToken.length < 16 ||
        p.confirmationToken.length > 256)
    ) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'confirmationToken must be a valid token string between 16 and 256 characters.',
      })
    }
  }

  if (channel === 'gravitas:continuity-discard-continuation') {
    if (typeof p.manifestId !== 'string' || !MANIFEST_ID_PATTERN.test(p.manifestId)) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: `Invalid manifestId: "${String(p.manifestId)}". Must match production format mft-xxxxxxxx-xxx.`,
      })
    }
    if (
      p.receiptId !== undefined &&
      (typeof p.receiptId !== 'string' || !RECEIPT_ID_PATTERN.test(p.receiptId))
    ) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: `Invalid receiptId: "${String(p.receiptId)}". Must match production format rcpt-xxxxxxxx.`,
      })
    }
    if (
      p.confirmationToken !== undefined &&
      (typeof p.confirmationToken !== 'string' ||
        p.confirmationToken.length < 16 ||
        p.confirmationToken.length > 256)
    ) {
      throw new VaultError({
        code: 'INVALID_INPUT',
        message: 'confirmationToken must be a valid token string between 16 and 256 characters.',
      })
    }
  }

  return p
}

export type WorkspaceIpcChannel =
  | 'gravitas:workspace-get-repository-binding'
  | 'gravitas:workspace-get-repository-status'
  | 'gravitas:workspace-select-repository-folder'
  | 'gravitas:workspace-bind-repository'
  | 'gravitas:workspace-relink-repository'
  | 'gravitas:workspace-unbind-repository'

export function sanitizeWorkspaceError(err: unknown): Error {
  if (err instanceof RepositoryBindingError) {
    let msg = err.message
    msg = msg.replace(/([A-Za-z]:\\[\w.-]+|\/[\w.-]+)*ideas-vault\.db/gi, '[REDACTED_DB_PATH]')
    const safeErr = new Error(msg)
    ;(safeErr as any).code = err.code
    Object.assign(safeErr, err.details)
    ;(safeErr as any).message = msg
    delete (safeErr as any).stack
    return safeErr
  }
  if (err && typeof err === 'object') {
    const code = (err as any).code
    const rawMsg = String((err as any).message || '')
    const safeMsg = rawMsg.replace(/([A-Za-z]:\\[\w.-]+|\/[\w.-]+)*ideas-vault\.db/gi, '[REDACTED_DB_PATH]')
    const safeErr = new Error(safeMsg || 'A repository binding error occurred.')
    ;(safeErr as any).code = typeof code === 'string' ? code : 'ERR_REPOSITORY_VALIDATION_FAILED'
    delete (safeErr as any).stack
    return safeErr
  }
  const safeErr = new Error('An unexpected repository binding error occurred.')
  ;(safeErr as any).code = 'ERR_REPOSITORY_VALIDATION_FAILED'
  delete (safeErr as any).stack
  return safeErr
}

export function validateWorkspaceIpcPayload<T = any>(channel: WorkspaceIpcChannel, input: unknown): T {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_PATH_INVALID',
      message: 'Workspace IPC payload must be a non-null object.',
    })
  }

  // Reject prototype keys
  const forbiddenKeys = ['__proto__', 'constructor', 'prototype']
  for (const key of forbiddenKeys) {
    if (Object.prototype.hasOwnProperty.call(input, key) || Object.getOwnPropertyNames(input).includes(key)) {
      throw new RepositoryBindingError({
        code: 'ERR_REPOSITORY_PATH_INVALID',
        message: `Forbidden prototype key detected: "${key}".`,
      })
    }
  }

  const allowedKeysMap: Record<WorkspaceIpcChannel, readonly string[]> = {
    'gravitas:workspace-get-repository-binding': ['projectNodeId'],
    'gravitas:workspace-get-repository-status': ['projectNodeId'],
    'gravitas:workspace-select-repository-folder': [],
    'gravitas:workspace-bind-repository': ['projectNodeId', 'repoPath'],
    'gravitas:workspace-relink-repository': ['projectNodeId', 'newRepoPath'],
    'gravitas:workspace-unbind-repository': ['projectNodeId', 'confirmed'],
  }

  const normalizedChannel = (channel.startsWith('portolan:') ? channel.replace(/^portolan:/, 'gravitas:') : channel) as WorkspaceIpcChannel
  const allowedKeys = allowedKeysMap[normalizedChannel]
  if (!allowedKeys) {
    throw new RepositoryBindingError({
      code: 'ERR_REPOSITORY_PATH_INVALID',
      message: `Unknown workspace IPC channel: ${channel}`,
    })
  }

  const keys = Object.keys(input)
  for (const k of keys) {
    if (!allowedKeys.includes(k)) {
      throw new RepositoryBindingError({
        code: 'ERR_REPOSITORY_PATH_INVALID',
        message: `Unknown key "${k}" in payload for channel ${channel}.`,
      })
    }
  }

  // Validate projectNodeId if expected
  if (allowedKeys.includes('projectNodeId')) {
    const id = (input as any).projectNodeId
    if (typeof id !== 'string' || id.trim().length === 0 || id.length > 256 || id.includes('\0')) {
      throw new RepositoryBindingError({
        code: 'ERR_PROJECT_NOT_FOUND',
        message: 'projectNodeId must be a non-empty string between 1 and 256 characters without NUL bytes.',
        projectNodeId: typeof id === 'string' ? id : undefined,
      })
    }
  }

  // Validate repoPath if expected
  if (allowedKeys.includes('repoPath')) {
    const p = (input as any).repoPath
    if (typeof p !== 'string' || p.trim().length === 0 || p.length > 4096 || p.includes('\0')) {
      throw new RepositoryBindingError({
        code: 'ERR_REPOSITORY_PATH_INVALID',
        message: 'repoPath must be a non-empty string under 4096 characters without NUL bytes.',
        repoPath: typeof p === 'string' ? p : undefined,
      })
    }
  }

  // Validate newRepoPath if expected
  if (allowedKeys.includes('newRepoPath')) {
    const p = (input as any).newRepoPath
    if (typeof p !== 'string' || p.trim().length === 0 || p.length > 4096 || p.includes('\0')) {
      throw new RepositoryBindingError({
        code: 'ERR_REPOSITORY_PATH_INVALID',
        message: 'newRepoPath must be a non-empty string under 4096 characters without NUL bytes.',
        repoPath: typeof p === 'string' ? p : undefined,
      })
    }
  }

  return input as T
}

// ─── Task Context Preview & Export IPC Safety (M3-C2-B1) ──────────────────────

export type TaskIpcChannel =
  | 'gravitas:task-preview-context'
  | 'gravitas:task-export-brief'

export class TaskIpcError extends Error {
  readonly code: string
  readonly projectNodeId?: string | undefined

  constructor(code: string, message: string, projectNodeId?: string) {
    super(message)
    this.name = 'TaskIpcError'
    this.code = code
    this.projectNodeId = projectNodeId
  }
}

export function sanitizeTaskError(err: unknown): Error {
  if (err instanceof TaskIpcError) {
    const safeErr = new Error(err.message)
    ;(safeErr as any).code = err.code
    if (err.projectNodeId) {
      ;(safeErr as any).projectNodeId = err.projectNodeId
    }
    delete (safeErr as any).stack
    return safeErr
  }
  if (err instanceof TaskExportError) {
    let msg = err.message
    msg = msg.replace(/([A-Za-z]:\\[\w.\-\\]+|\/[\w.\-/]+)*\.gravitas/gi, '[REDACTED_PATH]/.gravitas')
    msg = msg.replace(/([A-Za-z]:\\[\w.\-\\]+|\/[\w.\-/]+)*ideas-vault\.db/gi, '[REDACTED_DB_PATH]')
    const safeErr = new Error(msg)
    ;(safeErr as any).code = err.code
    if (err.projectNodeId) {
      ;(safeErr as any).projectNodeId = err.projectNodeId
    }
    delete (safeErr as any).stack
    return safeErr
  }
  if (err instanceof TaskContextError) {
    let msg = err.message
    msg = msg.replace(/([A-Za-z]:\\[\w.\-\\]+|\/[\w.\-/]+)*ideas-vault\.db/gi, '[REDACTED_DB_PATH]')
    const safeErr = new Error(msg)
    ;(safeErr as any).code = err.code
    delete (safeErr as any).stack
    return safeErr
  }
  if (err instanceof RepositoryBindingError) {
    return sanitizeWorkspaceError(err)
  }
  if (err instanceof VaultError) {
    return sanitizeVaultError(err)
  }
  if (err && typeof err === 'object') {
    const code = (err as any).code
    const rawMsg = String((err as any).message || '')
    const safeMsg = rawMsg
      .replace(/([A-Za-z]:\\[\w.\-\\]+|\/[\w.\-/]+)*ideas-vault\.db/gi, '[REDACTED_DB_PATH]')
      .replace(/([A-Za-z]:\\[\w.\-\\]+|\/[\w.\-/]+)*\.gravitas/gi, '[REDACTED_PATH]/.gravitas')
    const safeErr = new Error(safeMsg || 'A task operation error occurred.')
    ;(safeErr as any).code = typeof code === 'string' ? code : 'ERR_TASK_OPERATION_FAILED'
    delete (safeErr as any).stack
    return safeErr
  }
  const safeErr = new Error('An unexpected task operation error occurred.')
  ;(safeErr as any).code = 'ERR_TASK_OPERATION_FAILED'
  delete (safeErr as any).stack
  return safeErr
}

export function validateTaskIpcPayload<T = any>(channel: TaskIpcChannel, input: unknown): T {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new TaskIpcError('ERR_INVALID_PAYLOAD', 'Task IPC payload must be a non-null object.')
  }

  // Reject prototype-pollution attempts
  if (Object.getPrototypeOf(input) !== Object.prototype && Object.getPrototypeOf(input) !== null) {
    throw new TaskIpcError('ERR_INVALID_PAYLOAD', 'Forbidden prototype inheritance in Task IPC payload.')
  }

  const forbiddenKeys = ['__proto__', 'constructor', 'prototype']
  for (const key of forbiddenKeys) {
    if (Object.prototype.hasOwnProperty.call(input, key) || Object.getOwnPropertyNames(input).includes(key)) {
      throw new TaskIpcError('ERR_INVALID_PAYLOAD', `Forbidden prototype key detected: "${key}".`)
    }
  }

  const allowedKeysMap: Record<TaskIpcChannel, readonly string[]> = {
    'gravitas:task-preview-context': [
      'projectNodeId',
      'vaultDocTypes',
      'repositoryRelativePaths',
      'taskTitle',
      'taskInstructions',
    ],
    'gravitas:task-export-brief': [
      'projectNodeId',
      'previewNonce',
      'stateToken',
    ],
  }

  const normalizedChannel = (channel.startsWith('portolan:') ? channel.replace(/^portolan:/, 'gravitas:') : channel) as TaskIpcChannel
  const allowed = allowedKeysMap[normalizedChannel]
  if (!allowed) {
    throw new TaskIpcError('ERR_UNKNOWN_CHANNEL', `Unrecognized task channel: ${channel}`)
  }

  const payloadKeys = Object.keys(input)
  for (const key of payloadKeys) {
    if (!allowed.includes(key)) {
      throw new TaskIpcError('ERR_INVALID_PAYLOAD', `Unknown key "${key}" in Task IPC payload for channel "${channel}".`)
    }
  }

  const obj = input as Record<string, unknown>

  if (channel === 'gravitas:task-preview-context') {
    if (typeof obj['projectNodeId'] !== 'string' || !obj['projectNodeId'].trim()) {
      throw new TaskIpcError('ERR_INVALID_PAYLOAD', 'projectNodeId must be a non-empty string.')
    }
    if (obj['projectNodeId'].length > 256) {
      throw new TaskIpcError('ERR_INVALID_PAYLOAD', 'projectNodeId exceeds maximum length of 256.')
    }
    if (obj['vaultDocTypes'] !== undefined) {
      if (!Array.isArray(obj['vaultDocTypes'])) {
        throw new TaskIpcError('ERR_INVALID_PAYLOAD', 'vaultDocTypes must be an array of strings.')
      }
      if (obj['vaultDocTypes'].length > 10) {
        throw new TaskIpcError('ERR_INVALID_PAYLOAD', 'vaultDocTypes exceeds maximum of 10 documents.')
      }
      for (const item of obj['vaultDocTypes']) {
        if (typeof item !== 'string' || !item.trim() || item.length > 64) {
          throw new TaskIpcError('ERR_INVALID_PAYLOAD', 'Each vaultDocType must be a non-empty string <= 64 characters.')
        }
      }
    }
    if (obj['repositoryRelativePaths'] !== undefined) {
      if (!Array.isArray(obj['repositoryRelativePaths'])) {
        throw new TaskIpcError('ERR_INVALID_PAYLOAD', 'repositoryRelativePaths must be an array of strings.')
      }
      if (obj['repositoryRelativePaths'].length > 50) {
        throw new TaskIpcError('ERR_INVALID_PAYLOAD', 'repositoryRelativePaths exceeds maximum of 50 files.')
      }
      for (const item of obj['repositoryRelativePaths']) {
        if (typeof item !== 'string' || !item.trim() || item.length > 1024) {
          throw new TaskIpcError('ERR_INVALID_PAYLOAD', 'Each repositoryRelativePath must be a non-empty string <= 1024 characters.')
        }
        if (item.includes('\0')) {
          throw new TaskIpcError('ERR_INVALID_PAYLOAD', 'Null bytes are forbidden in repositoryRelativePaths.')
        }
      }
    }
    if (obj['taskTitle'] !== undefined) {
      if (typeof obj['taskTitle'] !== 'string') {
        throw new TaskIpcError('ERR_INVALID_PAYLOAD', 'taskTitle must be a string.')
      }
      if (obj['taskTitle'].length > 256) {
        throw new TaskIpcError('ERR_INVALID_PAYLOAD', 'taskTitle exceeds maximum length of 256.')
      }
    }
    if (obj['taskInstructions'] !== undefined) {
      if (typeof obj['taskInstructions'] !== 'string') {
        throw new TaskIpcError('ERR_INVALID_PAYLOAD', 'taskInstructions must be a string.')
      }
      if (obj['taskInstructions'].length > 10000) {
        throw new TaskIpcError('ERR_INVALID_PAYLOAD', 'taskInstructions exceeds maximum length of 10000.')
      }
    }
  } else if (channel === 'gravitas:task-export-brief') {
    if (typeof obj['projectNodeId'] !== 'string' || !obj['projectNodeId'].trim() || obj['projectNodeId'].length > 256) {
      throw new TaskIpcError('ERR_INVALID_PAYLOAD', 'projectNodeId must be a non-empty string <= 256 characters.')
    }
    if (typeof obj['previewNonce'] !== 'string' || !obj['previewNonce'].trim() || obj['previewNonce'].length > 128) {
      throw new TaskIpcError('ERR_INVALID_PAYLOAD', 'previewNonce must be a non-empty string <= 128 characters.')
    }
    if (typeof obj['stateToken'] !== 'string' || !obj['stateToken'].trim() || obj['stateToken'].length > 128) {
      throw new TaskIpcError('ERR_INVALID_PAYLOAD', 'stateToken must be a non-empty string <= 128 characters.')
    }
  }

  return input as T
}

export interface ActiveTaskPreviewRecord {
  readonly preview: TaskContextPreviewPayload
  readonly windowId?: number | undefined
  readonly frameUrl: string
  readonly createdAt: number
  readonly expiresAt: number
}

const activeTaskPreviews = new Map<string, ActiveTaskPreviewRecord>()
const activeExportsInFlight = new Set<string>()

export const DEFAULT_TASK_PREVIEW_TTL_MS = 15 * 60 * 1000 // 15 minutes

export function getActiveTaskPreviewsCount(): number {
  return activeTaskPreviews.size
}

export function resetTaskPreviews(): void {
  activeTaskPreviews.clear()
  activeExportsInFlight.clear()
}

export interface TaskConfirmationParams {
  readonly projectNodeId: string
  readonly preview: TaskContextPreviewPayload
}

export interface TaskIpcOptions {
  readonly confirmationProvider?: ((params: TaskConfirmationParams) => Promise<boolean>) | undefined
  readonly previewTtlMs?: number | undefined
  readonly authManager?: TaskExportAuthorizationManager | undefined
  readonly taskContextAssembler?: TaskContextAssembler | undefined
  readonly taskExportService?: TaskExportService | undefined
}

export function initMainIpc(
  sup: DesktopSupervisor,
  winGetter: () => BrowserWindow | null,
  companionWinGetter: () => BrowserWindow | null = () => companionWindow,
  bindingServiceGetter: (() => RepositoryBindingService) | RepositoryBindingService = () => getRepositoryBindingService(),
  taskOptions?: TaskIpcOptions,
  ingestionServiceGetter: (() => DocumentIngestionService) | DocumentIngestionService = () => getDocumentIngestionService(),
  breakerEngineGetter: (() => AssignmentBreakerEngine) | AssignmentBreakerEngine = () => getAssignmentBreakerEngine(),
  tutorEngineGetter: (() => SocraticTutorEngine) | SocraticTutorEngine = () => getSocraticTutorEngine(),
  libraryServiceGetter: (() => LibraryService) | LibraryService = () => getLibraryService(),
  unifiedSearchGetter: (() => UnifiedSearchService) | UnifiedSearchService = () => getUnifiedSearchService(),
  recentActivityGetter: (() => RecentActivityService) | RecentActivityService = () => getRecentActivityService(),
  discoveryStorageGetter: (() => DiscoveryStorage) | DiscoveryStorage = () => getDiscoveryStorage(),
  topicDiscoveryGetter: (() => TopicDiscoveryService) | TopicDiscoveryService = () => getTopicDiscoveryService(),
  suggestionGetter: (() => ConnectionSuggestionService) | ConnectionSuggestionService = () => getConnectionSuggestionService()
): void {
  const resolveDiscoveryStorage = (): DiscoveryStorage =>
    typeof discoveryStorageGetter === 'function' ? discoveryStorageGetter() : discoveryStorageGetter

  const resolveTopicDiscovery = (): TopicDiscoveryService =>
    typeof topicDiscoveryGetter === 'function' ? topicDiscoveryGetter() : topicDiscoveryGetter

  const resolveSuggestions = (): ConnectionSuggestionService =>
    typeof suggestionGetter === 'function' ? suggestionGetter() : suggestionGetter
  const resolveBindingService = (): RepositoryBindingService =>
    typeof bindingServiceGetter === 'function' ? bindingServiceGetter() : bindingServiceGetter

  const resolveUnifiedSearch = (): UnifiedSearchService =>
    typeof unifiedSearchGetter === 'function' ? unifiedSearchGetter() : unifiedSearchGetter

  const resolveRecentActivity = (): RecentActivityService =>
    typeof recentActivityGetter === 'function' ? recentActivityGetter() : recentActivityGetter

  const authManager = taskOptions?.authManager ?? new TaskExportAuthorizationManager()

  const defaultVaultReader: TaskContextVaultReader = {
    getDocument: async (q) => {
      const doc = await sup.getVaultDocument(q)
      if (!doc) return null
      return {
        projectNodeId: doc.projectNodeId,
        currentContent: doc.currentContent,
        currentRevision: doc.currentRevision,
      }
    },
  }

  const defaultBindingAdapter: TaskContextRepoBindingService = {
    getValidatedRepoContext: (projectNodeId: string) => resolveBindingService().getValidatedRepoContext(projectNodeId),
  }

  const assembler =
    taskOptions?.taskContextAssembler ??
    new TaskContextAssembler({
      bindingService: defaultBindingAdapter,
      vaultReader: defaultVaultReader,
    })

  const exportService =
    taskOptions?.taskExportService ??
    new TaskExportService({
      bindingService: defaultBindingAdapter,
      vaultReader: defaultVaultReader,
      authManager,
    })

  const previewTtlMs = taskOptions?.previewTtlMs ?? DEFAULT_TASK_PREVIEW_TTL_MS
  const taskConfirmationProvider = taskOptions?.confirmationProvider
  const handle: typeof ipcMain.handle = (channel, listener) => {
    const channels = [channel]
    if (channel.startsWith('gravitas:')) {
      channels.push(channel.replace(/^gravitas:/, 'portolan:'))
    } else if (channel.startsWith('portolan:')) {
      channels.push(channel.replace(/^portolan:/, 'gravitas:'))
    }

    for (const ch of channels) {
      if (typeof (ipcMain as any).removeHandler === 'function') {
        ;(ipcMain as any).removeHandler(ch)
      }
      ipcMain.handle(ch, (event, ...args) => {
        if (!isAuthorizedRestartCaller(event, winGetter(), companionWinGetter())) {
          throw new Error('Unauthorized GRAVITAS IPC caller (Portolan)')
        }
        return listener(event, ...args)
      })
    }
  }
  handle('gravitas:get-health', async () => {
    return sup.getHealth()
  })

  handle('gravitas:get-snapshot', async () => {
    return sup.getSnapshot()
  })

  handle('gravitas:get-overview', async () => {
    return sup.getOverview()
  })

  handle('gravitas:get-work-hierarchy', async () => {
    return sup.getWorkHierarchy()
  })

  handle('gravitas:get-task-detail', async (_event, taskId: string) => {
    return sup.getTaskDetail(taskId)
  })

  handle('gravitas:get-execution', async () => {
    return sup.getExecution()
  })

  handle('gravitas:get-verification', async (_event, planId?: string) => {
    return sup.getVerification(planId)
  })

  handle('gravitas:get-approval-queue', async () => {
    return sup.getApprovalQueue()
  })

  handle('gravitas:get-system', async () => {
    return sup.getSystem()
  })

  handle('gravitas:get-activity', async () => {
    return sup.getActivity()
  })

  handle('gravitas:submit-intent', async (_event, intent: OperatorIntent) => {
    return sup.submitIntent(intent)
  })

  // V1-C Onboarding, Doctor & Provider Configuration IPC Handlers
  handle('gravitas:get-onboarding', async () => {
    return sup.getOnboarding()
  })

  handle('gravitas:save-onboarding', async (_event, payload) => {
    return sup.saveOnboarding(payload)
  })

  handle('gravitas:run-doctor', async () => {
    return sup.runDoctor()
  })

  handle('gravitas:configure-provider', async (_event, payload) => {
    return sup.configureProvider(payload)
  })

  handle('gravitas:dispatch-model', async (_event, payload) => {
    return sup.dispatchModel(payload)
  })

  handle('gravitas:dispatch-specialist', async (_event, payload) => {
    return sup.dispatchSpecialist(payload)
  })

  handle('gravitas:deep-discovery-workflow', async (_event, payload) => {
    return sup.executeDeepDiscoveryWorkflow(payload)
  })

  handle('gravitas:restart-kernel', async (event) => {
    const activeWindow = winGetter()
    if (!isAuthorizedRestartCaller(event, activeWindow, companionWinGetter())) {
      throw new Error('Unauthorized restart request: caller is not an active authorized application frame')
    }
    await sup.start()
    return sup.getStatus() === 'READY' || sup.getStatus() === 'STARTING'
  })

  // V1-F-01 Floating Companion, Ideas Vault, Voice PTT & Supervised Capabilities IPC Handlers
  handle('gravitas:assistant-command', async (_event, payload) => {
    return sup.executeAssistantCommand(payload)
  })

  handle('gravitas:assistant-cancel', async (_event, commandId?: string) => {
    return sup.cancelAssistantCommand(commandId)
  })

  handle('gravitas:vault-save-idea', async (_event, input) => {
    return sup.saveIdea(input)
  })

  handle('gravitas:vault-list-ideas', async (_event, filter) => {
    return sup.listIdeas(filter)
  })

  handle('gravitas:vault-search-ideas', async (_event, query: string) => {
    return sup.searchIdeas(query)
  })

  handle('gravitas:vault-get-idea', async (_event, id: string) => {
    return sup.getIdea(id)
  })

  handle('gravitas:vault-update-idea', async (_event, input) => {
    return sup.updateIdea(input)
  })

  handle('gravitas:vault-delete-idea', async (_event, payload: { id: string; confirmed: boolean }) => {
    return sup.deleteIdea(payload?.id, payload?.confirmed)
  })

  handle('gravitas:vault-complete-task', async (_event, payload: { id: string; completed: boolean }) => {
    return sup.completeTask(payload?.id, payload?.completed ?? true)
  })

  handle('gravitas:vault-link-items', async (_event, payload: { sourceId: string; targetId: string; relationship?: string }) => {
    return sup.linkKnowledgeItems(payload?.sourceId, payload?.targetId, payload?.relationship)
  })

  handle('gravitas:vault-unlink-items', async (_event, payload: { sourceId: string; targetId: string }) => {
    return sup.unlinkKnowledgeItems(payload?.sourceId, payload?.targetId)
  })

  handle('gravitas:vault-list-subjects', async () => {
    return sup.listStudySubjects()
  })

  handle('gravitas:vault-export-markdown', async (_event, targetDir?: string) => {
    return sup.exportKnowledgeMarkdown(targetDir)
  })

  handle('gravitas:vault-import-markdown', async (_event, markdown: string) => {
    return sup.importKnowledgeMarkdown(markdown)
  })

  // Project Memory Vault (M1-A3) IPC Channels
  handle('gravitas:vault-save-document', async (_event, input) => {
    try {
      const validated = validateVaultIpcPayload('gravitas:vault-save-document', input)
      return await sup.saveVaultDocument(validated)
    } catch (err) {
      throw sanitizeVaultError(err)
    }
  })

  handle('gravitas:vault-get-document', async (_event, input) => {
    try {
      const validated = validateVaultIpcPayload('gravitas:vault-get-document', input)
      return await sup.getVaultDocument(validated)
    } catch (err) {
      throw sanitizeVaultError(err)
    }
  })

  handle('gravitas:vault-list-documents', async (_event, input) => {
    try {
      const validated = validateVaultIpcPayload('gravitas:vault-list-documents', input)
      return await sup.listVaultDocuments(validated)
    } catch (err) {
      throw sanitizeVaultError(err)
    }
  })

  handle('gravitas:vault-list-revisions', async (_event, input) => {
    try {
      const validated = validateVaultIpcPayload('gravitas:vault-list-revisions', input)
      return await sup.listVaultRevisions(validated)
    } catch (err) {
      throw sanitizeVaultError(err)
    }
  })

  handle('gravitas:vault-get-revision', async (_event, input) => {
    try {
      const validated = validateVaultIpcPayload('gravitas:vault-get-revision', input)
      return await sup.getVaultRevision(validated)
    } catch (err) {
      throw sanitizeVaultError(err)
    }
  })

  handle('gravitas:vault-restore-revision', async (_event, input) => {
    try {
      const validated = validateVaultIpcPayload('gravitas:vault-restore-revision', input)
      return await sup.restoreVaultRevision(validated)
    } catch (err) {
      throw sanitizeVaultError(err)
    }
  })

  // Multi-Agent Continuity & Assisted Fallback (M2-F1) IPC Channels
  handle('gravitas:continuity-prepare-preview', async (_event, input) => {
    try {
      const validated = validateContinuityIpcPayload('gravitas:continuity-prepare-preview', input)
      const opContext = await resolveBindingService().getValidatedRepoContext(validated.projectNodeId)
      return await continuityManager.preparePreview(
        validated,
        {
          getVaultDocument: (q) => sup.getVaultDocument(q),
          getWorkspaceNode: (id) => sup.getWorkspaceNode(id),
        },
        opContext
      )
    } catch (err) {
      throw sanitizeVaultError(err)
    }
  })

  handle('gravitas:continuity-export-bundle', async (_event, input) => {
    try {
      const validated = validateContinuityIpcPayload('gravitas:continuity-export-bundle', input)
      const opContext = await resolveBindingService().getValidatedRepoContext(validated.projectNodeId)
      return await continuityManager.exportBundle(validated, opContext)
    } catch (err) {
      throw sanitizeVaultError(err)
    }
  })

  handle('gravitas:continuity-reconcile', async (_event, input) => {
    try {
      const validated = validateContinuityIpcPayload('gravitas:continuity-reconcile', input)
      const opContext = await resolveBindingService().getValidatedRepoContext(validated.projectNodeId)
      return await continuityManager.reconcileHandoff(validated, opContext)
    } catch (err) {
      throw sanitizeVaultError(err)
    }
  })

  handle('gravitas:continuity-get-status', async (_event, input) => {
    try {
      const validated = validateContinuityIpcPayload('gravitas:continuity-get-status', input)
      const opContext = await resolveBindingService().getValidatedRepoContext(validated.projectNodeId)
      return await continuityManager.getStatus(validated, opContext)
    } catch (err) {
      throw sanitizeVaultError(err)
    }
  })

  handle('gravitas:continuity-get-diff', async (_event, input) => {
    try {
      const validated = validateContinuityIpcPayload('gravitas:continuity-get-diff', input)
      const opContext = await resolveBindingService().getValidatedRepoContext(validated.projectNodeId)
      return await continuityManager.getContinuityDiff(validated, opContext)
    } catch (err) {
      throw sanitizeVaultError(err)
    }
  })

  handle('gravitas:continuity-accept-continuation', async (_event, input) => {
    try {
      const validated = validateContinuityIpcPayload('gravitas:continuity-accept-continuation', input)
      const opContext = await resolveBindingService().getValidatedRepoContext(validated.projectNodeId)
      return await continuityManager.acceptContinuation(
        validated,
        {
          confirmationProvider: async (params) => {
            const parentWin = winGetter()
            if (!parentWin || !dialog?.showMessageBox) {
              return false
            }
            const res = await dialog.showMessageBox(parentWin, {
              type: 'question',
              buttons: ['Confirm Acceptance', 'Cancel'],
              defaultId: 1,
              cancelId: 1,
              title: 'Portolan Owner Acceptance',
              message: `Confirm acceptance of continuation for manifest ${params.manifestId}?`,
              detail: `Receipt: ${params.receiptId}\nSnapshot: ${params.snapshotDigest}\n\nThis records owner acceptance in the trusted registry. No code will be automatically applied or committed.`,
            })
            return res.response === 0
          },
        },
        opContext
      )
    } catch (err) {
      throw sanitizeVaultError(err)
    }
  })

  handle('gravitas:continuity-discard-continuation', async (_event, input) => {
    try {
      const validated = validateContinuityIpcPayload('gravitas:continuity-discard-continuation', input)
      const opContext = await resolveBindingService().getValidatedRepoContext(validated.projectNodeId)
      return await continuityManager.discardContinuation(
        validated,
        {
          confirmationProvider: async (params) => {
            const parentWin = winGetter()
            if (!parentWin || !dialog?.showMessageBox) {
              return false
            }
            const res = await dialog.showMessageBox(parentWin, {
              type: 'question',
              buttons: ['Confirm Discard', 'Cancel'],
              defaultId: 1,
              cancelId: 1,
              title: 'Portolan Owner Discard',
              message: `Confirm discarding continuation for manifest ${params.manifestId}?`,
              detail: `Receipt: ${params.receiptId || 'None'}\n\nThis marks the continuation discarded in the trusted registry. No files will be modified.`,
            })
            return res.response === 0
          },
        },
        opContext
      )
    } catch (err) {
      throw sanitizeVaultError(err)
    }
  })

  handle('gravitas:workspace-create-node', async (_event, input) => {
    return sup.createWorkspaceNode(input)
  })

  handle('gravitas:workspace-get-node', async (_event, id: string) => {
    return sup.getWorkspaceNode(id)
  })

  handle('gravitas:workspace-list-nodes', async (_event, payload?: { collection?: any; includeArchived?: boolean }) => {
    return sup.listWorkspaceNodes(payload?.collection, payload?.includeArchived)
  })

  handle('gravitas:workspace-update-node', async (_event, input) => {
    return sup.updateWorkspaceNode(input)
  })

  handle('gravitas:workspace-move-node', async (_event, payload: { id: string; newParentId: string | null }) => {
    return sup.moveWorkspaceNode(payload?.id, payload?.newParentId)
  })

  handle('gravitas:workspace-archive-node', async (_event, payload: { id: string; archived?: boolean }) => {
    return sup.archiveWorkspaceNode(payload?.id, payload?.archived)
  })

  handle('gravitas:workspace-delete-node', async (_event, payload: { id: string; confirmed: boolean }) => {
    return sup.deleteWorkspaceNode(payload?.id, payload?.confirmed)
  })

  handle('gravitas:workspace-link-file-reference', async (_event, input) => {
    return sup.linkFileReference(input)
  })

  handle('gravitas:workspace-get-file-reference', async (_event, nodeId: string) => {
    return sup.getFileReference(nodeId)
  })

  handle('gravitas:workspace-verify-file-reference', async (_event, nodeId: string) => {
    return sup.verifyFileReference(nodeId)
  })

  handle('gravitas:workspace-relink-file-reference', async (_event, payload: { nodeId: string; newPath: string }) => {
    return sup.relinkFileReference(payload?.nodeId, payload?.newPath)
  })

  handle('gravitas:workspace-open-file-location', async (_event, targetPath: string) => {
    if (!targetPath || typeof targetPath !== 'string') {
      return { success: false, targetPath: '', error: 'Invalid path' }
    }
    try {
      shell.showItemInFolder(targetPath)
      return { success: true, targetPath }
    } catch (err: any) {
      return { success: false, targetPath, error: err?.message || 'Failed to open file location' }
    }
  })

  handle('gravitas:workspace-resolve-context', async (_event, nodeId: string) => {
    return sup.resolveWorkspaceContext(nodeId)
  })

  // Secure Repository Binding & Lifecycle (M3-A2) IPC Channels
  handle('gravitas:workspace-get-repository-binding', async (_event, input) => {
    try {
      const validated = validateWorkspaceIpcPayload<GetRepositoryBindingInput>(
        'gravitas:workspace-get-repository-binding',
        input
      )
      return await resolveBindingService().getBinding(validated.projectNodeId)
    } catch (err) {
      throw sanitizeWorkspaceError(err)
    }
  })

  handle('gravitas:workspace-get-repository-status', async (_event, input) => {
    try {
      const validated = validateWorkspaceIpcPayload<GetRepositoryStatusInput>(
        'gravitas:workspace-get-repository-status',
        input
      )
      return await resolveBindingService().getStatus(validated.projectNodeId)
    } catch (err) {
      throw sanitizeWorkspaceError(err)
    }
  })

  handle('gravitas:workspace-select-repository-folder', async (_event, input): Promise<SelectRepositoryFolderResult> => {
    try {
      validateWorkspaceIpcPayload('gravitas:workspace-select-repository-folder', input ?? {})
      const parentWin = winGetter()
      if (!parentWin || !dialog?.showOpenDialog) {
        return { selected: false, folderPath: null, canceled: true }
      }
      const res = await dialog.showOpenDialog(parentWin, {
        title: 'Select Repository Folder',
        properties: ['openDirectory', 'dontAddToRecent'],
      })
      if (res.canceled || !res.filePaths || res.filePaths.length === 0) {
        return { selected: false, folderPath: null, canceled: true }
      }
      return { selected: true, folderPath: res.filePaths[0] ?? null, canceled: false }
    } catch (err) {
      throw sanitizeWorkspaceError(err)
    }
  })

  handle('gravitas:workspace-bind-repository', async (_event, input) => {
    try {
      const validated = validateWorkspaceIpcPayload<BindRepositoryInput>(
        'gravitas:workspace-bind-repository',
        input
      )
      return await resolveBindingService().bindRepository(validated.projectNodeId, validated.repoPath)
    } catch (err) {
      throw sanitizeWorkspaceError(err)
    }
  })

  handle('gravitas:workspace-relink-repository', async (_event, input): Promise<RelinkRepositoryResult> => {
    try {
      const validated = validateWorkspaceIpcPayload<RelinkRepositoryInput>(
        'gravitas:workspace-relink-repository',
        input
      )
      return await resolveBindingService().requestRelink({
        projectNodeId: validated.projectNodeId,
        newRepoPath: validated.newRepoPath,
        continuityAssessor: async (projId) => await continuityManager.assessProjectContinuity(projId),
        confirmationProvider: async (params) => {
          const parentWin = winGetter()
          if (!parentWin || !dialog?.showMessageBox) {
            return false
          }
          const res = await dialog.showMessageBox(parentWin, {
            type: 'warning',
            buttons: ['Relink Repository', 'Cancel'],
            defaultId: 1,
            cancelId: 1,
            title: 'Confirm Repository Relink',
            message: `Relink repository for project ${params.projectNodeId}?`,
            detail: `Current Repository: ${params.currentRepoPath}\nNew Repository: ${params.newRepoPath}\n\nRelinking changes the working tree target for this project. If continuity handoffs exist, they may be invalidated.`,
          })
          return res.response === 0
        },
      })
    } catch (err) {
      throw sanitizeWorkspaceError(err)
    }
  })

  handle('gravitas:workspace-unbind-repository', async (_event, input): Promise<UnbindRepositoryResult> => {
    try {
      const validated = validateWorkspaceIpcPayload<UnbindRepositoryInput>(
        'gravitas:workspace-unbind-repository',
        input
      )
      return await resolveBindingService().requestUnbind({
        projectNodeId: validated.projectNodeId,
        continuityAssessor: async (projId) => await continuityManager.assessProjectContinuity(projId),
        confirmationProvider: async (params) => {
          const parentWin = winGetter()
          if (!parentWin || !dialog?.showMessageBox) {
            return false
          }
          const res = await dialog.showMessageBox(parentWin, {
            type: 'warning',
            buttons: ['Unbind Repository', 'Cancel'],
            defaultId: 1,
            cancelId: 1,
            title: 'Confirm Repository Unbind',
            message: `Unbind repository for project ${params.projectNodeId}?`,
            detail: `Repository: ${params.currentRepoPath}\n\nUnbinding disconnects the project from this repository. Stored documents in the Ideas Vault will remain intact.`,
          })
          return res.response === 0
        },
      })
    } catch (err) {
      throw sanitizeWorkspaceError(err)
    }
  })

  // Task Context Preview & Export (M3-C2-B1) IPC Channels
  handle('gravitas:task-preview-context', async (event, input): Promise<PreviewTaskContextResult> => {
    try {
      const validated = validateTaskIpcPayload<PreviewTaskContextInput>('gravitas:task-preview-context', input)
      const preview = await assembler.assemblePreview({
        projectNodeId: validated.projectNodeId,
        vaultDocTypes: validated.vaultDocTypes as any,
        repositoryRelativePaths: validated.repositoryRelativePaths,
        taskTitle: validated.taskTitle,
        taskInstructions: validated.taskInstructions,
      })

      const now = Date.now()
      activeTaskPreviews.set(preview.previewNonce, {
        preview,
        windowId: (event.sender as any)?.id,
        frameUrl: (event.senderFrame as any)?.url || '',
        createdAt: now,
        expiresAt: now + previewTtlMs,
      })

      return preview as PreviewTaskContextResult
    } catch (err) {
      throw sanitizeTaskError(err)
    }
  })

  handle('gravitas:task-export-brief', async (event, input): Promise<ExportTaskBriefResult> => {
    try {
      const validated = validateTaskIpcPayload<ExportTaskBriefInput>('gravitas:task-export-brief', input)

      // 1. Lookup trusted preview from main-process custody
      const record = activeTaskPreviews.get(validated.previewNonce)
      if (!record) {
        throw new TaskIpcError('ERR_TASK_EXPORT_INVALID_PREVIEW', 'Preview not found or already consumed.')
      }

      // Check TTL expiration
      if (Date.now() > record.expiresAt) {
        activeTaskPreviews.delete(validated.previewNonce)
        throw new TaskIpcError('ERR_TASK_EXPORT_PREVIEW_EXPIRED', 'Preview has expired.')
      }

      // Verify projectNodeId binding
      if (record.preview.projectNodeId !== validated.projectNodeId) {
        throw new TaskIpcError('ERR_TASK_EXPORT_PROJECT_MISMATCH', 'Preview does not belong to specified project.')
      }

      // Verify stateToken binding
      if (record.preview.stateToken !== validated.stateToken) {
        throw new TaskIpcError('ERR_TASK_EXPORT_INVALID_PREVIEW', 'State token does not match preview.')
      }

      // Verify sender window identity
      const senderId = (event.sender as any)?.id
      if (record.windowId !== undefined && senderId !== undefined && senderId !== record.windowId) {
        throw new TaskIpcError('ERR_TASK_EXPORT_UNAUTHORIZED', 'Export must originate from the window that generated the preview.')
      }

      // 2. Pre-confirmation revalidation of repository binding
      const currentRepoContext = await resolveBindingService().getValidatedRepoContext(record.preview.projectNodeId)
      if (currentRepoContext.bindingId !== record.preview.repository.bindingId) {
        throw new TaskIpcError('ERR_TASK_EXPORT_BINDING_MISMATCH', 'Repository binding has changed since preview was assembled.')
      }
      if (currentRepoContext.canonicalRoot !== record.preview.repository.canonicalRoot) {
        throw new TaskIpcError('ERR_TASK_EXPORT_BINDING_MISMATCH', 'Repository path has changed since preview was assembled.')
      }

      // 3. Concurrency guard (prevent duplicate export requests from causing multiple dialogs or races)
      if (activeExportsInFlight.has(validated.previewNonce)) {
        throw new TaskIpcError('ERR_TASK_EXPORT_IN_PROGRESS', 'An export operation for this preview is already in progress.')
      }
      activeExportsInFlight.add(validated.previewNonce)

      try {
        // 4. Native Owner Confirmation
        const parentWin = winGetter()
        if (!parentWin || (typeof parentWin.isDestroyed === 'function' && parentWin.isDestroyed())) {
          throw new TaskIpcError('ERR_TASK_EXPORT_WINDOW_DESTROYED', 'Application window is not available.')
        }

        let confirmed = false
        if (taskConfirmationProvider) {
          confirmed = await taskConfirmationProvider({
            projectNodeId: record.preview.projectNodeId,
            preview: record.preview,
          })
        } else if (dialog?.showMessageBox) {
          const preview = record.preview
          const res = await dialog.showMessageBox(parentWin, {
            type: 'question',
            buttons: ['Export Task Brief', 'Cancel'],
            defaultId: 1, // Default button: Cancel
            cancelId: 1,  // Cancel on Escape/Close
            title: 'Confirm Task Brief Export',
            message: `Export Task Brief for project "${preview.projectNodeId}"?`,
            detail:
              `Repository: ${preview.repository.canonicalRoot}\n` +
              `Output Location: .gravitas/tasks/<new-task-id>/\n` +
              `Sources: ${preview.selectedCounts.totalSources} total (${preview.selectedCounts.vaultDocs} Vault documents, ${preview.selectedCounts.repoFiles} repo files)\n` +
              `Redactions: ${preview.redactionSummary.totalRedactions} sensitive items scrubbed\n\n` +
              `Notice:\n` +
              `• Output is local only.\n` +
              `• Exported text is scrubbed but may still contain project-specific context.\n` +
              `• No external coding agent is started, and no files outside .gravitas/tasks are modified.`,
          })
          confirmed = res.response === 0
        }

        if (!confirmed) {
          throw new TaskIpcError('ERR_TASK_EXPORT_CANCELED', 'Task brief export was canceled by owner.')
        }

        // 5. Post-confirmation re-verifications
        // Check window destruction during dialog
        if (!parentWin || (typeof parentWin.isDestroyed === 'function' && parentWin.isDestroyed())) {
          throw new TaskIpcError('ERR_TASK_EXPORT_WINDOW_DESTROYED', 'Application window was destroyed during confirmation.')
        }

        // Check preview still in custody and not expired
        const liveRecord = activeTaskPreviews.get(validated.previewNonce)
        if (!liveRecord || Date.now() > liveRecord.expiresAt) {
          throw new TaskIpcError('ERR_TASK_EXPORT_PREVIEW_EXPIRED', 'Preview expired during confirmation.')
        }

        // Revalidate repository context post-confirmation (in case of relink/unbind during prompt)
        const recheckedRepoContext = await resolveBindingService().getValidatedRepoContext(record.preview.projectNodeId)
        if (
          recheckedRepoContext.bindingId !== record.preview.repository.bindingId ||
          recheckedRepoContext.canonicalRoot !== record.preview.repository.canonicalRoot
        ) {
          throw new TaskIpcError('ERR_TASK_EXPORT_BINDING_MISMATCH', 'Repository binding changed during confirmation.')
        }

        // 6. Issue single-use cryptographically signed authorization ticket
        const authorizationTicket = authManager.issueAuthorizationTicket({
          preview: record.preview,
        })

        // 7. Execute atomic export
        const exportResult = await exportService.executeExport({
          preview: record.preview,
          authorizationTicket,
        })

        // 8. Consume preview from custody map (single-use preview consumption)
        activeTaskPreviews.delete(validated.previewNonce)

        // 9. Return sanitized result (no raw bytes, no HMAC keys, no absolute user-data paths)
        const sanitizedReceipt: ExportTaskBriefResult = {
          success: true,
          taskId: exportResult.taskId,
          projectNodeId: record.preview.projectNodeId,
          relativeBundleDirectory: `.gravitas/tasks/${exportResult.taskId}`,
          snapshotDigest: record.preview.sourceDigest,
          scrubbedBundleDigest: exportResult.manifestDigest,
          publicationStatus: 'PUBLISHED',
          redactionSummary: record.preview.redactionSummary,
          filesExported: exportResult.filesExported,
          exportedAt: exportResult.exportedAt,
        }

        return sanitizedReceipt
      } finally {
        activeExportsInFlight.delete(validated.previewNonce)
      }
    } catch (err) {
      throw sanitizeTaskError(err)
    }
  })

  handle('gravitas:voice-ptt-status', async () => {
    return sup.getVoiceSttStatus()
  })

  handle('gravitas:voice-ptt-start', async (_event, userInitiated: boolean) => {
    return sup.startPushToTalk(userInitiated)
  })

  handle('gravitas:voice-ptt-stop', async (_event, payload: { pttSessionId: string; audioSampleBase64?: string }) => {
    return sup.stopPushToTalk(payload?.pttSessionId, payload?.audioSampleBase64)
  })

  handle('gravitas:voice-ptt-cancel', async () => {
    return sup.cancelPushToTalk()
  })

  handle('gravitas:assistant-capabilities', async () => {
    return sup.getAssistantCapabilities()
  })

  handle('gravitas:assistant-feedback', async (_event, payload: { capabilityId: string; rating: 'POSITIVE' | 'NEGATIVE'; comment: string }) => {
    return sup.submitCapabilityFeedback(payload?.capabilityId, payload?.rating, payload?.comment)
  })

  handle('gravitas:study-guardian-op', async (_event, payload: StudyGuardianRequestPayload) => {
    return sup.executeStudyGuardianOperation(payload)
  })

  handle('gravitas:select-inbox-folder', async () => {
    const testOverrideDir = process.env['GRAVITAS_TEST_INBOX_DIR']
    if (testOverrideDir && testOverrideDir.trim()) {
      const folderPath = testOverrideDir.trim()
      await sup.executeStudyGuardianOperation({
        action: 'SET_INBOX_FOLDER',
        folderPath,
        startWatcher: true,
      })
      return { selected: true, folderPath }
    }
    const parentWin = companionWinGetter() ?? winGetter()
    const res = parentWin
      ? await dialog.showOpenDialog(parentWin, {
          title: 'Select Windows iCloud Drive Inbox Folder (iCloud Drive/Portolan/Inbox)',
          properties: ['openDirectory', 'createDirectory'],
        })
      : await dialog.showOpenDialog({
          title: 'Select Windows iCloud Drive Inbox Folder (iCloud Drive/Portolan/Inbox)',
          properties: ['openDirectory', 'createDirectory'],
        })

    if (res.canceled || !res.filePaths || res.filePaths.length === 0 || !res.filePaths[0]) {
      return { selected: false, folderPath: null }
    }
    const chosen = res.filePaths[0]
    await sup.executeStudyGuardianOperation({
      action: 'SET_INBOX_FOLDER',
      folderPath: chosen,
      startWatcher: true,
    })
    return { selected: true, folderPath: chosen }
  })

  handle('gravitas:toggle-companion', async () => {
    const res = toggleCompanionWindow()
    return { visible: res.visible }
  })

  handle('gravitas:hide-companion', async () => {
    hideCompanionWindow()
    return { visible: false }
  })

  handle('gravitas:show-main-window', async (_event, target?: { surface: string; targetId?: string; tab?: string; assignmentId?: string }) => {
    restoreCommandCenter()
    if (mainWindow && !mainWindow.isDestroyed() && target) {
      mainWindow.webContents.send('gravitas:navigate-target', target)
    }
    return { visible: true }
  })

  handle('gravitas:set-theme', async (_event, theme: 'light' | 'dark') => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('gravitas:theme-changed', theme)
    }
    if (companionWindow && !companionWindow.isDestroyed()) {
      companionWindow.webContents.send('gravitas:theme-changed', theme)
    }
    return { success: true }
  })

  handle('gravitas:open-approved-external', async (_event, targetUrl: string) => {
    const APPROVED_URL_PREFIXES = [
      'https://www.netflix.com',
      'https://netflix.com',
      'https://open.spotify.com',
      'https://www.spotify.com',
      'https://youtube.com',
      'https://www.youtube.com',
    ]
    if (typeof targetUrl !== 'string') {
      return { success: false, url: '', error: 'URL must be a string' }
    }
    const cleanUrl = targetUrl.trim()
    const isApproved = APPROVED_URL_PREFIXES.some((prefix) => cleanUrl.startsWith(prefix))
    if (!isApproved) {
      return {
        success: false,
        url: cleanUrl,
        error: `URL "${cleanUrl}" is not in the allowlisted external applications/services list.`,
      }
    }
    try {
      await shell.openExternal(cleanUrl)
      return { success: true, url: cleanUrl }
    } catch (err: any) {
      return { success: false, url: cleanUrl, error: err?.message || 'Failed to open external URL' }
    }
  })

  // D2 Lifecycle IPC Methods (Strictly typed, zero generic execution)
  handle('gravitas:hide-window', async () => {
    hideCommandCenter()
  })

  handle('gravitas:quit-app', async () => {
    clearActiveOllamaStreams()
    clearActiveTutorQueries()
    await quitDesktopApp()
  })

  // ── Local Ollama Streaming IPC Handlers (Review 008 / 009) ──
  handle('gravitas:ollama-stream-start', async (event, payload: unknown): Promise<OllamaStreamStartResponse> => {
    // 1. Frame & Sender Authorization Gate
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }

    // 2. Payload Validation
    if (!payload || typeof payload !== 'object') {
      throw new Error('VALIDATION_FAILED')
    }
    const req = payload as Partial<OllamaStreamStartRequest>
    if (
      typeof req.requestId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.requestId)
    ) {
      throw new Error('VALIDATION_FAILED')
    }
    if (!Array.isArray(req.messages) || req.messages.length < 1 || req.messages.length > 64) {
      throw new Error('VALIDATION_FAILED')
    }
    let totalBytes = 0
    for (const m of req.messages) {
      if (
        !m ||
        typeof m.content !== 'string' ||
        (m.role !== 'system' && m.role !== 'user' && m.role !== 'assistant')
      ) {
        throw new Error('VALIDATION_FAILED')
      }
      totalBytes += Buffer.byteLength(m.content, 'utf8')
    }
    if (totalBytes > 65536) {
      throw new Error('VALIDATION_FAILED')
    }
    if (req.model !== undefined) {
      if (typeof req.model !== 'string' || req.model.length > 128 || !/^[a-zA-Z0-9_.:-]+$/.test(req.model)) {
        throw new Error('VALIDATION_FAILED')
      }
    }

    // 3. Single Active Stream Check
    if (activeOllamaStreams.has(req.requestId)) {
      throw new Error('STREAM_ALREADY_ACTIVE')
    }
    for (const active of activeOllamaStreams.values()) {
      if (active.senderWebContents === event.sender && (active.state === 'ACCEPTED' || active.state === 'STREAMING')) {
        throw new Error('STREAM_ALREADY_ACTIVE')
      }
    }

    // 4. State Machine: Initialize in ACCEPTED state
    const abortController = new AbortController()
    const session: ActiveOllamaStreamSession = {
      requestId: req.requestId,
      senderWebContents: event.sender,
      abortController,
      state: 'ACCEPTED',
      sequence: 0,
      outputBytes: 0,
      terminalEmitted: false,
      startedAt: Date.now(),
    }
    activeOllamaStreams.set(req.requestId, session)

    // 5. Asynchronous streaming dispatch
    queueMicrotask(async () => {
      const sendEvent = (streamEvent: OllamaStreamEvent): void => {
        if (session.senderWebContents.isDestroyed()) {
          return
        }
        if (session.terminalEmitted && streamEvent.type === 'delta') {
          return
        }
        try {
          session.senderWebContents.send('gravitas:ollama-stream-event', streamEvent)
        } catch {
          // ignore delivery failure
        }
      }

      try {
        if (session.state !== 'ACCEPTED') {
          return
        }
        session.state = 'STREAMING'

        const adapter = new LocalOllamaAdapter()
        for await (const chunk of adapter.streamChat(
          {
            messages: req.messages as any,
            model: req.model,
          },
          {
            signal: session.abortController.signal,
          }
        )) {
          if (session.state !== 'STREAMING') {
            break
          }
          sendEvent({
            requestId: session.requestId,
            sequence: session.sequence++,
            type: 'delta',
            delta: chunk.delta,
          })
        }

        if (session.state === 'STREAMING') {
          session.state = 'COMPLETED'
          if (!session.terminalEmitted) {
            session.terminalEmitted = true
            sendEvent({
              requestId: session.requestId,
              sequence: session.sequence++,
              type: 'complete',
            })
          }
        }
      } catch (err: any) {
        if (session.state === 'STREAMING' || session.state === 'ACCEPTED') {
          let errorCode: OllamaStreamErrorCode = 'INTERNAL_ERROR'
          if (err instanceof LocalOllamaStreamError) {
            errorCode = err.code
          } else if (err?.name === 'AbortError' || session.abortController.signal.aborted) {
            errorCode = 'CANCELLED'
          } else if (err?.message === 'TIMEOUT') {
            errorCode = 'TIMEOUT'
          } else if (err?.message === 'MALFORMED_STREAM') {
            errorCode = 'MALFORMED_STREAM'
          } else if (err?.message === 'OUTPUT_LIMIT') {
            errorCode = 'OUTPUT_LIMIT'
          } else if (err?.message === 'MODEL_NOT_FOUND') {
            errorCode = 'MODEL_NOT_FOUND'
          } else if (err?.message === 'DAEMON_UNAVAILABLE') {
            errorCode = 'DAEMON_UNAVAILABLE'
          }
          session.state = errorCode === 'CANCELLED' ? 'CANCELLED' : 'FAILED'
          if (!session.terminalEmitted) {
            session.terminalEmitted = true
            sendEvent({
              requestId: session.requestId,
              sequence: session.sequence++,
              type: 'error',
              errorCode,
            })
          }
        }
      } finally {
        try {
          session.abortController.abort()
        } catch {}
        activeOllamaStreams.delete(session.requestId)
      }
    })

    return {
      requestId: req.requestId,
      accepted: true,
    }
  })

  handle('gravitas:ollama-stream-cancel', async (event, payload: unknown): Promise<OllamaStreamCancelResponse> => {
    // 1. Frame & Sender Authorization Gate
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }

    if (!payload || typeof payload !== 'object') {
      throw new Error('VALIDATION_FAILED')
    }
    const req = payload as Partial<OllamaStreamCancelRequest>
    if (
      typeof req.requestId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.requestId)
    ) {
      throw new Error('VALIDATION_FAILED')
    }

    const session = activeOllamaStreams.get(req.requestId)
    if (session && (session.state === 'ACCEPTED' || session.state === 'STREAMING')) {
      session.state = 'CANCELLED'
      try {
        session.abortController.abort()
      } catch {}
      if (!session.terminalEmitted && !session.senderWebContents.isDestroyed()) {
        session.terminalEmitted = true
        try {
          session.senderWebContents.send('gravitas:ollama-stream-event', {
            requestId: session.requestId,
            sequence: session.sequence++,
            type: 'error',
            errorCode: 'CANCELLED',
          })
        } catch {}
      }
      activeOllamaStreams.delete(req.requestId)
      return {
        requestId: req.requestId,
        cancelled: true,
      }
    }

    // Idempotent cancellation: harmless if stream doesn't exist or is already terminal
    return {
      requestId: req.requestId,
      cancelled: false,
    }
  })

  handle('gravitas:ollama-status', async (event) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const adapter = new LocalOllamaAdapter()
    const status = await adapter.listModels(1500)
    return {
      daemonAvailable: status.daemonAvailable,
      models: status.models,
      configuredModel: process.env['LOCAL_LLM_MODEL'] || status.models[0] || 'llama3.2',
      error: status.error,
    }
  })

  // ── Course Document Ingestion & Search IPC Handlers (REBASE-IMPLEMENTATION-001) ──

  handle('gravitas:courses-create', async (_event, payload: unknown): Promise<CourseRecord> => {
    if (!payload || typeof payload !== 'object') {
      throw new Error('INVALID_ARGUMENT: Payload must be an object')
    }
    const { code, title, term, color, folderPath, department } = payload as Record<string, unknown>
    if (typeof code !== 'string' || !code.trim() || code.length > 32) {
      throw new Error('INVALID_ARGUMENT: Course code must be a string between 1 and 32 characters')
    }
    if (typeof title !== 'string' || !title.trim() || title.length > 256) {
      throw new Error('INVALID_ARGUMENT: Course title must be a string between 1 and 256 characters')
    }
    const svc = typeof ingestionServiceGetter === 'function' ? ingestionServiceGetter() : ingestionServiceGetter
    return svc.createCourse({
      code: code.trim(),
      title: title.trim(),
      term: typeof term === 'string' ? term.trim() : undefined,
      color: typeof color === 'string' ? color.trim() : undefined,
      folderPath: typeof folderPath === 'string' ? folderPath.trim() : undefined,
      department: typeof department === 'string' ? department.trim() : undefined,
    })
  })

  handle('gravitas:courses-list', async (): Promise<CourseRecord[]> => {
    const svc = typeof ingestionServiceGetter === 'function' ? ingestionServiceGetter() : ingestionServiceGetter
    return svc.listCourses()
  })

  handle('gravitas:courses-list-with-stats', async (): Promise<CourseWithStats[]> => {
    const svc = typeof ingestionServiceGetter === 'function' ? ingestionServiceGetter() : ingestionServiceGetter
    return svc.listCoursesWithStats()
  })

  handle('gravitas:courses-get', async (_event, id: unknown): Promise<CourseRecord | null> => {
    if (typeof id !== 'string' || !id.trim() || id.length > 64) {
      throw new Error('INVALID_ARGUMENT: Course id must be a non-empty string')
    }
    const svc = typeof ingestionServiceGetter === 'function' ? ingestionServiceGetter() : ingestionServiceGetter
    return svc.getCourse(id.trim())
  })

  handle('gravitas:courses-update', async (_event, payload: unknown): Promise<CourseRecord> => {
    if (!payload || typeof payload !== 'object') {
      throw new Error('INVALID_ARGUMENT: Payload must be an object')
    }
    const { id, updates } = payload as { id: unknown; updates: unknown }
    if (typeof id !== 'string' || !id.trim() || id.length > 64) {
      throw new Error('INVALID_ARGUMENT: Course id must be a non-empty string <= 64 characters')
    }
    if (!updates || typeof updates !== 'object') {
      throw new Error('INVALID_ARGUMENT: Updates must be an object')
    }
    const safeUpdates = updates as Record<string, unknown>
    const svc = typeof ingestionServiceGetter === 'function' ? ingestionServiceGetter() : ingestionServiceGetter
    return svc.updateCourse(id.trim(), {
      code: typeof safeUpdates.code === 'string' ? safeUpdates.code.trim() : undefined,
      title: typeof safeUpdates.title === 'string' ? safeUpdates.title.trim() : undefined,
      term: typeof safeUpdates.term === 'string' ? safeUpdates.term.trim() : (safeUpdates.term === null ? null : undefined),
      color: typeof safeUpdates.color === 'string' ? safeUpdates.color.trim() : (safeUpdates.color === null ? null : undefined),
      folderPath: typeof safeUpdates.folderPath === 'string' ? safeUpdates.folderPath.trim() : (safeUpdates.folderPath === null ? null : undefined),
      department: typeof safeUpdates.department === 'string' ? safeUpdates.department.trim() : (safeUpdates.department === null ? null : undefined),
    })
  })

  handle('gravitas:courses-link-folder', async (_event, payload: unknown): Promise<CourseRecord> => {
    if (!payload || typeof payload !== 'object') {
      throw new Error('INVALID_ARGUMENT: Payload must be an object')
    }
    const { courseId, folderPath } = payload as Record<string, unknown>
    if (typeof courseId !== 'string' || !courseId.trim()) {
      throw new Error('INVALID_ARGUMENT: courseId must be a non-empty string')
    }
    if (typeof folderPath !== 'string' || !folderPath.trim()) {
      throw new Error('INVALID_ARGUMENT: folderPath must be a non-empty string')
    }
    const svc = typeof ingestionServiceGetter === 'function' ? ingestionServiceGetter() : ingestionServiceGetter
    return svc.linkCourseFolder(courseId.trim(), folderPath.trim())
  })

  handle('gravitas:courses-discover-subjects', async (_event, customRoots?: unknown): Promise<DiscoveredAcademicSubject[]> => {
    const roots = Array.isArray(customRoots) ? customRoots.filter((r): r is string => typeof r === 'string') : undefined
    return discoverAcademicSubjects(roots)
  })

  handle('gravitas:courses-delete', async (_event, id: unknown): Promise<boolean> => {
    if (typeof id !== 'string' || !id.trim() || id.length > 64) {
      throw new Error('INVALID_ARGUMENT: Course id must be a non-empty string')
    }
    const svc = typeof ingestionServiceGetter === 'function' ? ingestionServiceGetter() : ingestionServiceGetter
    return svc.deleteCourse(id.trim())
  })

  handle('gravitas:documents-ingest', async (_event, payload: unknown): Promise<DocumentIngestionResult> => {
    if (!payload || typeof payload !== 'object') {
      throw new Error('INVALID_ARGUMENT: Payload must be an object')
    }
    const { courseId, filePath } = payload as Record<string, unknown>
    if (typeof courseId !== 'string' || !courseId.trim() || courseId.length > 64) {
      throw new Error('INVALID_ARGUMENT: courseId must be a non-empty string')
    }
    if (typeof filePath !== 'string' || !filePath.trim() || filePath.length > 1024) {
      throw new Error('INVALID_ARGUMENT: filePath must be a valid path string')
    }

    if (filePath.includes('\0')) {
      throw new Error('SECURITY_ERROR: filePath cannot contain null bytes')
    }

    const resolved = resolve(filePath)
    if (!existsSync(resolved)) {
      throw new Error(`FILE_NOT_FOUND: Document not found at ${resolved}`)
    }

    const svc = typeof ingestionServiceGetter === 'function' ? ingestionServiceGetter() : ingestionServiceGetter
    return await svc.ingestDocument({
      courseId: courseId.trim(),
      filePath: resolved,
    })
  })

  handle('gravitas:documents-list', async (_event, courseId: unknown): Promise<CourseDocumentRecord[]> => {
    const safeCourseId = typeof courseId === 'string' && courseId.trim() ? courseId.trim() : undefined
    const svc = typeof ingestionServiceGetter === 'function' ? ingestionServiceGetter() : ingestionServiceGetter
    return svc.listDocuments(safeCourseId)
  })

  handle('gravitas:documents-get', async (_event, id: unknown): Promise<CourseDocumentRecord | null> => {
    if (typeof id !== 'string' || !id.trim() || id.length > 64) {
      throw new Error('INVALID_ARGUMENT: Document id must be a non-empty string')
    }
    const svc = typeof ingestionServiceGetter === 'function' ? ingestionServiceGetter() : ingestionServiceGetter
    return svc.getDocument(id.trim())
  })

  handle('gravitas:documents-read-binary', async (_event, id: unknown): Promise<{ success: boolean; data?: Uint8Array; error?: string }> => {
    // 1. Strict document ID format validation
    if (typeof id !== 'string' || !id.trim() || id.length > 128) {
      return { success: false, error: 'ERR_INVALID_ARGUMENT: Document ID must be a non-empty string under 128 characters' }
    }
    const trimmed = id.trim()
    // Prohibit null bytes, directory traversal patterns, and direct path separators
    if (trimmed.includes('\0') || trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..')) {
      return { success: false, error: 'ERR_INVALID_DOCUMENT_ID: Document ID must not contain path traversal characters' }
    }

    const svc = typeof ingestionServiceGetter === 'function' ? ingestionServiceGetter() : ingestionServiceGetter

    // 2. Authoritative lookup via SQLite storage ONLY (no arbitrary filesystem paths permitted)
    const doc = svc.getDocument(trimmed)
    if (!doc || !doc.filePath) {
      return { success: false, error: 'ERR_DOCUMENT_NOT_FOUND: Document record not found in vault' }
    }

    const targetPath = doc.filePath
    // 3. Path safety and absolute boundary validation
    if (!isAbsolute(targetPath)) {
      return { success: false, error: 'ERR_PATH_INVALID: Document storage path must be absolute' }
    }

    if (!targetPath.toLowerCase().endsWith('.pdf')) {
      return { success: false, error: 'ERR_INVALID_FILE_TYPE: Only PDF documents are authorized for binary inspection' }
    }

    if (!existsSync(targetPath)) {
      return { success: false, error: 'ERR_FILE_NOT_FOUND: Source file is missing from disk' }
    }

    try {
      // 4. Symlink resolution and target verification
      let resolvedPath = targetPath
      try {
        const lstats = lstatSync(targetPath)
        if (lstats.isSymbolicLink()) {
          resolvedPath = realpathSync(targetPath)
          if (!resolvedPath.toLowerCase().endsWith('.pdf')) {
            return { success: false, error: 'ERR_ACCESS_DENIED: Symlink target must be a valid PDF document' }
          }
        }
      } catch {
        return { success: false, error: 'ERR_ACCESS_DENIED: Failed to inspect file link attributes' }
      }

      // 5. File type and resource limits enforcement
      const stats = statSync(resolvedPath)
      if (!stats.isFile()) {
        return { success: false, error: 'ERR_INVALID_FILE_TYPE: Target path is not a regular file' }
      }
      if (stats.size === 0) {
        return { success: false, error: 'ERR_FILE_EMPTY: Document file is empty (0 bytes)' }
      }
      if (stats.size > 100 * 1024 * 1024) {
        return { success: false, error: 'ERR_FILE_TOO_LARGE: Document exceeds 100MB limit' }
      }

      // 6. Safe binary read without exposing internal path details in errors
      const buffer = readFileSync(resolvedPath)
      return { success: true, data: new Uint8Array(buffer) }
    } catch {
      return { success: false, error: 'ERR_IO_FAILURE: An error occurred while reading the document' }
    }
  })

  handle('gravitas:documents-delete', async (_event, id: unknown): Promise<boolean> => {
    if (typeof id !== 'string' || !id.trim() || id.length > 64) {
      throw new Error('INVALID_ARGUMENT: Document id must be a non-empty string')
    }
    const svc = typeof ingestionServiceGetter === 'function' ? ingestionServiceGetter() : ingestionServiceGetter
    return svc.deleteDocument(id.trim())
  })

  handle('gravitas:documents-search', async (_event, payload: unknown): Promise<CourseSearchResult> => {
    if (!payload || typeof payload !== 'object') {
      throw new Error('INVALID_ARGUMENT: Payload must be an object')
    }
    const { query, courseId, limit, offset } = payload as Record<string, unknown>
    if (typeof query !== 'string' || query.length > 500) {
      throw new Error('INVALID_ARGUMENT: query must be a string up to 500 characters')
    }
    const safeCourseId = typeof courseId === 'string' && courseId.trim() ? courseId.trim() : undefined
    const safeLimit = typeof limit === 'number' && Number.isFinite(limit) ? limit : undefined
    const safeOffset = typeof offset === 'number' && Number.isFinite(offset) ? offset : undefined

    const svc = typeof ingestionServiceGetter === 'function' ? ingestionServiceGetter() : ingestionServiceGetter
    return svc.searchDocuments({
      query,
      courseId: safeCourseId,
      limit: safeLimit,
      offset: safeOffset,
    })
  })

  // ── Assignment Breaker Engine IPC Handlers (REBASE-IMPLEMENTATION-002) ──

  handle('gravitas:assignment-analyze', async (_event, payload: unknown): Promise<AssignmentAnalysisResult> => {
    if (!payload || typeof payload !== 'object') {
      throw new Error('INVALID_ARGUMENT: Payload must be an object')
    }
    const { documentId, courseId, model, forceRefresh } = payload as Record<string, unknown>
    if (typeof documentId !== 'string' || !documentId.trim() || documentId.length > 64) {
      throw new Error('INVALID_ARGUMENT: documentId must be a non-empty string <= 64 characters')
    }
    const safeCourseId = typeof courseId === 'string' && courseId.trim() ? courseId.trim() : undefined
    const safeModel = typeof model === 'string' && model.trim() ? model.trim() : undefined
    const safeForceRefresh = typeof forceRefresh === 'boolean' ? forceRefresh : undefined

    const engine = typeof breakerEngineGetter === 'function' ? breakerEngineGetter() : breakerEngineGetter
    return engine.analyzeAssignment({
      documentId: documentId.trim(),
      courseId: safeCourseId,
      model: safeModel,
      forceRefresh: safeForceRefresh,
    })
  })

  handle('gravitas:assignment-get-analysis', async (_event, documentId: unknown): Promise<AssignmentAnalysis | null> => {
    if (typeof documentId !== 'string' || !documentId.trim() || documentId.length > 64) {
      throw new Error('INVALID_ARGUMENT: documentId must be a non-empty string <= 64 characters')
    }
    const engine = typeof breakerEngineGetter === 'function' ? breakerEngineGetter() : breakerEngineGetter
    return engine.getStoredAnalysis(documentId.trim())
  })

  handle('gravitas:assignment-delete-analysis', async (_event, documentId: unknown): Promise<boolean> => {
    if (typeof documentId !== 'string' || !documentId.trim() || documentId.length > 64) {
      throw new Error('INVALID_ARGUMENT: documentId must be a non-empty string <= 64 characters')
    }
    const engine = typeof breakerEngineGetter === 'function' ? breakerEngineGetter() : breakerEngineGetter
    return engine.deleteAnalysis(documentId.trim())
  })

  // ── First Student Workflow — Courses, Assignment Breakdown & Milestones (REBASE-IMPLEMENTATION-003) ──

  handle('gravitas:documents-pick-file', async (_event): Promise<FilePickerResult> => {
    const parentWin = winGetter()
    if (!parentWin || !dialog?.showOpenDialog) {
      return { canceled: true, filePath: null, fileName: null }
    }
    const res = await dialog.showOpenDialog(parentWin, {
      title: 'Select Assignment PDF',
      filters: [{ name: 'PDF Documents', extensions: ['pdf'] }],
      properties: ['openFile', 'dontAddToRecent'],
    })
    if (res.canceled || !res.filePaths || res.filePaths.length === 0 || !res.filePaths[0]) {
      return { canceled: true, filePath: null, fileName: null }
    }
    const selectedPath = res.filePaths[0]
    return {
      canceled: false,
      filePath: selectedPath,
      fileName: basename(selectedPath),
    }
  })

  handle('gravitas:documents-get-chunks', async (_event, documentId: unknown): Promise<DocumentChunkRecord[]> => {
    if (typeof documentId !== 'string' || !documentId.trim() || documentId.length > 64) {
      throw new Error('INVALID_ARGUMENT: documentId must be a non-empty string <= 64 characters')
    }
    const svc = typeof ingestionServiceGetter === 'function' ? ingestionServiceGetter() : ingestionServiceGetter
    return svc.getDocumentChunks(documentId.trim())
  })

  handle('gravitas:assignment-plan-save', async (_event, payload: unknown): Promise<StudentAssignmentPlan> => {
    if (!payload || typeof payload !== 'object') {
      throw new Error('INVALID_ARGUMENT: Payload must be an object')
    }
    const p = payload as Record<string, unknown>
    if (typeof p.documentId !== 'string' || !p.documentId.trim() || p.documentId.length > 64) {
      throw new Error('INVALID_ARGUMENT: documentId must be a non-empty string <= 64 characters')
    }
    if (typeof p.courseId !== 'string' || !p.courseId.trim() || p.courseId.length > 64) {
      throw new Error('INVALID_ARGUMENT: courseId must be a non-empty string <= 64 characters')
    }
    const validStatuses = ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED']
    if (typeof p.status !== 'string' || !validStatuses.includes(p.status)) {
      throw new Error('INVALID_ARGUMENT: status must be NOT_STARTED, IN_PROGRESS, or COMPLETED')
    }
    if (!Array.isArray(p.milestones)) {
      throw new Error('INVALID_ARGUMENT: milestones must be an array')
    }
    const svc = typeof ingestionServiceGetter === 'function' ? ingestionServiceGetter() : ingestionServiceGetter
    return svc.saveAssignmentPlan({
      documentId: p.documentId.trim(),
      courseId: p.courseId.trim(),
      status: p.status as any,
      milestones: p.milestones as any,
    })
  })

  handle('gravitas:assignment-plan-get', async (_event, documentId: unknown): Promise<StudentAssignmentPlan | null> => {
    if (typeof documentId !== 'string' || !documentId.trim() || documentId.length > 64) {
      throw new Error('INVALID_ARGUMENT: documentId must be a non-empty string <= 64 characters')
    }
    const svc = typeof ingestionServiceGetter === 'function' ? ingestionServiceGetter() : ingestionServiceGetter
    return svc.getAssignmentPlan(documentId.trim())
  })

  handle('gravitas:assignment-plan-delete', async (_event, documentId: unknown): Promise<boolean> => {
    if (typeof documentId !== 'string' || !documentId.trim() || documentId.length > 64) {
      throw new Error('INVALID_ARGUMENT: documentId must be a non-empty string <= 64 characters')
    }
    const svc = typeof ingestionServiceGetter === 'function' ? ingestionServiceGetter() : ingestionServiceGetter
    return svc.deleteAssignmentPlan(documentId.trim())
  })

  // ── Socratic Tutor & Contextual Progressive Assistance (REBASE-IMPLEMENTATION-005) ──

  handle('gravitas:tutor-query', async (event, payload: unknown): Promise<TutorQueryResult> => {
    // 1. Frame & Sender Authorization Gate
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }

    if (!payload || typeof payload !== 'object') {
      throw new Error('INVALID_ARGUMENT: Payload must be an object')
    }

    const p = payload as Record<string, unknown>
    if (typeof p.courseId !== 'string' || !p.courseId.trim() || p.courseId.length > 64) {
      throw new Error('INVALID_ARGUMENT: courseId must be a non-empty string <= 64 characters')
    }
    if (typeof p.studentMessage !== 'string' || !p.studentMessage.trim() || p.studentMessage.length > 4000) {
      throw new Error('INVALID_ARGUMENT: studentMessage must be a non-empty string <= 4000 characters')
    }

    const requestId = typeof p.requestId === 'string' && p.requestId.trim() ? p.requestId.trim() : randomUUID()
    const abortController = new AbortController()
    activeTutorQueries.set(requestId, abortController)

    try {
      const engine = typeof tutorEngineGetter === 'function' ? tutorEngineGetter() : tutorEngineGetter
      return await engine.queryTutor(p as any, { signal: abortController.signal })
    } finally {
      activeTutorQueries.delete(requestId)
    }
  })

  handle('gravitas:tutor-cancel', async (event, payload: unknown): Promise<boolean> => {
    // 1. Frame & Sender Authorization Gate
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }

    if (!payload || typeof payload !== 'object') {
      throw new Error('INVALID_ARGUMENT: Payload must be an object')
    }

    const { requestId } = payload as Record<string, unknown>
    if (typeof requestId === 'string' && activeTutorQueries.has(requestId)) {
      const controller = activeTutorQueries.get(requestId)
      if (controller) {
        controller.abort()
      }
      activeTutorQueries.delete(requestId)
      return true
    }
    return false
  })

  // ── Learning Session IPC Handlers (Work Loop 010) ──

  handle('gravitas:learning-session-create', async (event, payload: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const engine = typeof tutorEngineGetter === 'function' ? tutorEngineGetter() : tutorEngineGetter
    return engine.createSession(payload as any)
  })

  handle('gravitas:learning-session-get', async (event, payload: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const { id } = (payload || {}) as Record<string, unknown>
    if (typeof id !== 'string' || !id.trim()) {
      throw new Error('INVALID_ARGUMENT: id must be a non-empty string')
    }
    const engine = typeof tutorEngineGetter === 'function' ? tutorEngineGetter() : tutorEngineGetter
    return engine.getSession(id.trim())
  })

  handle('gravitas:learning-session-list', async (event, payload: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const engine = typeof tutorEngineGetter === 'function' ? tutorEngineGetter() : tutorEngineGetter
    return engine.listSessions(payload as any)
  })

  handle('gravitas:learning-session-update', async (event, payload: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const p = (payload || {}) as Record<string, unknown>
    if (typeof p.id !== 'string' || !p.id.trim()) {
      throw new Error('INVALID_ARGUMENT: id must be a non-empty string')
    }
    const engine = typeof tutorEngineGetter === 'function' ? tutorEngineGetter() : tutorEngineGetter
    return engine.updateSession(p.id.trim(), (p.input || {}) as any)
  })

  handle('gravitas:learning-session-delete', async (event, payload: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const { id } = (payload || {}) as Record<string, unknown>
    if (typeof id !== 'string' || !id.trim()) {
      throw new Error('INVALID_ARGUMENT: id must be a non-empty string')
    }
    const engine = typeof tutorEngineGetter === 'function' ? tutorEngineGetter() : tutorEngineGetter
    return engine.deleteSession(id.trim())
  })

  handle('gravitas:learning-session-messages', async (event, payload: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const { sessionId } = (payload || {}) as Record<string, unknown>
    if (typeof sessionId !== 'string' || !sessionId.trim()) {
      throw new Error('INVALID_ARGUMENT: sessionId must be a non-empty string')
    }
    const engine = typeof tutorEngineGetter === 'function' ? tutorEngineGetter() : tutorEngineGetter
    return engine.getSessionMessages(sessionId.trim())
  })

  handle('gravitas:learning-session-query', async (event, payload: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const p = (payload || {}) as Record<string, unknown>
    if (typeof p.sessionId !== 'string' || !p.sessionId.trim()) {
      throw new Error('INVALID_ARGUMENT: sessionId must be a non-empty string')
    }
    if (typeof p.studentMessage !== 'string' || !p.studentMessage.trim()) {
      throw new Error('INVALID_ARGUMENT: studentMessage must be a non-empty string')
    }

    const requestId = typeof p.requestId === 'string' && p.requestId.trim() ? p.requestId.trim() : randomUUID()
    const abortController = new AbortController()
    activeTutorQueries.set(requestId, abortController)

    try {
      const engine = typeof tutorEngineGetter === 'function' ? tutorEngineGetter() : tutorEngineGetter
      return await engine.queryLearningSession(p as any, { signal: abortController.signal })
    } finally {
      activeTutorQueries.delete(requestId)
    }
  })

  handle('gravitas:learning-session-save-note', async (event, payload: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const engine = typeof tutorEngineGetter === 'function' ? tutorEngineGetter() : tutorEngineGetter
    return engine.saveSessionNote(payload as any)
  })

  // ── Personal Library Subsystem IPC Handlers (G3-PERSONAL-LIBRARY-IMPLEMENTATION-001) ──

  const resolveLibraryService = (): LibraryService =>
    typeof libraryServiceGetter === 'function' ? libraryServiceGetter() : libraryServiceGetter

  handle('gravitas:library-select-folder', async (event): Promise<FolderSelectResult> => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const win = winGetter()
    const svc = resolveLibraryService()
    return svc.selectFolder(win)
  })

  handle('gravitas:library-preview-folder', async (event, folderPath: unknown): Promise<LibraryScanPreview> => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    if (typeof folderPath !== 'string' || !folderPath.trim()) {
      throw new Error('INVALID_ARGUMENT: folderPath must be a non-empty string')
    }
    const svc = resolveLibraryService()
    return svc.previewFolder(folderPath.trim())
  })

  handle('gravitas:library-add-folder', async (event, payload: unknown): Promise<LibraryFolderRoot> => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    if (!payload || typeof payload !== 'object') {
      throw new Error('INVALID_ARGUMENT: Payload must be an object')
    }
    const { folderPath, displayName, courseId } = payload as Record<string, unknown>
    if (typeof folderPath !== 'string' || !folderPath.trim()) {
      throw new Error('INVALID_ARGUMENT: folderPath must be a non-empty string')
    }
    const svc = resolveLibraryService()
    return svc.addFolder(
      folderPath.trim(),
      typeof displayName === 'string' ? displayName.trim() : undefined,
      typeof courseId === 'string' ? courseId.trim() : undefined
    )
  })

  handle('gravitas:library-update-folder-course', async (event, payload: unknown): Promise<boolean> => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    if (!payload || typeof payload !== 'object') {
      throw new Error('INVALID_ARGUMENT: Payload must be an object')
    }
    const { rootId, courseId } = payload as Record<string, unknown>
    if (typeof rootId !== 'string' || !rootId.trim()) {
      throw new Error('INVALID_ARGUMENT: rootId must be a non-empty string')
    }
    const svc = resolveLibraryService()
    return svc.updateFolderCourse(rootId.trim(), typeof courseId === 'string' ? courseId.trim() : null)
  })

  handle('gravitas:library-relink-folder', async (event, payload: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    if (!payload || typeof payload !== 'object') {
      throw new Error('INVALID_ARGUMENT: Payload must be an object')
    }
    const { rootId, newPath } = payload as Record<string, unknown>
    if (typeof rootId !== 'string' || !rootId.trim() || typeof newPath !== 'string' || !newPath.trim()) {
      throw new Error('INVALID_ARGUMENT: rootId and newPath must be non-empty strings')
    }
    const svc = resolveLibraryService()
    return svc.relinkFolder(rootId.trim(), newPath.trim())
  })

  handle('gravitas:library-check-integrity', async (event, rootId: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const svc = resolveLibraryService()
    return svc.checkIntegrity(typeof rootId === 'string' ? rootId.trim() : undefined)
  })

  handle('gravitas:library-get-duplicates', async (event) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const svc = resolveLibraryService()
    return svc.getDuplicateFiles()
  })

  handle('gravitas:library-remove-folder', async (event, rootId: unknown): Promise<boolean> => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    if (typeof rootId !== 'string' || !rootId.trim()) {
      throw new Error('INVALID_ARGUMENT: rootId must be a non-empty string')
    }
    const svc = resolveLibraryService()
    return svc.removeFolder(rootId.trim())
  })

  handle('gravitas:library-list-folders', async (event): Promise<readonly LibraryFolderRoot[]> => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const svc = resolveLibraryService()
    return svc.listFolders()
  })

  handle('gravitas:library-start-scan', async (event, rootId: unknown): Promise<FileActionResult> => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    if (typeof rootId !== 'string' || !rootId.trim()) {
      throw new Error('INVALID_ARGUMENT: rootId must be a non-empty string')
    }
    const svc = resolveLibraryService()
    const targetWin = winGetter()
    return svc.startScan(rootId.trim(), (progress) => {
      targetWin?.webContents?.send('gravitas:library-scan-progress', progress)
    })
  })

  handle('gravitas:library-cancel-scan', async (event, rootId: unknown): Promise<boolean> => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    if (typeof rootId !== 'string' || !rootId.trim()) {
      throw new Error('INVALID_ARGUMENT: rootId must be a non-empty string')
    }
    const svc = resolveLibraryService()
    return svc.cancelScan(rootId.trim())
  })

  handle('gravitas:library-list-files', async (event, filter: unknown): Promise<ListFilesResult> => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const svc = resolveLibraryService()
    return svc.listFiles((filter && typeof filter === 'object' ? filter : undefined) as ListFilesFilter | undefined)
  })

  handle('gravitas:library-search', async (event, query: unknown): Promise<LibrarySearchResult> => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    if (!query || typeof query !== 'object' || typeof (query as any).query !== 'string') {
      throw new Error('INVALID_ARGUMENT: query must be an object with query string')
    }
    const svc = resolveLibraryService()
    return svc.search(query as LibrarySearchQuery)
  })

  handle('gravitas:library-open-file', async (event, filePath: unknown): Promise<FileActionResult> => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    if (typeof filePath !== 'string' || !filePath.trim()) {
      throw new Error('INVALID_ARGUMENT: filePath must be a non-empty string')
    }
    const svc = resolveLibraryService()
    return svc.openFile(filePath.trim())
  })

  handle('gravitas:library-reveal-file', async (event, filePath: unknown): Promise<FileActionResult> => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    if (typeof filePath !== 'string' || !filePath.trim()) {
      throw new Error('INVALID_ARGUMENT: filePath must be a non-empty string')
    }
    const svc = resolveLibraryService()
    return svc.revealFile(filePath.trim())
  })

  // ── Unified Search & Recent Learning Activity IPC Handlers (Phases 4 & 5) ──

  handle('gravitas:unified-search', async (event, query: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    if (!query || typeof query !== 'object' || typeof (query as any).query !== 'string') {
      throw new Error('INVALID_ARGUMENT: query must be an object with query string')
    }
    const svc = resolveUnifiedSearch()
    return svc.search(query as any)
  })

  handle('gravitas:recent-activity-record', async (event, payload: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    if (!payload || typeof payload !== 'object') {
      throw new Error('INVALID_ARGUMENT: Payload must be an object')
    }
    const svc = resolveRecentActivity()
    return svc.recordActivity(payload as any)
  })

  handle('gravitas:recent-activity-list', async (event, limit: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const svc = resolveRecentActivity()
    return svc.listRecentActivity(typeof limit === 'number' ? limit : 20)
  })

  handle('gravitas:recent-resume-context', async (event) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const svc = resolveRecentActivity()
    return svc.getResumeContext()
  })

  // ── FSRS Flashcards & Opt-In Local OCR ────────────────────────────────────
  handle('gravitas:flashcards-list', async (event, filter: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) throw new Error(senderValidation.code)
    return getFlashcardService().listFlashcards(filter && typeof filter === 'object' ? (filter as any) : undefined)
  })

  handle('gravitas:flashcards-due', async (event) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) throw new Error(senderValidation.code)
    return getFlashcardService().listDueFlashcards()
  })

  handle('gravitas:flashcards-create', async (event, input: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) throw new Error(senderValidation.code)
    if (!input || typeof input !== 'object') throw new Error('INVALID_ARGUMENT: Flashcard payload required')
    return getFlashcardService().createFlashcard(input as any)
  })

  handle('gravitas:flashcards-review', async (event, payload: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) throw new Error(senderValidation.code)
    const p = payload as { id?: string; rating?: 'again' | 'hard' | 'good' | 'easy' } | undefined
    if (!p?.id || !p?.rating) throw new Error('INVALID_ARGUMENT: id and rating are required')
    return getFlashcardService().reviewFlashcard(p.id, p.rating)
  })

  handle('gravitas:flashcards-delete', async (event, id: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) throw new Error(senderValidation.code)
    if (typeof id !== 'string' || !id) throw new Error('INVALID_ARGUMENT: id is required')
    return getFlashcardService().deleteFlashcard(id)
  })

  handle('gravitas:document-ocr-reindex', async (event, payload: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) throw new Error(senderValidation.code)
    const docId = (payload as { documentId?: string } | undefined)?.documentId
    if (!docId) throw new Error('INVALID_ARGUMENT: documentId is required')
    const ingestionSvc = getDocumentIngestionService()
    const doc = ingestionSvc.getStorage().getDocument(docId)
    if (!doc) return { success: false, extractedChars: 0, status: 'NOT_FOUND', errorMessage: 'Document not found' }
    const ocrResult = await extractPdfWithOcr(doc.filePath)
    if (ocrResult.status !== 'EXTRACTED' || ocrResult.totalChars === 0) {
      return {
        success: false,
        extractedChars: 0,
        status: ocrResult.status,
        errorMessage: ocrResult.errorMessage || 'OCR found no extractable text.',
      }
    }
    const db = ingestionSvc.getStorage().getDatabase()
    db.prepare(`DELETE FROM document_chunks WHERE document_id = ?`).run(doc.id)
    const insertChunk = db.prepare(
      `INSERT INTO document_chunks (id, document_id, course_id, page_number, chunk_index, content, char_count)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    ocrResult.pages.forEach((p, idx) => {
      if (p.text.trim()) {
        insertChunk.run(`${doc.id}_ocr_${idx}`, doc.id, doc.courseId, p.pageNumber, idx, p.text, p.text.length)
      }
    })
    db.prepare(`UPDATE course_documents SET extraction_status = 'EXTRACTED' WHERE id = ?`).run(doc.id)
    return { success: true, extractedChars: ocrResult.totalChars, status: 'EXTRACTED' }
  })

  // ── Knowledge Discovery & Explainable Suggestions (Loop 008) ────────────────
  handle('gravitas:discovery-discover-topics', async (event, options: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const svc = resolveTopicDiscovery()
    return svc.discoverAllTopics(options as any)
  })

  handle('gravitas:discovery-list-topics', async (event, category: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const storage = resolveDiscoveryStorage()
    return storage.listTopics(typeof category === 'string' ? { category: category as any } : undefined)
  })

  handle('gravitas:discovery-generate-suggestions', async (event, options: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const svc = resolveSuggestions()
    return svc.generateSuggestions(options as any)
  })

  handle('gravitas:discovery-list-suggestions', async (event, filter: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const storage = resolveDiscoveryStorage()
    return storage.listSuggestions(filter as any)
  })

  handle('gravitas:discovery-accept-suggestion', async (event, payload: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    if (!payload || typeof payload !== 'object' || typeof (payload as any).id !== 'string') {
      throw new Error('INVALID_ARGUMENT: payload.id must be a string')
    }
    const storage = resolveDiscoveryStorage()
    return storage.acceptSuggestion((payload as any).id, (payload as any).customRelationship)
  })

  handle('gravitas:discovery-dismiss-suggestion', async (event, id: unknown) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    if (typeof id !== 'string' || !id.trim()) {
      throw new Error('INVALID_ARGUMENT: id must be a string')
    }
    const storage = resolveDiscoveryStorage()
    return storage.dismissSuggestion(id.trim())
  })

  handle('gravitas:discovery-cross-course', async (event) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const storage = resolveDiscoveryStorage()
    return storage.getCrossCourseConcepts()
  })

  // Data Sovereignty & Backup (Work Loop 012)
  handle('gravitas:backup-database', async (event, targetDirectory?: string) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    const dataRoot = getActiveProfileDataRoot()
    const vault = new IdeasVaultStore(dataRoot)
    try {
      return vault.backupDatabase(targetDirectory)
    } finally {
      vault.close()
    }
  })

  handle('gravitas:restore-database', async (event, payload?: { backupPath: string; options?: { verifyManifest?: boolean; manifestPath?: string } }) => {
    const senderValidation = validateOllamaStreamSender(event, winGetter(), companionWinGetter())
    if (senderValidation.valid === false) {
      throw new Error(senderValidation.code)
    }
    if (!payload?.backupPath) {
      throw new Error('backupPath is required')
    }
    const dataRoot = getActiveProfileDataRoot()
    return IdeasVaultStore.restoreDatabase(payload.backupPath, dataRoot, payload.options)
  })

  // Local Profiles & Personal Compass (Product Evolution 016)
  handle('gravitas:profiles-list', async () => {
    return new LocalProfileRegistry(getBaseDataRoot()).listProfiles()
  })

  handle('gravitas:profiles-active', async () => {
    return new LocalProfileRegistry(getBaseDataRoot()).getActiveProfile()
  })

  handle('gravitas:profiles-create', async (_event, input: { displayName: string; avatarColor?: string }) => {
    return new LocalProfileRegistry(getBaseDataRoot()).createProfile(input)
  })

  handle('gravitas:profiles-switch', async (_event, profileId: string) => {
    const switched = new LocalProfileRegistry(getBaseDataRoot()).switchProfile(profileId)
    resetAllProfileBoundServices()
    sup.setDataRoot(switched.dataRoot)
    try {
      await sup.start()
    } catch {}
    return switched
  })

  handle('gravitas:compass-get', async () => {
    return getPersonalCompassStorage().getProfile()
  })

  handle('gravitas:compass-save', async (_event, input: SavePersonalCompassInput) => {
    return getPersonalCompassStorage().saveProfile(input)
  })

  handle('gravitas:compass-reset', async (_event, section: CompassResetSection) => {
    return getPersonalCompassStorage().resetSection(section)
  })

  handle('gravitas:compass-export', async () => {
    return getPersonalCompassStorage().exportProfileJson()
  })
}

export async function bootstrapDesktopApp(): Promise<void> {
  const userDataOverride = process.env['PORTOLAN_USER_DATA_DIR'] || process.env['GRAVITAS_USER_DATA_DIR']
  if (userDataOverride) {
    try {
      app.setPath('userData', resolve(userDataOverride))
    } catch {}
  }

  // Single-instance lock
  const gotLock = app.requestSingleInstanceLock()
  if (!gotLock) {
    app.quit()
    return
  }

  app.on('second-instance', () => {
    restoreCommandCenter()
  })

  await app.whenReady()
  configureSecurityPolicies()

  const customDataRoot = getActiveProfileDataRoot()

  supervisor = new DesktopSupervisor({
    dataRoot: customDataRoot,
    forkProcess: () => {
      const activeRoot = getActiveProfileDataRoot()
      const child = utilityProcess.fork(KERNEL_HOST_PATH, [], {
        env: {
          ...process.env,
          PORTOLAN_DATA_ROOT: activeRoot,
          GRAVITAS_DATA_ROOT: activeRoot,
        },
      })
      return {
        postMessage: (msg: unknown) => child.postMessage(msg),
        on: (event: string, listener: any) => child.on(event as any, listener),
        kill: () => child.kill(),
        pid: child.pid,
      }
    },
    onStatusChange: (status: KernelLifecycleStatus) => {
      updateTrayMenu(status)
      mainWindow?.webContents.send('gravitas:kernel-status', status)
      companionWindow?.webContents.send('gravitas:kernel-status', status)
    },
    onError: (err: SafeDesktopError) => {
      updateTrayMenu('DEGRADED')
      mainWindow?.webContents.send('gravitas:kernel-error', err)
      companionWindow?.webContents.send('gravitas:kernel-error', err)
    },
    onProjectionUpdate: (projectionType: string) => {
      mainWindow?.webContents.send('gravitas:projection-update', projectionType)
      companionWindow?.webContents.send('gravitas:projection-update', projectionType)
    },
  })

  initMainIpc(supervisor, () => mainWindow, () => companionWindow)
  mainWindow = createDesktopWindow()
  companionWindow = createCompanionWindow(process.env['GRAVITAS_OPEN_COMPANION'] === '1')
  registerCompanionShortcut()
  createDesktopTray()

  await supervisor.start()
  updateTrayMenu(supervisor.getStatus())

  try {
    powerMonitor?.on?.('unlock-screen', () => {
      companionWindow?.webContents.send('gravitas:projection-update', 'STUDY_GUARDIAN_SESSION_ACTIVE')
    })
    powerMonitor?.on?.('resume', () => {
      companionWindow?.webContents.send('gravitas:projection-update', 'STUDY_GUARDIAN_SESSION_ACTIVE')
    })
  } catch {}

  app.on('before-quit', async (e) => {
    if (!isQuittingApp) {
      e.preventDefault()
      await quitDesktopApp()
    }
  })

  app.on('window-all-closed', () => {
    // Wave D2: closing window does NOT quit application; DesktopSupervisor and Kernel remain running
  })
}

// Auto-bootstrap when running as electron main app
if (process.type === 'browser') {
  bootstrapDesktopApp().catch((err) => {
    console.error('Failed to bootstrap Gravitas Desktop:', err)
  })
}
