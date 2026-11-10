import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Markdown } from './markdown'

const html = (text: string) => renderToStaticMarkup(createElement(Markdown, null, text))

// The texts of streams, groups and steps are written by leads and shown to every volunteer:
// whatever a text holds, the page gets text, a few elements and safe links, never script.
describe('Markdown', () => {
  it('renders paragraphs, emphasis, lists and headings below the page’s own', () => {
    const out = html('# Title\n\nSome **bold** text.\n\n1. One\n2. Two\n\n- A\n- B')

    expect(out).toContain('<h3')
    expect(out).not.toContain('<h1')
    expect(out).toContain('<p>Some <strong>bold</strong> text.</p>')
    expect(out).toMatch(/<ol[^>]*><li>One<\/li><li>Two<\/li><\/ol>/)
    expect(out).toContain('<ul><li>A</li><li>B</li></ul>')
  })

  it('wraps a single line too', () => {
    expect(html('One line.')).toBe('<div class="prose"><p>One line.</p></div>')
  })

  it('opens a link to the web in a new tab, written or bare', () => {
    const out = html('[The tool](https://act.controlai.org/) and https://example.org/page')

    expect(out).toContain(
      '<a href="https://act.controlai.org/" target="_blank" rel="noopener noreferrer">The tool',
    )
    expect(out).toContain('<a href="https://example.org/page" target="_blank"')
  })

  it('links a page of the hub and an email address', () => {
    expect(html('[Quick actions](/s/quick-actions)')).toContain('href="/s/quick-actions"')
    expect(html('[Step 2](/s/town-halls/2)')).toContain('href="/s/town-halls/2"')
    expect(html('[Your hub](/)')).toContain('href="/"')
    expect(html('[Write us](mailto:hello@pfpai.org)')).toContain('href="mailto:hello@pfpai.org"')
  })

  it('links nothing else: the words stay, the link goes', () => {
    for (const target of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      '//evil.example/path',
      '/..//evil.example/path',
      '/./evil.example',
      '/s//evil.example',
      '/%2F/evil.example',
      'ftp://example.org/file',
    ]) {
      const out = html(`[click me](${target})`)
      expect(out).toContain('click me')
      expect(out).not.toContain('<a')
      expect(out).not.toContain('href')
    }
    // A backslash, which a browser may read as a slash.
    expect(html('[click me](/\\evil.example)')).not.toContain('<a')
  })

  it('shows raw HTML as the text it is', () => {
    const out = html(
      'Hello <script>alert(1)</script> <img src=x onerror=alert(1)> <b onclick="x()">bold</b>\n\n<iframe src="https://evil.example"></iframe>',
    )

    // No element but the paragraphs, a link and its mark; no attribute that runs anything.
    expect(
      out.match(/<[a-z]+/g)?.filter((tag) => !['<div', '<p', '<a', '<svg', '<path'].includes(tag)),
    ).toEqual([])
    expect(out).not.toMatch(/<[a-z][^>]*\son\w+=/i)
    expect(out).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  })

  it('loads no image: its description stands instead', () => {
    const out = html('![A group photo](https://example.org/photo.jpg)')

    expect(out).not.toContain('<img')
    expect(out).toContain('A group photo')
  })
})
