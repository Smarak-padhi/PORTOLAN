import { marked } from 'marked'
import katex from 'katex'

/**
 * Gate B3: Markdown renderer with KaTeX mathematical expression support
 */
export function renderMarkdownWithMath(markdownText: string): string {
  if (!markdownText) return ''
  const mathPlaceholders: { token: string; html: string }[] = []
  let tokenCounter = 0

  // 1. Display math blocks: $$ ... $$
  let processed = markdownText.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => {
    const token = `KATEXBLOCK${tokenCounter++}TOKEN`
    try {
      const html = katex.renderToString(tex.trim(), { displayMode: true, throwOnError: false })
      mathPlaceholders.push({
        token,
        html: `<div class="katex-display-math" style="margin: 14px 0; overflow-x: auto; text-align: center; padding: 6px 0;">${html}</div>`,
      })
    } catch {
      mathPlaceholders.push({ token, html: `<code>$$${tex}$$</code>` })
    }
    return token
  })

  // 2. Inline math expressions: $ ... $
  processed = processed.replace(/(^|[^\\])\$([^\$\n]+?)\$/g, (_, prefix, tex) => {
    const token = `KATEXINLINE${tokenCounter++}TOKEN`
    try {
      const html = katex.renderToString(tex.trim(), { displayMode: false, throwOnError: false })
      mathPlaceholders.push({
        token,
        html: `<span class="katex-inline-math" style="padding: 0 2px;">${html}</span>`,
      })
    } catch {
      mathPlaceholders.push({ token, html: `<code>$${tex}$</code>` })
    }
    return `${prefix}${token}`
  })

  // 3. Parse Markdown using marked (escape raw HTML tags first to prevent XSS from untrusted text)
  const safeMarkdown = processed.replace(/</g, '&lt;').replace(/>/g, '&gt;')
  let html = ''
  try {
    html = marked.parse(safeMarkdown, { async: false, breaks: true }) as string
  } catch {
    html = safeMarkdown
  }

  // 4. Restore math placeholders safely (split/join avoids $ regex replacement corruption in KaTeX output)
  for (const { token, html: mathHtml } of mathPlaceholders) {
    html = html.split(token).join(mathHtml)
  }

  return html
}
