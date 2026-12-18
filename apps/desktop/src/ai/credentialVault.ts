/**
 * Profile-Scoped safeStorage Credential Persistence
 *
 * Fail-closed: if Electron safeStorage.isEncryptionAvailable() is false,
 * secrets are NEVER written to disk in plaintext; save() throws SAFE_STORAGE_UNAVAILABLE.
 */

import fs from 'node:fs'
import path from 'node:path'
import type { CredentialVaultPersistence } from '@gravitas/gateways'

export interface SafeStorageLike {
  isEncryptionAvailable(): boolean
  encryptString(plainText: string): Buffer
  decryptString(encrypted: Buffer): string
}

export class SafeStorageUnavailableError extends Error {
  public readonly code = 'SAFE_STORAGE_UNAVAILABLE'
  public constructor(message = 'SAFE_STORAGE_UNAVAILABLE: OS credential encryption is not available.') {
    super(message)
    this.name = 'SafeStorageUnavailableError'
  }
}

export function createProfileCredentialPersistence(options: {
  readonly profileDataRoot: string
  readonly safeStorage: SafeStorageLike | null | undefined
}): CredentialVaultPersistence & { isEncryptionAvailable(): boolean } {
  const credFilePath = path.join(options.profileDataRoot, 'ai-credentials.enc.json')

  const isEncryptionAvailable = (): boolean => {
    try {
      return Boolean(options.safeStorage?.isEncryptionAvailable?.())
    } catch {
      return false
    }
  }

  return {
    isEncryptionAvailable,

    loadAll(): Record<string, string> {
      if (!isEncryptionAvailable()) {
        return {}
      }
      try {
        if (!fs.existsSync(credFilePath)) {
          return {}
        }
        const raw = JSON.parse(fs.readFileSync(credFilePath, 'utf8')) as Record<string, unknown>
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
          return {}
        }
        const out: Record<string, string> = {}
        for (const [k, enc] of Object.entries(raw)) {
          if (typeof enc === 'string' && enc.length > 0) {
            try {
              out[k] = options.safeStorage!.decryptString(Buffer.from(enc, 'base64'))
            } catch {
              // Skip corrupted entry without crashing profile load
            }
          }
        }
        return out
      } catch {
        return {}
      }
    },

    save(ref: string, secret: string): void {
      if (!isEncryptionAvailable()) {
        throw new SafeStorageUnavailableError()
      }
      let existing: Record<string, string> = {}
      if (fs.existsSync(credFilePath)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(credFilePath, 'utf8'))
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            existing = parsed as Record<string, string>
          }
        } catch {}
      }
      existing[ref] = options.safeStorage!.encryptString(secret).toString('base64')
      fs.mkdirSync(path.dirname(credFilePath), { recursive: true })
      fs.writeFileSync(credFilePath, JSON.stringify(existing, null, 2), 'utf8')
    },

    remove(ref: string): void {
      if (!fs.existsSync(credFilePath)) {
        return
      }
      try {
        const parsed = JSON.parse(fs.readFileSync(credFilePath, 'utf8')) as Record<string, string>
        if (!parsed || typeof parsed !== 'object') return
        delete parsed[ref]
        fs.writeFileSync(credFilePath, JSON.stringify(parsed, null, 2), 'utf8')
      } catch {}
    },
  }
}
