import type { BrowserWindow } from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Validates that an IPC sender frame URL points strictly to the expected local HTML file,
 * normalizing Windows drive-letter casing without weakening origin, host, query, or traversal checks.
 */
export function isMatchingLocalFileUrl(
  frameUrl: string,
  expectedHtmlPath: string,
  platform: NodeJS.Platform = process.platform
): boolean {
  if (!frameUrl || !expectedHtmlPath) {
    return false
  }
  try {
    const parsed = new URL(frameUrl)
    if (parsed.protocol !== 'file:') {
      return false
    }
    if (parsed.hostname !== '' || parsed.username !== '' || parsed.password !== '') {
      return false
    }
    if (parsed.search !== '' || parsed.hash !== '') {
      return false
    }
    // Reject encoded dot-segments, encoded separators, or null bytes before decoding
    if (/%(?:2e|2f|5c|00)/i.test(parsed.pathname) || /\0/.test(parsed.pathname)) {
      return false
    }

    if (platform === 'win32') {
      // On Windows, fileURLToPath requires a drive-letter or valid Windows path; reject POSIX-style paths
      const actualWinPath = path.win32.resolve(fileURLToPath(parsed, { windows: true }))
      const expectedWinPath = path.win32.resolve(expectedHtmlPath)
      return actualWinPath.toLowerCase() === expectedWinPath.toLowerCase()
    }

    const actualPath = path.posix.resolve(fileURLToPath(parsed, { windows: false }))
    const expectedPath = path.posix.resolve(expectedHtmlPath)
    return actualPath === expectedPath
  } catch {
    return false
  }
}

export function isAuthorizedWindowFrame(
  event: Electron.IpcMainInvokeEvent,
  targetWindow: BrowserWindow | null,
  expectedHtmlPath: string
): boolean {
  if (!targetWindow || targetWindow.isDestroyed()) {
    return false
  }
  if (!event.sender || event.sender !== targetWindow.webContents) {
    return false
  }
  if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame) {
    return false
  }
  if (event.senderFrame.parent !== null) {
    return false
  }
  return isMatchingLocalFileUrl(event.senderFrame.url, expectedHtmlPath)
}

export function buildAuthorizedRestartCaller(
  rendererHtmlPath: string,
  companionHtmlPath: string
) {
  return function isAuthorizedRestartCallerImpl(
    event: Electron.IpcMainInvokeEvent,
    activeWindow: BrowserWindow | null,
    activeCompanionWindow?: BrowserWindow | null
  ): boolean {
    if (isAuthorizedWindowFrame(event, activeWindow, rendererHtmlPath)) {
      return true
    }
    if (isAuthorizedWindowFrame(event, activeWindow, companionHtmlPath)) {
      return true
    }
    if (activeCompanionWindow && isAuthorizedWindowFrame(event, activeCompanionWindow, companionHtmlPath)) {
      return true
    }
    return false
  }
}

export function buildValidateOllamaStreamSender(
  rendererHtmlPath: string,
  companionHtmlPath: string
) {
  return function validateOllamaStreamSenderImpl(
    event: Electron.IpcMainInvokeEvent,
    targetWindow: BrowserWindow | null,
    companionWindow?: BrowserWindow | null
  ): { valid: true } | { valid: false; code: string; message: string } {
    if (
      !event.sender ||
      ((!targetWindow || event.sender !== targetWindow.webContents) &&
        (!companionWindow || event.sender !== companionWindow.webContents))
    ) {
      return {
        valid: false,
        code: 'ERR_UNAUTHORIZED_SENDER',
        message: 'Sender is not an authorized window WebContents',
      }
    }
    if (event.sender.isDestroyed() || (event.sender as any).isCrashed?.()) {
      return {
        valid: false,
        code: 'ERR_SENDER_DESTROYED',
        message: 'Sender WebContents is destroyed or crashed',
      }
    }
    if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame) {
      return {
        valid: false,
        code: 'ERR_SUBFRAME_DISALLOWED',
        message: 'Subframes and worker contexts are disallowed',
      }
    }
    if (event.senderFrame.parent !== null) {
      return {
        valid: false,
        code: 'ERR_NESTED_FRAME_DISALLOWED',
        message: 'Nested frames are disallowed',
      }
    }
    if (
      !isMatchingLocalFileUrl(event.senderFrame.url, rendererHtmlPath) &&
      !isMatchingLocalFileUrl(event.senderFrame.url, companionHtmlPath)
    ) {
      return {
        valid: false,
        code: 'ERR_UNTRUSTED_ORIGIN',
        message: 'Sender frame URL does not match authorized local file',
      }
    }
    return { valid: true }
  }
}
