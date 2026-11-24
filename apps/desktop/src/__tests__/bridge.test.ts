import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import {
  getDesktopBridge,
  requireDesktopBridge,
  isDesktopBridgeAvailable,
  BridgeNotAvailableError,
} from '../renderer/bridge.js'
import type { PortolanDesktopBridge } from '../types.js'

describe('Portolan Unified Bridge Normalization (Phase 4)', () => {
  let createdWindow = false

  beforeEach(() => {
    if (typeof (globalThis as any).window === 'undefined') {
      ;(globalThis as any).window = {}
      createdWindow = true
    } else {
      delete (globalThis as any).window.portolanDesktop
      delete (globalThis as any).window.gravitasDesktop
    }
  })

  afterEach(() => {
    if (createdWindow) {
      delete (globalThis as any).window
      createdWindow = false
    } else if (typeof (globalThis as any).window !== 'undefined') {
      delete (globalThis as any).window.portolanDesktop
      delete (globalThis as any).window.gravitasDesktop
    }
  })

  it('1. returns null when window is undefined', () => {
    delete (globalThis as any).window
    expect(getDesktopBridge()).toBeNull()
    expect(isDesktopBridgeAvailable()).toBe(false)
  })

  it('2. returns null when neither bridge is present on window', () => {
    ;(globalThis as any).window = {}
    expect(getDesktopBridge()).toBeNull()
    expect(isDesktopBridgeAvailable()).toBe(false)
  })

  it('3. throws BridgeNotAvailableError when requireDesktopBridge is called without bridge', () => {
    ;(globalThis as any).window = {}
    expect(() => requireDesktopBridge()).toThrow(BridgeNotAvailableError)
    expect(() => requireDesktopBridge()).toThrow('Portolan desktop bridge is not available')
  })

  it('4. resolves primary Portolan bridge when available', () => {
    const mockPortolanBridge = {
      getHealth: async () => ({ status: 'HEALTHY' }),
      appName: 'Portolan',
    } as unknown as PortolanDesktopBridge

    ;(globalThis as any).window.portolanDesktop = mockPortolanBridge

    expect(getDesktopBridge()).toBe(mockPortolanBridge)
    expect(requireDesktopBridge()).toBe(mockPortolanBridge)
    expect(isDesktopBridgeAvailable()).toBe(true)
  })

  it('5. falls back to legacy Gravitas bridge when Portolan bridge is absent', () => {
    const mockGravitasBridge = {
      getHealth: async () => ({ status: 'HEALTHY' }),
      appName: 'Gravitas',
    } as unknown as PortolanDesktopBridge

    ;(globalThis as any).window.gravitasDesktop = mockGravitasBridge

    expect(getDesktopBridge()).toBe(mockGravitasBridge)
    expect(requireDesktopBridge()).toBe(mockGravitasBridge)
    expect(isDesktopBridgeAvailable()).toBe(true)
  })

  it('6. strictly prioritizes Portolan bridge when both are present', () => {
    const mockPortolanBridge = { id: 'portolan-primary' } as unknown as PortolanDesktopBridge
    const mockGravitasBridge = { id: 'gravitas-legacy' } as unknown as PortolanDesktopBridge

    ;(globalThis as any).window.portolanDesktop = mockPortolanBridge
    ;(globalThis as any).window.gravitasDesktop = mockGravitasBridge

    expect(getDesktopBridge()).toBe(mockPortolanBridge)
    expect((getDesktopBridge() as any).id).toBe('portolan-primary')
  })

  it('7. safely ignores non-object bridge values', () => {
    ;(globalThis as any).window.portolanDesktop = 'invalid-string'
    ;(globalThis as any).window.gravitasDesktop = null

    expect(getDesktopBridge()).toBeNull()
    expect(isDesktopBridgeAvailable()).toBe(false)
  })
})
