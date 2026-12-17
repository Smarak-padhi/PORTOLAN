import type { BrowserWindow, IpcMainInvokeEvent } from 'electron'
import { LocalProfileRegistry } from '@gravitas/core'
import { extractPdfWithOcr } from '../../ingestion/ocrService.js'
import { IdeasVaultStore } from '../../assistant/ideasVault.js'
import type { SavePersonalCompassInput, CompassResetSection } from '../../compass/personalCompassStorage.js'
import {
  getActiveProfileDataRoot,
  getBaseDataRoot,
  getDocumentIngestionService,
  getFlashcardService,
  getPersonalCompassStorage,
} from '../academicServices.js'
import type { DiscoveryStorage, TopicDiscoveryService, ConnectionSuggestionService } from '../../discovery/index.js'

export type IpcRegisterFn = (
  channel: string,
  listener: (event: IpcMainInvokeEvent, ...args: any[]) => Promise<any>
) => void

export interface StudyDataIpcDeps {
  readonly handle: IpcRegisterFn
  readonly validateSender: (
    event: IpcMainInvokeEvent,
    win: BrowserWindow | null,
    companionWin: BrowserWindow | null
  ) => { valid: true } | { valid: false; code: string; message: string }
  readonly winGetter: () => BrowserWindow | null
  readonly companionWinGetter: () => BrowserWindow | null
  readonly resolveDiscoveryStorage: () => DiscoveryStorage
  readonly resolveTopicDiscovery: () => TopicDiscoveryService
  readonly resolveSuggestions: () => ConnectionSuggestionService
  readonly resetAllProfileBoundServices: () => void
  readonly onProfileSwitched: (newDataRoot: string) => Promise<void>
}

export function registerStudyDataIpcHandlers(deps: StudyDataIpcDeps): void {
  const { handle, validateSender, winGetter, companionWinGetter } = deps

  const assertSender = (event: IpcMainInvokeEvent) => {
    const res = validateSender(event, winGetter(), companionWinGetter())
    if (res.valid === false) {
      throw new Error(res.code)
    }
  }

  // ── FSRS Flashcards & Opt-In Local OCR ────────────────────────────────────
  handle('gravitas:flashcards-list', async (event, filter: unknown) => {
    assertSender(event)
    return getFlashcardService().listFlashcards(filter && typeof filter === 'object' ? (filter as any) : undefined)
  })

  handle('gravitas:flashcards-due', async (event) => {
    assertSender(event)
    return getFlashcardService().listDueFlashcards()
  })

  handle('gravitas:flashcards-create', async (event, input: unknown) => {
    assertSender(event)
    if (!input || typeof input !== 'object') throw new Error('INVALID_ARGUMENT: Flashcard payload required')
    return getFlashcardService().createFlashcard(input as any)
  })

  handle('gravitas:flashcards-review', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { id?: string; rating?: 'again' | 'hard' | 'good' | 'easy' } | undefined
    if (!p?.id || !p?.rating) throw new Error('INVALID_ARGUMENT: id and rating are required')
    return getFlashcardService().reviewFlashcard(p.id, p.rating)
  })

  handle('gravitas:flashcards-delete', async (event, id: unknown) => {
    assertSender(event)
    if (typeof id !== 'string' || !id) throw new Error('INVALID_ARGUMENT: id is required')
    return getFlashcardService().deleteFlashcard(id)
  })

  handle('gravitas:document-ocr-reindex', async (event, payload: unknown) => {
    assertSender(event)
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

  // ── Knowledge Discovery & Explainable Suggestions ─────────────────────────
  handle('gravitas:discovery-discover-topics', async (event, options: unknown) => {
    assertSender(event)
    return deps.resolveTopicDiscovery().discoverAllTopics(options as any)
  })

  handle('gravitas:discovery-list-topics', async (event, category: unknown) => {
    assertSender(event)
    return deps.resolveDiscoveryStorage().listTopics(typeof category === 'string' ? { category: category as any } : undefined)
  })

  handle('gravitas:discovery-generate-suggestions', async (event, options: unknown) => {
    assertSender(event)
    return deps.resolveSuggestions().generateSuggestions(options as any)
  })

  handle('gravitas:discovery-list-suggestions', async (event, filter: unknown) => {
    assertSender(event)
    return deps.resolveDiscoveryStorage().listSuggestions(filter as any)
  })

  handle('gravitas:discovery-accept-suggestion', async (event, payload: unknown) => {
    assertSender(event)
    if (!payload || typeof payload !== 'object' || typeof (payload as any).id !== 'string') {
      throw new Error('INVALID_ARGUMENT: payload.id must be a string')
    }
    return deps.resolveDiscoveryStorage().acceptSuggestion((payload as any).id, (payload as any).customRelationship)
  })

  handle('gravitas:discovery-dismiss-suggestion', async (event, id: unknown) => {
    assertSender(event)
    if (typeof id !== 'string' || !id.trim()) {
      throw new Error('INVALID_ARGUMENT: id must be a string')
    }
    return deps.resolveDiscoveryStorage().dismissSuggestion(id.trim())
  })

  handle('gravitas:discovery-cross-course', async (event) => {
    assertSender(event)
    return deps.resolveDiscoveryStorage().getCrossCourseConcepts()
  })

  // ── Data Sovereignty & Backup ─────────────────────────────────────────────
  handle('gravitas:backup-database', async (event, targetDirectory?: string) => {
    assertSender(event)
    const dataRoot = getActiveProfileDataRoot()
    const vault = new IdeasVaultStore(dataRoot)
    try {
      return vault.backupDatabase(targetDirectory)
    } finally {
      vault.close()
    }
  })

  handle(
    'gravitas:restore-database',
    async (event, payload?: { backupPath: string; options?: { verifyManifest?: boolean; manifestPath?: string } }) => {
      assertSender(event)
      if (!payload?.backupPath) {
        throw new Error('backupPath is required')
      }
      return IdeasVaultStore.restoreDatabase(payload.backupPath, getActiveProfileDataRoot(), payload.options)
    }
  )

  // ── Local Profiles & Personal Compass ─────────────────────────────────────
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
    deps.resetAllProfileBoundServices()
    await deps.onProfileSwitched(switched.dataRoot)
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
