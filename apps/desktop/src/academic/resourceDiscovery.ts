import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { isPathContained } from '@gravitas/core'
import {
  buildResourceImportPreview,
  type DiscoveredResourceItem,
  type ResourceAccessPermission,
  type ResourceImportPreview,
  type ResourceSourceKind,
} from '@portolan/domain'
import { safeFetchPublicUrl, validatePublicUrl } from '../radar/urlSecurity.js'

const MAX_LOCAL_FILES = 150
const MAX_LOCAL_DEPTH = 4
const MAX_WEB_LINKS = 40
const IGNORED_DIRS = new Set(['node_modules', '.git', '.next', 'dist', 'build', '__pycache__', '.venv'])
const SECRET_FILE_REGEX = /(^\.env|\.(pem|key|p12|pfx|db|sqlite|sqlite3)$|secret|credential)/i

export function extractGoogleDriveFileOrFolderId(rawUrl: string): {
  kind: 'file' | 'folder' | null
  id: string | null
} {
  let parsed: URL
  try {
    parsed = new URL(rawUrl.trim())
  } catch {
    return { kind: null, id: null }
  }
  const host = parsed.hostname.toLowerCase()
  if (host !== 'drive.google.com' && host !== 'docs.google.com') {
    return { kind: null, id: null }
  }
  const folderMatch = parsed.pathname.match(/\/folders\/([a-zA-Z0-9_-]+)/)
  if (folderMatch) {
    return { kind: 'folder', id: folderMatch[1] }
  }
  const fileMatch = parsed.pathname.match(/\/(?:file\/d|document\/d|presentation\/d|spreadsheets\/d)\/([a-zA-Z0-9_-]+)/)
  if (fileMatch) {
    return { kind: 'file', id: fileMatch[1] }
  }
  const idParam = parsed.searchParams.get('id')
  if (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam)) {
    return { kind: 'file', id: idParam }
  }
  return { kind: null, id: null }
}

function getSupportedExtension(filePath: string): { ext: string; mimeType: string } | null {
  const ext = path.extname(filePath).toLowerCase()
  if (ext === '.pdf') return { ext, mimeType: 'application/pdf' }
  if (ext === '.md' || ext === '.markdown') return { ext, mimeType: 'text/markdown' }
  if (ext === '.txt' || ext === '.csv' || ext === '.json') return { ext, mimeType: 'text/plain' }
  return null
}

export function discoverLocalResources(params: {
  targetPath: string
  allowedRoot?: string
  signal?: AbortSignal
}): ResourceImportPreview {
  const resolvedTarget = path.resolve(params.targetPath)
  const realTarget = fs.realpathSync(resolvedTarget)
  if (params.allowedRoot) {
    const realRoot = fs.realpathSync(path.resolve(params.allowedRoot))
    if (!isPathContained(realTarget, realRoot)) {
      throw new Error('PATH_NOT_CONTAINED: Local resource path escapes permitted root.')
    }
  }

  const stat = fs.statSync(realTarget)
  const now = new Date().toISOString()
  const items: DiscoveredResourceItem[] = []
  const warnings: string[] = []

  if (stat.isFile()) {
    const base = path.basename(realTarget)
    if (SECRET_FILE_REGEX.test(base)) {
      throw new Error('SENSITIVE_FILE_EXCLUDED: Cannot import potential credential or database file.')
    }
    const extInfo = getSupportedExtension(realTarget)
    items.push({
      id: `res_${randomUUID()}`,
      title: base,
      sourceKind: 'LOCAL_FILE',
      accessPermission: 'DOWNLOADABLE',
      location: realTarget,
      mimeType: extInfo?.mimeType,
      fileExtension: extInfo?.ext,
      estimatedBytes: stat.size,
      discoveredAt: now,
      provenance: 'USER_SELECTED',
    })
    return buildResourceImportPreview(items)
  }

  const walk = (dir: string, depth: number) => {
    if (params.signal?.aborted) {
      throw new Error('RESOURCE_DISCOVERY_CANCELLED')
    }
    if (depth > MAX_LOCAL_DEPTH || items.length >= MAX_LOCAL_FILES) return
    const entries = fs.readdirSync(dir, { withFileTypes: true })
    for (const entry of entries) {
      if (params.signal?.aborted) {
        throw new Error('RESOURCE_DISCOVERY_CANCELLED')
      }
      if (items.length >= MAX_LOCAL_FILES) {
        warnings.push(`Discovery capped at ${MAX_LOCAL_FILES} files for responsiveness.`)
        return
      }
      const full = path.join(dir, entry.name)
      let realEntry: string
      try {
        realEntry = fs.realpathSync(full)
      } catch {
        continue
      }
      if (!isPathContained(realEntry, realTarget)) continue
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name.toLowerCase())) continue
        walk(realEntry, depth + 1)
      } else if (entry.isFile()) {
        if (SECRET_FILE_REGEX.test(entry.name)) continue
        const extInfo = getSupportedExtension(realEntry)
        if (!extInfo) continue
        const fStat = fs.statSync(realEntry)
        items.push({
          id: `res_${randomUUID()}`,
          title: path.relative(realTarget, realEntry),
          sourceKind: 'LOCAL_DIR',
          accessPermission: 'DOWNLOADABLE',
          location: realEntry,
          mimeType: extInfo.mimeType,
          fileExtension: extInfo.ext,
          estimatedBytes: fStat.size,
          discoveredAt: now,
          provenance: 'FOLDER_SCAN',
        })
      }
    }
  }

  walk(realTarget, 0)
  const preview = buildResourceImportPreview(items)
  return {
    ...preview,
    warnings: [...preview.warnings, ...warnings],
  }
}

