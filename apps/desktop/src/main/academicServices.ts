/**
 * Portolan — Profile-Bound Academic Service Container
 *
 * Manages lazy-initialized, profile-scoped academic services backed by local SQLite.
 * Extracted from main/index.ts to keep dependency composition separate from Electron lifecycle.
 */

import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { safeStorage, shell } from 'electron'
import { resolvePortolanDataRoot, LocalProfileRegistry } from '@gravitas/core'
import { ModelCredentialBroker, SiwcAuthService } from '@gravitas/gateways'
import { AiConfigStorage } from '../ai/aiConfigStorage.js'
import { AiRouterService } from '../ai/aiRouterService.js'
import { createProfileCredentialPersistence } from '../ai/credentialVault.js'
import { IdeasVaultStore } from '../assistant/ideasVault.js'
import { PersonalCompassStorage } from '../compass/personalCompassStorage.js'
import { DocumentIngestionService, IngestionStorage } from '../ingestion/index.js'
import { AssignmentBreakerEngine, type AssignmentAnalysisLlmClient } from '../analyzer/index.js'
import { SocraticTutorEngine } from '../tutor/index.js'
import { LibraryService, LibraryStorage } from '../library/index.js'
import { UnifiedSearchService } from '../search/index.js'
import { RecentActivityService } from '../activity/index.js'
import { FlashcardService } from '../flashcards/flashcardService.js'
import { SqliteEvidenceStorage } from '../companion/evidenceStorage.js'
import { SqliteMemoryAndKnowledgeStorage } from '../companion/memoryStorage.js'
import { CompanionContextService } from '../companion/contextService.js'
import { SqliteDsaStorage } from '../dsa/dsaStorage.js'
import { SqliteProjectStorage } from '../projects/projectStorage.js'
import { SqliteRadarStorage } from '../radar/radarStorage.js'
import { SqliteCareerStorage } from '../career/careerStorage.js'
import { SqliteAcademicIntelligenceStorage } from '../academic/academicStorage.js'
import {
  DiscoveryStorage,
  TopicDiscoveryService,
  ConnectionSuggestionService,
} from '../discovery/index.js'

export function getBaseDataRoot(): string {
  return (
    process.env['PORTOLAN_DATA_ROOT'] ||
    process.env['GRAVITAS_DATA_ROOT'] ||
    resolvePortolanDataRoot().dataRoot
  )
}

export function getActiveProfileDataRoot(): string {
  const baseRoot = getBaseDataRoot()
  try {
    return new LocalProfileRegistry(baseRoot).getActiveProfile().dataRoot
  } catch {
    return baseRoot
  }
}

let activeSharedDatabase: DatabaseSync | null = null
let activeSharedDatabaseRoot: string | null = null
let activeIdeasVaultStore: IdeasVaultStore | null = null
let activePersonalCompassStorage: PersonalCompassStorage | null = null
let activeDocumentIngestionService: DocumentIngestionService | null = null
let activeAssignmentBreakerEngine: AssignmentBreakerEngine | null = null
let activeSocraticTutorEngine: SocraticTutorEngine | null = null
let activeLibraryService: LibraryService | null = null
let activeUnifiedSearchService: UnifiedSearchService | null = null
let activeRecentActivityService: RecentActivityService | null = null
let activeFlashcardService: FlashcardService | null = null
let activeEvidenceStorage: SqliteEvidenceStorage | null = null
let activeMemoryAndKnowledgeStorage: SqliteMemoryAndKnowledgeStorage | null = null
let activeCompanionContextService: CompanionContextService | null = null
let activeDsaStorage: SqliteDsaStorage | null = null
let activeProjectStorage: SqliteProjectStorage | null = null
let activeRadarStorage: SqliteRadarStorage | null = null
let activeCareerStorage: SqliteCareerStorage | null = null
let activeAcademicIntelligenceStorage: SqliteAcademicIntelligenceStorage | null = null
let activeDiscoveryStorage: DiscoveryStorage | null = null
let activeTopicDiscoveryService: TopicDiscoveryService | null = null
let activeConnectionSuggestionService: ConnectionSuggestionService | null = null
let activeAiConfigStorage: AiConfigStorage | null = null
let activeAiRouterService: AiRouterService | null = null
let activeCredentialBroker: ModelCredentialBroker | null = null

