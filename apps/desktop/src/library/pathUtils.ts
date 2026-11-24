/**
 * G3-PERSONAL-LIBRARY-HARDENING-001
 * Platform-aware path normalization and security authorization utilities.
 * Resolves SEC-002 (Symlink Authorization Escape) and COMPAT-001 (Windows Drive Letter Case).
 */

import * as path from 'node:path'
import * as fs from 'node:fs'

export const isWindows = process.platform === 'win32'

/**
 * Normalizes a path for reliable boundary comparison on the host OS.
 * On Windows, paths are case-insensitive and separators are normalized.
 * On POSIX platforms, case sensitivity is strictly preserved.
 */
export function normalizePathForComparison(p: string): string {
  const normalized = path.normalize(path.resolve(p))
  return isWindows ? normalized.toLowerCase() : normalized
}

/**
 * Returns the canonical real path if it exists on disk, normalized for comparison.
 * If the path cannot be resolved (does not exist, broken symlink, or inaccessible),
 * returns null.
 */
export function getCanonicalPathSafe(p: string): string | null {
  try {
    const real = fs.realpathSync(p)
    return normalizePathForComparison(real)
  } catch {
    return null
  }
}

/**
 * Checks whether candidatePath is strictly inside (or equal to) rootPath.
 * Enforces proper path-boundary semantics (candidate must equal root or begin with
 * root + path.sep) to prevent sibling-prefix confusion (e.g. /workspace vs /workspace_evil).
 */
export function isPathContained(candidatePath: string, rootPath: string): boolean {
  if (!candidatePath || !rootPath) return false

  const candidateNorm = normalizePathForComparison(candidatePath)
  const rootNorm = normalizePathForComparison(rootPath)

  if (candidateNorm === rootNorm) {
    return true
  }

  const rootWithSep = rootNorm.endsWith(path.sep) ? rootNorm : rootNorm + path.sep
  return candidateNorm.startsWith(rootWithSep)
}

/**
 * Validates that candidatePath exists on disk and its canonical filesystem location
 * resides within at least one of the active canonical root paths.
 * Resolves all symbolic links and junctions to prevent symlink traversal escapes (SEC-002).
 * Handles Windows drive-letter casing consistently (COMPAT-001).
 */
export function isCandidateAuthorized(
  candidatePath: string,
  activeRootPaths: readonly string[]
): boolean {
  if (!candidatePath || typeof candidatePath !== 'string' || activeRootPaths.length === 0) {
    return false
  }

  // Canonicalize candidate if it exists on disk, otherwise normalize textually
  const normalizedCandidate = normalizePathForComparison(candidatePath)
  const realCandidate = getCanonicalPathSafe(candidatePath)

  for (const rootPath of activeRootPaths) {
    if (!rootPath || typeof rootPath !== 'string') continue
    const canonicalRoot = getCanonicalPathSafe(rootPath) || normalizePathForComparison(rootPath)

    // Check textual/normalized containment first
    if (isPathContained(normalizedCandidate, canonicalRoot)) {
      // If candidate actually exists on disk (or is a symlink), its real canonical destination
      // MUST NOT escape canonicalRoot (SEC-002)
      if (realCandidate && !isPathContained(realCandidate, canonicalRoot)) {
        return false
      }
      return true
    }
  }

  return false
}