export function extractHtmlEducationalLinks(params: {
  html: string
  baseUrl: string
  sourceKind: ResourceSourceKind
}): { items: DiscoveredResourceItem[]; warnings: string[] } {
  const now = new Date().toISOString()
  const warnings: string[] = []
  const items: DiscoveredResourceItem[] = []

  const sanitized = params.html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')

  if (/<meta[^>]+name=["']robots["'][^>]+noarchive/i.test(sanitized)) {
    warnings.push('Page specifies robots=noarchive; retaining reference link only.')
  }

  const pageTitleMatch = sanitized.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const pageTitle = pageTitleMatch ? pageTitleMatch[1].replace(/\s+/g, ' ').trim() : params.baseUrl

  items.push({
    id: `res_${randomUUID()}`,
    title: pageTitle || params.baseUrl,
    sourceKind: params.sourceKind,
    accessPermission: 'VIEW_ONLY',
    location: params.baseUrl,
    mimeType: 'text/html',
    discoveredAt: now,
    provenance: 'LINK_DISCOVERY',
  })

  const anchorRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  let match: RegExpExecArray | null
  while ((match = anchorRegex.exec(sanitized)) !== null && items.length < MAX_WEB_LINKS) {
    const rawHref = match[1].trim()
    const rawLabel = match[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:')) continue
    let resolved: URL
    try {
      resolved = new URL(rawHref, params.baseUrl)
    } catch {
      continue
    }
    if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') continue
    const isPdf = resolved.pathname.toLowerCase().endsWith('.pdf')
    const isDrive = resolved.hostname.toLowerCase() === 'drive.google.com'
    if (!isPdf && !isDrive) continue

    items.push({
      id: `res_${randomUUID()}`,
      title: rawLabel || path.basename(resolved.pathname) || resolved.toString(),
      sourceKind: isDrive ? 'GOOGLE_DRIVE_LINK' : 'DIRECT_PDF_URL',
      accessPermission: isDrive ? 'SHARED_LINK' : 'PUBLIC',
      location: resolved.toString(),
      mimeType: isPdf ? 'application/pdf' : undefined,
      fileExtension: isPdf ? '.pdf' : undefined,
      discoveredAt: now,
      provenance: 'LINK_DISCOVERY',
    })
  }

  return { items, warnings }
}

export async function discoverGoogleDriveResources(params: {
  url: string
  accessToken?: string
  fetchImpl?: typeof fetch
  signal?: AbortSignal
}): Promise<ResourceImportPreview> {
  const parsedId = extractGoogleDriveFileOrFolderId(params.url)
  const now = new Date().toISOString()
  if (!parsedId.id || !parsedId.kind) {
    throw new Error('INVALID_GOOGLE_DRIVE_URL: Expected a valid Google Drive file or folder link.')
  }

  if (!params.accessToken) {
    const preview = buildResourceImportPreview([
      {
        id: `res_${randomUUID()}`,
        title: `Google Drive ${parsedId.kind} (${parsedId.id})`,
        sourceKind: 'GOOGLE_DRIVE_LINK',
        accessPermission: 'RESTRICTED',
        location: params.url,
        discoveredAt: now,
        provenance: 'LINK_DISCOVERY',
      },
    ])
    return {
      ...preview,
      warnings: [
        ...preview.warnings,
        'Google Drive OAuth (drive.readonly) is not connected; live folder listing requires explicit OAuth authorization.',
      ],
    }
  }

  const fetchFn = params.fetchImpl ?? fetch
  const apiUrl =
    parsedId.kind === 'folder'
      ? `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(`'${parsedId.id}' in parents and trashed = false`)}&fields=files(id,name,mimeType,size,capabilities(canDownload))&pageSize=50`
      : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(parsedId.id)}?fields=id,name,mimeType,size,capabilities(canDownload)`

  const res = await fetchFn(apiUrl, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      Accept: 'application/json',
    },
    signal: params.signal,
  })
  if (!res.ok) {
    throw new Error(`GOOGLE_DRIVE_API_HTTP_${res.status}`)
  }
  const payload = (await res.json()) as {
    files?: Array<{
      id: string
      name: string
      mimeType: string
      size?: string
      capabilities?: { canDownload?: boolean }
    }>
    id?: string
    name?: string
    mimeType?: string
    size?: string
    capabilities?: { canDownload?: boolean }
  }

  const rawFiles = Array.isArray(payload.files)
    ? payload.files
    : payload.id
    ? [
        {
          id: payload.id,
          name: payload.name ?? payload.id,
          mimeType: payload.mimeType ?? 'application/octet-stream',
          size: payload.size,
          capabilities: payload.capabilities,
        },
      ]
    : []

  const items: DiscoveredResourceItem[] = rawFiles.map((f) => {
    const canDownload = f.capabilities?.canDownload !== false
    const accessPermission: ResourceAccessPermission = canDownload ? 'DOWNLOADABLE' : 'VIEW_ONLY'
    return {
      id: `res_${randomUUID()}`,
      title: f.name,
      sourceKind: 'GOOGLE_DRIVE_LINK',
      accessPermission,
      location: `https://drive.google.com/file/d/${f.id}/view`,
      mimeType: f.mimeType,
      estimatedBytes: f.size ? Number(f.size) : undefined,
      discoveredAt: now,
      provenance: 'LINK_DISCOVERY',
    }
  })

  return buildResourceImportPreview(items)
}

