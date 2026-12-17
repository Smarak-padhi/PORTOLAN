import { describe, it, expect } from 'vitest'
import { extractPdfWithOcr, encodeRawPixelsToBmp, recognizeImageBuffer } from '../ocrService.js'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

/**
 * Builds a minimal valid PDF containing an image XObject (scanned page with zero embedded text).
 */
function buildSyntheticScannedPdf(width: number, height: number, rgbBytes: Uint8Array): Buffer {
  const objects: string[] = []
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
  objects.push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n')
  objects.push(
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n'
  )

  const imgHeader = `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length ${rgbBytes.length} >>\nstream\n`
  const imgFooter = '\nendstream\nendobj\n'
  const contents = `q ${width} 0 0 ${height} 10 10 cm /Im0 Do Q`
  const obj5 = `5 0 obj\n<< /Length ${contents.length} >>\nstream\n${contents}\nendstream\nendobj\n`

  const parts: Buffer[] = [Buffer.from('%PDF-1.4\n', 'ascii')]
  const offsets: number[] = [0]
  let cursor = parts[0].length

  const pushObj = (buf: Buffer) => {
    offsets.push(cursor)
    parts.push(buf)
    cursor += buf.length
  }

  for (const o of objects) pushObj(Buffer.from(o, 'ascii'))
  pushObj(Buffer.concat([Buffer.from(imgHeader, 'ascii'), Buffer.from(rgbBytes), Buffer.from(imgFooter, 'ascii')]))
  pushObj(Buffer.from(obj5, 'ascii'))

  const xrefOffset = cursor
  let xref = `xref\n0 ${offsets.length}\n0000000000 65535 f \n`
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  xref += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  parts.push(Buffer.from(xref, 'ascii'))
  return Buffer.concat(parts)
}

describe('ocrService', () => {
  it('throws cleanly on missing PDF path', async () => {
    await expect(extractPdfWithOcr(path.join(os.tmpdir(), 'nonexistent-ocr-test.pdf'))).rejects.toThrow()
  })

  it('rejects invalid non-PDF file gracefully', async () => {
    const tmp = path.join(os.tmpdir(), `ocr-invalid-${Date.now()}.pdf`)
    await fs.writeFile(tmp, 'not a pdf')
    try {
      await expect(extractPdfWithOcr(tmp)).rejects.toThrow()
    } finally {
      await fs.rm(tmp, { force: true })
    }
  })

  it('encodes raw RGB pixel arrays to valid 24-bit BMP buffers', () => {
    const rgb = new Uint8Array(4 * 4 * 3).fill(255)
    const bmp = encodeRawPixelsToBmp({ data: rgb, width: 4, height: 4, kind: 2 })
    expect(bmp).not.toBeNull()
    expect(bmp!.subarray(0, 2).toString('ascii')).toBe('BM')
    expect(bmp!.readInt32LE(18)).toBe(4)
    expect(bmp!.readInt32LE(22)).toBe(4)
  })

  it('extracts raster image from a synthetic scanned PDF and passes valid BMP to recognizer', async () => {
    const w = 16
    const h = 16
    const rgb = new Uint8Array(w * h * 3).fill(240)
    const pdfBuf = buildSyntheticScannedPdf(w, h, rgb)
    const tmp = path.join(os.tmpdir(), `ocr-scanned-${Date.now()}.pdf`)
    await fs.writeFile(tmp, pdfBuf)
    try {
      let receivedBmpMagic = ''
      const res = await extractPdfWithOcr(tmp, {
        recognizeImage: async (buf) => {
          receivedBmpMagic = buf.subarray(0, 2).toString('ascii')
          return 'Scanned Lecture Notes Page 1'
        },
      })
      expect(receivedBmpMagic).toBe('BM')
      expect(res.status).toBe('EXTRACTED')
      expect(res.totalChars).toBeGreaterThan(0)
      expect(res.pages[0]?.text).toContain('Scanned Lecture Notes Page 1')
    } finally {
      await fs.rm(tmp, { force: true })
    }
  })

  it('recognizes block-letter text from a real BMP via tesseract.js offline', async () => {
    // Draw crisp black "HI" on white 120x60 RGB canvas
    const w = 120
    const h = 60
    const rgb = new Uint8Array(w * h * 3).fill(255)
    const rect = (x0: number, y0: number, rw: number, rh: number) => {
      for (let y = y0; y < y0 + rh; y++) {
        for (let x = x0; x < x0 + rw; x++) {
          const p = (y * w + x) * 3
          rgb[p] = 0
          rgb[p + 1] = 0
          rgb[p + 2] = 0
        }
      }
    }
    // H
    rect(20, 12, 6, 36)
    rect(40, 12, 6, 36)
    rect(20, 27, 26, 6)
    // I
    rect(64, 12, 22, 6)
    rect(72, 12, 6, 36)
    rect(64, 42, 22, 6)

    const bmp = encodeRawPixelsToBmp({ data: rgb, width: w, height: h, kind: 2 })!
    const cacheDir = path.join(os.tmpdir(), `portolan-ocr-cache-${Date.now()}`)
    try {
      const text = await recognizeImageBuffer(bmp, 'eng', { cachePath: cacheDir })
      expect(text.toUpperCase()).toContain('HI')
    } finally {
      await fs.rm(cacheDir, { recursive: true, force: true })
    }
  }, 30000)

  it('fails closed in offlineOnly mode when traineddata is absent without network egress', async () => {
    const w = 16
    const h = 16
    const rgb = new Uint8Array(w * h * 3).fill(240)
    const pdfBuf = buildSyntheticScannedPdf(w, h, rgb)
    const tmp = path.join(os.tmpdir(), `ocr-offline-${Date.now()}.pdf`)
    const emptyCache = path.join(os.tmpdir(), `ocr-empty-cache-${Date.now()}`)
    await fs.writeFile(tmp, pdfBuf)
    try {
      const res = await extractPdfWithOcr(tmp, {
        cachePath: emptyCache,
        offlineOnly: true,
      })
      expect(res.status).toBe('NO_EXTRACTABLE_TEXT')
      expect(res.errorMessage).toContain('Offline OCR model')
    } finally {
      await fs.rm(tmp, { force: true })
      await fs.rm(emptyCache, { recursive: true, force: true })
    }
  })
})
