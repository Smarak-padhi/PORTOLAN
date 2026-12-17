/**
 * Portolan Opportunity Radar — URL & SSRF Security Guard
 *
 * TypeScript port of HACKATHON RADAR's `validate_public_url` with:
 * - http/https only, no embedded credentials, ports 80/443 only
 * - localhost / .local / .internal / metadata.google.internal blocking
 * - Private, loopback, link-local, multicast, unspecified, CGNAT (100.64.0.0/10),
 *   and IPv6 ULA/link-local/loopback IP blocking
 * - DNS resolution check to prevent DNS rebinding
 * - Hop-by-hop redirect revalidation (max 3 redirects) & response size bounds
 */

import dns from 'node:dns/promises'
import net from 'node:net'

const ALLOWED_HTTP_PORTS = new Set(['', '80', '443'])
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024 // 2 MB
const DEFAULT_TIMEOUT_MS = 12_000
const MAX_REDIRECTS = 3

export type DnsLookupFn = (hostname: string) => Promise<readonly { address: string; family: number }[]>

export class SsrfBlockedError extends Error {
  public readonly code = 'SSRF_BLOCKED'
  constructor(message: string) {
    super(message)
    this.name = 'SsrfBlockedError'
  }
}

function ipv4ToUint32(ip: string): number {
  const parts = ip.split('.').map(Number)
  return (((parts[0]! << 24) | (parts[1]! << 16) | (parts[2]! << 8) | parts[3]!) >>> 0)
}

function isIpv4InCidr(ip: string, baseIp: string, prefixLen: number): boolean {
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0
  return (ipv4ToUint32(ip) & mask) === (ipv4ToUint32(baseIp) & mask)
}

function parseIpv6Hextets(ip: string): number[] | null {
  const halves = ip.split('::')
  if (halves.length > 2) return null

  const parseSide = (side: string): number[] | null => {
    if (!side) return []
    const parts = side.split(':')
    const out: number[] = []
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]!
      if (part.includes('.')) {
        if (i !== parts.length - 1 || net.isIP(part) !== 4) return null
        const octets = part.split('.').map(Number)
        out.push(((octets[0]! << 8) | octets[1]!) >>> 0)
        out.push(((octets[2]! << 8) | octets[3]!) >>> 0)
      } else {
        if (!/^[0-9a-f]{1,4}$/i.test(part)) return null
        out.push(parseInt(part, 16))
      }
    }
    return out
  }

  const left = parseSide(halves[0]!)
  if (!left) return null
  if (halves.length === 1) {
    return left.length === 8 ? left : null
  }
  const right = parseSide(halves[1]!)
  if (!right) return null
  const missing = 8 - (left.length + right.length)
  if (missing < 1) return null
  return [...left, ...new Array<number>(missing).fill(0), ...right]
}

function hextetsToIpv4(hi: number, lo: number): string {
  return `${(hi >>> 8) & 0xff}.${hi & 0xff}.${(lo >>> 8) & 0xff}.${lo & 0xff}`
}

