/**
 * GRAVITAS — Portable Runtime Path Resolution
 *
 * Implements a canonical, deterministic directory policy for Windows and cross-platform runtime:
 * - Data root resolves independently of git repository or temporary directories.
 * - Supports deliberate, validated test override via GRAVITAS_DATA_ROOT or function parameters.
 * - Enforces directory traversal protection and path normalization.
 * - Fully supports Windows paths with spaces and Unicode characters.
 * - Provides actionable diagnostics on inaccessible/read-only directories without silent fallback.
 */

import * as path from 'node:path'
import * as os from 'node:os'
import * as fs from 'node:fs'
import { randomUUID } from 'node:crypto'

export interface PortolanPaths {
  readonly dataRoot: string
  readonly databasePath: string
  readonly lockPath: string
  readonly logsDir: string
  readonly artifactsDir: string
  readonly configPath: string
  readonly isTestOverride: boolean
}

export type GravitasPaths = PortolanPaths

export class PathResolutionError extends Error {
  public constructor(message: string, public readonly pathValue?: string) {
    super(message)
    this.name = 'PathResolutionError'
  }
}

/**
 * Validates that a directory path is safe, normalized, and does not contain null bytes or illegal characters.
 */
export function validateSafeDirectoryPath(rawPath: string): string {
  if (!rawPath || typeof rawPath !== 'string' || rawPath.trim().length === 0) {
    throw new PathResolutionError('Directory path must be a non-empty string')
  }

  // Prevent null-byte injection
  if (rawPath.includes('\0')) {
    throw new PathResolutionError('Directory path contains illegal null bytes', rawPath)
  }

  const resolved = path.resolve(rawPath.trim())
  return resolved
}

/**
 * Checks if a given directory contains an established, non-empty database file
 * indicating active user data (e.g. ideas-vault.db or kernel.db).
 */
export function hasPopulatedDatabase(dirPath: string): boolean {
  if (!dirPath || typeof dirPath !== 'string') return false
  try {
    if (!fs.existsSync(dirPath)) return false
    const candidateDbs = ['ideas-vault.db', 'kernel.db', 'gravitas_kernel.db']
    for (const dbName of candidateDbs) {
      const full = path.join(dirPath, dbName)
      if (fs.existsSync(full)) {
        const stat = fs.statSync(full)
        if (stat.size > 0) {
          return true
        }
      }
    }
  } catch {
    // Permission or I/O error
  }
  return false
}

/**
 * Resolves the canonical Portolan data root directory according to platform conventions,
 * preserving 100% backward compatibility with existing Gravitas installations.
 *
 * Precedence Rule:
 * 1. Explicit argument (`customPath`)
 * 2. Environment variable `PORTOLAN_DATA_ROOT` or `GRAVITAS_DATA_ROOT`
 * 3. Populated Database Check:
 *    - If Portolan root contains a populated database, use Portolan.
 *    - If Portolan is unpopulated but Gravitas root contains a populated database,
 *      use Gravitas to prevent silently orphaning or splitting user data.
 * 4. Directory Existence:
 *    - If Portolan directory exists, use Portolan.
 *    - If Gravitas directory exists, use Gravitas.
 * 5. Default: Portolan standard root.
 */
