/**
 * G3-PERSONAL-ACADEMIC-ENVIRONMENT-001
 * Read-only Academic Coursework & Environment Discovery Service
 *
 * Discovers candidate academic coursework folders on the user's filesystem
 * (e.g. Desktop, Documents) without modifying or copying any files.
 * Extracts candidate academic subjects, course codes, titles, syllabus handouts,
 * lecture notes, lab assignments, and past papers.
 */

import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { createHash } from 'node:crypto'

export interface AcademicCategories {
  readonly hasSyllabus: boolean
  readonly hasAssignments: boolean
  readonly hasNotes: boolean
  readonly hasLabs: boolean
  readonly hasQuestionPapers: boolean
}

export interface DiscoveredAcademicSubject {
  readonly id: string
  readonly code: string
  readonly title: string
  readonly term?: string
  readonly department?: string
  readonly folderPath: string
  readonly syllabusPath?: string
  readonly fileCount: number
  readonly pdfCount: number
  readonly notesCount: number
  readonly codeCount: number
  readonly confidence: 'high' | 'medium' | 'low'
  readonly sampleFiles: readonly string[]
  readonly detectedCategories: AcademicCategories
}

interface KnownSubjectMeta {
  readonly code: string
  readonly title: string
  readonly department: string
}

const KNOWN_SUBJECT_MAP: Record<string, KnownSubjectMeta> = {
  aad: { code: 'CSE 2631', title: 'Algorithms Analysis and Design', department: 'CSE' },
  aad1: { code: 'CSE 2631', title: 'Algorithms Analysis and Design 1', department: 'CSE' },
  ad1: { code: 'CSE 2631', title: 'Algorithms Analysis and Design 1', department: 'CSE' },
  ai: { code: 'AI', title: 'A First Course in Artificial Intelligence', department: 'CSE' },
  mcsd: { code: 'MCSD', title: 'Memory & Computing Systems Design', department: 'CSE' },
  dbms: { code: 'DBMS', title: 'Database Management Systems', department: 'CSE' },
  computer_networks: { code: 'CN', title: 'Computer Networks', department: 'CSE' },
  cn: { code: 'CN', title: 'Computer Networks', department: 'CSE' },
  digital_logic: { code: 'DL', title: 'Digital Logic Design', department: 'CSE' },
  dl: { code: 'DL', title: 'Digital Logic Design', department: 'CSE' },
  dsw_python: { code: 'DSW', title: 'Data Science with Python', department: 'CSE' },
  dsw: { code: 'DSW', title: 'Data Science with Python', department: 'CSE' },
  probability_and_statistics: { code: 'PS', title: 'Probability and Statistics', department: 'MATH' },
  operating_systems: { code: 'OS', title: 'Operating Systems', department: 'CSE' },
  os: { code: 'OS', title: 'Operating Systems', department: 'CSE' },
  software_engineering: { code: 'SE', title: 'Software Engineering', department: 'CSE' },
}

const IGNORED_FOLDER_PATTERNS = [
  /^\./,
  /^node_modules$/i,
  /^dist$/i,
  /^build$/i,
  /^out$/i,
  /^temp$/i,
  /^tmp$/i,
  /^new folder/i,
  /^custom office templates$/i,
  /^chatgpt$/i,
  /^cline$/i,
  /^codex$/i,
  /^qoder$/i,
  /^anaconda_projects$/i,
]

function toTitleCase(str: string): string {
  return str
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => {
      const lower = word.toLowerCase()
      if (['and', 'of', 'in', 'the', 'a', 'an', 'for', 'with', 'by'].includes(lower)) {
        return lower
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    })
    .join(' ')
}

/**
 * Extracts academic code and title from folder name or file contents.
 */
