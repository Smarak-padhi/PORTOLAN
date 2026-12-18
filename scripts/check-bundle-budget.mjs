import { existsSync, readdirSync, statSync } from 'node:fs'
import { join, resolve, basename } from 'node:path'

const ROOT_DIR = resolve(import.meta.dirname, '..')
const DESKTOP_DIST_DIR = join(ROOT_DIR, 'apps', 'desktop', 'dist')
const DIST_PACKAGE_DIR = join(ROOT_DIR, 'dist-package')

const BUDGETS = [
  { relPath: 'main/index.js', maxBytes: 2.5 * 1024 * 1024 },
  { relPath: 'preload/index.cjs', maxBytes: 100 * 1024 },
  { relPath: 'renderer/renderer.js', maxBytes: 1.6 * 1024 * 1024 },
  { relPath: 'renderer/companion.js', maxBytes: 100 * 1024 },
  { relPath: 'kernel-host/index.mjs', maxBytes: 1.0 * 1024 * 1024 },
]

const MAX_TOTAL_DIST_BYTES = 12 * 1024 * 1024

function walkFiles(dir) {
  if (!existsSync(dir)) return []
  const out = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    const st = statSync(full)
    if (st.isDirectory()) {
      out.push(...walkFiles(full))
    } else {
      out.push({ full, size: st.size, name: basename(full) })
    }
  }
  return out
}

function isForbiddenArtifact(name) {
  const lower = name.toLowerCase()
  if (/\.db(-wal|-shm|-journal)?$/.test(lower)) return true
  if (/\.sqlite(\d*)?(-wal|-shm|-journal)?$/.test(lower)) return true
  if (lower === '.env' || lower.startsWith('.env.')) return true
  if (lower === 'eng.traineddata' || lower.endsWith('.traineddata')) return true
  return false
}

export function checkBundleBudget({ checkPackage = true } = {}) {
  if (!existsSync(DESKTOP_DIST_DIR)) {
    throw new Error(`Missing desktop dist directory: ${DESKTOP_DIST_DIR}`)
  }

  const errors = []

  for (const budget of BUDGETS) {
    const target = join(DESKTOP_DIST_DIR, budget.relPath)
    if (!existsSync(target)) {
      errors.push(`Missing required bundle entrypoint: apps/desktop/dist/${budget.relPath}`)
      continue
    }
    const size = statSync(target).size
    if (size > budget.maxBytes) {
      errors.push(
        `Bundle budget exceeded for apps/desktop/dist/${budget.relPath}: ${(size / 1024).toFixed(1)} KB > ${(budget.maxBytes / 1024).toFixed(1)} KB`
      )
    } else {
      console.log(
        `[BUDGET] OK apps/desktop/dist/${budget.relPath}: ${(size / 1024).toFixed(1)} KB / ${(budget.maxBytes / 1024).toFixed(1)} KB`
      )
    }
  }

  const distFiles = walkFiles(DESKTOP_DIST_DIR)
  const totalDistBytes = distFiles.reduce((sum, f) => sum + f.size, 0)
  if (totalDistBytes > MAX_TOTAL_DIST_BYTES) {
    errors.push(
      `Total apps/desktop/dist size exceeded: ${(totalDistBytes / (1024 * 1024)).toFixed(2)} MB > ${(MAX_TOTAL_DIST_BYTES / (1024 * 1024)).toFixed(2)} MB`
    )
  } else {
    console.log(
      `[BUDGET] OK apps/desktop/dist total: ${(totalDistBytes / (1024 * 1024)).toFixed(2)} MB / ${(MAX_TOTAL_DIST_BYTES / (1024 * 1024)).toFixed(2)} MB (${distFiles.length} files)`
    )
  }

  for (const f of distFiles) {
    if (isForbiddenArtifact(f.name)) {
      errors.push(`Forbidden artifact leaked into dist/: ${f.full}`)
    }
  }

  if (checkPackage && existsSync(DIST_PACKAGE_DIR)) {
    const pkgFiles = walkFiles(DIST_PACKAGE_DIR)
    for (const f of pkgFiles) {
      if (isForbiddenArtifact(f.name)) {
        errors.push(`Forbidden artifact leaked into dist-package/: ${f.full}`)
      }
    }
    console.log(`[BUDGET] Scanned ${pkgFiles.length} files in dist-package/ — 0 forbidden artifacts.`)
  }

  if (errors.length > 0) {
    for (const err of errors) console.error(`[BUDGET] FAIL: ${err}`)
    throw new Error(`Bundle budget / leak check failed (${errors.length} issue(s))`)
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  try {
    checkBundleBudget()
  } catch (err) {
    console.error(err.message)
    process.exit(1)
  }
}
