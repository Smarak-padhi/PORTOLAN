/**
 * REBASE-IMPLEMENTATION-001: Course Document Ingestion & Search Foundation
 * PDF Extraction Module using pdfjs-dist
 */

import * as fs from 'node:fs'
import * as path from 'node:path'
import { createHash } from 'node:crypto'
import type { ExtractedPage, ExtractionResult, DocumentExtractionStatus } from './types.js'

export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024 // 50 MiB
export const MAX_DOCUMENT_PAGES = 500

export class PdfExtractionError extends Error {
  public readonly code: string
  public constructor(code: string, message: string) {
    super(message)
    this.name = 'PdfExtractionError'
    this.code = code
  }
}

/**
 * Validates a PDF file on disk: ensures it exists, is within size limits,
 * and starts with the standard PDF magic header '%PDF-'.
 */
export function validatePdfFile(filePath: string): {
  readonly absolutePath: string
  readonly fileSizeBytes: number
  readonly fileSha256: string
} {
  const resolvedPath = path.resolve(filePath)
  if (!fs.existsSync(resolvedPath)) {
    throw new PdfExtractionError('ERR_FILE_NOT_FOUND', `Document file not found at: ${resolvedPath}`)
  }

  const stat = fs.statSync(resolvedPath)
  if (!stat.isFile()) {
    throw new PdfExtractionError('ERR_NOT_A_FILE', `Specified path is not a file: ${resolvedPath}`)
  }

  if (stat.size === 0) {
    throw new PdfExtractionError('ERR_EMPTY_FILE', 'PDF file is empty (0 bytes)')
  }

  if (stat.size > MAX_DOCUMENT_BYTES) {
    throw new PdfExtractionError(
      'ERR_FILE_TOO_LARGE',
      `File size (${(stat.size / (1024 * 1024)).toFixed(2)} MiB) exceeds maximum limit of ${MAX_DOCUMENT_BYTES / (1024 * 1024)} MiB`
    )
  }

  // Read header (first 1024 bytes) to check magic bytes
  const fd = fs.openSync(resolvedPath, 'r')
  const headerBuf = Buffer.alloc(1024)
  const bytesRead = fs.readSync(fd, headerBuf, 0, 1024, 0)
  fs.closeSync(fd)

  const headerStr = headerBuf.subarray(0, bytesRead).toString('latin1')
  if (!headerStr.includes('%PDF-')) {
    throw new PdfExtractionError('ERR_INVALID_PDF_HEADER', 'File does not start with a valid %PDF- magic header')
  }

  // Calculate SHA256 of the file
  const fileBytes = fs.readFileSync(resolvedPath)
  const fileSha256 = createHash('sha256').update(fileBytes).digest('hex')

  return {
    absolutePath: resolvedPath,
    fileSizeBytes: stat.size,
    fileSha256,
  }
}

/**
 * Extracts structured text and page boundaries from raw PDF data.
 * Pure in-memory extraction using pdfjs-dist legacy build (no canvas dependency).
 */
