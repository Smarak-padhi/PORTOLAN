/**
 * Portolan Project Studio — Read-Only Repository Intelligence (Slice D)
 *
 * Strictly read-only local repository indexer:
 * - Enforces isPathContained + fs.realpathSync (symlink/junction escape prevention)
 * - Excludes secrets, credentials, .env, node_modules, and build artifacts
 * - Enforces file size, total byte, depth, and file count limits + AbortSignal cancellation
 * - Never executes code, installs dependencies, or invokes Git hooks/CLI
 * - Distinguishes VERIFIED_FACT from HEURISTIC_INTERPRETATION
 */

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { isPathContained } from '@gravitas/core'
import type {
  RepoComponent,
  RepoFactConfidence,
  RepoGitMetadata,
  RepoIndexSummary,
  RepoManifestSummary,
  RepoSymbol,
} from '@portolan/domain'

export interface RepoScanOptions {
  readonly maxFiles?: number
  readonly maxFileBytes?: number
  readonly maxTotalBytes?: number
  readonly maxDepth?: number
  readonly signal?: AbortSignal
}

const DEFAULT_MAX_FILES = 1500
const DEFAULT_MAX_FILE_BYTES = 256 * 1024
const DEFAULT_MAX_TOTAL_BYTES = 8 * 1024 * 1024
const DEFAULT_MAX_DEPTH = 8

const EXCLUDED_DIRS = new Set([
  'node_modules',
  '.git',
  '.ssh',
  '.aws',
  '.gnupg',
  '.kube',
  '.terraform',
  'dist',
  'build',
  'out',
  'target',
  '__pycache__',
  '.venv',
  'venv',
  'env',
  '.next',
  '.nuxt',
  '.cache',
  'coverage',
  '.turbo',
  '.parcel-cache',
])

const LANGUAGE_BY_EXT: Record<string, string> = {
  '.ts': 'TypeScript',
  '.tsx': 'TypeScript',
  '.mts': 'TypeScript',
  '.cts': 'TypeScript',
  '.js': 'JavaScript',
  '.jsx': 'JavaScript',
  '.mjs': 'JavaScript',
  '.cjs': 'JavaScript',
  '.py': 'Python',
  '.rs': 'Rust',
  '.go': 'Go',
  '.c': 'C',
  '.h': 'C/C++',
  '.cpp': 'C++',
  '.hpp': 'C++',
  '.java': 'Java',
  '.cs': 'C#',
  '.sql': 'SQL',
  '.md': 'Markdown',
  '.json': 'JSON',
  '.toml': 'TOML',
  '.yaml': 'YAML',
  '.yml': 'YAML',
  '.html': 'HTML',
  '.css': 'CSS',
}

export function isSensitiveFileName(fileName: string): boolean {
  const lower = fileName.toLowerCase()
  if (lower === '.env' || lower.startsWith('.env.')) return true
  if (lower === '.npmrc' || lower === '.pypirc' || lower === '.netrc' || lower === '.htpasswd') return true
  if (
    lower.endsWith('.pem') ||
    lower.endsWith('.key') ||
    lower.endsWith('.p12') ||
    lower.endsWith('.pfx') ||
    lower.endsWith('.jks') ||
    lower.endsWith('.p8') ||
    lower.endsWith('.keystore')
  ) {
    return true
  }
  if (
    lower.startsWith('id_rsa') ||
    lower.startsWith('id_ed25519') ||
    lower.startsWith('id_dsa') ||
    lower.startsWith('id_ecdsa') ||
    lower.startsWith('service-account') ||
    lower.startsWith('auth_token') ||
    lower.startsWith('access_token') ||
    lower.startsWith('refresh_token') ||
    lower.includes('secret') ||
    lower.includes('credential') ||
    lower.includes('private_key')
  ) {
    return true
  }
  return false
}

