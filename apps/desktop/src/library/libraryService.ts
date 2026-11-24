/**
 * G3-PERSONAL-LIBRARY-IMPLEMENTATION-001
 * Library Subsystem Coordinator Service.
 * Connects Storage, Scanner, Electron Native Dialogs, and File System Operations
 * with strict path-boundary authorization.
 */

import * as path from 'node:path'
import * as fs from 'node:fs'
import type {
  LibraryFolderRoot,
  LibraryScanPreview,
  LibraryScanProgress,
  LibrarySearchQuery,
  LibrarySearchResult,
  ListFilesFilter,
  ListFilesResult,
  FolderSelectResult,
  FileActionResult,
} from './types.js'
import { LibraryStorage } from './libraryStorage.js'
import { previewFolder, scanFolder } from './libraryScanner.js'

export interface LibraryServiceDeps {
  readonly showOpenDialog?: (window?: any) => Promise<{ canceled: boolean; filePaths: string[] }>
  readonly openPath?: (filePath: string) => Promise<string>
  readonly showItemInFolder?: (filePath: string) => void
}

export class LibraryService {
  private readonly storage: LibraryStorage
  private readonly deps: LibraryServiceDeps
  private readonly activeScans = new Map<string, AbortController>()

  public constructor(storage: LibraryStorage, deps: LibraryServiceDeps = {}) {
    this.storage = storage
    this.deps = deps
  }

  public getStorage(): LibraryStorage {
    return this.storage
  }

  /**
   * Prompts user with native OS folder picker dialog.
   */
  public async selectFolder(window?: any): Promise<FolderSelectResult> {
    if (this.deps.showOpenDialog) {
      const res = await this.deps.showOpenDialog(window)
      if (res.canceled || !res.filePaths || res.filePaths.length === 0) {
        return { cancelled: true }
      }
      return { cancelled: false, folderPath: path.resolve(res.filePaths[0]) }
    }

    try {
      const electron = await import('electron')
      const dialog = electron.dialog || electron.default?.dialog
      if (!dialog) {
        return { cancelled: true }
      }
      const res = await dialog.showOpenDialog(window, {
        title: 'Select Folder for Personal Library',
        properties: ['openDirectory', 'dontAddToRecent'],
      })
      if (res.canceled || !res.filePaths || res.filePaths.length === 0) {
        return { cancelled: true }
      }
      return { cancelled: false, folderPath: path.resolve(res.filePaths[0]) }
    } catch {
      return { cancelled: true }
    }
  }

  /**
   * Previews folder content without mutating database or indexing files.
   */
  public async previewFolder(folderPath: string): Promise<LibraryScanPreview> {
    const existingRoots = this.storage.listFolderRoots()
    return previewFolder(folderPath, existingRoots)
  }

  /**
   * Adds a folder root to the library database.
   */
  public async addFolder(
    folderPath: string,
    displayName?: string,
    courseId?: string | null
  ): Promise<LibraryFolderRoot> {
    const resolved = path.resolve(folderPath)
    if (!fs.existsSync(resolved)) {
      throw new Error(`Directory does not exist: ${resolved}`)
    }
    const stat = fs.statSync(resolved)
    if (!stat.isDirectory()) {
      throw new Error(`Path is not a directory: ${resolved}`)
    }
    return this.storage.addFolderRoot({ path: resolved, displayName, courseId })
  }

  /**
   * Updates the course association for a folder root.
   */
  public async updateFolderCourse(rootId: string, courseId: string | null): Promise<boolean> {
    return this.storage.updateFolderRootCourse(rootId, courseId)
  }

  /**
   * Relinks a folder root to a new path (e.g. if folder was moved).
   */
  public async relinkFolder(
    rootId: string,
    newPath: string
  ): Promise<{ success: boolean; updatedFilesCount: number; error?: string }> {
    return this.storage.relinkFolderRoot(rootId, newPath)
  }

  /**
   * Performs an integrity check on files to detect missing or modified files.
   */
  public async checkIntegrity(rootId?: string): Promise<{
    total: number
    available: number
    missing: number
    changed: number
    missingFiles: any[]
  }> {
    return this.storage.checkFilesIntegrity(rootId)
  }

  /**
   * Finds duplicate files by SHA-256 hash.
   */
  public async getDuplicateFiles(): Promise<Array<{ sha256: string; files: any[] }>> {
    return this.storage.findDuplicateFiles()
  }

  /**
   * Removes a folder root from the library. Does NOT delete files on disk.
   */
  public async removeFolder(rootId: string): Promise<boolean> {
    // If scanning, cancel first
    if (this.activeScans.has(rootId)) {
      this.cancelScan(rootId)
    }
    return this.storage.removeFolderRoot(rootId)
  }

