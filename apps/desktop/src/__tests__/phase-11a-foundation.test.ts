import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { LocalProfileRegistry } from '@gravitas/core'
import {
  getDocumentIngestionService,
  getFlashcardService,
  getIdeasVaultStore,
  getLibraryService,
  resetAllAcademicProfileServices,
} from '../main/academicServices.js'
import { registerStudyDataIpcHandlers } from '../main/ipc/studyDataIpc.js'

describe('Phase 11A — Foundation Corrections', () => {
  let tempRoot: string
  let prevDataRoot: string | undefined

  beforeEach(() => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'portolan-11a-'))
    prevDataRoot = process.env['PORTOLAN_DATA_ROOT']
    process.env['PORTOLAN_DATA_ROOT'] = tempRoot
    resetAllAcademicProfileServices()
  })

  afterEach(() => {
    resetAllAcademicProfileServices()
    if (prevDataRoot === undefined) {
      delete process.env['PORTOLAN_DATA_ROOT']
    } else {
      process.env['PORTOLAN_DATA_ROOT'] = prevDataRoot
    }
    try {
      fs.rmSync(tempRoot, { recursive: true, force: true })
    } catch {}
  })

  it('unifies academicServices.ts onto a single shared DatabaseSync handle per active profile', () => {
    const ingestionDb = getDocumentIngestionService().getStorage().getDatabase()
    const libraryDb = getLibraryService().getStorage().getDatabase()
    const vaultDb = getIdeasVaultStore().getDatabase()

    expect(ingestionDb).toBe(libraryDb)
    expect(vaultDb).toBe(libraryDb)

    resetAllAcademicProfileServices()
    const reopenedLibraryDb = getLibraryService().getStorage().getDatabase()
    expect(reopenedLibraryDb !== libraryDb).toBe(true)
  })

  it('persists Mode 0 study notes across store reopen and isolates across profiles', () => {
    const registry = new LocalProfileRegistry(tempRoot)
    const p1 = registry.getActiveProfile()
    const p2 = registry.createProfile({ displayName: 'Profile Two' })

    // Create, edit, and verify study note in Profile 1
    const store1 = getIdeasVaultStore()
    const created = store1.saveIdea({
      title: 'Graphs & BFS',
      originalText: 'Breadth-first search visits vertices in level order.',
      collection: 'STUDY_NOTE',
      subject: 'Algorithms',
      tags: ['graphs', 'bfs'],
    })
    expect(created.id).toBeTruthy()

    const updated = store1.updateIdea({
      id: created.id,
      title: 'Graphs & BFS (Revised)',
      originalText: 'BFS uses a FIFO queue and runs in $O(V + E)$.',
    })
    expect(updated.title).toBe('Graphs & BFS (Revised)')

    // Reopen services (simulating restart) in Profile 1
    resetAllAcademicProfileServices()
    const reopened = getIdeasVaultStore().listItems({ collection: 'STUDY_NOTE' })
    expect(reopened).toHaveLength(1)
    expect(reopened[0].title).toBe('Graphs & BFS (Revised)')
    expect(reopened[0].originalText).toContain('O(V + E)')

    // Switch to Profile 2: Profile 1 notes must not leak
    registry.switchProfile(p2.id)
    resetAllAcademicProfileServices()
    expect(getIdeasVaultStore().listItems({ collection: 'STUDY_NOTE' })).toHaveLength(0)

    // Switch back to Profile 1 and delete
    registry.switchProfile(p1.id)
    resetAllAcademicProfileServices()
    const del = getIdeasVaultStore().deleteIdea(created.id, true)
    expect(del.deleted).toBe(true)
    expect(getIdeasVaultStore().listItems({ collection: 'STUDY_NOTE' })).toHaveLength(0)
  })

  it('supports full Flashcard CRUD, due retrieval, review persistence, and profile isolation via IPC', async () => {
    const handlers = new Map<string, (event: any, ...args: any[]) => Promise<any>>()
    registerStudyDataIpcHandlers({
      handle: (channel, listener) => {
        handlers.set(channel, listener)
      },
      validateSender: () => ({ valid: true }),
      winGetter: () => null,
      companionWinGetter: () => null,
      resolveDiscoveryStorage: () => ({}) as any,
      resolveTopicDiscovery: () => ({}) as any,
      resolveSuggestions: () => ({}) as any,
      resetAllProfileBoundServices: () => resetAllAcademicProfileServices(),
      onProfileSwitched: async () => {},
    })

    const fakeEvent = {} as any
    const createHandler = handlers.get('gravitas:flashcards-create')!
    const listHandler = handlers.get('gravitas:flashcards-list')!
    const dueHandler = handlers.get('gravitas:flashcards-due')!
    const editHandler = handlers.get('gravitas:flashcards-edit')!
    const reviewHandler = handlers.get('gravitas:flashcards-review')!
    const deleteHandler = handlers.get('gravitas:flashcards-delete')!

    const card = await createHandler(fakeEvent, {
      front: 'What is WAL mode?',
      back: 'Write-Ahead Logging',
      subject: 'Databases',
    })
    expect(card.id).toMatch(/^fc_/)

    const allBefore = await listHandler(fakeEvent)
    expect(allBefore).toHaveLength(1)

    const dueBefore = await dueHandler(fakeEvent)
    expect(dueBefore).toHaveLength(1)

    const edited = await editHandler(fakeEvent, {
      id: card.id,
      updates: { back: 'Write-Ahead Logging for concurrent readers', subject: 'Systems' },
    })
    expect(edited.back).toBe('Write-Ahead Logging for concurrent readers')
    expect(edited.subject).toBe('Systems')

    const reviewRes = await reviewHandler(fakeEvent, { id: card.id, rating: 'good' })
    expect(reviewRes.card.reps).toBe(1)

    // Reopen across simulated restart
    resetAllAcademicProfileServices()
    const reloaded = getFlashcardService().listFlashcards()
    expect(reloaded).toHaveLength(1)
    expect(reloaded[0].reps).toBe(1)
    expect(reloaded[0].back).toBe('Write-Ahead Logging for concurrent readers')

    // Profile isolation
    const registry = new LocalProfileRegistry(tempRoot)
    const p2 = registry.createProfile({ displayName: 'Second Profile' })
    registry.switchProfile(p2.id)
    resetAllAcademicProfileServices()
    expect(await listHandler(fakeEvent)).toHaveLength(0)

    // Switch back and delete
    registry.switchProfile('default')
    resetAllAcademicProfileServices()
    expect(await deleteHandler(fakeEvent, card.id)).toBe(true)
    expect(await listHandler(fakeEvent)).toHaveLength(0)
  })

  it('has zero broken .png mascot asset references and zero personal/hardware leaks', () => {
    const repoRoot = path.resolve(__dirname, '../../../..')
    const mascotFiles = [
      path.join(repoRoot, 'apps/desktop/src/renderer/components/studio/CompanionDialogueFlap.tsx'),
      path.join(repoRoot, 'apps/desktop/src/renderer/components/studio/MascotFamily.tsx'),
    ]
    for (const file of mascotFiles) {
      const text = fs.readFileSync(file, 'utf-8')
      expect(text).not.toMatch(/\.png\b/i)
    }

    const scrubbedFiles = [
      path.join(repoRoot, 'apps/desktop/src/renderer/components/studio/SpecialistEngine.ts'),
      path.join(repoRoot, 'apps/desktop/src/main/supervisor.ts'),
      path.join(repoRoot, 'packages/core/src/intelligent-runtime/DeepDiscoveryEngine.ts'),
      path.join(repoRoot, 'packages/gateways/src/runtime/SpecialistModelRouter.ts'),
    ]
    for (const file of scrubbedFiles) {
      const text = fs.readFileSync(file, 'utf-8')
      expect(text).not.toMatch(/smarakpadhi58@gmail\.com/i)
      expect(text).not.toMatch(/Smarak/i)
      expect(text).not.toMatch(/IdeaPad Gaming 3/i)
      expect(text).not.toMatch(/i5-12450H/i)
      expect(text).not.toMatch(/RTX 3050/i)
    }

    const appTsx = fs.readFileSync(path.join(repoRoot, 'apps/desktop/src/renderer/App.tsx'), 'utf-8')
    expect(appTsx).not.toContain('(resumeContext && !isResumeBannerDismissed) || true')
  })
})
