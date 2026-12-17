import { describe, it, expect } from 'vitest'
import { extractPdfWithOcr } from '../ocrService.js'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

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
})