export const activeTutorQueries = new Map<string, AbortController>()

export function clearActiveTutorQueries(): void {
  for (const controller of activeTutorQueries.values()) {
    try {
      controller.abort()
    } catch {}
  }
  activeTutorQueries.clear()
}

export function resetAllAcademicProfileServices(onResetExtra?: () => void): void {
  try {
    activeDocumentIngestionService?.getStorage().close()
  } catch {}
  try {
    activeLibraryService?.getStorage().close()
  } catch {}
  try {
    activeIdeasVaultStore?.close()
  } catch {}
  try {
    activeSharedDatabase?.close()
  } catch {}
  activeSharedDatabase = null
  activeSharedDatabaseRoot = null
  activeIdeasVaultStore = null
  activeDocumentIngestionService = null
  activeAssignmentBreakerEngine = null
  activeSocraticTutorEngine = null
  activeLibraryService = null
  activeUnifiedSearchService = null
  activeRecentActivityService = null
  activeFlashcardService = null
  activeEvidenceStorage = null
  activeMemoryAndKnowledgeStorage = null
  activeCompanionContextService = null
  activeDsaStorage = null
  activeProjectStorage = null
  activeRadarStorage = null
  activeCareerStorage = null
  activeAcademicIntelligenceStorage = null
  activeDiscoveryStorage = null
  activeTopicDiscoveryService = null
  activeConnectionSuggestionService = null
  activePersonalCompassStorage = null
  activeAiConfigStorage = null
  activeAiRouterService = null
  try {
    activeCredentialBroker?.clearAll()
  } catch {}
  activeCredentialBroker = null
  onResetExtra?.()
}

export function getSharedProfileDatabase(customDataRoot?: string): DatabaseSync {
  const dataRoot = path.resolve(customDataRoot || getActiveProfileDataRoot())
  if (!customDataRoot && activeSharedDatabase && activeSharedDatabaseRoot === dataRoot) {
    return activeSharedDatabase
  }
  if (!fs.existsSync(dataRoot)) {
    fs.mkdirSync(dataRoot, { recursive: true })
  }
  const dbPath = path.join(dataRoot, 'ideas-vault.db')
  const db = new DatabaseSync(dbPath)
  db.exec('PRAGMA journal_mode = WAL;')
  db.exec('PRAGMA synchronous = NORMAL;')
  db.exec('PRAGMA foreign_keys = ON;')
  db.exec('PRAGMA busy_timeout = 5000;')
  if (!customDataRoot) {
    activeSharedDatabase = db
    activeSharedDatabaseRoot = dataRoot
  }
  return db
}

export function getIdeasVaultStore(customDataRoot?: string): IdeasVaultStore {
  if (activeIdeasVaultStore && !customDataRoot) {
    return activeIdeasVaultStore
  }
  const dataRoot = path.resolve(customDataRoot || getActiveProfileDataRoot())
  const store = new IdeasVaultStore(dataRoot, getSharedProfileDatabase(customDataRoot))
  if (!customDataRoot) {
    activeIdeasVaultStore = store
  }
  return store
}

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

export function getDocumentIngestionService(customDataRoot?: string): DocumentIngestionService {
  if (activeDocumentIngestionService && !customDataRoot) {
    return activeDocumentIngestionService
  }
  const db = getSharedProfileDatabase(customDataRoot)
  const svc = new DocumentIngestionService(new IngestionStorage(db))
  if (!customDataRoot) {
    activeDocumentIngestionService = svc
  }
  return svc
}

export function resetDocumentIngestionService(service?: DocumentIngestionService | null): void {
  activeDocumentIngestionService = service ?? null
}

export function getAiConfigStorage(customDataRoot?: string): AiConfigStorage {
  if (!customDataRoot && activeAiConfigStorage) {
    return activeAiConfigStorage
  }
  const db = getSharedProfileDatabase(customDataRoot)
  const store = new AiConfigStorage(db)
  if (!customDataRoot) {
    activeAiConfigStorage = store
  }
  return store
}

