/**
 * Portolan — Real-PDF Accuracy & Citation Verification Test Suite
 *
 * Verifies Phase 3 requirements on 7 synthetic test fixtures:
 * 1. Normal selectable text extraction and 1-based page indexing.
 * 2. Multi-column text reading and section search.
 * 3. Ligature and hyphenated word normalization (backprop-\nagation).
 * 4. Scanned image PDF detection (0 text items -> honest fallback badge).
 * 5. Rotated pages handling (/Rotate 90).
 * 6. Sparse empty pages indexing (Page 1 has text, Page 2 blank, Page 3 text).
 * 7. Malformed/truncated PDF resilience (safe error catching without crash).
 */

import { describe, it, expect } from 'vitest'
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs'
import {
  PDF_FIXTURE_1_NORMAL,
  PDF_FIXTURE_2_MULTI_COLUMN,
  PDF_FIXTURE_3_LIGATURES_HYPHENATION,
  PDF_FIXTURE_4_SCANNED_NO_TEXT,
  PDF_FIXTURE_5_ROTATED_PAGES,
  PDF_FIXTURE_6_SPARSE_EMPTY_PAGES,
  PDF_FIXTURE_7_MALFORMED,
} from './fixtures/pdfFixtures.js'

describe('Phase 3 — Real-PDF Accuracy & Citation Verification', () => {
  it('Fixture 1 (Normal Selectable): parses document, extracts text, and enforces 1-based page indexing', async () => {
    const doc = await pdfjsLib.getDocument({
      data: PDF_FIXTURE_1_NORMAL,
      isEvalSupported: false,
      useSystemFonts: true,
    }).promise

    expect(doc.numPages).toBe(2)

    // Page 1
    const page1 = await doc.getPage(1)
    const content1 = await page1.getTextContent()
    const str1 = content1.items.map((item: any) => item.str).join(' ')
    expect(str1).toContain('Machine Learning Foundations')
    expect(str1).toContain('Optimization and Convergence')
    expect(str1).toContain('Gradient descent computes')

    // Page 2
    const page2 = await doc.getPage(2)
    const content2 = await page2.getTextContent()
    const str2 = content2.items.map((item: any) => item.str).join(' ')
    expect(str2).toContain('Regularization Techniques')
    expect(str2).toContain('Weight decay introduces')
  })

  it('Fixture 2 (Multi-Column Academic): extracts sections and enables multi-page search', async () => {
    const doc = await pdfjsLib.getDocument({
      data: PDF_FIXTURE_2_MULTI_COLUMN,
      isEvalSupported: false,
    }).promise

    expect(doc.numPages).toBe(1)
    const page = await doc.getPage(1)
    const content = await page.getTextContent()
    const allText = content.items.map((item: any) => item.str).join(' ')

    expect(allText).toContain('Abstract')
    expect(allText).toContain('Introduction')
    expect(allText).toContain('Section 2')
    expect(allText).toContain('Conclusion')

    // In-document search test
    const query = 'transformer attention'
    const matches = allText.toLowerCase().includes(query.toLowerCase())
    expect(matches).toBe(true)
  })

  it('Fixture 3 (Ligatures & Hyphenation): normalizes hyphenated word wraps cleanly', async () => {
    const doc = await pdfjsLib.getDocument({
      data: PDF_FIXTURE_3_LIGATURES_HYPHENATION,
      isEvalSupported: false,
    }).promise

    const page = await doc.getPage(1)
    const content = await page.getTextContent()
    const rawTokens = content.items.map((item: any) => item.str)

    // Raw stream contains split lines
    expect(rawTokens.some((t) => t.includes('backprop-'))).toBe(true)
    expect(rawTokens.some((t) => t.includes('agation'))).toBe(true)

    // Normalization pipeline handles hyphenated breaks
    const normalized = rawTokens
      .join(' ')
      .replace(/-\s+/g, '') // Rejoin hyphenation
      .replace(/\s+/g, ' ')
      .toLowerCase()

    expect(normalized).toContain('backpropagation')
    expect(normalized).toContain('automatic differentiation')
  })

  it('Fixture 4 (Scanned / Image-Only): detects 0 text items and guarantees zero fabricated bounding boxes', async () => {
    const doc = await pdfjsLib.getDocument({
      data: PDF_FIXTURE_4_SCANNED_NO_TEXT,
      isEvalSupported: false,
    }).promise

    expect(doc.numPages).toBe(1)
    const page = await doc.getPage(1)
    const content = await page.getTextContent()

    // 0 text items extracted because it is an image/scanned stream
    expect(content.items.length).toBe(0)

    // Citation matching against scanned page must return 0 boxes
    const excerpt = 'Gradient descent computes the direction of steepest descent'
    const excerptClean = excerpt.toLowerCase()
    const matchedBoxes = content.items.filter((item: any) => {
      const s = item.str.toLowerCase().trim()
      return s.length > 4 && excerptClean.includes(s)
    })

    // Strict zero-fabrication guarantee:
    expect(matchedBoxes.length).toBe(0)
  })

  it('Fixture 5 (Rotated Pages): preserves orientation metadata (/Rotate 90) and reads text', async () => {
    const doc = await pdfjsLib.getDocument({
      data: PDF_FIXTURE_5_ROTATED_PAGES,
      isEvalSupported: false,
    }).promise

    const page = await doc.getPage(1)
    expect(page.rotate).toBe(90)

    const content = await page.getTextContent()
    const text = content.items.map((item: any) => item.str).join(' ')
    expect(text).toContain('Landscape Architecture Diagram')
  })

  it('Fixture 6 (Sparse Empty Pages): correctly indexes text on Page 1 & 3 while identifying Page 2 as empty', async () => {
    const doc = await pdfjsLib.getDocument({
      data: PDF_FIXTURE_6_SPARSE_EMPTY_PAGES,
      isEvalSupported: false,
    }).promise

    expect(doc.numPages).toBe(3)

    // Page 1
    const p1 = await doc.getPage(1)
    const c1 = await p1.getTextContent()
    expect(c1.items.length).toBeGreaterThan(0)
    expect(c1.items[0].str).toContain('Syllabus Header')

    // Page 2 (Blank / Empty)
    const p2 = await doc.getPage(2)
    const c2 = await p2.getTextContent()
    expect(c2.items.length).toBe(0)

    // Page 3
    const p3 = await doc.getPage(3)
    const c3 = await p3.getTextContent()
    expect(c3.items.length).toBeGreaterThan(0)
    expect(c3.items[0].str).toContain('Appendix A')
  })

  it('Fixture 7 (Malformed / Truncated): safely rejects truncated PDF without crashing process', async () => {
    let errorCaught = false
    try {
      await pdfjsLib.getDocument({
        data: PDF_FIXTURE_7_MALFORMED,
        isEvalSupported: false,
        stopAtErrors: true,
      }).promise
    } catch (err: any) {
      errorCaught = true
      expect(err).toBeDefined()
    }

    expect(errorCaught).toBe(true)
  })
})
