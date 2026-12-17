/**
 * Portolan — Opt-In Local PDF OCR Service
 *
 * Uses tesseract.js (Apache-2.0) to extract text from image-only / scanned PDFs
 * when pdfjs-dist returns NO_EXTRACTABLE_TEXT. Runs strictly offline on demand.
 */

import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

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
  readonly cachePath?: string
  readonly langPath?: string
  readonly offlineOnly?: boolean
  readonly onProgress?: (page: number, totalPages: number) => void
  readonly recognizeImage?: (imageBuffer: Buffer) => Promise<string>
}

async function resolveOcrWorkerOptions(language: string, options: OcrOptions): Promise<{
  cachePath: string
  langPath?: string
  offlineMissingMessage?: string
}> {
  const cachePath =
    options.cachePath ||
    process.env['PORTOLAN_OCR_DATA_DIR'] ||
    path.join(os.tmpdir(), 'portolan-ocr-tessdata')
  await fs.mkdir(cachePath, { recursive: true })

  const trainedFile = `${language}.traineddata`
  const langDir = options.langPath ?? cachePath
  const localFileExists = await fs
    .access(path.join(langDir, trainedFile))
    .then(() => true)
    .catch(() =>
      fs
        .access(path.join(cachePath, trainedFile))
        .then(() => true)
        .catch(() => false)
    )

  if (options.offlineOnly && !localFileExists) {
    return {
      cachePath,
      langPath: options.langPath,
      offlineMissingMessage: `Offline OCR model '${trainedFile}' is not installed in ${cachePath}. Download or place it locally to enable OCR.`,
    }
  }

  return { cachePath, langPath: options.langPath }
}

export interface PdfRawImage {
  readonly data: Uint8Array | Uint8ClampedArray
  readonly width: number
  readonly height: number
  readonly kind?: number
}

/**
 * Encodes pdfjs-dist raw pixel buffers (1bpp grayscale, 24bpp RGB, or 32bpp RGBA)
 * into a standard 24-bit uncompressed BMP buffer readable by tesseract.js.
 * Zero external native dependencies.
 */
export function encodeRawPixelsToBmp(img: PdfRawImage): Buffer | null {
  const { data, width, height } = img
  if (!data || width <= 0 || height <= 0) {
    return null
  }
  const pixelCount = width * height
  // Infer channels if kind is omitted: 1=GRAYSCALE_1BPP, 2=RGB_24BPP, 3=RGBA_32BPP
  const inferredKind =
    img.kind ??
    (data.length >= pixelCount * 4
      ? 3
      : data.length >= pixelCount * 3
      ? 2
      : data.length >= pixelCount
      ? 4 // 8bpp grayscale
      : 1)

  const rowStride = Math.ceil((width * 3) / 4) * 4
  const pixelArraySize = rowStride * height
  const headerSize = 54
  const bmp = Buffer.alloc(headerSize + pixelArraySize)

  // BITMAPFILEHEADER (14 bytes)
  bmp.write('BM', 0, 'ascii')
  bmp.writeUInt32LE(headerSize + pixelArraySize, 2)
  bmp.writeUInt32LE(headerSize, 10)

  // BITMAPINFOHEADER (40 bytes)
  bmp.writeUInt32LE(40, 14)
  bmp.writeInt32LE(width, 18)
  bmp.writeInt32LE(height, 22) // positive = bottom-up
  bmp.writeUInt16LE(1, 26)
  bmp.writeUInt16LE(24, 28)
  bmp.writeUInt32LE(0, 30)
  bmp.writeUInt32LE(pixelArraySize, 34)

  for (let y = 0; y < height; y++) {
    const dstRow = headerSize + (height - 1 - y) * rowStride
    for (let x = 0; x < width; x++) {
      const idx = y * width + x
      let r = 255
      let g = 255
      let b = 255
      if (inferredKind === 3) {
        const p = idx * 4
        r = data[p] ?? 255
        g = data[p + 1] ?? 255
        b = data[p + 2] ?? 255
      } else if (inferredKind === 2) {
        const p = idx * 3
        r = data[p] ?? 255
        g = data[p + 1] ?? 255
        b = data[p + 2] ?? 255
      } else if (inferredKind === 4) {
        const v = data[idx] ?? 255
        r = v
        g = v
        b = v
      } else {
        // 1bpp packed MSB first
        const byteVal = data[Math.floor(idx / 8)] ?? 0xff
        const bit = (byteVal >> (7 - (idx % 8))) & 1
        const v = bit ? 255 : 0
        r = v
        g = v
        b = v
      }
      const dst = dstRow + x * 3
      bmp[dst] = b
      bmp[dst + 1] = g
      bmp[dst + 2] = r
    }
  }
  return bmp
}

/**
 * Extracts text from a scanned PDF by rendering pages or running an injected OCR recognizer.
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
      const workerOpts = await resolveOcrWorkerOptions(lang, options)
      if (workerOpts.offlineMissingMessage) {
        return {
          pageCount: doc.numPages,
          pages: [],
          totalChars: 0,
          status: 'NO_EXTRACTABLE_TEXT',
          errorMessage: workerOpts.offlineMissingMessage,
        }
      }
      const { createWorker } = await import('tesseract.js')
      worker = await createWorker(lang, undefined, {
        cachePath: workerOpts.cachePath,
        ...(workerOpts.langPath ? { langPath: workerOpts.langPath } : {}),
      })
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
            const imgObj = page.objs.get(imgName) as PdfRawImage | undefined
            if (imgObj?.data) {
              const bmpBuffer = encodeRawPixelsToBmp(imgObj)
              if (options.recognizeImage) {
                const recognized = await options.recognizeImage(bmpBuffer ?? Buffer.from(imgObj.data))
                if (recognized.trim()) imageChunks.push(recognized.trim())
              } else if (worker && bmpBuffer) {
                const result = await worker.recognize(bmpBuffer)
                const text = result.data?.text?.trim() ?? ''
                if (text) imageChunks.push(text)
              }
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
  language = 'eng',
  options: Pick<OcrOptions, 'cachePath' | 'langPath' | 'offlineOnly'> = {}
): Promise<string> {
  const workerOpts = await resolveOcrWorkerOptions(language, options)
  if (workerOpts.offlineMissingMessage) {
    throw new Error(workerOpts.offlineMissingMessage)
  }
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker(language, undefined, {
    cachePath: workerOpts.cachePath,
    ...(workerOpts.langPath ? { langPath: workerOpts.langPath } : {}),
  })
  try {
    const result = await worker.recognize(imageBuffer)
    return result.data.text.trim()
  } finally {
    await worker.terminate()
  }
}