export function getAiRouterService(customDataRoot?: string): AiRouterService {
  if (!customDataRoot && activeAiRouterService) {
    return activeAiRouterService
  }
  const profileRoot = path.resolve(customDataRoot || getActiveProfileDataRoot())
  const persistence = createProfileCredentialPersistence({
    profileDataRoot: profileRoot,
    safeStorage: safeStorage ?? null,
  })
  const broker = new ModelCredentialBroker(persistence)
  const siwcAuthService = new SiwcAuthService({
    broker,
    openExternalUrl: async (url) => {
      if (shell?.openExternal) {
        await shell.openExternal(url)
      }
    },
  })
  const configStorage = getAiConfigStorage(customDataRoot)
  const router = new AiRouterService({
    configStorage,
    broker,
    siwcAuthService,
    isSafeStorageAvailable: () => persistence.isEncryptionAvailable(),
  })
  if (!customDataRoot) {
    activeCredentialBroker = broker
    activeAiRouterService = router
  }
  return router
}

export function resetAiRouterService(service?: AiRouterService | null): void {
  activeAiRouterService = service ?? null
}

export function getAssignmentBreakerEngine(
  customDataRoot?: string,
  llmClient?: AssignmentAnalysisLlmClient
): AssignmentBreakerEngine {
  if (activeAssignmentBreakerEngine && !llmClient) {
    return activeAssignmentBreakerEngine
  }
  const ingestionSvc = getDocumentIngestionService(customDataRoot)
  const client = llmClient ?? getAiRouterService(customDataRoot).asAnalysisLlmClient('analyzer')
  activeAssignmentBreakerEngine = new AssignmentBreakerEngine(ingestionSvc.getStorage(), client)
  return activeAssignmentBreakerEngine
}

export function resetAssignmentBreakerEngine(engine?: AssignmentBreakerEngine | null): void {
  activeAssignmentBreakerEngine = engine ?? null
}

export function getSocraticTutorEngine(
  customDataRoot?: string,
  llmClient?: AssignmentAnalysisLlmClient
): SocraticTutorEngine {
  if (activeSocraticTutorEngine && !llmClient) {
    return activeSocraticTutorEngine
  }
  const ingestionSvc = getDocumentIngestionService(customDataRoot)
  const client = llmClient ?? getAiRouterService(customDataRoot).asAnalysisLlmClient('tutor')
  activeSocraticTutorEngine = new SocraticTutorEngine(ingestionSvc.getStorage(), client)
  return activeSocraticTutorEngine
}

export function resetSocraticTutorEngine(engine?: SocraticTutorEngine | null): void {
  activeSocraticTutorEngine = engine ?? null
}

export function getLibraryService(customDataRoot?: string): LibraryService {
  if (activeLibraryService && !customDataRoot) {
    return activeLibraryService
  }
  const db = getSharedProfileDatabase(customDataRoot)
  const storage = new LibraryStorage(db)
  const svc = new LibraryService(storage)
  if (!customDataRoot) {
    activeLibraryService = svc
  }
  return svc
}

export function resetLibraryService(service?: LibraryService | null): void {
  activeLibraryService = service ?? null
}

export function getUnifiedSearchService(customDataRoot?: string): UnifiedSearchService {
  if (!customDataRoot && activeUnifiedSearchService) {
    return activeUnifiedSearchService
  }
  const libSvc = getLibraryService(customDataRoot)
  const svc = new UnifiedSearchService(libSvc.getStorage().getDatabase())
  if (!customDataRoot) {
    activeUnifiedSearchService = svc
  }
  return svc
}

export function resetUnifiedSearchService(service?: UnifiedSearchService | null): void {
  activeUnifiedSearchService = service ?? null
}

export function getRecentActivityService(customDataRoot?: string): RecentActivityService {
  if (!customDataRoot && activeRecentActivityService) {
    return activeRecentActivityService
  }
  const libSvc = getLibraryService(customDataRoot)
  const svc = new RecentActivityService(libSvc.getStorage().getDatabase())
  if (!customDataRoot) {
    activeRecentActivityService = svc
  }
  return svc
}

export function resetRecentActivityService(service?: RecentActivityService | null): void {
  activeRecentActivityService = service ?? null
}