export function extractSubjectMetadata(
  folderName: string,
  sampleFiles: string[]
): { code: string; title: string; department?: string; confidence: 'high' | 'medium' | 'low' } | null {
  const normalized = folderName.trim().toLowerCase()

  // 1. Check exact known map
  const cleanKey = normalized.replace(/^[\(\[]|[\)\]]$/g, '').replace(/[\s-]+/g, '_')
  if (KNOWN_SUBJECT_MAP[cleanKey]) {
    const meta = KNOWN_SUBJECT_MAP[cleanKey]
    return { ...meta, confidence: 'high' }
  }

  // Check prefix / suffix in known map
  for (const [key, meta] of Object.entries(KNOWN_SUBJECT_MAP)) {
    if (cleanKey.includes(key) && cleanKey.length < key.length + 10) {
      return { ...meta, confidence: 'high' }
    }
  }

  // 2. Pattern: "(AAD) ALGORITHMS ANALYSIS AND DESIGN" or "(AI) ..."
  const parenMatch = folderName.match(/^\(([A-Za-z0-9\s_-]+)\)\s*(.+)$/)
  if (parenMatch) {
    const code = parenMatch[1].trim().toUpperCase()
    const rawTitle = parenMatch[2].trim()
    const title = toTitleCase(rawTitle)
    return {
      code,
      title,
      department: 'CSE',
      confidence: 'high',
    }
  }

  // 3. Pattern: "CSE2631-- (AD1) Algorithms Analysis and Design 1"
  const cseMatch = folderName.match(/((?:CSE|CS|ECE|MATH)\s*\d+)/i)
  if (cseMatch) {
    const code = cseMatch[1].replace(/([A-Za-z]+)(\d+)/, '$1 $2').replace(/\s+/g, ' ').toUpperCase()
    let rawTitle = folderName.replace(cseMatch[0], '').replace(/^[\s-:–—]+/, '').trim()
    const subParen = rawTitle.match(/^\(([A-Za-z0-9\s_-]+)\)\s*(.+)$/)
    if (subParen) {
      rawTitle = subParen[2].trim()
    }
    const title = toTitleCase(rawTitle) || code
    return {
      code,
      title,
      department: code.split(' ')[0],
      confidence: 'high',
    }
  }

  // 4. Check if sample files reveal course code (e.g. "LESSION PLAN--AAD1--CSE 2631.pdf")
  for (const file of sampleFiles) {
    const fileCse = file.match(/((?:CSE|CS|ECE|MATH)\s*\d+)/i)
    if (fileCse) {
      const code = fileCse[1].replace(/([A-Za-z]+)(\d+)/, '$1 $2').replace(/\s+/g, ' ').toUpperCase()
      return {
        code,
        title: toTitleCase(folderName),
        department: code.split(' ')[0],
        confidence: 'high',
      }
    }
  }

  // 5. Academic keywords in folder name
  const academicWords = [
    'algorithms',
    'artificial intelligence',
    'networks',
    'database',
    'architecture',
    'systems',
    'statistics',
    'calculus',
    'discrete',
    'compiler',
    'graphics',
  ]
  for (const kw of academicWords) {
    if (normalized.includes(kw)) {
      const parts = folderName.split(/[\s_-]+/)
      const code = parts[0].length <= 5 ? parts[0].toUpperCase() : kw.slice(0, 3).toUpperCase()
      return {
        code,
        title: toTitleCase(folderName),
        department: 'CSE',
        confidence: 'medium',
      }
    }
  }

  return null
}

/**
 * Inspects a folder shallowly (depth <= 2) to collect file statistics and categories.
 */
function scanFolderShallow(
  folderPath: string,
  maxFiles = 100
): {
  fileCount: number
  pdfCount: number
  notesCount: number
  codeCount: number
  sampleFiles: string[]
  syllabusPath?: string
  categories: AcademicCategories
} {
  let fileCount = 0
  let pdfCount = 0
  let notesCount = 0
  let codeCount = 0
  const sampleFiles: string[] = []
  let syllabusPath: string | undefined

  let hasSyllabus = false
  let hasAssignments = false
  let hasNotes = false
  let hasLabs = false
  let hasQuestionPapers = false

  const queue: { dir: string; depth: number }[] = [{ dir: folderPath, depth: 0 }]

  while (queue.length > 0 && fileCount < maxFiles) {
    const { dir, depth } = queue.shift()!
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      continue
    }

    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      const fullPath = path.join(dir, entry.name)

      if (entry.isDirectory()) {
        const lowerName = entry.name.toLowerCase()
        if (lowerName.includes('assign') || lowerName.includes('homework')) hasAssignments = true
        if (lowerName.includes('note') || lowerName.includes('lecture') || lowerName.includes('ppt')) hasNotes = true
        if (lowerName.includes('lab') || lowerName.includes('code') || lowerName.includes('simulator')) hasLabs = true
        if (lowerName.includes('pyq') || lowerName.includes('midsem') || lowerName.includes('exam')) hasQuestionPapers = true

        if (depth < 2) {
          queue.push({ dir: fullPath, depth: depth + 1 })
        }
      } else if (entry.isFile()) {
        fileCount++
        const ext = path.extname(entry.name).toLowerCase()
        const lowerName = entry.name.toLowerCase()

        if (sampleFiles.length < 10) {
          sampleFiles.push(entry.name)
        }

        if (ext === '.pdf') {
          pdfCount++
        } else if (['.md', '.txt', '.docx', '.doc', '.rtf'].includes(ext)) {
          notesCount++
        } else if (['.py', '.c', '.cpp', '.java', '.ipynb', '.sql', '.js', '.ts'].includes(ext)) {
          codeCount++
        }

        // Category signals
        if (
          !hasSyllabus &&
          (lowerName.includes('lesson plan') ||
            lowerName.includes('course handout') ||
            lowerName.includes('syllabus') ||
            lowerName.includes('curriculum'))
        ) {
          hasSyllabus = true
          syllabusPath = fullPath
        }

        if (lowerName.includes('assign') || lowerName.includes('homework')) hasAssignments = true
        if (lowerName.includes('note') || lowerName.includes('lecture') || lowerName.includes('ppt') || lowerName.includes('slide')) hasNotes = true
        if (lowerName.includes('lab') || lowerName.includes('code') || lowerName.includes('simulator') || ext === '.ipynb') hasLabs = true
        if (lowerName.includes('pyq') || lowerName.includes('midsem') || lowerName.includes('question pattern') || lowerName.includes('exam')) hasQuestionPapers = true
      }
    }
  }

  return {
    fileCount,
    pdfCount,
    notesCount,
    codeCount,
    sampleFiles,
    syllabusPath,
    categories: {
      hasSyllabus,
      hasAssignments,
      hasNotes,
      hasLabs,
      hasQuestionPapers,
    },
  }
}

