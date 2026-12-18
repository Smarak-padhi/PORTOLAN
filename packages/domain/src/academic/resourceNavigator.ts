/**
 * Portolan Academic — Resource Navigator Domain Contracts
 *
 * Pure TypeScript contracts for resource discovery, deduplication, and bulk import previews.
 * Strictly zero Electron, Node.js, SQLite, or AI-SDK dependencies.
 */

export type ResourceSourceKind =
  | 'LOCAL_FILE'
  | 'LOCAL_DIR'
  | 'DIRECT_PDF_URL'
  | 'EDUCATIONAL_WEBPAGE'
  | 'GOOGLE_DRIVE_LINK'
  | 'SHARED_DIRECTORY'
  | 'UNIVERSITY_PORTAL'
  | 'DEVNOTE_CANDIDATE'

export type ResourceAccessPermission =
  | 'PUBLIC'
  | 'SHARED_LINK'
  | 'AUTHORIZED_FOLDER'
  | 'VIEW_ONLY'
  | 'DOWNLOADABLE'
  | 'RESTRICTED'

export interface DiscoveredResourceItem {
  readonly id: string
  readonly title: string
  readonly sourceKind: ResourceSourceKind
  readonly accessPermission: ResourceAccessPermission
  readonly location: string
  readonly mimeType?: string
  readonly fileExtension?: string
  readonly estimatedBytes?: number
  readonly contentHash?: string
  readonly courseId?: string
  readonly syllabusUnitId?: string
  readonly discoveredAt: string
  readonly provenance: 'USER_SELECTED' | 'FOLDER_SCAN' | 'LINK_DISCOVERY'
}

export interface ResourceImportPreview {
  readonly items: readonly DiscoveredResourceItem[]
  readonly totalFiles: number
  readonly importableCount: number
  readonly restrictedCount: number
  readonly duplicateCountRemoved: number
  readonly estimatedTotalBytes: number
  readonly estimatedStorageMb: number
  readonly bySourceKind: Readonly<Record<string, number>>
  readonly requiresConfirmation: boolean
  readonly warnings: readonly string[]
}

function normalizeLocationKey(location: string): string {
  return location
    .trim()
    .replace(/\\/g, '/')
    .replace(/\/+$/, '')
    .toLowerCase()
}

export function deduplicateDiscoveredResources(
  items: readonly DiscoveredResourceItem[]
): {
  readonly unique: readonly DiscoveredResourceItem[]
  readonly duplicateCount: number
} {
  const seenKeys = new Set<string>()
  const unique: DiscoveredResourceItem[] = []
  let duplicateCount = 0

  for (const item of items) {
    const hashKey = item.contentHash ? `hash:${item.contentHash.trim().toLowerCase()}` : null
    const locKey = `loc:${normalizeLocationKey(item.location)}`

    if ((hashKey && seenKeys.has(hashKey)) || seenKeys.has(locKey)) {
      duplicateCount += 1
      continue
    }

    if (hashKey) seenKeys.add(hashKey)
    seenKeys.add(locKey)
    unique.push(item)
  }

  return { unique, duplicateCount }
}