export async function discoverRemoteEducationalResource(params: {
  url: string
  sourceKind: ResourceSourceKind
  fetchImpl?: typeof fetch
  signal?: AbortSignal
}): Promise<ResourceImportPreview> {
  if (params.sourceKind === 'GOOGLE_DRIVE_LINK') {
    return discoverGoogleDriveResources({
      url: params.url,
      fetchImpl: params.fetchImpl,
      signal: params.signal,
    })
  }

  await validatePublicUrl(params.url)
  const fetched = await safeFetchPublicUrl(params.url, {
    fetchFn: params.fetchImpl,
    signal: params.signal,
    maxBytes: 2 * 1024 * 1024,
    timeoutMs: 8000,
  })

  const now = new Date().toISOString()
  if (
    params.sourceKind === 'DIRECT_PDF_URL' ||
    fetched.finalUrl.toLowerCase().endsWith('.pdf')
  ) {
    return buildResourceImportPreview([
      {
        id: `res_${randomUUID()}`,
        title: path.basename(new URL(fetched.finalUrl).pathname) || 'document.pdf',
        sourceKind: 'DIRECT_PDF_URL',
        accessPermission: 'PUBLIC',
        location: fetched.finalUrl,
        mimeType: 'application/pdf',
        fileExtension: '.pdf',
        estimatedBytes: Buffer.byteLength(fetched.body, 'utf8'),
        discoveredAt: now,
        provenance: 'LINK_DISCOVERY',
      },
    ])
  }

  const extracted = extractHtmlEducationalLinks({
    html: fetched.body,
    baseUrl: fetched.finalUrl,
    sourceKind: params.sourceKind,
  })

  const preview = buildResourceImportPreview(extracted.items)
  return {
    ...preview,
    warnings: [...preview.warnings, ...extracted.warnings],
  }
}