/**
 * Discovers academic coursework folders across local roots.
 */
export async function discoverAcademicSubjects(
  customRoots?: string[]
): Promise<DiscoveredAcademicSubject[]> {
  const rootsToScan: string[] = []

  if (customRoots && customRoots.length > 0) {
    rootsToScan.push(...customRoots.filter((r) => fs.existsSync(r)))
  } else {
    const home = os.homedir()
    const desktop = path.join(home, 'Desktop')
    const documents = path.join(home, 'Documents')
    if (fs.existsSync(desktop)) rootsToScan.push(desktop)
    if (fs.existsSync(documents)) rootsToScan.push(documents)
  }

  const discoveredMap = new Map<string, DiscoveredAcademicSubject>()

  for (const root of rootsToScan) {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(root, { withFileTypes: true })
    } catch {
      continue
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const folderName = entry.name
      if (IGNORED_FOLDER_PATTERNS.some((p) => p.test(folderName))) continue

      const folderPath = path.join(root, folderName)
      const stats = scanFolderShallow(folderPath)

      // Skip folders with 0 files
      if (stats.fileCount === 0) continue

      const meta = extractSubjectMetadata(folderName, stats.sampleFiles)
      if (!meta) continue

      // Unique ID deterministic by folder path
      const id = createHash('sha256').update(folderPath.toLowerCase()).digest('hex').slice(0, 16)

      // Check confidence boost
      let confidence = meta.confidence
      if (stats.categories.hasSyllabus || (stats.categories.hasAssignments && stats.categories.hasNotes)) {
        confidence = 'high'
      }

      // Avoid duplicates: if code already discovered, prefer the one with higher fileCount / syllabus
      const existing = Array.from(discoveredMap.values()).find(
        (d) => d.code === meta.code || d.title.toLowerCase() === meta.title.toLowerCase()
      )

      if (existing) {
        if (stats.syllabusPath && !existing.syllabusPath) {
          discoveredMap.delete(existing.id)
        } else if (stats.fileCount > existing.fileCount) {
          discoveredMap.delete(existing.id)
        } else {
          continue
        }
      }

      discoveredMap.set(id, {
        id,
        code: meta.code,
        title: meta.title,
        term: 'Semester 5 (2026-2027)',
        department: meta.department || 'CSE',
        folderPath,
        syllabusPath: stats.syllabusPath,
        fileCount: stats.fileCount,
        pdfCount: stats.pdfCount,
        notesCount: stats.notesCount,
        codeCount: stats.codeCount,
        confidence,
        sampleFiles: stats.sampleFiles,
        detectedCategories: stats.categories,
      })
    }
  }

  // Return sorted: high confidence first, then by code
  return Array.from(discoveredMap.values()).sort((a, b) => {
    if (a.confidence !== b.confidence) {
      if (a.confidence === 'high') return -1
      if (b.confidence === 'high') return 1
      if (a.confidence === 'medium') return -1
      return 1
    }
    return a.code.localeCompare(b.code)
  })
}
