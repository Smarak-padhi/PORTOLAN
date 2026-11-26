/**
 * Portolan — Local Profile Registry & Filesystem Isolation
 *
 * Manages local student profiles without requiring a cloud account.
 * Guarantees:
 * - Preserves existing single-user installations: the 'default' profile maps
 *   directly to `baseDataRoot` (zero destructive migration).
 * - Additional profiles receive physically isolated directories under
 *   `<baseDataRoot>/profiles/<profileId>/` with independent SQLite databases.
 * - Atomic JSON persistence with .corrupt backup on parse failure.
 */

import * as fs from 'node:fs'
import * as path from 'node:path'
import { randomUUID } from 'node:crypto'

export interface LocalProfileRecord {
  readonly id: string
  readonly displayName: string
  readonly avatarColor: string
  readonly dataRoot: string
  readonly isDefault: boolean
  readonly createdAt: string
  readonly lastUsedAt: string
}

export interface LocalProfilesManifest {
  readonly version: 1
  readonly activeProfileId: string
  readonly profiles: readonly LocalProfileRecord[]
}

const AVATAR_COLORS = ['#D4A373', '#56B6C2', '#81B29A', '#E5C07B', '#61AFEF', '#C678DD'] as const
const SAFE_PROFILE_ID_RE = /^prof_[a-f0-9]{12}$/

export function isValidProfileId(profileId: unknown): profileId is string {
  if (typeof profileId !== 'string') return false
  return profileId === 'default' || SAFE_PROFILE_ID_RE.test(profileId)
}

function assertSafeProfileDirectory(baseDataRoot: string, profileId: string, candidateDataRoot: string): string {
  if (!isValidProfileId(profileId)) {
    throw new Error(`Invalid profile identifier: "${String(profileId)}"`)
  }
  const resolvedBase = path.resolve(baseDataRoot)
  const expectedRoot =
    profileId === 'default' ? resolvedBase : path.join(resolvedBase, 'profiles', profileId)
  const resolvedCandidate = path.resolve(candidateDataRoot)

  if (resolvedCandidate.toLowerCase() !== expectedRoot.toLowerCase()) {
    throw new Error(`Profile dataRoot containment violation for "${profileId}"`)
  }

  if (fs.existsSync(expectedRoot)) {
    const stat = fs.lstatSync(expectedRoot)
    if (stat.isSymbolicLink()) {
      throw new Error(`Profile directory cannot be a symbolic link: "${expectedRoot}"`)
    }
    const realBase = fs.realpathSync(resolvedBase)
    const realTarget = fs.realpathSync(expectedRoot)
    if (profileId !== 'default') {
      const rel = path.relative(realBase, realTarget)
      if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
        throw new Error(`Profile directory escapes baseDataRoot: "${expectedRoot}"`)
      }
    }
  }

  return expectedRoot
}

function getManifestPath(baseDataRoot: string): string {
  return path.join(baseDataRoot, 'profiles.json')
}

function defaultManifest(baseDataRoot: string): LocalProfilesManifest {
  const now = new Date().toISOString()
  return {
    version: 1,
    activeProfileId: 'default',
    profiles: [
      {
        id: 'default',
        displayName: 'Default Local Profile',
        avatarColor: AVATAR_COLORS[0],
        dataRoot: path.resolve(baseDataRoot),
        isDefault: true,
        createdAt: now,
        lastUsedAt: now,
      },
    ],
  }
}

export function loadProfilesManifest(baseDataRoot: string): LocalProfilesManifest {
  const resolvedBase = path.resolve(baseDataRoot)
  const manifestPath = getManifestPath(resolvedBase)
  if (!fs.existsSync(manifestPath)) {
    return defaultManifest(resolvedBase)
  }

  try {
    const raw = fs.readFileSync(manifestPath, 'utf8')
    const parsed = JSON.parse(raw)
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.profiles) || parsed.profiles.length === 0) {
      throw new Error('Invalid profiles manifest')
    }
    return parsed as LocalProfilesManifest
  } catch {
    try {
      fs.copyFileSync(manifestPath, `${manifestPath}.corrupt-${Date.now()}`)
    } catch {}
    return defaultManifest(resolvedBase)
  }
}

