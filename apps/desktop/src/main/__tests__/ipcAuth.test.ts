import { describe, it, expect } from 'vitest'
import { isMatchingLocalFileUrl, isAuthorizedWindowFrame } from '../ipcAuth.js'

const WIN_HTML = 'C:\\Users\\student\\PORTOLAN\\apps\\desktop\\dist\\renderer\\index.html'
const POSIX_HTML = '/home/student/portolan/apps/desktop/dist/renderer/index.html'

function makeWindowAndEvent(overrides: {
  url?: string
  destroyed?: boolean
  sameSender?: boolean
  sameMainFrame?: boolean
  parent?: unknown
}) {
  const mainFrame = {
    url: overrides.url ?? `file:///${WIN_HTML.replace(/\\/g, '/')}`,
    parent: overrides.parent ?? null,
  }
  const webContents = {
    mainFrame,
    isDestroyed: () => Boolean(overrides.destroyed),
  }
  const targetWindow = {
    isDestroyed: () => Boolean(overrides.destroyed),
    webContents,
  } as any
  const event = {
    sender: overrides.sameSender === false ? {} : webContents,
    senderFrame: overrides.sameMainFrame === false ? { ...mainFrame } : mainFrame,
  } as any
  return { targetWindow, event }
}

describe('IPC Frame Authorization & Windows Drive-Letter Normalization', () => {
  describe('isMatchingLocalFileUrl (Windows)', () => {
    it('accepts uppercase and lowercase Windows drive letters for the exact HTML path', () => {
      expect(
        isMatchingLocalFileUrl(
          'file:///C:/Users/student/PORTOLAN/apps/desktop/dist/renderer/index.html',
          WIN_HTML,
          'win32'
        )
      ).toBe(true)
      expect(
        isMatchingLocalFileUrl(
          'file:///c:/Users/student/PORTOLAN/apps/desktop/dist/renderer/index.html',
          WIN_HTML,
          'win32'
        )
      ).toBe(true)
      expect(
        isMatchingLocalFileUrl(
          'file:///c:/users/student/portolan/apps/desktop/dist/renderer/index.html',
          WIN_HTML,
          'win32'
        )
      ).toBe(true)
    })

    it('accepts space-encoded local paths matching expected Windows path', () => {
      const spaced = 'C:\\Users\\My Student\\PORTOLAN\\dist\\index.html'
      expect(
        isMatchingLocalFileUrl('file:///c:/Users/My%20Student/PORTOLAN/dist/index.html', spaced, 'win32')
      ).toBe(true)
    })

    it('rejects non-file origins (http, https, javascript, data, about)', () => {
      expect(isMatchingLocalFileUrl('https://localhost/index.html', WIN_HTML, 'win32')).toBe(false)
      expect(isMatchingLocalFileUrl('http://127.0.0.1:3000/index.html', WIN_HTML, 'win32')).toBe(false)
      expect(isMatchingLocalFileUrl('javascript:alert(1)', WIN_HTML, 'win32')).toBe(false)
      expect(isMatchingLocalFileUrl('data:text/html,<h1>x</h1>', WIN_HTML, 'win32')).toBe(false)
      expect(isMatchingLocalFileUrl('about:blank', WIN_HTML, 'win32')).toBe(false)
    })

    it('rejects remote/UNC hosts, credentials, query strings, and fragments', () => {
      expect(
        isMatchingLocalFileUrl(
          'file://attacker/C:/Users/student/PORTOLAN/apps/desktop/dist/renderer/index.html',
          WIN_HTML,
          'win32'
        )
      ).toBe(false)
      expect(
        isMatchingLocalFileUrl(
          'file:///C:/Users/student/PORTOLAN/apps/desktop/dist/renderer/index.html?evil=1',
          WIN_HTML,
          'win32'
        )
      ).toBe(false)
      expect(
        isMatchingLocalFileUrl(
          'file:///C:/Users/student/PORTOLAN/apps/desktop/dist/renderer/index.html#hash',
          WIN_HTML,
          'win32'
        )
      ).toBe(false)
    })

    it('rejects encoded traversal, encoded slashes, null bytes, and sibling files', () => {
      expect(
        isMatchingLocalFileUrl(
          'file:///C:/Users/student/PORTOLAN/apps/desktop/dist/renderer/%2e%2e/evil.html',
          WIN_HTML,
          'win32'
        )
      ).toBe(false)
      expect(
        isMatchingLocalFileUrl(
          'file:///C:/Users/student/PORTOLAN/apps/desktop/dist/renderer/../evil.html',
          WIN_HTML,
          'win32'
        )
      ).toBe(false)
      expect(
        isMatchingLocalFileUrl(
          'file:///C:/Users/student/PORTOLAN/apps/desktop/dist/renderer/index.html%00.png',
          WIN_HTML,
          'win32'
        )
      ).toBe(false)
      expect(
        isMatchingLocalFileUrl(
          'file:///C:/Users/student/PORTOLAN/apps/desktop/dist/renderer/other.html',
          WIN_HTML,
          'win32'
        )
      ).toBe(false)
    })

    it('rejects malformed URLs', () => {
      expect(isMatchingLocalFileUrl('not a valid url', WIN_HTML, 'win32')).toBe(false)
      expect(isMatchingLocalFileUrl('', WIN_HTML, 'win32')).toBe(false)
    })
  })

  describe('isMatchingLocalFileUrl (POSIX)', () => {
    it('enforces exact case-sensitive match on POSIX', () => {
      expect(
        isMatchingLocalFileUrl(
          'file:///home/student/portolan/apps/desktop/dist/renderer/index.html',
          POSIX_HTML,
          'linux'
        )
      ).toBe(true)
      expect(
        isMatchingLocalFileUrl(
          'file:///Home/student/portolan/apps/desktop/dist/renderer/index.html',
          POSIX_HTML,
          'linux'
        )
      ).toBe(false)
    })
  })

  describe('isAuthorizedWindowFrame', () => {
    it('rejects destroyed windows, wrong webContents, subframes, and nested frames', () => {
      const ok = makeWindowAndEvent({})
      expect(isAuthorizedWindowFrame(ok.event, ok.targetWindow, WIN_HTML)).toBe(true)

      const destroyed = makeWindowAndEvent({ destroyed: true })
      expect(isAuthorizedWindowFrame(destroyed.event, destroyed.targetWindow, WIN_HTML)).toBe(false)

      const wrongSender = makeWindowAndEvent({ sameSender: false })
      expect(isAuthorizedWindowFrame(wrongSender.event, wrongSender.targetWindow, WIN_HTML)).toBe(false)

      const subframe = makeWindowAndEvent({ sameMainFrame: false })
      expect(isAuthorizedWindowFrame(subframe.event, subframe.targetWindow, WIN_HTML)).toBe(false)

      const nested = makeWindowAndEvent({ parent: {} })
      expect(isAuthorizedWindowFrame(nested.event, nested.targetWindow, WIN_HTML)).toBe(false)
    })
  })
})