function readGitMetadataReadOnly(realRoot: string): RepoGitMetadata {
  const gitDir = path.join(realRoot, '.git')
  if (!fs.existsSync(gitDir) || !isPathContained(gitDir, realRoot)) {
    return { isGitRepo: false }
  }
  try {
    const realGitDir = fs.realpathSync(gitDir)
    if (!isPathContained(realGitDir, realRoot)) {
      return { isGitRepo: false }
    }
    const headPath = path.join(realGitDir, 'HEAD')
    if (!fs.existsSync(headPath) || !isPathContained(headPath, realGitDir)) {
      return { isGitRepo: true }
    }
    const headRaw = fs.readFileSync(headPath, 'utf8').trim()
    if (headRaw.startsWith('ref: ')) {
      const refRel = headRaw.slice(5).trim()
      const branch = refRel.replace(/^refs\/heads\//, '')
      const refFull = path.join(realGitDir, refRel)
      let headCommit: string | undefined
      if (isPathContained(refFull, realGitDir) && fs.existsSync(refFull)) {
        headCommit = fs.readFileSync(refFull, 'utf8').trim().slice(0, 12)
      }
      return { isGitRepo: true, branch, headCommit }
    }
    return { isGitRepo: true, headCommit: headRaw.slice(0, 12) }
  } catch {
    return { isGitRepo: true }
  }
}

function extractSymbolsFromText(relPath: string, content: string): RepoSymbol[] {
  const symbols: RepoSymbol[] = []
  const lines = content.split(/\r?\n/)
  const maxLines = Math.min(lines.length, 600)

  for (let i = 0; i < maxLines; i++) {
    const line = lines[i]
    const lineNum = i + 1

    const fnMatch = line.match(/^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_][A-Za-z0-9_]*)/)
    if (fnMatch) {
      symbols.push({ name: fnMatch[1], kind: 'FUNCTION', filePath: relPath, line: lineNum })
      continue
    }

    const pyDefMatch = line.match(/^\s*(?:async\s+)?def\s+([A-Za-z_][A-Za-z0-9_]*)/)
    if (pyDefMatch) {
      symbols.push({ name: pyDefMatch[1], kind: 'FUNCTION', filePath: relPath, line: lineNum })
      continue
    }

    const classMatch = line.match(/^\s*(?:export\s+)?class\s+([A-Za-z_][A-Za-z0-9_]*)/)
    if (classMatch) {
      symbols.push({ name: classMatch[1], kind: 'CLASS', filePath: relPath, line: lineNum })
      continue
    }

    const ifaceMatch = line.match(/^\s*(?:export\s+)?interface\s+([A-Za-z_][A-Za-z0-9_]*)/)
    if (ifaceMatch) {
      symbols.push({ name: ifaceMatch[1], kind: 'INTERFACE', filePath: relPath, line: lineNum })
      continue
    }

    if (symbols.length >= 25) break
  }

  return symbols
}