export function saveProfilesManifest(baseDataRoot: string, manifest: LocalProfilesManifest): void {
  const resolvedBase = path.resolve(baseDataRoot)
  if (!fs.existsSync(resolvedBase)) {
    fs.mkdirSync(resolvedBase, { recursive: true })
  }
  const manifestPath = getManifestPath(resolvedBase)
  const tempPath = path.join(resolvedBase, `.profiles-tmp-${randomUUID()}`)
  const serialized = JSON.stringify(manifest, null, 2)
  try {
    fs.writeFileSync(tempPath, serialized, 'utf8')
    fs.renameSync(tempPath, manifestPath)
  } catch {
    fs.writeFileSync(manifestPath, serialized, 'utf8')
    try {
      if (fs.existsSync(tempPath)) fs.rmSync(tempPath, { force: true })
    } catch {}
  }
}

export class LocalProfileRegistry {
  private readonly baseDataRoot: string

  public constructor(baseDataRoot: string) {
    this.baseDataRoot = path.resolve(baseDataRoot)
  }

  public getManifest(): LocalProfilesManifest {
    return loadProfilesManifest(this.baseDataRoot)
  }

  public getActiveProfile(): LocalProfileRecord {
    const manifest = this.getManifest()
    const candidate =
      manifest.profiles.find((p) => p.id === manifest.activeProfileId) ||
      manifest.profiles[0] ||
      defaultManifest(this.baseDataRoot).profiles[0]!
    const safeRoot = assertSafeProfileDirectory(this.baseDataRoot, candidate.id, candidate.dataRoot)
    return { ...candidate, dataRoot: safeRoot }
  }

  public listProfiles(): readonly LocalProfileRecord[] {
    return this.getManifest().profiles
  }

  public createProfile(input: { readonly displayName: string; readonly avatarColor?: string }): LocalProfileRecord {
    const name = input.displayName?.trim()
    if (!name) {
      throw new Error('Profile display name must not be empty.')
    }

    const manifest = this.getManifest()
    if (manifest.profiles.some((p) => p.displayName.trim().toLowerCase() === name.toLowerCase())) {
      throw new Error(`A local profile named "${name}" already exists.`)
    }

    const id = `prof_${randomUUID().replace(/-/g, '').slice(0, 12)}`
    const profileDir = assertSafeProfileDirectory(this.baseDataRoot, id, path.join(this.baseDataRoot, 'profiles', id))
    fs.mkdirSync(profileDir, { recursive: true })

    const now = new Date().toISOString()
    const color =
      input.avatarColor?.trim() ||
      AVATAR_COLORS[manifest.profiles.length % AVATAR_COLORS.length] ||
      '#D4A373'

    const record: LocalProfileRecord = {
      id,
      displayName: name,
      avatarColor: color,
      dataRoot: profileDir,
      isDefault: false,
      createdAt: now,
      lastUsedAt: now,
    }

    saveProfilesManifest(this.baseDataRoot, {
      ...manifest,
      profiles: [...manifest.profiles, record],
    })

    return record
  }

  public switchProfile(profileId: string): LocalProfileRecord {
    if (!isValidProfileId(profileId)) {
      throw new Error(`Invalid local profile ID: "${String(profileId)}"`)
    }
    const manifest = this.getManifest()
    const target = manifest.profiles.find((p) => p.id === profileId)
    if (!target) {
      throw new Error(`Local profile "${profileId}" does not exist.`)
    }

    const safeDataRoot = assertSafeProfileDirectory(this.baseDataRoot, target.id, target.dataRoot)
    if (!fs.existsSync(safeDataRoot)) {
      fs.mkdirSync(safeDataRoot, { recursive: true })
    }

    const now = new Date().toISOString()
    const updatedProfiles = manifest.profiles.map((p) =>
      p.id === profileId ? { ...p, lastUsedAt: now } : p
    )

    saveProfilesManifest(this.baseDataRoot, {
      ...manifest,
      activeProfileId: profileId,
      profiles: updatedProfiles,
    })

    return { ...target, lastUsedAt: now }
  }
}