export function buildResourceImportPreview(
  items: readonly DiscoveredResourceItem[],
  options: { readonly maxImportMb?: number } = {}
): ResourceImportPreview {
  const { unique, duplicateCount } = deduplicateDiscoveredResources(items)
  const maxImportMb = options.maxImportMb ?? 250

  let importableCount = 0
  let restrictedCount = 0
  let estimatedTotalBytes = 0
  let unknownSizeCount = 0
  const bySourceKind: Record<string, number> = {}

  for (const item of unique) {
    bySourceKind[item.sourceKind] = (bySourceKind[item.sourceKind] ?? 0) + 1
    if (item.accessPermission === 'RESTRICTED') {
      restrictedCount += 1
    } else {
      importableCount += 1
      if (typeof item.estimatedBytes === 'number' && item.estimatedBytes >= 0) {
        estimatedTotalBytes += item.estimatedBytes
      } else {
        unknownSizeCount += 1
      }
    }
  }

  const estimatedStorageMb = Number((estimatedTotalBytes / (1024 * 1024)).toFixed(2))
  const warnings: string[] = []

  if (restrictedCount > 0) {
    warnings.push(
      `${restrictedCount} item(s) have RESTRICTED access and cannot be downloaded or imported automatically.`
    )
  }
  if (estimatedStorageMb > maxImportMb) {
    warnings.push(
      `Estimated import size (${estimatedStorageMb} MB) exceeds configured cap (${maxImportMb} MB).`
    )
  }
  if (unknownSizeCount > 0) {
    warnings.push(
      `${unknownSizeCount} remote or directory item(s) have unknown byte size before fetch.`
    )
  }

  return {
    items: unique,
    totalFiles: unique.length,
    importableCount,
    restrictedCount,
    duplicateCountRemoved: duplicateCount,
    estimatedTotalBytes,
    estimatedStorageMb,
    bySourceKind,
    requiresConfirmation: unique.length > 0,
    warnings,
  }
}

export interface UniversityResourcePackItem {
  readonly title: string
  readonly sourceKind: Extract<ResourceSourceKind, 'DIRECT_PDF_URL' | 'EDUCATIONAL_WEBPAGE' | 'UNIVERSITY_PORTAL'>
  readonly location: string
  readonly unitNumber?: number
  readonly license?: string
}

export interface UniversityResourcePack {
  readonly schemaVersion: '1.0'
  readonly id: string
  readonly university: string
  readonly courseCode: string
  readonly title: string
  readonly version: string
  readonly resources: readonly UniversityResourcePackItem[]
}

export function validateUniversityResourcePack(raw: unknown): {
  readonly valid: boolean
  readonly pack?: UniversityResourcePack
  readonly errors: readonly string[]
} {
  const errors: string[] = []
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['Resource pack must be a JSON object'] }
  }
  const obj = raw as Record<string, unknown>
  if (obj['schemaVersion'] !== '1.0') errors.push('schemaVersion must be "1.0"')
  if (typeof obj['id'] !== 'string' || !obj['id'].trim()) errors.push('id is required')
  if (typeof obj['university'] !== 'string' || !obj['university'].trim()) errors.push('university is required')
  if (typeof obj['courseCode'] !== 'string' || !obj['courseCode'].trim()) errors.push('courseCode is required')
  if (typeof obj['title'] !== 'string' || !obj['title'].trim()) errors.push('title is required')
  if (typeof obj['version'] !== 'string' || !obj['version'].trim()) errors.push('version is required')
  const resources = obj['resources']
  if (!Array.isArray(resources) || resources.length === 0) {
    errors.push('resources must be a non-empty array')
  } else {
    for (let i = 0; i < resources.length; i++) {
      const r = resources[i] as Record<string, unknown> | null
      if (!r || typeof r !== 'object') {
        errors.push(`resources[${i}] must be an object`)
        continue
      }
      if (typeof r['title'] !== 'string' || !r['title'].trim()) errors.push(`resources[${i}].title required`)
      if (typeof r['location'] !== 'string' || !/^https?:\/\//i.test(r['location'])) {
        errors.push(`resources[${i}].location must be http/https URL`)
      }
      if (
        r['sourceKind'] !== 'DIRECT_PDF_URL' &&
        r['sourceKind'] !== 'EDUCATIONAL_WEBPAGE' &&
        r['sourceKind'] !== 'UNIVERSITY_PORTAL'
      ) {
        errors.push(`resources[${i}].sourceKind invalid`)
      }
    }
  }
  if (errors.length > 0) return { valid: false, errors }
  return {
    valid: true,
    pack: obj as unknown as UniversityResourcePack,
    errors: [],
  }
}
