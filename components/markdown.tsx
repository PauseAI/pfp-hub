import { compiler, type MarkdownToJSX } from 'markdown-to-jsx'
import Link from 'next/link'
import { createElement, Fragment, type ReactNode } from 'react'
import { webLink } from '@/lib/format'
import { isHubPage } from '@/lib/links'
import { isPicturePath } from '@/lib/pictures'
import { ExternalMark } from './ui'

// The texts of a stream, group or vacancy and of their steps are markdown (Spec 20), written
// by leads and the core team in Manage. Rendered as elements, never as HTML: raw HTML in a
// text stays text. Links go to the web (a new tab, marked), to a page of the hub, or to an
// email address, and nowhere else. An image shows where it is a picture of the hub's (rule 68:
// "Add a picture" beside the field put it there, lib/pictures.ts), from the hub itself as the
// content security policy asks, and else its description stands instead. An element carries
// nothing a writer could set but its children, a picture's address and description, and
// whatever a text holds, its page is served.

function MarkdownLink({ href = '', children }: { href?: string; children?: ReactNode }) {
  const web = webLink(href)
  if (web) {
    return (
      <a href={web.href} target="_blank" rel="noopener noreferrer">
        {children}
        <ExternalMark />
      </a>
    )
  }
  // Not fetched before it is clicked: a text may hold many links, and each would be a request.
  if (isHubPage(href)) {
    return (
      <Link href={href} prefetch={false}>
        {children}
      </Link>
    )
  }
  if (/^mailto:[^\s?]+$/i.test(href)) return <a href={href}>{children}</a>
  return <>{children}</>
}

// Not Next's <Image>: its optimizer fetches a picture without the reader's session, which the
// picture needs (app/api/pictures/[id]/route.ts). Loaded once it is near the window.
function MarkdownImage({ src = '', alt = '' }: { src?: string; alt?: string }) {
  if (!isPicturePath(src)) return <>{alt}</>
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" />
}

// The attributes an element of a text keeps, of those the library gives it: where a numbered
// list starts, a task list's check marks, a table cell's alignment. Everything else goes, above
// all what the library takes from the line that opens a code block (```js style="…" becomes
// attributes of <code>: a style of the writer's on the page, or a page that fails to render),
// and the ids it gives headings and footnotes.
const KEPT: Record<string, readonly string[]> = {
  ol: ['start'],
  input: ['type', 'checked', 'readOnly'],
}
const ALIGNED = new Set(['left', 'center', 'right'])

function element(
  type: Parameters<typeof createElement>[0],
  given: Record<string, unknown> | null,
  ...children: ReactNode[]
) {
  if (typeof type !== 'string') return createElement(type, given, ...children)
  const props: Record<string, unknown> = { key: given?.key }
  for (const name of KEPT[type] ?? []) props[name] = given?.[name]
  const textAlign = (given?.style as { textAlign?: unknown } | undefined)?.textAlign
  if ((type === 'td' || type === 'th') && ALIGNED.has(textAlign as string)) {
    props.style = { textAlign }
  }
  return createElement(type, props, ...children)
}

const options: MarkdownToJSX.Options = {
  forceBlock: true,
  wrapper: Fragment,
  disableParsingRawHTML: true,
  // Lines between two --- at the top of a text are text, not settings to drop.
  preserveFrontmatter: true,
  createElement: element as MarkdownToJSX.Options['createElement'],
  overrides: {
    a: MarkdownLink,
    img: MarkdownImage,
    // A text's headings stay below the page's own.
    h1: { component: 'h3' },
    h2: { component: 'h3' },
    h3: { component: 'h4' },
    h5: { component: 'h4' },
    h6: { component: 'h4' },
  },
}

export function Markdown({ children }: { children: string }) {
  let text: ReactNode
  try {
    text = compiler(children, options)
  } catch (error) {
    // A text the library cannot read is shown as it was typed, and the page stays up.
    console.error('[markdown] could not render a text', error)
    text = <p className="whitespace-pre-wrap">{children}</p>
  }
  return <div className="prose">{text}</div>
}