function parseManifest(relPath: string, fileName: string, content: string): RepoManifestSummary | null {
  if (fileName === 'package.json') {
    try {
      const parsed = JSON.parse(content) as {
        dependencies?: Record<string, string>
        devDependencies?: Record<string, string>
      }
      return {
        filePath: relPath,
        kind: 'npm/package.json',
        dependencies: Object.keys(parsed.dependencies ?? {}),
        devDependencies: Object.keys(parsed.devDependencies ?? {}),
      }
    } catch {
      return null
    }
  }

  if (fileName === 'requirements.txt') {
    const deps = content
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'))
      .map((l) => l.split(/[=<>!~[]/)[0].trim())
      .filter(Boolean)
    return {
      filePath: relPath,
      kind: 'pip/requirements.txt',
      dependencies: deps,
      devDependencies: [],
    }
  }

  if (fileName === 'pyproject.toml') {
    const deps = Array.from(content.matchAll(/["']([a-zA-Z0-9_-]+)(?:[=<>!~][^"']*)?["']/g))
      .map((m) => m[1])
      .slice(0, 40)
    return {
      filePath: relPath,
      kind: 'python/pyproject.toml',
      dependencies: Array.from(new Set(deps)),
      devDependencies: [],
    }
  }

  if (fileName === 'Cargo.toml') {
    const deps = Array.from(content.matchAll(/^([a-zA-Z0-9_-]+)\s*=/gm))
      .map((m) => m[1])
      .filter((k) => !['name', 'version', 'edition', 'description', 'license'].includes(k))
    return {
      filePath: relPath,
      kind: 'rust/Cargo.toml',
      dependencies: deps.slice(0, 40),
      devDependencies: [],
    }
  }

  if (fileName === 'go.mod') {
    const deps = Array.from(content.matchAll(/^\s*([a-zA-Z0-9._/-]+)\s+v[0-9]/gm)).map((m) => m[1])
    return {
      filePath: relPath,
      kind: 'go/go.mod',
      dependencies: deps.slice(0, 40),
      devDependencies: [],
    }
  }

  return null
}

function detectFrameworksFromManifests(
  manifests: readonly RepoManifestSummary[]
): { name: string; evidence: string; confidence: RepoFactConfidence }[] {
  const allDeps = new Map<string, string>()
  for (const m of manifests) {
    for (const d of [...m.dependencies, ...m.devDependencies]) {
      allDeps.set(d.toLowerCase(), m.filePath)
    }
  }

  const checks: [string, string][] = [
    ['react', 'React'],
    ['electron', 'Electron'],
    ['vite', 'Vite'],
    ['vitest', 'Vitest'],
    ['express', 'Express'],
    ['fastify', 'Fastify'],
    ['fastapi', 'FastAPI'],
    ['flask', 'Flask'],
    ['django', 'Django'],
    ['pytest', 'Pytest'],
    ['pytorch', 'PyTorch'],
    ['torch', 'PyTorch'],
    ['duckdb', 'DuckDB'],
    ['tailwindcss', 'Tailwind CSS'],
  ]

  const found: { name: string; evidence: string; confidence: RepoFactConfidence }[] = []
  for (const [depKey, label] of checks) {
    const manifestPath = allDeps.get(depKey)
    if (manifestPath) {
      found.push({
        name: label,
        evidence: `Declared dependency "${depKey}" in ${manifestPath}`,
        confidence: 'VERIFIED_FACT',
      })
    }
  }
  return found
}

export function scanRepositoryReadOnly(
  projectId: string,
  requestedRoot: string,
  options: RepoScanOptions = {}
): RepoIndexSummary {
  if (!requestedRoot || !requestedRoot.trim()) {
    throw new Error('INVALID_REPO_PATH: Repository path is required.')
  }

  const resolvedRoot = path.resolve(requestedRoot.trim())
  if (!fs.existsSync(resolvedRoot)) {
    throw new Error(`REPO_NOT_FOUND: Directory does not exist: ${resolvedRoot}`)
  }

  const realRoot = fs.realpathSync(resolvedRoot)
  const stat = fs.statSync(realRoot)
  if (!stat.isDirectory()) {
    throw new Error(`INVALID_REPO_PATH: Path is not a directory: ${realRoot}`)
  }

  const maxFiles = options.maxFiles ?? DEFAULT_MAX_FILES
  const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES
  const maxTotalBytes = options.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_DEPTH

  const langCounts = new Map<string, number>()
  const manifests: RepoManifestSummary[] = []
  const entryPoints: { filePath: string; reason: string; confidence: RepoFactConfidence }[] = []
  const tests: string[] = []
  const docs: string[] = []
  const symbols: RepoSymbol[] = []
  const componentFiles = new Map<string, string[]>()
  const warnings: string[] = []

  let filesScanned = 0
  let filesSkippedSecret = 0
  let filesSkippedLimit = 0
  let totalBytesRead = 0
  let truncated = false

  const walk = (dir: string, depth: number): void => {
    if (options.signal?.aborted) {
      throw new Error('REPO_SCAN_CANCELLED')
    }
    if (depth > maxDepth || filesScanned >= maxFiles || totalBytesRead >= maxTotalBytes) {
      truncated = true
      return
    }

    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }

    entries.sort((a, b) => a.name.localeCompare(b.name))

    for (const entry of entries) {
      if (options.signal?.aborted) {
        throw new Error('REPO_SCAN_CANCELLED')
      }
      if (filesScanned >= maxFiles || totalBytesRead >= maxTotalBytes) {
        truncated = true
        return
      }

      const candidate = path.join(dir, entry.name)
      if (!isPathContained(candidate, realRoot)) {
        warnings.push(`Skipped uncontained path: ${entry.name}`)
        continue
      }

      let realEntry: string
      try {
        realEntry = fs.realpathSync(candidate)
      } catch {
        continue
      }

      // Symlink / Windows junction escape check
      if (!isPathContained(realEntry, realRoot)) {
        warnings.push(`Blocked symlink/junction escape outside repository root: ${path.relative(realRoot, candidate)}`)
        continue
      }

      let entryStat: fs.Stats
      try {
        entryStat = fs.statSync(realEntry)
      } catch {
        continue
      }

      if (entryStat.isDirectory()) {
        if (EXCLUDED_DIRS.has(entry.name.toLowerCase())) {
          continue
        }
        walk(realEntry, depth + 1)
        continue
      }

      if (!entryStat.isFile()) {
        continue
      }

      const relPath = path.relative(realRoot, candidate).replace(/\\/g, '/')

      if (isSensitiveFileName(entry.name)) {
        filesSkippedSecret++
        continue
      }

      if (entryStat.size > maxFileBytes) {
        filesSkippedLimit++
        continue
      }

      filesScanned++

      const ext = path.extname(entry.name).toLowerCase()
      const lang = LANGUAGE_BY_EXT[ext]
      if (lang) {
        langCounts.set(lang, (langCounts.get(lang) ?? 0) + 1)
      }

      const topDir = relPath.includes('/') ? relPath.split('/')[0] : '.'
      if (topDir !== '.') {
        const list = componentFiles.get(topDir) ?? []
        list.push(relPath)
        componentFiles.set(topDir, list)
      }

      if (/\.(test|spec)\.[^.]+$/i.test(entry.name) || /(^|\/)(__tests__|tests?)\//i.test(relPath)) {
        tests.push(relPath)
      }

      if (ext === '.md' || /^(readme|contributing|architecture|changelog)/i.test(entry.name)) {
        docs.push(relPath)
      }

      if (/^(src\/)?(index|main|app|server|cli)\.(ts|tsx|js|jsx|mjs|py|rs|go|c|cpp)$/i.test(relPath)) {
        entryPoints.push({
          filePath: relPath,
          reason: 'Matched standard application entry-point filename',
          confidence: 'HEURISTIC_INTERPRETATION',
        })
      }

      const isTextReadable =
        Boolean(lang) ||
        ['package.json', 'requirements.txt', 'pyproject.toml', 'Cargo.toml', 'go.mod'].includes(entry.name)

      if (isTextReadable && totalBytesRead + entryStat.size <= maxTotalBytes) {
        try {
          const content = fs.readFileSync(realEntry, 'utf8')
          totalBytesRead += entryStat.size

          const manifest = parseManifest(relPath, entry.name, content)
          if (manifest) {
            manifests.push(manifest)
          }

          if (['.ts', '.tsx', '.js', '.jsx', '.mjs', '.py'].includes(ext) && symbols.length < 200) {
            symbols.push(...extractSymbolsFromText(relPath, content))
          }
        } catch {
          // Ignore unreadable/binary files safely
        }
      }
    }
  }

  walk(realRoot, 0)

  const languages = Array.from(langCounts.entries())
    .map(([language, fileCount]) => ({ language, fileCount }))
    .sort((a, b) => b.fileCount - a.fileCount)

  const frameworks = detectFrameworksFromManifests(manifests)

  const components: RepoComponent[] = Array.from(componentFiles.entries())
    .slice(0, 12)
    .map(([dirName, files]) => ({
      name: dirName,
      rootPath: dirName,
      role:
        dirName === 'src'
          ? 'Primary source module'
          : dirName === 'tests' || dirName === 'test'
          ? 'Test suite'
          : dirName === 'docs'
          ? 'Documentation'
          : `Module (${files.length} file${files.length === 1 ? '' : 's'})`,
      confidence: 'HEURISTIC_INTERPRETATION' as const,
      citations: files.slice(0, 3).map((f) => ({ filePath: f })),
    }))

  const gitMetadata = readGitMetadataReadOnly(realRoot)

  return {
    id: `repo_${crypto.randomUUID().slice(0, 12)}`,
    projectId,
    repoPath: realRoot,
    indexedAt: new Date().toISOString(),
    isStale: false,
    languages,
    frameworks,
    manifests,
    entryPoints,
    components,
    tests,
    docs,
    symbols,
    gitMetadata,
    stats: {
      filesScanned,
      filesSkippedSecret,
      filesSkippedLimit,
      totalBytesRead,
      truncated,
    },
    warnings,
  }
}

