import { describe, it, expect, vi, beforeEach } from 'vitest'
import { registerStudyDataIpcHandlers } from '../ipc/studyDataIpc.js'
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs/promises'

describe('studyDataIpc authorization and profile isolation', () => {
  const handlers = new Map<string, (event: any, ...args: any[]) => Promise<any>>()
  let tempRoot = ''
  let senderValid = true

  beforeEach(async () => {
    handlers.clear()
    senderValid = true
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'portolan-study-ipc-'))
    process.env['PORTOLAN_DATA_ROOT'] = tempRoot

    registerStudyDataIpcHandlers({
      handle: (channel, listener) => {
        handlers.set(channel, listener)
      },
      validateSender: () =>
        senderValid
          ? { valid: true }
          : { valid: false, code: 'ERR_UNAUTHORIZED_SENDER', message: 'Denied' },
      winGetter: () => null,
      companionWinGetter: () => null,
      resolveDiscoveryStorage: () => ({} as any),
      resolveTopicDiscovery: () => ({} as any),
      resolveSuggestions: () => ({} as any),
      resetAllProfileBoundServices: vi.fn(),
      onProfileSwitched: vi.fn().mockResolvedValue(undefined),
    })
  })

  it('rejects unauthorized senders on profile and compass channels', async () => {
    senderValid = false
    for (const ch of [
      'gravitas:profiles-list',
      'gravitas:profiles-active',
      'gravitas:profiles-create',
      'gravitas:profiles-switch',
      'gravitas:compass-get',
      'gravitas:compass-save',
      'gravitas:compass-reset',
      'gravitas:compass-export',
    ]) {
      const fn = handlers.get(ch)!
      await expect(fn({}, {})).rejects.toThrow('ERR_UNAUTHORIZED_SENDER')
    }
  })

  it('validates inputs on profiles-create, profiles-switch, compass-save, and compass-reset', async () => {
    await expect(handlers.get('gravitas:profiles-create')!({}, { displayName: '   ' })).rejects.toThrow(
      'INVALID_ARGUMENT'
    )
    await expect(handlers.get('gravitas:profiles-switch')!({}, '')).rejects.toThrow('INVALID_ARGUMENT')
    await expect(handlers.get('gravitas:compass-save')!({}, null)).rejects.toThrow('INVALID_ARGUMENT')
    await expect(handlers.get('gravitas:compass-reset')!({}, '')).rejects.toThrow('INVALID_ARGUMENT')
  })

  it('creates and switches profiles while isolating profile data roots', async () => {
    const p = await handlers.get('gravitas:profiles-create')!({}, { displayName: 'ECE Student' })
    expect(p.displayName).toBe('ECE Student')
    const switched = await handlers.get('gravitas:profiles-switch')!({}, p.id)
    expect(switched.id).toBe(p.id)
    expect(switched.dataRoot).toContain(p.id)
  })
})