export async function extractPdfContent(
  pdfBuffer: Uint8Array | Buffer,
  options?: {
    readonly signal?: AbortSignal
    readonly maxPages?: number
  }
): Promise<ExtractionResult> {
  const signal = options?.signal
  const maxPages = options?.maxPages ?? MAX_DOCUMENT_PAGES

  if (signal?.aborted) {
    throw new PdfExtractionError('ERR_ABORTED', 'Extraction cancelled before start')
  }

  // Ensure header verification
  const header = Buffer.from(pdfBuffer.subarray(0, 1024)).toString('latin1')
  if (!header.includes('%PDF-')) {
    throw new PdfExtractionError('ERR_INVALID_PDF_HEADER', 'Buffer is not a valid PDF document (missing %PDF- marker)')
  }

  // Dynamic import of pdfjs-dist legacy build
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')

  // pdfjs-dist strictly checks that data is a pure Uint8Array (and not a Node.js Buffer subclass)
  const dataArray = Buffer.isBuffer(pdfBuffer)
    ? new Uint8Array(pdfBuffer.buffer.slice(pdfBuffer.byteOffset, pdfBuffer.byteOffset + pdfBuffer.byteLength))
    : new Uint8Array(pdfBuffer.buffer.slice(pdfBuffer.byteOffset, pdfBuffer.byteOffset + pdfBuffer.byteLength))

  let loadingTask: any = null
  let doc: any = null

  try {
    loadingTask = pdfjs.getDocument({
      data: dataArray,
      useSystemFonts: true,
      disableFontFace: true,
      isEvalSupported: false,
      useWorkerFetch: false,
    })

    // Wire abort signal to loadingTask if provided
    if (signal) {
      signal.addEventListener(
        'abort',
        () => {
          try {
            loadingTask.destroy()
          } catch {}
        },
        { once: true }
      )
    }

    doc = await loadingTask.promise

    const numPages = doc.numPages
    if (typeof numPages !== 'number' || numPages < 1) {
      throw new PdfExtractionError('ERR_NO_PAGES', 'PDF document contains zero pages')
    }

    if (numPages > maxPages) {
      throw new PdfExtractionError(
        'ERR_EXCEEDS_PAGE_LIMIT',
        `PDF page count (${numPages}) exceeds maximum allowed limit of ${maxPages} pages`
      )
    }

    const pages: ExtractedPage[] = []
    let totalCharacterCount = 0

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      if (signal?.aborted) {
        throw new PdfExtractionError('ERR_ABORTED', 'Extraction cancelled during page processing')
      }

      const page = await doc.getPage(pageNum)
      const textContent = await page.getTextContent()

      // Reconstruct text preserving reading flow and line breaks
      const textItems: string[] = []
      let lastY: number | null = null
      let currentLine: string[] = []
      const lines: string[] = []

      for (const item of textContent.items) {
        if (!('str' in item)) continue
        const str = item.str
        const transform = item.transform
        const y = Array.isArray(transform) && transform.length >= 6 ? transform[5] : null

        if (lastY !== null && y !== null && Math.abs(y - lastY) > 3) {
          // Line break detected
          if (currentLine.length > 0) {
            lines.push(currentLine.join(' ').trim())
            currentLine = []
          }
        }

        if (str && str.trim().length > 0) {
          currentLine.push(str)
        } else if (item.hasEOL) {
          if (currentLine.length > 0) {
            lines.push(currentLine.join(' ').trim())
            currentLine = []
          }
        }

        if (y !== null) {
          lastY = y
        }
      }

      if (currentLine.length > 0) {
        lines.push(currentLine.join(' ').trim())
      }

      const cleanText = lines.filter((l) => l.length > 0).join('\n')
      const cleanChars = cleanText.replace(/\s+/g, '').length
      totalCharacterCount += cleanChars

      // Extract a plausible heading candidate from the top of the page
      let heading: string | null = null
      if (lines.length > 0) {
        const firstLine = lines[0].trim()
        if (firstLine.length > 2 && firstLine.length <= 120) {
          heading = firstLine
        }
      }

      pages.push({
        pageNumber: pageNum,
        text: cleanText,
        heading,
        characterCount: cleanChars,
      })

      // Clean up page resources
      page.cleanup()
    }

    const hasExtractableText = totalCharacterCount > 0
    const extractionStatus: DocumentExtractionStatus = hasExtractableText ? 'INDEXED' : 'NO_EXTRACTABLE_TEXT'

    return {
      pageCount: numPages,
      pages,
      hasExtractableText,
      totalCharacterCount,
      extractionStatus,
      errorMessage: hasExtractableText
        ? null
        : 'Document contains no extractable text (it may be scanned, image-only, or empty).',
    }
  } catch (err: any) {
    if (signal?.aborted || err?.name === 'AbortError' || err?.code === 'ERR_ABORTED') {
      throw new PdfExtractionError('ERR_ABORTED', 'PDF extraction was cancelled')
    }
    if (err instanceof PdfExtractionError) {
      throw err
    }
    // PDF.js errors like PasswordException, InvalidPDFException, etc.
    const msg = err?.message || String(err)
    if (msg.includes('Password') || msg.includes('password')) {
      throw new PdfExtractionError('ERR_PASSWORD_PROTECTED', 'PDF document is password-protected and cannot be parsed')
    }
    throw new PdfExtractionError('ERR_CORRUPT_OR_MALFORMED', `Failed to parse PDF document: ${msg}`)
  } finally {
    if (doc) {
      try {
        doc.destroy()
      } catch {}
    }
    if (loadingTask) {
      try {
        loadingTask.destroy()
      } catch {}
    }
  }
}
