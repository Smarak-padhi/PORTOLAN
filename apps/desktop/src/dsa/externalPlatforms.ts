import { randomUUID } from 'node:crypto'
import type { DsaDifficulty, ExternalPlatformId, ExternalProblemLink } from '@portolan/domain'

const ALLOWED_HTTPS_HOSTS: Record<ExternalPlatformId, string[]> = {
  leetcode: ['leetcode.com', 'www.leetcode.com'],
  codeforces: ['codeforces.com', 'www.codeforces.com'],
  atcoder: ['atcoder.jp', 'kenkoooo.com'],
  cses: ['cses.fi'],
  neetcode: ['neetcode.io'],
  takeuforward: ['takeuforward.org'],
}

export function validateExternalProblemUrl(platform: ExternalPlatformId, rawUrl: string): string {
  let parsed: URL
  try {
    parsed = new URL(rawUrl.trim())
  } catch {
    throw new Error('INVALID_URL: External problem link must be a valid URL.')
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('INSECURE_URL: Only https:// URLs are permitted for external problems.')
  }
  const allowedHosts = ALLOWED_HTTPS_HOSTS[platform]
  if (allowedHosts && allowedHosts.length > 0 && !allowedHosts.includes(parsed.hostname.toLowerCase())) {
    throw new Error(
      `HOST_MISMATCH: URL host "${parsed.hostname}" does not match platform "${platform}".`
    )
  }
  return parsed.toString()
}

export function createManualExternalLink(input: {
  id?: string
  platform: ExternalPlatformId
  title: string
  url: string
  topicId: string
  difficulty?: DsaDifficulty
  selfReportedStatus?: 'TODO' | 'SOLVED_SELF_REPORTED' | 'NEEDS_REVIEW'
  provenanceOrigin?: 'USER_IMPORTED' | 'OFFICIAL_CODEFORCES_API'
  notes?: string
  userSolutionCode?: string
}): ExternalProblemLink {
  const safeUrl = validateExternalProblemUrl(input.platform, input.url)
  const title = input.title.trim()
  if (!title) {
    throw new Error('TITLE_REQUIRED: Problem title cannot be empty.')
  }
  const nowIso = new Date().toISOString()
  return {
    id: input.id ?? `ext_${randomUUID()}`,
    platform: input.platform,
    title,
    url: safeUrl,
    topicId: input.topicId,
    difficulty: input.difficulty ?? 'INTERMEDIATE',
    notes: input.notes?.trim() || undefined,
    userSolutionCode: input.userSolutionCode || undefined,
    selfReportedStatus: input.selfReportedStatus ?? 'TODO',
    provenanceOrigin: input.provenanceOrigin ?? 'USER_IMPORTED',
    dueAt: nowIso,
    stability: 0,
    difficultyFsrs: 0,
    reps: 0,
    lapses: 0,
    state: 0,
    lastReviewAt: null,
    createdAt: nowIso,
  }
}

let lastCodeforcesRequestMs = 0
const CODEFORCES_MIN_INTERVAL_MS = 2100

export interface CodeforcesSubmissionSummary {
  id: number
  contestId?: number
  index?: string
  name: string
  verdict?: string
  programmingLanguage: string
  url: string
}

/**
 * Official Codeforces REST API client (`codeforces.com/api/user.status`).
 * Explicitly user-triggered, throttled to <= 1 req / 2s, no cookie/auth scraping.
 */
export async function fetchCodeforcesSubmissions(
  handle: string,
  fetchFn: typeof fetch = fetch
): Promise<CodeforcesSubmissionSummary[]> {
  const cleanHandle = handle.trim()
  if (!/^[a-zA-Z0-9._-]{2,32}$/.test(cleanHandle)) {
    throw new Error('INVALID_HANDLE: Codeforces handle contains invalid characters.')
  }

  const now = Date.now()
  const elapsed = now - lastCodeforcesRequestMs
  if (elapsed < CODEFORCES_MIN_INTERVAL_MS) {
    await new Promise((r) => setTimeout(r, CODEFORCES_MIN_INTERVAL_MS - elapsed))
  }
  lastCodeforcesRequestMs = Date.now()

  const endpoint = `https://codeforces.com/api/user.status?handle=${encodeURIComponent(cleanHandle)}&from=1&count=15`
  const resp = await fetchFn(endpoint, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  })
  if (!resp.ok) {
    throw new Error(`CODEFORCES_API_HTTP_${resp.status}`)
  }

  const data = (await resp.json()) as {
    status?: string
    comment?: string
    result?: Array<{
      id: number
      verdict?: string
      programmingLanguage?: string
      problem?: { contestId?: number; index?: string; name?: string }
    }>
  }

  if (data.status !== 'OK' || !Array.isArray(data.result)) {
    throw new Error(`CODEFORCES_API_ERROR: ${data.comment ?? 'Unexpected response'}`)
  }

  return data.result.map((sub) => {
    const cid = sub.problem?.contestId
    const idx = sub.problem?.index
    const url =
      cid && idx
        ? `https://codeforces.com/problemset/problem/${cid}/${idx}`
        : 'https://codeforces.com/problemset'
    return {
      id: sub.id,
      contestId: cid,
      index: idx,
      name: sub.problem?.name ?? 'Codeforces Problem',
      verdict: sub.verdict,
      programmingLanguage: sub.programmingLanguage ?? 'Unknown',
      url,
    }
  })
}
