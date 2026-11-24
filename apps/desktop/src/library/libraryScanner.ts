/**
 * G3-PERSONAL-LIBRARY-IMPLEMENTATION-001
 * Library filesystem scanner with incremental change detection,
 * scope previewing, safe symlink handling, and non-destructive cancellation.
 */

import * as fs from 'node:fs'
import * as path from 'node:path'
import type {
  LibraryFolderRoot,
  LibraryFileType,
  LibraryScanPreview,
  LibraryScanProgress,
} from './types.js'
import {
  classifyFileType,
  extractFileContent,
  getMimeType,
} from './extractors.js'
import type { LibraryStorage } from './libraryStorage.js'
import { isPathContained, getCanonicalPathSafe } from './pathUtils.js'

export const BANNED_DIRECTORY_NAMES = new Set([
  '.git',
  '.svn',
  '.hg',
  'node_modules',
  '.venv',
  'venv',
  'env',
  '__pycache__',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  'target',
  'bin',
  'obj',
  'AppData',
  '$Recycle.Bin',
  '.vscode',
  '.idea',
])

export interface DiscoveredFile {
  readonly filePath: string
  readonly relativePath: string
  readonly fileName: string
  readonly extension: string
  readonly fileType: LibraryFileType
}

/**
 * Checks if a directory should be skipped during recursive traversal.
 */
export function shouldSkipDirectory(dirName: string): boolean {
  if (dirName.startsWith('.') || dirName.startsWith('$')) {
    return true
  }
  return BANNED_DIRECTORY_NAMES.has(dirName)
}

/**
 * Safely discovers all candidate files within a root folder, respecting exclusions
 * and symlink boundary restrictions.
 */
export function discoverCandidateFiles(
  rootFolderPath: string,
  options?: { readonly signal?: AbortSignal }
): {
  readonly candidates: readonly DiscoveredFile[]
  readonly ignoredCount: number
  readonly unsupportedCount: number
  readonly totalSizeBytes: number
  readonly sampleFiles: readonly import('./types.js').DiscoveredCandidateFile[]
} {
  const signal = options?.signal
  const resolvedRoot = path.resolve(rootFolderPath)
  const canonicalRoot = getCanonicalPathSafe(resolvedRoot)
  if (!canonicalRoot) {
    return { candidates: [], ignoredCount: 0, unsupportedCount: 0, totalSizeBytes: 0, sampleFiles: [] }
  }

  const candidates: DiscoveredFile[] = []
  const sampleFiles: import('./types.js').DiscoveredCandidateFile[] = []
  let ignoredCount = 0
  let unsupportedCount = 0
  let totalSizeBytes = 0
  const visitedRealDirs = new Set<string>()
  visitedRealDirs.add(canonicalRoot)

  function walk(currentDir: string): void {
    if (signal?.aborted) return

    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true })
    } catch {
      // Permission denied or unreadable directory; skip
      return
    }

    for (const entry of entries) {
      if (signal?.aborted) return

      const fullPath = path.join(currentDir, entry.name)

      // Handle directories
      if (entry.isDirectory()) {
        if (shouldSkipDirectory(entry.name)) {
          ignoredCount++
          continue
        }

        const canonicalDir = getCanonicalPathSafe(fullPath)
        if (!canonicalDir || !isPathContained(canonicalDir, canonicalRoot)) {
          ignoredCount++
          continue
        }

        if (visitedRealDirs.has(canonicalDir)) {
          // Circular reference or already traversed directory
          continue
        }

        visitedRealDirs.add(canonicalDir)
        walk(fullPath)
        continue
      }

      // Handle symlinks and Windows directory junctions safely (ROB-001 & SEC-002)
      if (entry.isSymbolicLink()) {
        try {
          const canonicalTarget = getCanonicalPathSafe(fullPath)
          if (!canonicalTarget || !isPathContained(canonicalTarget, canonicalRoot)) {
            ignoredCount++
            continue
          }

          const realStat = fs.statSync(canonicalTarget)
          if (realStat.isDirectory()) {
            if (shouldSkipDirectory(entry.name)) {
              ignoredCount++
              continue
            }

            if (visitedRealDirs.has(canonicalTarget)) {
              // Circular symlink / junction loop detected: stop recursion
              continue
            }

            visitedRealDirs.add(canonicalTarget)
            walk(fullPath)
            continue
          }
        } catch {
          ignoredCount++
          continue
        }
      }

      // Handle files
      if (entry.isFile()) {
        // Skip hidden files
        if (entry.name.startsWith('.') || entry.name.startsWith('$') || entry.name.startsWith('~')) {
          ignoredCount++
          continue
        }

        // Verify the file's canonical target does not escape the canonical root
        const canonicalFile = getCanonicalPathSafe(fullPath)
        if (!canonicalFile || !isPathContained(canonicalFile, canonicalRoot)) {
          ignoredCount++
          continue
        }

        let fSize = 0
        try {
          fSize = fs.statSync(fullPath).size
        } catch {}

        const relativePath = path.relative(resolvedRoot, fullPath)
        const ext = path.extname(entry.name).toLowerCase()
        const fileType = classifyFileType(fullPath)

        if (fileType) {
          totalSizeBytes += fSize
          candidates.push({
            filePath: fullPath,
            relativePath,
            fileName: entry.name,
            extension: ext,
            fileType,
          })

          if (sampleFiles.length < 20) {
            sampleFiles.push({
              fileName: entry.name,
              relativePath,
              extension: ext,
              fileType,
              isSupported: true,
              fileSizeBytes: fSize,
            })
          }
        } else {
          unsupportedCount++
          if (sampleFiles.length < 20) {
            sampleFiles.push({
              fileName: entry.name,
              relativePath,
              extension: ext,
              fileType: 'unsupported',
              isSupported: false,
              fileSizeBytes: fSize,
            })
          }
        }
      }
    }
  }

  walk(resolvedRoot)
  return { candidates, ignoredCount, unsupportedCount, totalSizeBytes, sampleFiles }
}