export async function scanRepositoryReadOnlyAsync(
  projectId: string,
  requestedRoot: string,
  options: RepoScanOptions = {}
): Promise<RepoIndexSummary> {
  if (!requestedRoot || !requestedRoot.trim()) {
    throw new Error('INVALID_REPO_PATH: Repository path is required.')
  }

  const resolvedRoot = path.resolve(requestedRoot.trim())
  if (!fs.existsSync(resolvedRoot)) {
    throw new Error(`REPO_NOT_FOUND: Directory does not exist: ${resolvedRoot}`)
  }

  const realRoot = fs.realpathSync(resolvedRoot)
  const stat = fs.statSync(realRoot)
  if (!stat.isDirectory()) {
    throw new Error(`INVALID_REPO_PATH: Path is not a directory: ${realRoot}`)
  }

  const maxFiles = options.maxFiles ?? DEFAULT_MAX_FILES
  const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES
  const maxTotalBytes = options.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_DEPTH

  const langCounts = new Map<string, number>()
  const manifests: RepoManifestSummary[] = []
  const entryPoints: { filePath: string; reason: string; confidence: RepoFactConfidence }[] = []
  const tests: string[] = []
  const docs: string[] = []
  const symbols: RepoSymbol[] = []
  const componentFiles = new Map<string, string[]>()
  const warnings: string[] = []

  let filesScanned = 0
  let filesSkippedSecret = 0
  let filesSkippedLimit = 0
  let totalBytesRead = 0
  let truncated = false
  let ticks = 0

  const yieldToLoop = () => new Promise<void>((resolve) => setImmediate(resolve))

  const walkAsync = async (dir: string, depth: number): Promise<void> => {
    if (options.signal?.aborted) {
      throw new Error('REPO_SCAN_CANCELLED')
    }
    if (depth > maxDepth || filesScanned >= maxFiles || totalBytesRead >= maxTotalBytes) {
      truncated = true
      return
    }

    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }

    entries.sort((a, b) => a.name.localeCompare(b.name))

    for (const entry of entries) {
      ticks++
      if (ticks % 10 === 0) {
        await yieldToLoop()
      }
      if (options.signal?.aborted) {
        throw new Error('REPO_SCAN_CANCELLED')
      }
      if (filesScanned >= maxFiles || totalBytesRead >= maxTotalBytes) {
        truncated = true
        return
      }

      const candidate = path.join(dir, entry.name)
      if (!isPathContained(candidate, realRoot)) {
        warnings.push(`Skipped uncontained path: ${entry.name}`)
        continue
      }

      let realEntry: string
      try {
        realEntry = fs.realpathSync(candidate)
      } catch {
        continue
      }

      if (!isPathContained(realEntry, realRoot)) {
        warnings.push(`Blocked symlink/junction escape outside repository root: ${path.relative(realRoot, candidate)}`)
        continue
      }

      let entryStat: fs.Stats
      try {
        entryStat = fs.statSync(realEntry)
      } catch {
        continue
      }

      if (entryStat.isDirectory()) {
        if (EXCLUDED_DIRS.has(entry.name.toLowerCase())) {
          continue
        }
        await walkAsync(realEntry, depth + 1)
        continue
      }

      if (!entryStat.isFile()) {
        continue
      }

      const relPath = path.relative(realRoot, candidate).replace(/\\/g, '/')

      if (isSensitiveFileName(entry.name)) {
        filesSkippedSecret++
        continue
      }

      if (entryStat.size > maxFileBytes) {
        filesSkippedLimit++
        continue
      }

      filesScanned++

      const ext = path.extname(entry.name).toLowerCase()
      const lang = LANGUAGE_BY_EXT[ext]
      if (lang) {
        langCounts.set(lang, (langCounts.get(lang) ?? 0) + 1)
      }

      const topDir = relPath.includes('/') ? relPath.split('/')[0] : '.'
      if (topDir !== '.') {
        const list = componentFiles.get(topDir) ?? []
        list.push(relPath)
        componentFiles.set(topDir, list)
      }

      if (/\.(test|spec)\.[^.]+$/i.test(entry.name) || /(^|\/)(__tests__|tests?)\//i.test(relPath)) {
        tests.push(relPath)
      }

      if (ext === '.md' || /^(readme|contributing|architecture|changelog)/i.test(entry.name)) {
        docs.push(relPath)
      }

      if (/^(src\/)?(index|main|app|server|cli)\.(ts|tsx|js|jsx|mjs|py|rs|go|c|cpp)$/i.test(relPath)) {
        entryPoints.push({
          filePath: relPath,
          reason: 'Matched standard application entry-point filename',
          confidence: 'HEURISTIC_INTERPRETATION',
        })
      }

      const isTextReadable =
        Boolean(lang) ||
        ['package.json', 'requirements.txt', 'pyproject.toml', 'Cargo.toml', 'go.mod'].includes(entry.name)

      if (isTextReadable && totalBytesRead + entryStat.size <= maxTotalBytes) {
        try {
          const content = fs.readFileSync(realEntry, 'utf8')
          totalBytesRead += entryStat.size

          const manifest = parseManifest(relPath, entry.name, content)
          if (manifest) {
            manifests.push(manifest)
          }

          if (['.ts', '.tsx', '.js', '.jsx', '.mjs', '.py'].includes(ext) && symbols.length < 200) {
            symbols.push(...extractSymbolsFromText(relPath, content))
          }
        } catch {
          // Ignore unreadable/binary files safely
        }
      }
    }
  }

  await walkAsync(realRoot, 0)

  const languages = Array.from(langCounts.entries())
    .map(([language, fileCount]) => ({ language, fileCount }))
    .sort((a, b) => b.fileCount - a.fileCount)

  const frameworks = detectFrameworksFromManifests(manifests)

  const components: RepoComponent[] = Array.from(componentFiles.entries())
    .slice(0, 12)
    .map(([dirName, files]) => ({
      name: dirName,
      rootPath: dirName,
      role:
        dirName === 'src'
          ? 'Primary source module'
          : dirName === 'tests' || dirName === 'test'
          ? 'Test suite'
          : dirName === 'docs'
          ? 'Documentation'
          : `Module (${files.length} file${files.length === 1 ? '' : 's'})`,
      confidence: 'HEURISTIC_INTERPRETATION' as const,
      citations: files.slice(0, 3).map((f) => ({ filePath: f })),
    }))

  const gitMetadata = readGitMetadataReadOnly(realRoot)

  return {
    id: `repo_${crypto.randomUUID().slice(0, 12)}`,
    projectId,
    repoPath: realRoot,
    indexedAt: new Date().toISOString(),
    isStale: false,
    languages,
    frameworks,
    manifests,
    entryPoints,
    components,
    tests,
    docs,
    symbols,
    gitMetadata,
    stats: {
      filesScanned,
      filesSkippedSecret,
      filesSkippedLimit,
      totalBytesRead,
      truncated,
    },
    warnings,
  }
}

