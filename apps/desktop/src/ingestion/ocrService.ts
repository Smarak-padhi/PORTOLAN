/**
 * Portolan — Opt-In Local PDF OCR Service
 *
 * Uses tesseract.js (Apache-2.0) to extract text from image-only / scanned PDFs
 * when pdfjs-dist returns NO_EXTRACTABLE_TEXT. Runs strictly offline on demand.
 */

import fs from 'node:fs/promises'

export interface OcrPdfPageText {
  readonly pageNumber: number
  readonly text: string
}

export interface OcrPdfExtractionResult {
  readonly pageCount: number
  readonly pages: readonly OcrPdfPageText[]
  readonly totalChars: number
  readonly status: 'EXTRACTED' | 'NO_EXTRACTABLE_TEXT'
  readonly errorMessage?: string
}

export interface OcrOptions {
  readonly maxPages?: number
  readonly language?: string
  readonly onProgress?: (page: number, totalPages: number) => void
  readonly recognizeImage?: (imageBuffer: Buffer) => Promise<string>
}

/**
 * Extracts text from a scanned PDF by rendering pages or running an injected OCR recognizer.
 * Note: In Node without a DOM canvas, callers can provide `recognizeImage` or rely on
 * tesseract.js on pre-rendered page buffers when available.
 */
export async function extractPdfWithOcr(
  filePath: string,
  options: OcrOptions = {}
): Promise<OcrPdfExtractionResult> {
  const maxPages = options.maxPages ?? 25
  const lang = options.language ?? 'eng'

  const rawBuffer = await fs.readFile(filePath)
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(rawBuffer), verbosity: 0 })
  const doc = await loadingTask.promise

  const pageCount = Math.min(doc.numPages, maxPages)
  const pages: OcrPdfPageText[] = []

  let worker: Awaited<ReturnType<typeof import('tesseract.js')['createWorker']>> | null = null
  try {
    if (!options.recognizeImage) {
      const { createWorker } = await import('tesseract.js')
      worker = await createWorker(lang)
    }

    for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
      options.onProgress?.(pageNum, pageCount)
      const page = await doc.getPage(pageNum)
      const textContent = await page.getTextContent()
      const embeddedText = textContent.items
        .map((item: any) => ('str' in item ? item.str : ''))
        .join(' ')
        .trim()

      if (embeddedText.length >= 20) {
        pages.push({ pageNumber: pageNum, text: embeddedText })
        continue
      }

      // Extract embedded raster images from the PDF operator list when present
      const ops = await page.getOperatorList()
      const imageChunks: string[] = []
      for (let i = 0; i < ops.fnArray.length; i++) {
        if (ops.fnArray[i] === pdfjs.OPS.paintImageXObject) {
          const imgName = ops.argsArray[i]?.[0]
          if (typeof imgName === 'string' && page.objs.has(imgName)) {
            const imgObj = page.objs.get(imgName) as { data?: Uint8Array; width?: number; height?: number } | undefined
            if (imgObj?.data && options.recognizeImage) {
              const recognized = await options.recognizeImage(Buffer.from(imgObj.data))
              if (recognized.trim()) imageChunks.push(recognized.trim())
            } else if (imgObj?.data && worker) {
              // tesseract.js requires encoded image formats (PNG/BMP); skip raw pixel arrays without encoder
              // unless an encoded buffer is passed via recognizeImage.
            }
          }
        }
      }

      const combined = imageChunks.join('\n').trim()
      pages.push({ pageNumber: pageNum, text: combined })
    }
  } finally {
    if (worker) {
      await worker.terminate()
    }
    await doc.destroy()
  }

  const totalChars = pages.reduce((sum, p) => sum + p.text.length, 0)
  return {
    pageCount: doc.numPages,
    pages,
    totalChars,
    status: totalChars > 0 ? 'EXTRACTED' : 'NO_EXTRACTABLE_TEXT',
    errorMessage:
      totalChars === 0
        ? 'No extractable text or OCR-readable page images found in PDF.'
        : undefined,
  }
}

/**
 * Runs tesseract.js OCR directly on an image buffer (PNG/JPG/BMP).
 */
export async function recognizeImageBuffer(
  imageBuffer: Buffer,
  language = 'eng'
): Promise<string> {
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker(language)
  try {
    const result = await worker.recognize(imageBuffer)
    return result.data.text.trim()
  } finally {
    await worker.terminate()
  }
}