export function getFlashcardService(customDataRoot?: string): FlashcardService {
  if (!customDataRoot && activeFlashcardService) {
    return activeFlashcardService
  }
  const libSvc = getLibraryService(customDataRoot)
  const svc = new FlashcardService(libSvc.getStorage().getDatabase())
  if (!customDataRoot) {
    activeFlashcardService = svc
  }
  return svc
}

export function getEvidenceStorage(customDataRoot?: string): SqliteEvidenceStorage {
  if (activeEvidenceStorage && !customDataRoot) {
    return activeEvidenceStorage
  }
  const libSvc = getLibraryService(customDataRoot)
  const store = new SqliteEvidenceStorage(libSvc.getStorage().getDatabase())
  if (!customDataRoot) {
    activeEvidenceStorage = store
  }
  return store
}

export function getMemoryAndKnowledgeStorage(
  customDataRoot?: string
): SqliteMemoryAndKnowledgeStorage {
  if (activeMemoryAndKnowledgeStorage && !customDataRoot) {
    return activeMemoryAndKnowledgeStorage
  }
  const libSvc = getLibraryService(customDataRoot)
  const store = new SqliteMemoryAndKnowledgeStorage(libSvc.getStorage().getDatabase())
  if (!customDataRoot) {
    activeMemoryAndKnowledgeStorage = store
  }
  return store
}

export function getCompanionContextService(customDataRoot?: string): CompanionContextService {
  if (activeCompanionContextService && !customDataRoot) {
    return activeCompanionContextService
  }
  const libSvc = getLibraryService(customDataRoot)
  const svc = new CompanionContextService({
    db: libSvc.getStorage().getDatabase(),
    memoryStorage: getMemoryAndKnowledgeStorage(customDataRoot),
    evidenceStorage: getEvidenceStorage(customDataRoot),
    searchService: getUnifiedSearchService(customDataRoot),
    dsaStorage: getDsaStorage(customDataRoot),
    projectStorage: getProjectStorage(customDataRoot),
    radarStorage: getRadarStorage(customDataRoot),
    careerStorage: getCareerStorage(customDataRoot),
  })
  if (!customDataRoot) {
    activeCompanionContextService = svc
  }
  return svc
}

export function getDsaStorage(customDataRoot?: string): SqliteDsaStorage {
  if (!customDataRoot && activeDsaStorage) {
    return activeDsaStorage
  }
  const libSvc = getLibraryService(customDataRoot)
  const store = new SqliteDsaStorage(libSvc.getStorage().getDatabase())
  if (!customDataRoot) {
    activeDsaStorage = store
  }
  return store
}

export function getProjectStorage(customDataRoot?: string): SqliteProjectStorage {
  if (!customDataRoot && activeProjectStorage) {
    return activeProjectStorage
  }
  const libSvc = getLibraryService(customDataRoot)
  const store = new SqliteProjectStorage(libSvc.getStorage().getDatabase())
  if (!customDataRoot) {
    activeProjectStorage = store
  }
  return store
}

export function getRadarStorage(customDataRoot?: string): SqliteRadarStorage {
  if (!customDataRoot && activeRadarStorage) {
    return activeRadarStorage
  }
  const libSvc = getLibraryService(customDataRoot)
  const store = new SqliteRadarStorage(libSvc.getStorage().getDatabase())
  if (!customDataRoot) {
    activeRadarStorage = store
  }
  return store
}

export function getCareerStorage(customDataRoot?: string): SqliteCareerStorage {
  if (!customDataRoot && activeCareerStorage) {
    return activeCareerStorage
  }
  const libSvc = getLibraryService(customDataRoot)
  const store = new SqliteCareerStorage(libSvc.getStorage().getDatabase())
  if (!customDataRoot) {
    activeCareerStorage = store
  }
  return store
}

export function getAcademicIntelligenceStorage(
  customDataRoot?: string
): SqliteAcademicIntelligenceStorage {
  if (!customDataRoot && activeAcademicIntelligenceStorage) {
    return activeAcademicIntelligenceStorage
  }
  const libSvc = getLibraryService(customDataRoot)
  const store = new SqliteAcademicIntelligenceStorage(libSvc.getStorage().getDatabase())
  if (!customDataRoot) {
    activeAcademicIntelligenceStorage = store
  }
  return store
}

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