/**
 * Previews the scope of a scan without modifying database or indexing files.
 * Returns breakdown of supported files and flags overlapping existing roots.
 */
export async function previewFolder(
  folderPath: string,
  existingRoots: readonly LibraryFolderRoot[] = []
): Promise<LibraryScanPreview> {
  const resolvedPath = path.resolve(folderPath)
  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`Directory does not exist: ${resolvedPath}`)
  }
  const stat = fs.statSync(resolvedPath)
  if (!stat.isDirectory()) {
    throw new Error(`Path is not a directory: ${resolvedPath}`)
  }

  // Check for overlapping roots (platform-aware case handling)
  let hasOverlappingRoot = false
  let overlappingRootPath: string | null = null

  for (const root of existingRoots) {
    if (
      isPathContained(resolvedPath, root.path) ||
      isPathContained(root.path, resolvedPath)
    ) {
      hasOverlappingRoot = true
      overlappingRootPath = root.path
      break
    }
  }

  const { candidates, ignoredCount, unsupportedCount, totalSizeBytes, sampleFiles } = discoverCandidateFiles(resolvedPath)

  const breakdown: Record<LibraryFileType, number> = {
    pdf: 0,
    notes: 0,
    code: 0,
    notebook: 0,
  }

  for (const c of candidates) {
    breakdown[c.fileType]++
  }

  return {
    rootPath: resolvedPath,
    candidateCount: candidates.length,
    totalSizeBytes,
    breakdown,
    unsupportedCount,
    ignoredCount,
    hasOverlappingRoot,
    overlappingRootPath,
    sampleFiles,
  }
}

/**
 * Executes an in-place incremental scan of a library folder root.
 * Detects modified/added/deleted files and indexes them without moving them.
 */
