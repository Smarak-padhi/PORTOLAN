/**
 * Portolan Career — Deterministic Local Resume PDF Exporter & Verifier
 *
 * Exports rendered HTML resumes to local PDF using a hidden, sandboxed
 * Electron BrowserWindow (`sandbox: true`, `nodeIntegration: false`,
 * `contextIsolation: true`, `webSecurity: true`) + `webContents.printToPDF()`.
 *
 * All output paths are validated with `isPathContained` under the active
 * profile's exports directory. Selectable text is verified with `pdfjs-dist`.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { isPathContained } from '@gravitas/core'

export interface ResumePdfExportOptions {
  readonly html: string
  readonly profileDataRoot: string
  readonly fileName?: string
  readonly renderPdfBuffer?: (html: string) => Promise<Uint8Array | Buffer>
}

export interface PdfTextVerificationResult {
  readonly text: string
  readonly pageCount: number
  readonly hasSelectableText: boolean
}

export interface ResumePdfExportResult {
  readonly filePath: string
  readonly byteLength: number
  readonly verification: PdfTextVerificationResult
}

export function sanitizeResumePdfFileName(rawName?: string): string {
  const base = (rawName || `portolan-resume-${Date.now()}`)
    .trim()
    .replace(/[/\\]+/g, '-')
    .replace(/\.\.+/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
  const nonEmpty = base.length > 0 ? base : `portolan-resume-${Date.now()}`
  return nonEmpty.toLowerCase().endsWith('.pdf') ? nonEmpty : `${nonEmpty}.pdf`
}

export function resolveSafeResumeExportPath(profileDataRoot: string, fileName?: string): string {
  const exportsDir = path.resolve(profileDataRoot, 'exports', 'resumes')
  const safeName = sanitizeResumePdfFileName(fileName)
  const targetPath = path.resolve(exportsDir, safeName)
  if (!isPathContained(targetPath, exportsDir)) {
    throw new Error('PATH_TRAVERSAL_BLOCKED: Resume export path escapes profile exports directory')
  }
  return targetPath
}

async function renderHtmlToPdfViaElectron(html: string): Promise<Buffer> {
  const electron = await import('electron')
  const BrowserWindowCtor = electron.BrowserWindow
  if (!BrowserWindowCtor) {
    throw new Error('ELECTRON_UNAVAILABLE: BrowserWindow is not available in this runtime')
  }

  const win = new BrowserWindowCtor({
    show: false,
    width: 850,
    height: 1100,
    webPreferences: {
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
    },
  })

  try {
    const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`
    await win.loadURL(dataUrl)
    const pdfBuffer = await win.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      preferCSSPageSize: false,
    })
    return Buffer.from(pdfBuffer)
  } finally {
    try {
      if (!win.isDestroyed()) {
        win.destroy()
      }
    } catch {}
  }
}

export async function extractPdfTextForVerification(
  pdfInput: Uint8Array | Buffer | string
): Promise<PdfTextVerificationResult> {
  const rawBytes = typeof pdfInput === 'string' ? readFileSync(pdfInput) : pdfInput
  const dataArray = new Uint8Array(
    rawBytes.buffer.slice(rawBytes.byteOffset, rawBytes.byteOffset + rawBytes.byteLength)
  )

  const header = Buffer.from(dataArray.subarray(0, 16)).toString('ascii')
  if (!header.includes('%PDF-')) {
    throw new Error('INVALID_PDF_BUFFER: Missing %PDF- header')
  }

  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const loadingTask = pdfjs.getDocument({
    data: dataArray,
    useSystemFonts: true,
    disableFontFace: true,
    isEvalSupported: false,
    useWorkerFetch: false,
  })

  let doc: any = null
  try {
    doc = await loadingTask.promise
    const pageCount = Number(doc.numPages || 0)
    const pageTexts: string[] = []
    for (let i = 1; i <= pageCount; i += 1) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      const items = Array.isArray(content?.items) ? content.items : []
      const text = items
        .map((item: any) => (typeof item?.str === 'string' ? item.str : ''))
        .filter(Boolean)
        .join(' ')
      pageTexts.push(text)
    }
    const combined = pageTexts.join('\n').trim()
    return {
      text: combined,
      pageCount,
      hasSelectableText: combined.length > 0,
    }
  } finally {
    try {
      await doc?.destroy?.()
    } catch {}
    try {
      await loadingTask?.destroy?.()
    } catch {}
  }
}

export async function exportResumeToPdf(
  options: ResumePdfExportOptions
): Promise<ResumePdfExportResult> {
  const targetPath = resolveSafeResumeExportPath(options.profileDataRoot, options.fileName)
  mkdirSync(path.dirname(targetPath), { recursive: true })

  const pdfBytes = options.renderPdfBuffer
    ? await options.renderPdfBuffer(options.html)
    : await renderHtmlToPdfViaElectron(options.html)

  const buffer = Buffer.isBuffer(pdfBytes) ? pdfBytes : Buffer.from(pdfBytes)
  writeFileSync(targetPath, buffer)

  const verification = await extractPdfTextForVerification(buffer)
  return {
    filePath: targetPath,
    byteLength: buffer.byteLength,
    verification,
  }
}