export function isPublicIpAddress(rawIp: string): boolean {
  // Strip IPv6 zone ID if present
  const ip = rawIp.split('%')[0]!.trim().toLowerCase()
  const version = net.isIP(ip)
  if (version === 0) return false

  if (version === 4) {
    if (
      isIpv4InCidr(ip, '0.0.0.0', 8) || // Unspecified / current network
      isIpv4InCidr(ip, '10.0.0.0', 8) || // RFC 1918
      isIpv4InCidr(ip, '100.64.0.0', 10) || // CGNAT RFC 6598
      isIpv4InCidr(ip, '127.0.0.0', 8) || // Loopback
      isIpv4InCidr(ip, '169.254.0.0', 16) || // Link-local / cloud metadata
      isIpv4InCidr(ip, '172.16.0.0', 12) || // RFC 1918
      isIpv4InCidr(ip, '192.0.0.0', 24) || // IETF protocol assignments
      isIpv4InCidr(ip, '192.0.2.0', 24) || // TEST-NET-1
      isIpv4InCidr(ip, '192.168.0.0', 16) || // RFC 1918
      isIpv4InCidr(ip, '198.18.0.0', 15) || // Benchmarking
      isIpv4InCidr(ip, '198.51.100.0', 24) || // TEST-NET-2
      isIpv4InCidr(ip, '203.0.113.0', 24) || // TEST-NET-3
      isIpv4InCidr(ip, '224.0.0.0', 4) || // Multicast
      isIpv4InCidr(ip, '240.0.0.0', 4) // Reserved / broadcast
    ) {
      return false
    }
    return true
  }

  // IPv6 checks via full 8-hextet parsing (handles ::ffff:7f00:1, ::ffff:127.0.0.1, etc.)
  const h = parseIpv6Hextets(ip)
  if (!h) return false

  // ::/128 (unspecified) and ::1/128 (loopback) and ::/96 (deprecated IPv4-compatible)
  if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0) {
    return false
  }
  // ::ffff:0:0/96 (IPv4-mapped IPv6) -> check embedded IPv4
  if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0xffff) {
    return isPublicIpAddress(hextetsToIpv4(h[6]!, h[7]!))
  }
  // 64:ff9b::/96 & 64:ff9b:1::/48 (NAT64)
  if (h[0] === 0x0064 && h[1] === 0xff9b && (h[2] === 0 || h[2] === 1)) {
    return false
  }
  // 100::/64 (Discard-Only)
  if (h[0] === 0x0100 && h[1] === 0 && h[2] === 0 && h[3] === 0) {
    return false
  }
  // 2001:db8::/32 (Documentation)
  if (h[0] === 0x2001 && h[1] === 0x0db8) {
    return false
  }
  // 2002::/16 (6to4) -> check embedded IPv4
  if (h[0] === 0x2002) {
    return isPublicIpAddress(hextetsToIpv4(h[1]!, h[2]!))
  }
  // fc00::/7 (ULA)
  if ((h[0]! & 0xfe00) === 0xfc00) {
    return false
  }
  // fe80::/10 (Link-local)
  if ((h[0]! & 0xffc0) === 0xfe80) {
    return false
  }
  // ff00::/8 (Multicast)
  if ((h[0]! & 0xff00) === 0xff00) {
    return false
  }
  return true
}

const defaultDnsLookup: DnsLookupFn = async (hostname: string) => {
  return dns.lookup(hostname, { all: true })
}

/**
 * Validates that a URL targets a public http/https endpoint and resolves only to global unicast IPs.
 */
export async function validatePublicUrl(
  rawUrl: string,
  dnsLookup: DnsLookupFn = defaultDnsLookup
): Promise<readonly string[]> {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new SsrfBlockedError('Only valid http/https URLs are supported')
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new SsrfBlockedError('Only valid http/https URLs are supported')
  }
  if (!parsed.hostname) {
    throw new SsrfBlockedError('URL hostname is required')
  }
  if (parsed.username || parsed.password) {
    throw new SsrfBlockedError('Embedded URL credentials are not allowed')
  }
  if (!ALLOWED_HTTP_PORTS.has(parsed.port)) {
    throw new SsrfBlockedError(`Non-standard HTTP port (${parsed.port}) is blocked`)
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, '').replace(/^\[|\]$/g, '')
  if (
    host === 'localhost' ||
    host === 'localhost.localdomain' ||
    host === 'metadata.google.internal' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new SsrfBlockedError('Localhost, .local, and .internal hostnames are blocked')
  }

  // If hostname is already an IP literal, validate directly
  if (net.isIP(host) !== 0) {
    if (!isPublicIpAddress(host)) {
      throw new SsrfBlockedError(`Access to non-public IP address (${host}) is blocked`)
    }
    return [host]
  }

  let records: readonly { address: string; family: number }[]
  try {
    records = await dnsLookup(host)
  } catch {
    throw new SsrfBlockedError(`Could not resolve hostname: ${host}`)
  }

  if (!records || records.length === 0) {
    throw new SsrfBlockedError(`No public IP resolved for ${host}`)
  }

  const resolvedIps: string[] = []
  for (const rec of records) {
    if (!isPublicIpAddress(rec.address)) {
      throw new SsrfBlockedError(`Access to non-public IP address (${rec.address}) is blocked`)
    }
    if (!resolvedIps.includes(rec.address)) {
      resolvedIps.push(rec.address)
    }
  }

  return resolvedIps
}

export interface SafeFetchOptions {
  readonly headers?: Record<string, string>
  readonly signal?: AbortSignal
  readonly timeoutMs?: number
  readonly maxBytes?: number
  readonly maxRetries?: number
  readonly fetchFn?: typeof fetch
  readonly dnsLookup?: DnsLookupFn
}