export async function scanFolder(
  root: LibraryFolderRoot,
  storage: LibraryStorage,
  options?: {
    readonly signal?: AbortSignal
    readonly onProgress?: (progress: LibraryScanProgress) => void
  }
): Promise<LibraryScanProgress> {
  const signal = options?.signal
  const resolvedPath = path.resolve(root.path)

  storage.updateFolderRootStatus(root.id, {
    scanStatus: 'scanning',
    errorMessage: null,
  })

  if (signal?.aborted) {
    storage.updateFolderRootStatus(root.id, { scanStatus: 'cancelled' })
    const cancelProgress: LibraryScanProgress = {
      rootId: root.id,
      totalFiles: 0,
      scannedFiles: 0,
      currentFile: '',
      status: 'cancelled',
      errorMessage: 'Scan cancelled by user',
    }
    options?.onProgress?.(cancelProgress)
    return cancelProgress
  }

  if (!fs.existsSync(resolvedPath)) {
    const errorMsg = `Root directory not found on disk: ${resolvedPath}`
    storage.updateFolderRootStatus(root.id, {
      scanStatus: 'failed',
      errorMessage: errorMsg,
    })
    const progress: LibraryScanProgress = {
      rootId: root.id,
      totalFiles: 0,
      scannedFiles: 0,
      currentFile: '',
      status: 'failed',
      errorMessage: errorMsg,
    }
    options?.onProgress?.(progress)
    return progress
  }

  const { candidates } = discoverCandidateFiles(resolvedPath, { signal })
  const totalFiles = candidates.length
  let scannedFiles = 0

  const initialProgress: LibraryScanProgress = {
    rootId: root.id,
    totalFiles,
    scannedFiles: 0,
    currentFile: '',
    status: 'scanning',
    errorMessage: null,
  }
  options?.onProgress?.(initialProgress)

  const validFilePaths = new Set<string>()

  for (const file of candidates) {
    if (signal?.aborted) {
      storage.updateFolderRootStatus(root.id, { scanStatus: 'cancelled' })
      const cancelProgress: LibraryScanProgress = {
        rootId: root.id,
        totalFiles,
        scannedFiles,
        currentFile: file.relativePath,
        status: 'cancelled',
        errorMessage: 'Scan cancelled by user',
      }
      options?.onProgress?.(cancelProgress)
      return cancelProgress
    }

    validFilePaths.add(file.filePath)

    let fileStat: fs.Stats
    try {
      fileStat = fs.statSync(file.filePath)
    } catch {
      scannedFiles++
      continue
    }

    const existingRecord = storage.getFileRecordByPath(file.filePath)

    // Incremental check: if mtime and size match and status is success, skip extraction
    if (
      existingRecord &&
      existingRecord.mtimeMs === Math.floor(fileStat.mtimeMs) &&
      existingRecord.fileSizeBytes === fileStat.size &&
      existingRecord.extractionStatus === 'success'
    ) {
      scannedFiles++
      if (scannedFiles % 10 === 0 || scannedFiles === totalFiles) {
        options?.onProgress?.({
          rootId: root.id,
          totalFiles,
          scannedFiles,
          currentFile: file.relativePath,
          status: 'scanning',
          errorMessage: null,
        })
      }
      continue
    }

    // Extract file content
    const extraction = await extractFileContent(file.filePath, { signal })

    const mimeType = getMimeType(file.fileType, file.extension)

    const fileRecord = storage.upsertFileRecord({
      id: existingRecord?.id,
      rootId: root.id,
      filePath: file.filePath,
      relativePath: file.relativePath,
      fileName: file.fileName,
      extension: file.extension,
      mimeType,
      fileType: file.fileType,
      fileSizeBytes: fileStat.size,
      mtimeMs: Math.floor(fileStat.mtimeMs),
      fileSha256: extraction.fileSha256 || null,
      extractionStatus: extraction.status,
      errorMessage: extraction.errorMessage,
      courseId: root.courseId ?? null,
      availabilityStatus: 'available',
    })

    if (extraction.status === 'success' && extraction.chunks.length > 0) {
      storage.replaceChunksForFile(fileRecord.id, extraction.chunks, {
        fileName: file.fileName,
        filePath: file.filePath,
        fileType: file.fileType,
      })
    }

    scannedFiles++
    options?.onProgress?.({
      rootId: root.id,
      totalFiles,
      scannedFiles,
      currentFile: file.relativePath,
      status: 'scanning',
      errorMessage: null,
    })
  }

  // Prune files that no longer exist on disk
  storage.deleteMissingFilesForRoot(root.id, validFilePaths)

  // Update root metadata
  storage.updateFolderRootStatus(root.id, {
    scanStatus: 'completed',
    lastScannedAt: new Date().toISOString(),
    fileCount: validFilePaths.size,
    errorMessage: null,
  })

  const completedProgress: LibraryScanProgress = {
    rootId: root.id,
    totalFiles,
    scannedFiles: totalFiles,
    currentFile: '',
    status: 'completed',
    errorMessage: null,
  }
  options?.onProgress?.(completedProgress)
  return completedProgress
}
