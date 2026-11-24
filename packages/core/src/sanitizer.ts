/**
 * Portolan — Deterministic Output & Environment Sanitizer
 *
 * Strips credentials, Bearer tokens, provider API keys, JWTs, private keys, database URLs,
 * and host user paths from text. Implements deterministic 4-pass scrubbing pipeline.
 */

/** Default maximum captured output per stream: 2 MB */
export const DEFAULT_MAX_OUTPUT_BYTES = 2 * 1024 * 1024

/**
 * Strips credentials, Bearer tokens, provider API keys, JWTs, private keys, database URLs,
 * and host user paths from text. Implements deterministic 4-pass scrubbing pipeline.
 */
export function sanitizeOutput(text: string): string {
  if (!text) return ''

  // Pass 1: High-entropy API tokens, provider keys, and private key blocks
  let sanitized = text.replace(/nvapi-[A-Za-z0-9_\-]{10,}/gi, '[REDACTED_NVIDIA_KEY]')
  sanitized = sanitized.replace(/sk-ant-[A-Za-z0-9_-]{20,}/gi, '[REDACTED_ANTHROPIC_KEY]')
  sanitized = sanitized.replace(/sk-[A-Za-z0-9_-]{20,}/gi, '[REDACTED_OPENAI_KEY]')
  sanitized = sanitized.replace(/(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/gi, '[REDACTED_GITHUB_TOKEN]')
  sanitized = sanitized.replace(/AKIA[0-9A-Z]{16}/g, '[REDACTED_AWS_KEY]')
  sanitized = sanitized.replace(/-----BEGIN [A-Z ]+ PRIVATE KEY-----[\s\S]*?-----END [A-Z ]+ PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]')

  // Pass 2: Authorization headers, Bearer tokens, and JWT strings
  sanitized = sanitized.replace(/Bearer\s+([A-Za-z0-9_\-\.]+)/gi, 'Bearer [REDACTED]')
  sanitized = sanitized.replace(/eyJ[A-Za-z0-9-_]{10,}\.eyJ[A-Za-z0-9-_]{10,}\.[A-Za-z0-9-_.]+/gi, '[REDACTED_JWT]')

  // Pass 3: Basic auth in URLs and database connection strings
  sanitized = sanitized.replace(/(https?:\/\/)([^@\s/]+)@/g, (_match, protocol, userInfo) => {
    if (userInfo.includes(':')) {
      return `${protocol}***:***@`
    }
    return `${protocol}***@`
  })
  sanitized = sanitized.replace(/(?:postgres|postgresql|mysql|mongodb|redis|sqlite):\/\/[^\s"'`]+/gi, '[REDACTED_DATABASE_URL]')

  // Pass 4: Host paths (Windows absolute user profile paths)
  sanitized = sanitized.replace(/[A-Za-z]:\\(?:Users|users)\\[^\\/\r\n\t"']+/gi, '[USER_PROFILE]')
  sanitized = sanitized.replace(/(?:[A-Za-z]:)?\/(?:Users|users)\/[^\\/\r\n\t"']+/gi, '[USER_PROFILE]')

  return sanitized
}

/**
 * Strips provider secrets from subprocess environments so worker child processes
 * never inherit raw provider keys or credentials.
 */
export function sanitizeSubprocessEnv(env: Record<string, string | undefined> = process.env): Record<string, string> {
  const SENSITIVE_KEYS = [
    'OPENAI_API_KEY',
    'ANTHROPIC_API_KEY',
    'GEMINI_API_KEY',
    'NVIDIA_API_KEY',
    'GITHUB_TOKEN',
    'GH_TOKEN',
    'AWS_SECRET_ACCESS_KEY',
    'DATABASE_URL',
  ]

  const clean: Record<string, string> = {}
  for (const [k, v] of Object.entries(env)) {
    if (v !== undefined && !SENSITIVE_KEYS.includes(k.toUpperCase())) {
      clean[k] = v
    }
  }
  return clean
}