export interface SafeFetchResponse {
  readonly status: number
  readonly finalUrl: string
  readonly body: string
  readonly etag?: string
  readonly lastModified?: string
  readonly notModified: boolean
}

async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  const contentLength = response.headers.get('content-length')
  if (contentLength && Number(contentLength) > maxBytes) {
    throw new Error(`RESPONSE_TOO_LARGE: Content-Length ${contentLength} exceeds ${maxBytes} bytes`)
  }
  const reader = response.body?.getReader()
  if (!reader) {
    const text = await response.text()
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new Error(`RESPONSE_TOO_LARGE: body exceeds ${maxBytes} bytes`)
    }
    return text
  }

  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (value) {
      total += value.byteLength
      if (total > maxBytes) {
        try {
          await reader.cancel()
        } catch {}
        throw new Error(`RESPONSE_TOO_LARGE: stream exceeded ${maxBytes} bytes`)
      }
      chunks.push(value)
    }
  }
  return Buffer.concat(chunks).toString('utf8')
}

/**
 * Safely fetches a public URL with:
 * - SSRF validation before request and on every redirect hop (max 3 redirects)
 * - Timeout & AbortSignal cancellation
 * - Exponential backoff on transient 5xx/network errors
 * - Strict response byte limit
 */
export async function safeFetchPublicUrl(
  url: string,
  options: SafeFetchOptions = {}
): Promise<SafeFetchResponse> {
  const fetchImpl = options.fetchFn ?? fetch
  const dnsLookup = options.dnsLookup ?? defaultDnsLookup
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxRetries = options.maxRetries ?? 2

  let lastError: unknown
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options.signal?.aborted) {
      throw new Error('ABORTED')
    }

    let currentUrl = url
    try {
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        await validatePublicUrl(currentUrl, dnsLookup)

        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(new Error('REQUEST_TIMEOUT')), timeoutMs)
        const onParentAbort = () => controller.abort(options.signal?.reason ?? new Error('ABORTED'))
        options.signal?.addEventListener('abort', onParentAbort, { once: true })

        let resp: Response
        try {
          resp = await fetchImpl(currentUrl, {
            method: 'GET',
            headers: {
              'User-Agent': 'Portolan-Radar/1.0 (+local-first)',
              ...(options.headers ?? {}),
            },
            redirect: 'manual',
            signal: controller.signal,
          })
        } finally {
          clearTimeout(timer)
          options.signal?.removeEventListener('abort', onParentAbort)
        }

        if (resp.status >= 300 && resp.status < 400 && resp.status !== 304) {
          const location = resp.headers.get('location')
          if (!location) {
            throw new Error(`Redirect (${resp.status}) missing Location header`)
          }
          if (hop === MAX_REDIRECTS) {
            throw new Error(`Exceeded maximum redirects (${MAX_REDIRECTS})`)
          }
          currentUrl = new URL(location, currentUrl).toString()
          continue
        }

        if (resp.status === 304) {
          return {
            status: 304,
            finalUrl: currentUrl,
            body: '',
            etag: resp.headers.get('etag') ?? undefined,
            lastModified: resp.headers.get('last-modified') ?? undefined,
            notModified: true,
          }
        }

        if (resp.status >= 500 && attempt < maxRetries) {
          throw new Error(`TRANSIENT_HTTP_${resp.status}`)
        }

        if (resp.status < 200 || resp.status >= 300) {
          throw new Error(`HTTP_${resp.status}`)
        }

        const body = await readBoundedText(resp, maxBytes)
        return {
          status: resp.status,
          finalUrl: currentUrl,
          body,
          etag: resp.headers.get('etag') ?? undefined,
          lastModified: resp.headers.get('last-modified') ?? undefined,
          notModified: false,
        }
      }
    } catch (err) {
      if (err instanceof SsrfBlockedError || options.signal?.aborted) {
        throw err
      }
      lastError = err
      if (attempt < maxRetries) {
        const delayMs = 200 * Math.pow(2, attempt)
        await new Promise((r) => setTimeout(r, delayMs))
        continue
      }
      throw err
    }
  }

  throw lastError instanceof Error ? lastError : new Error('FETCH_FAILED')
}
