import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import {
  extractPdfContent,
  validatePdfFile,
  PdfExtractionError,
  MAX_DOCUMENT_BYTES,
} from '../pdfExtractor.js'
import {
  createMinimalPdf,
  createMultiPagePdf,
  createEmptyTextPdf,
} from './pdfFixtures.js'

describe('PDF Extractor Module (pdfjs-dist)', () => {
  it('extracts text and preserves boundaries from a single-page PDF', async () => {
    const pdfBuf = createMinimalPdf('CS 101 Assignment 1: Introduction to Recursion')
    const result = await extractPdfContent(pdfBuf)

    expect(result.pageCount).toBe(1)
    expect(result.hasExtractableText).toBe(true)
    expect(result.extractionStatus).toBe('INDEXED')
    expect(result.errorMessage).toBeNull()
    expect(result.pages).toHaveLength(1)
    expect(result.pages[0].pageNumber).toBe(1)
    expect(result.pages[0].text).toContain('CS 101 Assignment 1')
    expect(result.totalCharacterCount).toBeGreaterThan(0)
  })

  it('extracts multi-page PDFs with accurate 1-indexed page numbering and boundary separation', async () => {
    const pdfBuf = createMultiPagePdf(
      'Section 1: Problem Overview and Setup',
      'Section 2: Deliverables and Grading Criteria'
    )
    const result = await extractPdfContent(pdfBuf)

    expect(result.pageCount).toBe(2)
    expect(result.hasExtractableText).toBe(true)
    expect(result.pages).toHaveLength(2)

    // Page 1 assertions
    expect(result.pages[0].pageNumber).toBe(1)
    expect(result.pages[0].text).toContain('Section 1')
    expect(result.pages[0].text).not.toContain('Section 2')

    // Page 2 assertions
    expect(result.pages[1].pageNumber).toBe(2)
    expect(result.pages[1].text).toContain('Section 2')
    expect(result.pages[1].text).not.toContain('Section 1')
  })

  it('detects PDFs with no extractable text without silently reporting success', async () => {
    const emptyPdfBuf = createEmptyTextPdf()
    const result = await extractPdfContent(emptyPdfBuf)

    expect(result.pageCount).toBe(1)
    expect(result.hasExtractableText).toBe(false)
    expect(result.extractionStatus).toBe('NO_EXTRACTABLE_TEXT')
    expect(result.totalCharacterCount).toBe(0)
    expect(result.errorMessage).toContain('no extractable text')
  })

  it('rejects buffers lacking the %PDF- magic header', async () => {
    const invalidBuf = Buffer.from('This is a plain text file, not a PDF!', 'utf-8')

    await expect(extractPdfContent(invalidBuf)).rejects.toThrow(PdfExtractionError)
    await expect(extractPdfContent(invalidBuf)).rejects.toMatchObject({
      code: 'ERR_INVALID_PDF_HEADER',
    })
  })

  it('handles cancellation gracefully via AbortSignal', async () => {
    const pdfBuf = createMinimalPdf('This should be cancelled')
    const controller = new AbortController()
    controller.abort() // pre-aborted

    await expect(
      extractPdfContent(pdfBuf, { signal: controller.signal })
    ).rejects.toThrow(PdfExtractionError)

    await expect(
      extractPdfContent(pdfBuf, { signal: controller.signal })
    ).rejects.toMatchObject({
      code: 'ERR_ABORTED',
    })
  })

  it('enforces maximum page count limits', async () => {
    const pdfBuf = createMultiPagePdf('Page A', 'Page B')

    await expect(
      extractPdfContent(pdfBuf, { maxPages: 1 })
    ).rejects.toThrow(PdfExtractionError)

    await expect(
      extractPdfContent(pdfBuf, { maxPages: 1 })
    ).rejects.toMatchObject({
      code: 'ERR_EXCEEDS_PAGE_LIMIT',
    })
  })

  describe('File validation on disk (validatePdfFile)', () => {
    let tmpDir: string

    beforeEach(() => {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-pdf-val-'))
    })

    afterEach(() => {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true })
      } catch {}
    })

    it('validates a real PDF file on disk and computes fileSha256 and size', () => {
      const pdfPath = path.join(tmpDir, 'valid.pdf')
      const pdfData = createMinimalPdf('Disk Test')
      fs.writeFileSync(pdfPath, pdfData)

      const validation = validatePdfFile(pdfPath)
      expect(validation.absolutePath).toBe(path.resolve(pdfPath))
      expect(validation.fileSizeBytes).toBe(pdfData.length)
      expect(validation.fileSha256).toMatch(/^[0-9a-f]{64}$/)
    })

    it('throws ERR_FILE_NOT_FOUND when file does not exist', () => {
      const nonExistent = path.join(tmpDir, 'missing.pdf')
      expect(() => validatePdfFile(nonExistent)).toThrow(PdfExtractionError)
      expect(() => validatePdfFile(nonExistent)).toThrowError(/not found/i)
    })

    it('throws ERR_EMPTY_FILE when file is 0 bytes', () => {
      const emptyFile = path.join(tmpDir, 'zero.pdf')
      fs.writeFileSync(emptyFile, Buffer.alloc(0))

      expect(() => validatePdfFile(emptyFile)).toThrow(PdfExtractionError)
      expect(() => validatePdfFile(emptyFile)).toThrowError(/empty/i)
    })

    it('throws ERR_INVALID_PDF_HEADER when file is not a PDF', () => {
      const textFile = path.join(tmpDir, 'not-a-pdf.pdf')
      fs.writeFileSync(textFile, 'Just plain text inside a file')

      expect(() => validatePdfFile(textFile)).toThrow(PdfExtractionError)
      expect(() => validatePdfFile(textFile)).toThrowError(/valid %PDF- magic header/i)
    })
  })
})
