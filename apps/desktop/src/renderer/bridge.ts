/**
 * Portolan — Unified Desktop Bridge Accessor
 *
 * Centralizes resolution of the Electron contextBridge across renderers.
 * Prioritizes `window.portolanDesktop`, gracefully falling back to `window.gravitasDesktop`
 * for 100% backward compatibility.
 */

import type { PortolanDesktopBridge, GravitasDesktopBridge } from '../types.js'

declare global {
  interface Window {
    portolanDesktop?: PortolanDesktopBridge
    gravitasDesktop?: GravitasDesktopBridge
  }
}

export class BridgeNotAvailableError extends Error {
  public constructor(message = 'Portolan desktop bridge is not available in the current window context.') {
    super(message)
    this.name = 'BridgeNotAvailableError'
  }
}

/**
 * Retrieves the active desktop bridge interface if available in the current environment.
 * Prioritizes `window.portolanDesktop`, with deterministic fallback to `window.gravitasDesktop`.
 *
 * @returns The resolved `PortolanDesktopBridge` interface, or `null` if running outside Electron.
 */
export function getDesktopBridge(): PortolanDesktopBridge | null {
  if (typeof window === 'undefined') {
    return null
  }

  // 1. Primary Portolan Bridge
  if (window.portolanDesktop && typeof window.portolanDesktop === 'object') {
    return window.portolanDesktop
  }

  // 2. Backward-Compatible Gravitas Bridge
  if (window.gravitasDesktop && typeof window.gravitasDesktop === 'object') {
    return window.gravitasDesktop
  }

  return null
}

/**
 * Retrieves the active desktop bridge interface, throwing an explicit error if missing.
 * Use in renderer components and event handlers where desktop bridge availability is required.
 *
 * @throws {BridgeNotAvailableError} if running outside the Electron desktop container.
 */
export function requireDesktopBridge(): PortolanDesktopBridge {
  const bridge = getDesktopBridge()
  if (!bridge) {
    throw new BridgeNotAvailableError()
  }
  return bridge
}

/**
 * Helper to determine whether the desktop bridge is available.
 */
export function isDesktopBridgeAvailable(): boolean {
  return getDesktopBridge() !== null
}
