import React, { useEffect, useRef } from 'react'
import { EditorState, Compartment } from '@codemirror/state'
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { bracketMatching, foldGutter, indentOnInput, syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language'
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete'
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search'
import { python } from '@codemirror/lang-python'
import { javascript } from '@codemirror/lang-javascript'
import { cpp } from '@codemirror/lang-cpp'
import { java } from '@codemirror/lang-java'
import { oneDark } from '@codemirror/theme-one-dark'
import {
  ARCHIVAL_PORTOLAN_TOKENS,
  CELESTIAL_ASTROLABE_TOKENS,
  OBSIDIAN_BLACK_TOKENS,
  PAPER_WHITE_TOKENS,
  type FolioThemeTokens,
} from '../studio/telemetryCodexTokens.js'

export interface DsaCodeEditorProps {
  readonly value: string
  readonly onChange: (next: string) => void
  readonly language?: 'python' | 'javascript' | 'cpp' | 'java'
  readonly tokens: FolioThemeTokens
  readonly editorTheme?: 'match' | 'dark' | 'light'
  readonly fontSize?: number
  readonly ariaLabel?: string
}

function getLanguageExtension(lang: DsaCodeEditorProps['language']) {
  switch (lang) {
    case 'javascript':
      return javascript()
    case 'cpp':
      return cpp()
    case 'java':
      return java()
    default:
      return python()
  }
}

/**
 * Lightweight, CSP-safe CodeMirror 6 Editor for Practice Lab.
 * Bundles locally with zero remote scripts/eval and lazy-loads with DsaWorkspace.
 */
export const DsaCodeEditor: React.FC<DsaCodeEditorProps> = ({
  value,
  onChange,
  language = 'python',
  tokens,
  editorTheme = 'match',
  fontSize = 13.5,
  ariaLabel = 'Python solution editor',
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const viewRef = useRef<EditorView | null>(null)
  const onChangeRef = useRef(onChange)
  const themeCompartment = useRef(new Compartment())
  const langCompartment = useRef(new Compartment())
  onChangeRef.current = onChange

  const useDark = editorTheme === 'dark' || (editorTheme === 'match' && tokens.isDark)

  const resolveEditorTokens = (dark: boolean): FolioThemeTokens => {
    if (dark === tokens.isDark) return tokens
    if (dark) {
      return tokens.themeId === 'paper-white' ? OBSIDIAN_BLACK_TOKENS : CELESTIAL_ASTROLABE_TOKENS
    }
    return tokens.themeId === 'obsidian-black' ? PAPER_WHITE_TOKENS : ARCHIVAL_PORTOLAN_TOKENS
  }

  const buildThemeExt = (dark: boolean, sizePx: number) => {
    const editorTokens = resolveEditorTokens(dark)
    return [
      ...(dark ? [oneDark] : [syntaxHighlighting(defaultHighlightStyle)]),
      EditorView.theme(
        {
          '&': {
            height: '100%',
            fontSize: `${sizePx}px`,
            fontFamily: editorTokens.fontMono,
            backgroundColor: editorTokens.codeBg,
            color: editorTokens.textPrimary,
          },
          '.cm-scroller': {
            overflow: 'auto',
            fontFamily: editorTokens.fontMono,
            lineHeight: '1.6',
          },
          '.cm-gutters': {
            backgroundColor: editorTokens.bgSurface,
            borderRight: `1px solid ${editorTokens.borderHairline}`,
            color: editorTokens.textMuted,
          },
        },
        { dark }
      ),
    ]
  }

  useEffect(() => {
    if (!hostRef.current) return
    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        foldGutter(),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        autocompletion(),
        highlightSelectionMatches(),
        keymap.of([
          ...closeBracketsKeymap,
          ...completionKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          ...searchKeymap,
          indentWithTab,
        ]),
        langCompartment.current.of(getLanguageExtension(language)),
        themeCompartment.current.of(buildThemeExt(useDark, fontSize)),
        EditorView.contentAttributes.of({ 'aria-label': ariaLabel }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString())
          }
        }),
      ],
    })
    const view = new EditorView({ state, parent: hostRef.current })
    viewRef.current = view
    return () => {
      view.destroy()
      viewRef.current = null
    }
  }, [])

  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    const currentDoc = view.state.doc.toString()
    if (value !== currentDoc) {
      view.dispatch({
        changes: { from: 0, to: currentDoc.length, insert: value },
      })
    }
  }, [value])

  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    view.dispatch({
      effects: [
        themeCompartment.current.reconfigure(buildThemeExt(useDark, fontSize)),
        langCompartment.current.reconfigure(getLanguageExtension(language)),
      ],
    })
  }, [useDark, fontSize, language, tokens.themeId, tokens.codeBg, tokens.bgSurface, tokens.textPrimary, tokens.borderHairline, tokens.textMuted])

  return (
    <div
      ref={hostRef}
      data-testid="dsa-codemirror-editor"
      style={{
        width: '100%',
        height: '100%',
        minHeight: '240px',
        border: `1px solid ${tokens.codeBorder}`,
        borderRadius: '8px',
        overflow: 'hidden',
      }}
    />
  )
}
export default DsaCodeEditor
