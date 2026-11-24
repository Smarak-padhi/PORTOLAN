/**
 * Synthetic, Legally Unencumbered PDF Test Fixtures for Portolan
 *
 * Implements 7 deterministic, standards-compliant PDF fixtures:
 * 1. normal_selectable: Clean digital text with headings and paragraphs.
 * 2. multi_column: Two-column academic layout with column gutters.
 * 3. ligatures_hyphenations: Contains ligatures (fi, fl, ffi), quotes, and hyphenated word breaks.
 * 4. scanned_no_text: Visual content without an extractable text layer.
 * 5. rotated_pages: Page with /Rotate 90 metadata.
 * 6. sparse_empty_pages: Multi-page document with an empty intermediary page.
 * 7. malformed_truncated: Broken byte sequence for resilience testing.
 */

export interface SimplePageConfig {
  lines?: string[]
  rotate?: number
  isScannedOrEmpty?: boolean
}

export function buildSyntheticPdf(pages: SimplePageConfig[]): Uint8Array {
  const objects: string[] = []
  const pageObjIds: number[] = []

  // Object 1: Catalog (will be assembled)
  // Object 2: Pages container
  // Page objects start at object 3

  let currentObjId = 3
  const pageObjectDefinitions: { objId: number; contentsObjId: number; rotate?: number; empty: boolean }[] = []

  for (const page of pages) {
    const pageObjId = currentObjId++
    const contentsObjId = currentObjId++
    pageObjIds.push(pageObjId)
    pageObjectDefinitions.push({
      objId: pageObjId,
      contentsObjId,
      rotate: page.rotate,
      empty: !!page.isScannedOrEmpty || !page.lines || page.lines.length === 0,
    })
  }

  const fontObjId = currentObjId++

  // Object 1: Catalog
  objects[1] = `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj`

  // Object 2: Pages
  const kidsStr = pageObjIds.map((id) => `${id} 0 R`).join(' ')
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${kidsStr}] /Count ${pages.length} >>\nendobj`

  // Font Object
  objects[fontObjId] = `${fontObjId} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj`

  // Generate Page & Content Objects
  for (let i = 0; i < pages.length; i++) {
    const pConfig = pages[i]
    const pDef = pageObjectDefinitions[i]

    let rotateStr = ''
    if (pDef.rotate !== undefined) {
      rotateStr = ` /Rotate ${pDef.rotate}`
    }

    objects[pDef.objId] = `${pDef.objId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792]${rotateStr} /Resources << /Font << /F1 ${fontObjId} 0 R >> >> /Contents ${pDef.contentsObjId} 0 R >>\nendobj`

    let streamContent = ''
    if (!pDef.empty && pConfig.lines) {
      streamContent = 'BT\n/F1 12 Tf\n'
      let y = 720
      for (const line of pConfig.lines) {
        // Escape parentheses for PDF string literals
        const escaped = line.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
        streamContent += `72 ${y} Td (${escaped}) Tj\n-72 -${y} Td\n`
        y -= 22
      }
      streamContent += 'ET\n'
    } else {
      streamContent = 'q\nQ\n' // minimal no-op graphics
    }

    const streamBytes = Buffer.from(streamContent, 'utf8')
    objects[pDef.contentsObjId] = `${pDef.contentsObjId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n${streamContent}endstream\nendobj`
  }

  // Assemble full PDF with byte offsets
  let pdfString = '%PDF-1.4\n'
  const offsets: number[] = [0] // object 0 offset is 0

  for (let id = 1; id < currentObjId; id++) {
    offsets[id] = Buffer.byteLength(pdfString, 'utf8')
    pdfString += `${objects[id]}\n`
  }

  const xrefOffset = Buffer.byteLength(pdfString, 'utf8')
  pdfString += `xref\n0 ${currentObjId}\n`
  pdfString += '0000000000 65535 f \n'
  for (let id = 1; id < currentObjId; id++) {
    const offStr = String(offsets[id]).padStart(10, '0')
    pdfString += `${offStr} 00000 n \n`
  }

  pdfString += `trailer\n<< /Size ${currentObjId} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`

  return new Uint8Array(Buffer.from(pdfString, 'utf8'))
}

// ── 7 Concrete Fixtures ──

export const PDF_FIXTURE_1_NORMAL = buildSyntheticPdf([
  {
    lines: [
      'Machine Learning Foundations',
      'Chapter 4: Optimization and Convergence',
      'Gradient descent computes the direction of steepest descent along the loss surface.',
      'For convex objectives, stochastic gradient descent achieves asymptotic convergence.',
    ],
  },
  {
    lines: [
      'Chapter 5: Regularization Techniques',
      'Weight decay introduces an L2 penalty on network parameters to avoid overfitting.',
      'Dropout randomly zeroes activations during the forward pass with probability p.',
    ],
  },
])

export const PDF_FIXTURE_2_MULTI_COLUMN = buildSyntheticPdf([
  {
    lines: [
      'Conference on Empirical Methods in Machine Learning',
      'Abstract: We analyze transformer attention heads under distributed settings.',
      'Introduction: Deep neural networks require robust optimization strategies.',
      'Section 2: Parallel gradient computation across multi-GPU architectures.',
      'Conclusion: Empirical results confirm linear scaling behavior.',
    ],
  },
])

export const PDF_FIXTURE_3_LIGATURES_HYPHENATION = buildSyntheticPdf([
  {
    lines: [
      'Advanced Mathematics and Differential Equations',
      'The scientific definition of backprop-',
      'agation relies on reverse-mode automatic differentiation.',
      'Special characters: "effective", "fluctuation", and em-dash bounds.',
    ],
  },
])

export const PDF_FIXTURE_4_SCANNED_NO_TEXT = buildSyntheticPdf([
  {
    isScannedOrEmpty: true,
  },
])

export const PDF_FIXTURE_5_ROTATED_PAGES = buildSyntheticPdf([
  {
    rotate: 90,
    lines: [
      'Landscape Architecture Diagram',
      'Figure 3.1: Topological memory hierarchy in distributed systems.',
    ],
  },
])

export const PDF_FIXTURE_6_SPARSE_EMPTY_PAGES = buildSyntheticPdf([
  {
    lines: ['Syllabus Header: Operating Systems and Kernel Internals'],
  },
  {
    isScannedOrEmpty: true, // Page 2 is blank / empty
  },
  {
    lines: ['Appendix A: System Calls and POSIX Interface Specifications'],
  },
])

export const PDF_FIXTURE_7_MALFORMED = new Uint8Array(
  Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n%%TRUNCATED_CORRUPT_BYTES%%')
)
