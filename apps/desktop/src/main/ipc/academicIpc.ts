import { safeStorage, shell, type BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import {
  analyzePyqFrequency,
  buildPyqPracticeSet,
  buildUnitStudySequence,
  deduplicateDiscoveredResources,
  parsePyqPaperText,
  parseSyllabusDocument,
  validateUniversityResourcePack,
  type DiscoveredResourceItem,
  type ResourceSourceKind,
  type UniversitySyllabus,
} from '@portolan/domain'
import {
  getAcademicIntelligenceStorage,
  getActiveProfileDataRoot,
  getDocumentIngestionService,
  getFlashcardService,
} from '../academicServices.js'
import {
  discoverLocalResources,
  discoverRemoteEducationalResource,
} from '../../academic/resourceDiscovery.js'
import {
  clearGoogleDriveTokens,
  runGoogleDrivePkceFlow,
} from '../../academic/googleDriveOAuth.js'
import { createProfileCredentialPersistence } from '../../ai/credentialVault.js'

export interface AcademicIpcDeps {
  handle: (
    channel: string,
    listener: (event: IpcMainInvokeEvent, ...args: any[]) => Promise<unknown> | unknown
  ) => void
  validateSender: (
    event: IpcMainInvokeEvent,
    targetWindow: BrowserWindow,
    companionWindow?: BrowserWindow
  ) => { valid: true } | { valid: false; code: string; message: string }
  winGetter: () => BrowserWindow | null
  companionWinGetter: () => BrowserWindow | null
  storageGetter?: () => ReturnType<typeof getAcademicIntelligenceStorage>
  activeDataRootGetter?: () => string
}

const VALID_RESOURCE_SOURCE_KINDS = new Set<ResourceSourceKind>([
  'LOCAL_FILE',
  'LOCAL_DIR',
  'DIRECT_PDF_URL',
  'EDUCATIONAL_WEBPAGE',
  'GOOGLE_DRIVE_LINK',
  'SHARED_DIRECTORY',
  'UNIVERSITY_PORTAL',
  'DEVNOTE_CANDIDATE',
])

const activeDiscoveries = new Map<string, AbortController>()

export function registerAcademicIpcHandlers(deps: AcademicIpcDeps): void {
  const { handle, validateSender, winGetter, companionWinGetter } = deps
  const resolveStorage = deps.storageGetter ?? (() => getAcademicIntelligenceStorage())
  const resolveDataRoot = deps.activeDataRootGetter ?? (() => getActiveProfileDataRoot())

  const assertSender = (event: IpcMainInvokeEvent) => {
    const win = winGetter()
    if (!win) {
      throw new Error('NO_MAIN_WINDOW')
    }
    const check = validateSender(event, win, companionWinGetter() ?? undefined)
    if (check.valid === false) {
      throw new Error(check.code)
    }
  }

  handle('portolan:academic:parse-syllabus-preview', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as {
      rawText?: unknown
      courseCode?: unknown
      courseName?: unknown
      university?: unknown
      programme?: unknown
      semester?: unknown
    } | undefined
    if (!p || typeof p.rawText !== 'string' || !p.rawText.trim()) {
      throw new Error('INVALID_PAYLOAD: rawText is required')
    }
    return parseSyllabusDocument(p.rawText, {
      courseCode: typeof p.courseCode === 'string' ? p.courseCode : undefined,
      courseTitle: typeof p.courseName === 'string' ? p.courseName : undefined,
      university: typeof p.university === 'string' ? p.university : undefined,
      programme: typeof p.programme === 'string' ? p.programme : undefined,
      semester: typeof p.semester === 'string' ? p.semester : undefined,
    })
  })

  handle('portolan:academic:save-syllabus', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as UniversitySyllabus | undefined
    if (!p || typeof p.id !== 'string' || typeof p.courseTitle !== 'string') {
      throw new Error('INVALID_PAYLOAD: Valid UniversitySyllabus is required')
    }
    return resolveStorage().saveSyllabus(p)
  })

  handle('portolan:academic:list-syllabi', async (event) => {
    assertSender(event)
    return resolveStorage().listSyllabi()
  })

  handle('portolan:academic:delete-syllabus', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { id?: unknown } | undefined
    if (!p || typeof p.id !== 'string' || !p.id) {
      throw new Error('INVALID_PAYLOAD: id is required')
    }
    return { deleted: resolveStorage().deleteSyllabus(p.id) }
  })

  handle('portolan:academic:build-unit-plan', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { syllabusId?: unknown; unitNumber?: unknown } | undefined
    if (!p || typeof p.syllabusId !== 'string' || typeof p.unitNumber !== 'number') {
      throw new Error('INVALID_PAYLOAD: syllabusId and unitNumber are required')
    }
    const syl = resolveStorage().getSyllabus(p.syllabusId)
    if (!syl) {
      throw new Error('NOT_FOUND: Syllabus not found')
    }
    const unit = syl.units.find((u) => u.unitNumber === p.unitNumber)
    if (!unit) {
      throw new Error('NOT_FOUND: Syllabus unit not found')
    }
    return buildUnitStudySequence({ unit })
  })

  handle('portolan:academic:discover-resources', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as {
      discoveryId?: unknown
      sourceKind?: unknown
      target?: unknown
      allowedLocalRoot?: unknown
    } | undefined
    if (
      !p ||
      typeof p.sourceKind !== 'string' ||
      !VALID_RESOURCE_SOURCE_KINDS.has(p.sourceKind as ResourceSourceKind) ||
      typeof p.target !== 'string' ||
      !p.target.trim()
    ) {
      throw new Error('INVALID_PAYLOAD: valid sourceKind and target are required')
    }

    const discoveryId =
      typeof p.discoveryId === 'string' && p.discoveryId.trim()
        ? p.discoveryId.trim()
        : 'default'
    const controller = new AbortController()
    activeDiscoveries.set(discoveryId, controller)

    try {
      const kind = p.sourceKind as ResourceSourceKind
      if (kind === 'LOCAL_FILE' || kind === 'LOCAL_DIR' || kind === 'SHARED_DIRECTORY') {
        const allowedRoot =
          typeof p.allowedLocalRoot === 'string' && p.allowedLocalRoot.trim()
            ? p.allowedLocalRoot.trim()
            : resolveDataRoot()
        return discoverLocalResources({
          targetPath: p.target.trim(),
          allowedRoot,
          signal: controller.signal,
        })
      }
      return await discoverRemoteEducationalResource({
        url: p.target.trim(),
        sourceKind: kind,
        signal: controller.signal,
      })
    } finally {
      activeDiscoveries.delete(discoveryId)
    }
  })

  handle('portolan:academic:cancel-discovery', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { discoveryId?: unknown } | undefined
    const discoveryId =
      typeof p?.discoveryId === 'string' && p.discoveryId.trim()
        ? p.discoveryId.trim()
        : 'default'
    const controller = activeDiscoveries.get(discoveryId)
    if (!controller) {
      return { cancelled: false }
    }
    controller.abort()
    activeDiscoveries.delete(discoveryId)
    return { cancelled: true }
  })

  handle('portolan:academic:approve-resources', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as {
      items?: unknown
      courseId?: unknown
      indexLocalFiles?: unknown
    } | undefined
    if (!p || !Array.isArray(p.items)) {
      throw new Error('INVALID_PAYLOAD: items array is required')
    }
    const store = resolveStorage()
    const existing = store.listResources()
    const incoming = p.items as DiscoveredResourceItem[]
    const deduped = deduplicateDiscoveredResources([...existing, ...incoming])
    const existingIds = new Set(existing.map((e) => e.id))
    const newUnique = deduped.unique.filter((item) => !existingIds.has(item.id))
    const courseId = typeof p.courseId === 'string' && p.courseId.trim() ? p.courseId.trim() : undefined

    const saved: DiscoveredResourceItem[] = []
    for (const item of newUnique) {
      const updated: DiscoveredResourceItem = {
        ...item,
        courseId: courseId ?? item.courseId,
      }
      saved.push(store.saveResource(updated))

      if (
        p.indexLocalFiles === true &&
        courseId &&
        (updated.sourceKind === 'LOCAL_FILE' || updated.sourceKind === 'LOCAL_DIR') &&
        (updated.fileExtension === '.pdf' ||
          updated.fileExtension === '.md' ||
          updated.fileExtension === '.txt')
      ) {
        try {
          await getDocumentIngestionService().ingestDocument({
            filePath: updated.location,
            courseId,
          })
        } catch {}
      }
    }

    return {
      saved,
      duplicateCount: deduped.duplicateCount,
    }
  })

  handle('portolan:academic:list-resources', async (event) => {
    assertSender(event)
    return resolveStorage().listResources()
  })

  handle('portolan:academic:delete-resource', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { id?: unknown } | undefined
    if (!p || typeof p.id !== 'string' || !p.id) {
      throw new Error('INVALID_PAYLOAD: id is required')
    }
    return { deleted: resolveStorage().deleteResource(p.id) }
  })

  handle('portolan:academic:gdrive-status', async (event) => {
    assertSender(event)
    return resolveStorage().getGoogleDriveStatus()
  })

  handle('portolan:academic:gdrive-connect', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { accountHint?: unknown; liveAuthorized?: unknown } | undefined
    return resolveStorage().saveGoogleDriveStatus({
      connected: true,
      scope: 'https://www.googleapis.com/auth/drive.readonly',
      accountHint: typeof p?.accountHint === 'string' ? p.accountHint.trim() : undefined,
      connectedAt: new Date().toISOString(),
      liveAuthorized: Boolean(p?.liveAuthorized),
    })
  })

  handle('portolan:academic:gdrive-revoke', async (event) => {
    assertSender(event)
    try {
      const vault = createProfileCredentialPersistence({
        profileDataRoot: resolveDataRoot(),
        safeStorage,
      })
      clearGoogleDriveTokens(vault)
    } catch {}
    return resolveStorage().revokeGoogleDrive()
  })

  handle('portolan:academic:gdrive-oauth-start', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { clientId?: unknown; accountHint?: unknown } | undefined
    if (!p || typeof p.clientId !== 'string' || !p.clientId.trim()) {
      throw new Error('INVALID_PAYLOAD: Google OAuth clientId is required')
    }
    const vault = createProfileCredentialPersistence({
      profileDataRoot: resolveDataRoot(),
      safeStorage,
    })
    const tokens = await runGoogleDrivePkceFlow({
      clientId: p.clientId.trim(),
      vault,
      openExternal: (url) => shell.openExternal(url),
    })
    return resolveStorage().saveGoogleDriveStatus({
      connected: true,
      scope: tokens.scope,
      accountHint: typeof p.accountHint === 'string' ? p.accountHint.trim() : 'Google Drive PKCE',
      connectedAt: new Date().toISOString(),
      liveAuthorized: true,
    })
  })

  handle('portolan:academic:import-resource-pack', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { pack?: unknown; approved?: unknown; courseId?: unknown } | undefined
    const check = validateUniversityResourcePack(p?.pack)
    if (!check.valid || !check.pack) {
      throw new Error(`INVALID_RESOURCE_PACK: ${check.errors.join('; ')}`)
    }
    const now = new Date().toISOString()
    const items: DiscoveredResourceItem[] = check.pack.resources.map((r, idx) => ({
      id: `pack_${check.pack!.id}_${idx}`,
      title: r.title,
      sourceKind: r.sourceKind,
      accessPermission: 'PUBLIC',
      location: r.location,
      provenance: 'USER_SELECTED',
      discoveredAt: now,
      approvedForImport: p?.approved === true,
      ...(typeof p?.courseId === 'string' && p.courseId ? { courseId: p.courseId } : {}),
    }))
    if (p?.approved !== true) {
      return { previewOnly: true, pack: check.pack, items }
    }
    const storage = resolveStorage()
    const saved = items.map((item) => storage.saveResource(item))
    return { previewOnly: false, pack: check.pack, savedCount: saved.length, items: saved }
  })

  handle('portolan:academic:pyq-parse-import', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as {
      rawText?: unknown
      title?: unknown
      courseCode?: unknown
      examYear?: unknown
      semester?: unknown
      sourceRef?: unknown
      syllabusId?: unknown
      save?: unknown
    }
    if (!p || typeof p.rawText !== 'string' || !p.rawText.trim()) {
      throw new Error('INVALID_PAYLOAD: rawText is required')
    }
    const storage = resolveStorage()
    const syllabi = storage.listSyllabi()
    const syllabus =
      typeof p.syllabusId === 'string' && p.syllabusId
        ? syllabi.find((s) => s.id === p.syllabusId) ?? null
        : syllabi.find(
            (s) =>
              typeof p.courseCode === 'string' &&
              s.courseCode.toLowerCase() === p.courseCode.trim().toLowerCase()
          ) ?? null
    const existingQuestions = storage.listPyqPapers().flatMap((paper) => paper.questions)
    const paper = parsePyqPaperText(p.rawText, {
      title: typeof p.title === 'string' ? p.title : 'Imported PYQ Paper',
      courseCode: typeof p.courseCode === 'string' ? p.courseCode : 'GENERAL',
      examYear: typeof p.examYear === 'string' ? p.examYear : undefined,
      semester: typeof p.semester === 'string' ? p.semester : undefined,
      sourceRef: typeof p.sourceRef === 'string' && p.sourceRef.trim() ? p.sourceRef.trim() : 'manual://pyq-import',
      syllabus,
      existingQuestions,
    })
    if (p.save !== false) {
      storage.savePyqPaper(paper)
    }
    const allPapers = storage.listPyqPapers()
    return {
      paper,
      frequency: analyzePyqFrequency(allPapers.length > 0 ? allPapers : [paper]),
    }
  })

  handle('portolan:academic:pyq-list', async (event) => {
    assertSender(event)
    const papers = resolveStorage().listPyqPapers()
    const allQuestions = papers.flatMap((p) => p.questions)
    return {
      papers,
      frequency: analyzePyqFrequency(papers),
      practice: buildPyqPracticeSet(allQuestions),
    }
  })

  handle('portolan:academic:pyq-correct-question', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as {
      paperId?: unknown
      questionId?: unknown
      text?: unknown
      marks?: unknown
      unitNumber?: unknown
      unitTitle?: unknown
    }
    if (!p || typeof p.paperId !== 'string' || typeof p.questionId !== 'string') {
      throw new Error('INVALID_PAYLOAD: paperId and questionId are required')
    }
    const marksPatch: number | null | undefined =
      p.marks === null ? null : typeof p.marks === 'number' ? p.marks : undefined
    const unitNumberPatch: number | null | undefined =
      p.unitNumber === null ? null : typeof p.unitNumber === 'number' ? p.unitNumber : undefined
    const updated = resolveStorage().correctPyqQuestion(p.paperId, p.questionId, {
      ...(typeof p.text === 'string' && p.text.trim() ? { text: p.text.trim() } : {}),
      ...(marksPatch !== undefined ? { marks: marksPatch } : {}),
      ...(unitNumberPatch !== undefined ? { unitNumber: unitNumberPatch } : {}),
      ...(typeof p.unitTitle === 'string' ? { unitTitle: p.unitTitle } : {}),
    })
    if (!updated) throw new Error('PYQ paper not found')
    return { paper: updated, frequency: analyzePyqFrequency(resolveStorage().listPyqPapers()) }
  })

  handle('portolan:academic:pyq-delete', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { id?: unknown }
    if (!p || typeof p.id !== 'string' || !p.id) {
      throw new Error('INVALID_PAYLOAD: id is required')
    }
    return { deleted: resolveStorage().deletePyqPaper(p.id) }
  })

  handle('portolan:academic:pyq-generate-flashcards', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { unitNumber?: unknown; topic?: unknown } | undefined
    const papers = resolveStorage().listPyqPapers()
    const questions = papers.flatMap((paper) => paper.questions)
    const { flashcards } = buildPyqPracticeSet(questions, {
      unitNumber: typeof p?.unitNumber === 'number' ? p.unitNumber : undefined,
      topic: typeof p?.topic === 'string' ? p.topic : undefined,
    })
    const fcSvc = getFlashcardService()
    const created = flashcards.map((c) => fcSvc.createFlashcard({ front: c.front, back: c.back, subject: c.subject }))
    return { createdCount: created.length, flashcards: created }
  })

  handle('portolan:academic:rescue-get', async (event) => {
    assertSender(event)
    return resolveStorage().getExamRescueConfig()
  })

  handle('portolan:academic:rescue-save', async (event, payload: unknown) => {
    assertSender(event)
    const p = payload as { enabled?: unknown; paused?: unknown; exams?: unknown } | undefined
    if (!p || typeof p.enabled !== 'boolean' || !Array.isArray(p.exams)) {
      throw new Error('INVALID_PAYLOAD: enabled and exams[] are required')
    }
    return resolveStorage().saveExamRescueConfig({
      enabled: p.enabled,
      paused: Boolean(p.paused),
      exams: p.exams,
    })
  })
}