  /**
   * Lists all configured library folder roots.
   */
  public async listFolders(): Promise<readonly LibraryFolderRoot[]> {
    return this.storage.listFolderRoots()
  }

  /**
   * Initiates in-place scan and indexing for a registered folder root.
   */
  public async startScan(
    rootId: string,
    onProgress?: (progress: LibraryScanProgress) => void
  ): Promise<FileActionResult> {
    const root = this.storage.getFolderRoot(rootId)
    if (!root) {
      return { success: false, error: `Folder root not found: ${rootId}` }
    }

    if (this.activeScans.has(rootId)) {
      return { success: false, error: 'Scan is already running for this folder root' }
    }

    const abortController = new AbortController()
    this.activeScans.set(rootId, abortController)

    // Execute scan asynchronously
    scanFolder(root, this.storage, {
      signal: abortController.signal,
      onProgress,
    })
      .catch((err) => {
        this.storage.updateFolderRootStatus(rootId, {
          scanStatus: 'failed',
          errorMessage: (err as Error).message,
        })
        onProgress?.({
          rootId,
          totalFiles: 0,
          scannedFiles: 0,
          currentFile: '',
          status: 'failed',
          errorMessage: (err as Error).message,
        })
      })
      .finally(() => {
        this.activeScans.delete(rootId)
      })

    return { success: true }
  }

  /**
   * Cancels an active scan safely.
   */
  public async cancelScan(rootId: string): Promise<boolean> {
    const controller = this.activeScans.get(rootId)
    if (!controller) {
      return false
    }
    controller.abort()
    this.activeScans.delete(rootId)
    this.storage.updateFolderRootStatus(rootId, { scanStatus: 'cancelled' })
    return true
  }

  /**
   * Lists indexed files matching optional filters.
   */
  public async listFiles(filter?: ListFilesFilter): Promise<ListFilesResult> {
    return this.storage.listFiles(filter)
  }

  /**
   * Searches indexed files via FTS5.
   */
  public async search(query: LibrarySearchQuery): Promise<LibrarySearchResult> {
    return this.storage.search(query)
  }

  /**
   * Opens file with the operating system's default handler.
   * Enforces strict path authorization check against registered roots.
   */
  public async openFile(filePath: string): Promise<FileActionResult> {
    const resolvedPath = path.resolve(filePath)

    if (!this.storage.isPathAuthorized(resolvedPath)) {
      return {
        success: false,
        error: `Security Authorization Denied: File path "${resolvedPath}" is not within any registered library folder root`,
      }
    }

    if (!fs.existsSync(resolvedPath)) {
      return {
        success: false,
        error: `File does not exist on disk: ${resolvedPath}`,
      }
    }

    if (this.deps.openPath) {
      const errMsg = await this.deps.openPath(resolvedPath)
      if (errMsg) {
        return { success: false, error: errMsg }
      }
      return { success: true }
    }

    try {
      const electron = await import('electron')
      const shell = electron.shell || electron.default?.shell
      if (!shell) {
        return { success: false, error: 'Electron shell is not available' }
      }
      const errMsg = await shell.openPath(resolvedPath)
      if (errMsg) {
        return { success: false, error: errMsg }
      }
      return { success: true }
    } catch (err) {
      return { success: false, error: (err as Error).message }
    }
  }

  /**
   * Reveals file in native file manager (Windows Explorer / macOS Finder).
   * Enforces strict path authorization check against registered roots.
   */
  public async revealFile(filePath: string): Promise<FileActionResult> {
    const resolvedPath = path.resolve(filePath)

    if (!this.storage.isPathAuthorized(resolvedPath)) {
      return {
        success: false,
        error: `Security Authorization Denied: File path "${resolvedPath}" is not within any registered library folder root`,
      }
    }

    if (!fs.existsSync(resolvedPath)) {
      return {
        success: false,
        error: `File does not exist on disk: ${resolvedPath}`,
      }
    }

    if (this.deps.showItemInFolder) {
      this.deps.showItemInFolder(resolvedPath)
      return { success: true }
    }

    try {
      const electron = await import('electron')
      const shell = electron.shell || electron.default?.shell
      if (!shell) {
        return { success: false, error: 'Electron shell is not available' }
      }
      shell.showItemInFolder(resolvedPath)
      return { success: true }
    } catch (err) {
      return { success: false, error: (err as Error).message }
    }
  }

  public close(): void {
    for (const controller of this.activeScans.values()) {
      controller.abort()
    }
    this.activeScans.clear()
    this.storage.close()
  }
}