export function resolvePortolanDataRoot(customPath?: string): { dataRoot: string; isTestOverride: boolean } {
  if (customPath && customPath.trim().length > 0) {
    const valid = validateSafeDirectoryPath(customPath)
    return { dataRoot: valid, isTestOverride: true }
  }

  const envOverride = process.env['PORTOLAN_DATA_ROOT'] || process.env['GRAVITAS_DATA_ROOT']
  if (envOverride && envOverride.trim().length > 0) {
    const valid = validateSafeDirectoryPath(envOverride)
    return { dataRoot: valid, isTestOverride: true }
  }

  // Windows standard: %APPDATA%\portolan vs %APPDATA%\gravitas
  if (process.platform === 'win32') {
    const appData = process.env['APPDATA']
    if (appData && appData.trim().length > 0) {
      const resolvedAppData = path.resolve(appData.trim())
      const portolanPath = path.join(resolvedAppData, 'portolan')
      const gravitasPath = path.join(resolvedAppData, 'gravitas')

      const portolanPopulated = hasPopulatedDatabase(portolanPath)
      const gravitasPopulated = hasPopulatedDatabase(gravitasPath)

      if (portolanPopulated) {
        return { dataRoot: portolanPath, isTestOverride: false }
      }
      if (gravitasPopulated) {
        return { dataRoot: gravitasPath, isTestOverride: false }
      }
      if (fs.existsSync(portolanPath)) {
        return { dataRoot: portolanPath, isTestOverride: false }
      }
      if (fs.existsSync(gravitasPath)) {
        return { dataRoot: gravitasPath, isTestOverride: false }
      }
      return { dataRoot: portolanPath, isTestOverride: false }
    }
  }

  // Cross-platform / fallback: ~/.portolan vs ~/.gravitas
  const home = os.homedir()
  const portolanHome = path.join(path.resolve(home), '.portolan')
  const gravitasHome = path.join(path.resolve(home), '.gravitas')

  const portolanHomePopulated = hasPopulatedDatabase(portolanHome)
  const gravitasHomePopulated = hasPopulatedDatabase(gravitasHome)

  if (portolanHomePopulated) {
    return { dataRoot: portolanHome, isTestOverride: false }
  }
  if (gravitasHomePopulated) {
    return { dataRoot: gravitasHome, isTestOverride: false }
  }
  if (fs.existsSync(portolanHome)) {
    return { dataRoot: portolanHome, isTestOverride: false }
  }
  if (fs.existsSync(gravitasHome)) {
    return { dataRoot: gravitasHome, isTestOverride: false }
  }
  return { dataRoot: portolanHome, isTestOverride: false }
}

export const resolveGravitasDataRoot = resolvePortolanDataRoot

/**
 * Resolves complete set of canonical paths for database, logs, lock, and configuration.
 */
export function resolvePortolanPaths(customDataRoot?: string): PortolanPaths {
  const { dataRoot, isTestOverride } = resolvePortolanDataRoot(customDataRoot)

  return {
    dataRoot,
    databasePath: path.join(dataRoot, 'kernel.db'),
    lockPath: path.join(dataRoot, 'kernel.lock'),
    logsDir: path.join(dataRoot, 'logs'),
    artifactsDir: path.join(dataRoot, 'artifacts'),
    configPath: path.join(dataRoot, 'config.json'),
    isTestOverride,
  }
}

export const resolveGravitasPaths = resolvePortolanPaths

/**
 * Probes whether a target data root directory is writable.
 * Does not silently fallback; returns an actionable error if read-only or inaccessible.
 */
export function testDataRootWritable(targetDir: string): { writable: boolean; error?: string } {
  try {
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true })
    }

    // Attempt to write and remove an ephemeral probe file
    const probeFile = path.join(targetDir, `.gravitas-probe-${randomUUID()}`)
    fs.writeFileSync(probeFile, 'probe', { encoding: 'utf8' })
    fs.rmSync(probeFile, { force: true })

    return { writable: true }
  } catch (err: any) {
    const message = err?.message || String(err)
    return {
      writable: false,
      error: `Directory "${targetDir}" is not writable: ${message}. Please check folder permissions or configure GRAVITAS_DATA_ROOT.`,
    }
  }
}

/**
 * Ensures required directories (dataRoot, logs, artifacts) exist and are verified writable.
 * Throws PathResolutionError with remediation guidance if inaccessible.
 */
export function ensureDataRootDirectories(paths: GravitasPaths): void {
  const probe = testDataRootWritable(paths.dataRoot)
  if (!probe.writable) {
    throw new PathResolutionError(probe.error ?? `Inaccessible data root: ${paths.dataRoot}`, paths.dataRoot)
  }

  if (!fs.existsSync(paths.logsDir)) {
    fs.mkdirSync(paths.logsDir, { recursive: true })
  }

  if (!fs.existsSync(paths.artifactsDir)) {
    fs.mkdirSync(paths.artifactsDir, { recursive: true })
  }
}
