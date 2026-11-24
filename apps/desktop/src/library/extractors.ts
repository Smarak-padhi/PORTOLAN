/**
 * G3-PERSONAL-LIBRARY-IMPLEMENTATION-001
 * File content extraction and chunking for Personal Library indexing.
 * Supports PDF, Notes (.md, .txt), Code (.py, .cpp, .c, .h, .hpp), and Jupyter Notebooks (.ipynb).
 */

import * as fs from 'node:fs'
import * as path from 'node:path'
import { createHash } from 'node:crypto'
import type { LibraryFileType, LibraryExtractionStatus } from './types.js'
import { extractPdfContent, MAX_DOCUMENT_BYTES } from '../ingestion/pdfExtractor.js'

export const MAX_TEXT_FILE_BYTES = 5 * 1024 * 1024 // 5 MiB
export const MAX_NOTEBOOK_BYTES = 10 * 1024 * 1024 // 10 MiB

export interface ExtractedChunk {
  readonly chunkIndex: number
  readonly pageNumber: number | null
  readonly heading: string | null
  readonly content: string
}

export interface FileExtractionResult {
  readonly status: LibraryExtractionStatus
  readonly chunks: readonly ExtractedChunk[]
  readonly errorMessage: string | null
  readonly fileSha256: string
  readonly fileSizeBytes: number
}

/**
 * Classifies file extension into supported library file types.
 */
export function classifyFileType(filePath: string): LibraryFileType | null {
  const ext = path.extname(filePath).toLowerCase().replace(/^\./, '')
  if (ext === 'pdf') return 'pdf'
  if (['md', 'markdown', 'txt'].includes(ext)) return 'notes'
  if (['py', 'cpp', 'c', 'h', 'hpp'].includes(ext)) return 'code'
  if (ext === 'ipynb') return 'notebook'
  return null
}

/**
 * Returns the MIME type corresponding to a supported library file.
 */
export function getMimeType(fileType: LibraryFileType, ext: string): string {
  const cleanExt = ext.toLowerCase().replace(/^\./, '')
  switch (fileType) {
    case 'pdf':
      return 'application/pdf'
    case 'notes':
      return cleanExt === 'txt' ? 'text/plain' : 'text/markdown'
    case 'code':
      if (cleanExt === 'py') return 'text/x-python'
      if (['cpp', 'c', 'h', 'hpp'].includes(cleanExt)) return 'text/x-c++'
      return 'text/plain'
    case 'notebook':
      return 'application/x-ipynb+json'
    default:
      return 'application/octet-stream'
  }
}

/**
 * Computes SHA256 of file buffer or stream.
 */
export function computeSha256(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex')
}

/**
 * Splits plain text / markdown into logical chunks bounded by headings or paragraphs.
 */
export function chunkTextDocument(text: string, maxChunkLength = 1500): ExtractedChunk[] {
  if (!text || text.trim().length === 0) {
    return []
  }

  const lines = text.split('\n')
  const chunks: ExtractedChunk[] = []
  let currentChunkLines: string[] = []
  let currentHeading: string | null = null
  let currentLength = 0
  let chunkIndex = 0

  const flushChunk = () => {
    if (currentChunkLines.length === 0) return
    const chunkContent = currentChunkLines.join('\n').trim()
    if (chunkContent.length > 0) {
      chunks.push({
        chunkIndex,
        pageNumber: null,
        heading: currentHeading,
        content: chunkContent,
      })
      chunkIndex++
    }
    currentChunkLines = []
    currentLength = 0
  }

  for (const line of lines) {
    const trimmed = line.trim()
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/)

    if (headingMatch) {
      // New heading: flush existing chunk if non-empty
      if (currentLength > 0) {
        flushChunk()
      }
      currentHeading = headingMatch[2].trim()
      currentChunkLines.push(line)
      currentLength += line.length + 1
      continue
    }

    if (currentLength + line.length > maxChunkLength && currentChunkLines.length > 0) {
      flushChunk()
    }

    currentChunkLines.push(line)
    currentLength += line.length + 1
  }

  flushChunk()
  return chunks
}

/**
 * Splits source code into logical chunks, preserving function or class headings when detected.
 */
