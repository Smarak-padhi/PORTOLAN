/**
 * G3-PERSONAL-LIBRARY-IMPLEMENTATION-001
 * Core type definitions for the Personal Library subsystem.
 */

export type LibraryFileType = 'pdf' | 'notes' | 'code' | 'notebook'

export type LibraryScanStatus = 'idle' | 'scanning' | 'completed' | 'failed' | 'cancelled'

export type LibraryExtractionStatus = 'pending' | 'success' | 'failed' | 'unsupported'

export interface LibraryFolderRoot {
  readonly id: string
  readonly path: string
  readonly displayName: string
  readonly addedAt: string
  readonly scanStatus: LibraryScanStatus
  readonly lastScannedAt: string | null
  readonly fileCount: number
  readonly isEnabled: boolean
  readonly errorMessage: string | null
}

export interface LibraryFileRecord {
  readonly id: string
  readonly rootId: string
  readonly filePath: string
  readonly relativePath: string
  readonly fileName: string
  readonly extension: string
  readonly mimeType: string
  readonly fileType: LibraryFileType
  readonly fileSizeBytes: number
  readonly mtimeMs: number
  readonly fileSha256: string | null
  readonly extractionStatus: LibraryExtractionStatus
  readonly errorMessage: string | null
  readonly indexedAt: string
}

export interface LibraryDocumentChunk {
  readonly id: string
  readonly fileId: string
  readonly pageNumber: number | null
  readonly chunkIndex: number
  readonly content: string
  readonly heading: string | null
  readonly fileName: string
  readonly filePath: string
  readonly fileType: LibraryFileType
}

export interface LibraryScanPreview {
  readonly rootPath: string
  readonly candidateCount: number
  readonly breakdown: Record<LibraryFileType, number>
  readonly ignoredCount: number
  readonly hasOverlappingRoot: boolean
  readonly overlappingRootPath: string | null
}

export interface LibraryScanProgress {
  readonly rootId: string
  readonly totalFiles: number
  readonly scannedFiles: number
  readonly currentFile: string
  readonly status: LibraryScanStatus
  readonly errorMessage: string | null
}

export interface LibrarySearchQuery {
  readonly query: string
  readonly fileType?: LibraryFileType | 'all'
  readonly rootId?: string
  readonly limit?: number
  readonly offset?: number
}

export interface LibrarySearchResultItem {
  readonly chunkId: string
  readonly fileId: string
  readonly fileName: string
  readonly filePath: string
  readonly fileType: LibraryFileType
  readonly pageNumber: number | null
  readonly heading: string | null
  readonly snippet: string
  readonly score: number
}

export interface LibrarySearchResult {
  readonly query: string
  readonly results: readonly LibrarySearchResultItem[]
  readonly totalMatches: number
  readonly executionTimeMs: number
}

export interface ListFilesFilter {
  readonly rootId?: string
  readonly fileType?: LibraryFileType | 'all'
  readonly limit?: number
  readonly offset?: number
}

export interface ListFilesResult {
  readonly files: readonly LibraryFileRecord[]
  readonly total: number
}

export interface FolderSelectResult {
  readonly cancelled: boolean
  readonly folderPath?: string
}

export interface FileActionResult {
  readonly success: boolean
  readonly error?: string
}

export interface LibraryBridgeApi {
  selectFolder(): Promise<FolderSelectResult>
  previewFolder(folderPath: string): Promise<LibraryScanPreview>
  addFolder(folderPath: string, displayName?: string): Promise<LibraryFolderRoot>
  removeFolder(rootId: string): Promise<boolean>
  listFolders(): Promise<readonly LibraryFolderRoot[]>
  startScan(rootId: string): Promise<FileActionResult>
  cancelScan(rootId: string): Promise<boolean>
  listFiles(filter?: ListFilesFilter): Promise<ListFilesResult>
  search(query: LibrarySearchQuery): Promise<LibrarySearchResult>
  openFile(filePath: string): Promise<FileActionResult>
  revealFile(filePath: string): Promise<FileActionResult>
  onScanProgress(callback: (progress: LibraryScanProgress) => void): () => void
}