export function checkRepoIndexStaleness(repoIndex: RepoIndexSummary): { isStale: boolean; reason?: string } {
  try {
    if (!fs.existsSync(repoIndex.repoPath)) {
      return { isStale: true, reason: 'Attached repository path no longer exists.' }
    }
    const realRoot = fs.realpathSync(repoIndex.repoPath)
    const indexedMs = Date.parse(repoIndex.indexedAt)
    const rootStat = fs.statSync(realRoot)
    if (rootStat.mtimeMs > indexedMs + 1000) {
      return { isStale: true, reason: 'Repository directory modified since last index.' }
    }

    const gitHead = path.join(realRoot, '.git', 'HEAD')
    if (isPathContained(gitHead, realRoot) && fs.existsSync(gitHead)) {
      const headStat = fs.statSync(fs.realpathSync(gitHead))
      if (headStat.mtimeMs > indexedMs + 1000) {
        return { isStale: true, reason: 'Git HEAD changed since last index.' }
      }
    }

    const componentFiles = repoIndex.components.flatMap((c) => c.citations.map((cit) => cit.filePath))
    const filesToCheck = Array.from(
      new Set([
        ...repoIndex.manifests.map((m) => m.filePath),
        ...repoIndex.entryPoints.map((e) => e.filePath),
        ...componentFiles,
      ])
    ).slice(0, 15)

    for (const rel of filesToCheck) {
      const full = path.join(realRoot, rel)
      if (!isPathContained(full, realRoot) || !fs.existsSync(full)) {
        return { isStale: true, reason: `Indexed file missing or moved: ${rel}` }
      }
      const st = fs.statSync(fs.realpathSync(full))
      if (st.mtimeMs > indexedMs + 1000) {
        return { isStale: true, reason: `Modified since last index: ${rel}` }
      }
    }
    return { isStale: repoIndex.isStale, reason: repoIndex.staleReason }
  } catch {
    return { isStale: true, reason: 'Unable to verify repository state.' }
  }
}
