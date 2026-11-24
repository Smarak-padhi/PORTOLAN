/**
 * Helper to construct synthetic PDF binary buffers for unit and integration testing.
 */

export function createMinimalPdf(text: string): Buffer {
  const streamContent = `BT\n/F1 14 Tf\n72 712 Td\n(${text.replace(/[()\\]/g, '\\$&')}) Tj\nET`
  const streamLength = Buffer.byteLength(streamContent, 'utf-8')

  const pdf = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>
endobj
4 0 obj
<< /Length ${streamLength} >>
stream
${streamContent}
endstream
endobj
5 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>
endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000227 00000 n 
0000000300 00000 n 
trailer
<< /Size 6 /Root 1 0 R >>
startxref
380
%%EOF`

  return Buffer.from(pdf, 'latin1')
}

export function createMultiPagePdf(page1Text: string, page2Text: string): Buffer {
  const stream1 = `BT\n/F1 14 Tf\n72 712 Td\n(${page1Text.replace(/[()\\]/g, '\\$&')}) Tj\nET`
  const stream2 = `BT\n/F1 14 Tf\n72 712 Td\n(${page2Text.replace(/[()\\]/g, '\\$&')}) Tj\nET`

  const len1 = Buffer.byteLength(stream1, 'utf-8')
  const len2 = Buffer.byteLength(stream2, 'utf-8')

  const pdf = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>
endobj
4 0 obj
<< /Length ${len1} >>
stream
${stream1}
endstream
endobj
5 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>
endobj
6 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 7 0 R /Resources << /Font << /F1 5 0 R >> >> >>
endobj
7 0 obj
<< /Length ${len2} >>
stream
${stream2}
endstream
endobj
xref
0 8
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000123 00000 n 
0000000235 00000 n 
0000000320 00000 n 
0000000400 00000 n 
0000000512 00000 n 
trailer
<< /Size 8 /Root 1 0 R >>
startxref
600
%%EOF`

  return Buffer.from(pdf, 'latin1')
}

export function createEmptyTextPdf(): Buffer {
  // A PDF that has a valid page structure but NO text in its content stream
  const streamContent = ''
  const pdf = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << >> >>
endobj
4 0 obj
<< /Length 0 >>
stream
endstream
endobj
xref
0 5
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000201 00000 n 
trailer
<< /Size 5 /Root 1 0 R >>
startxref
260
%%EOF`

  return Buffer.from(pdf, 'latin1')
}