export function chunkSourceCode(code: string, maxChunkLength = 1800): ExtractedChunk[] {
  if (!code || code.trim().length === 0) {
    return []
  }

  const lines = code.split('\n')
  const chunks: ExtractedChunk[] = []
  let currentChunkLines: string[] = []
  let currentHeading: string | null = null
  let currentLength = 0
  let chunkIndex = 0
  let startLine = 1

  const flushChunk = () => {
    if (currentChunkLines.length === 0) return
    const chunkContent = currentChunkLines.join('\n').trim()
    if (chunkContent.length > 0) {
      const heading = currentHeading || `Lines ${startLine}-${startLine + currentChunkLines.length - 1}`
      chunks.push({
        chunkIndex,
        pageNumber: null,
        heading,
        content: chunkContent,
      })
      chunkIndex++
    }
    startLine += currentChunkLines.length
    currentChunkLines = []
    currentLength = 0
  }

  for (const line of lines) {
    // Detect top-level function or class declarations in C/C++/Python
    const defMatch = line.match(/^(\s*)(def|class|template|void|int|bool|double|float|auto|struct|enum)\s+([A-Za-z0-9_:]+)/)
    if (defMatch && defMatch[1].length === 0) {
      // Encountered top-level declaration: flush accumulated code if any
      if (currentLength > 0) {
        flushChunk()
      }
      currentHeading = `${defMatch[2]} ${defMatch[3]}`
    }

    if (currentLength + line.length > maxChunkLength && currentChunkLines.length > 0) {
      flushChunk()
    }

    currentChunkLines.push(line)
    currentLength += line.length + 1
  }

  flushChunk()
  return chunks
}

/**
 * Extracts and chunks cells from a Jupyter Notebook (.ipynb).
 * Parses markdown and code cells while skipping outputs and base64 payloads.
 */
export function chunkJupyterNotebook(jsonContent: string): ExtractedChunk[] {
  let notebookObj: any
  try {
    notebookObj = JSON.parse(jsonContent)
  } catch (err) {
    throw new Error(`Invalid Jupyter Notebook JSON: ${(err as Error).message}`)
  }

  if (!notebookObj || !Array.isArray(notebookObj.cells)) {
    return []
  }

  const chunks: ExtractedChunk[] = []
  let chunkIndex = 0

  for (let i = 0; i < notebookObj.cells.length; i++) {
    const cell = notebookObj.cells[i]
    if (!cell || (cell.cell_type !== 'markdown' && cell.cell_type !== 'code')) {
      continue
    }

    let source = ''
    if (Array.isArray(cell.source)) {
      source = cell.source.join('')
    } else if (typeof cell.source === 'string') {
      source = cell.source
    }

    source = source.trim()
    if (!source) continue

    let heading: string | null = null
    if (cell.cell_type === 'markdown') {
      const firstHeadingMatch = source.match(/^(#{1,6})\s+(.+)$/m)
      heading = firstHeadingMatch ? firstHeadingMatch[2].trim() : `[Markdown Cell ${i + 1}]`
    } else {
      const defMatch = source.match(/^(def|class)\s+([A-Za-z0-9_]+)/m)
      heading = defMatch ? `${defMatch[1]} ${defMatch[2]}` : `[Code Cell ${i + 1}]`
    }

    chunks.push({
      chunkIndex,
      pageNumber: i + 1, // Store cell index as page number for notebook navigation
      heading,
      content: source,
    })
    chunkIndex++
  }

  return chunks
}

/**
 * Main extractor for any supported file path.
 * Guarantees in-place, non-modifying read and handles size bounds and cancellations.
 */
export async function extractFileContent(
  filePath: string,
  options?: { readonly signal?: AbortSignal }
): Promise<FileExtractionResult> {
  const signal = options?.signal
  if (signal?.aborted) {
    return {
      status: 'failed',
      chunks: [],
      errorMessage: 'Extraction cancelled',
      fileSha256: '',
      fileSizeBytes: 0,
    }
  }

  if (!fs.existsSync(filePath)) {
    return {
      status: 'failed',
      chunks: [],
      errorMessage: `File not found: ${filePath}`,
      fileSha256: '',
      fileSizeBytes: 0,
    }
  }

  const stat = fs.statSync(filePath)
  if (!stat.isFile()) {
    return {
      status: 'failed',
      chunks: [],
      errorMessage: `Path is not a regular file: ${filePath}`,
      fileSha256: '',
      fileSizeBytes: stat.size,
    }
  }

  const fileType = classifyFileType(filePath)
  if (!fileType) {
    return {
      status: 'unsupported',
      chunks: [],
      errorMessage: `Unsupported file extension: ${path.extname(filePath)}`,
      fileSha256: '',
      fileSizeBytes: stat.size,
    }
  }

  // Handle empty files safely
  if (stat.size === 0) {
    return {
      status: 'success',
      chunks: [],
      errorMessage: null,
      fileSha256: createHash('sha256').update('').digest('hex'),
      fileSizeBytes: 0,
    }
  }

  try {
    if (fileType === 'pdf') {
      if (stat.size > MAX_DOCUMENT_BYTES) {
        return {
          status: 'failed',
          chunks: [],
          errorMessage: `PDF size exceeds maximum limit of 50 MiB`,
          fileSha256: '',
          fileSizeBytes: stat.size,
        }
      }

      const buffer = fs.readFileSync(filePath)
      const sha256 = computeSha256(buffer)
      const result = await extractPdfContent(buffer, { signal })

      const chunks: ExtractedChunk[] = result.pages.map((p, idx) => ({
        chunkIndex: idx,
        pageNumber: p.pageNumber,
        heading: p.heading || null,
        content: p.text,
      }))

      return {
        status: 'success',
        chunks,
        errorMessage: null,
        fileSha256: sha256,
        fileSizeBytes: stat.size,
      }
    }

    if (fileType === 'notes') {
      if (stat.size > MAX_TEXT_FILE_BYTES) {
        return {
          status: 'failed',
          chunks: [],
          errorMessage: `Notes file exceeds limit of 5 MiB`,
          fileSha256: '',
          fileSizeBytes: stat.size,
        }
      }

      const buffer = fs.readFileSync(filePath)
      const sha256 = computeSha256(buffer)
      const text = buffer.toString('utf8')
      const chunks = chunkTextDocument(text)

      return {
        status: 'success',
        chunks,
        errorMessage: null,
        fileSha256: sha256,
        fileSizeBytes: stat.size,
      }
    }

    if (fileType === 'code') {
      if (stat.size > MAX_TEXT_FILE_BYTES) {
        return {
          status: 'failed',
          chunks: [],
          errorMessage: `Source code file exceeds limit of 5 MiB`,
          fileSha256: '',
          fileSizeBytes: stat.size,
        }
      }

      const buffer = fs.readFileSync(filePath)
      const sha256 = computeSha256(buffer)
      const text = buffer.toString('utf8')
      const chunks = chunkSourceCode(text)

      return {
        status: 'success',
        chunks,
        errorMessage: null,
        fileSha256: sha256,
        fileSizeBytes: stat.size,
      }
    }

    if (fileType === 'notebook') {
      if (stat.size > MAX_NOTEBOOK_BYTES) {
        return {
          status: 'failed',
          chunks: [],
          errorMessage: `Jupyter Notebook file exceeds limit of 10 MiB`,
          fileSha256: '',
          fileSizeBytes: stat.size,
        }
      }

      const buffer = fs.readFileSync(filePath)
      const sha256 = computeSha256(buffer)
      const text = buffer.toString('utf8')
      const chunks = chunkJupyterNotebook(text)

      return {
        status: 'success',
        chunks,
        errorMessage: null,
        fileSha256: sha256,
        fileSizeBytes: stat.size,
      }
    }

    return {
      status: 'unsupported',
      chunks: [],
      errorMessage: `Unrecognized file type: ${fileType}`,
      fileSha256: '',
      fileSizeBytes: stat.size,
    }
  } catch (err) {
    return {
      status: 'failed',
      chunks: [],
      errorMessage: (err as Error).message,
      fileSha256: '',
      fileSizeBytes: stat.size,
    }
  }
}
