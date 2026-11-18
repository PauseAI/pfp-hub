import { compiler, type MarkdownToJSX } from 'markdown-to-jsx'
import Link from 'next/link'
import { createElement, Fragment, type ReactNode } from 'react'
import { webLink } from '@/lib/format'
import { at } from '@/lib/links'
import type { StateId } from '@/world'
import { Out } from './mock'

// The texts of projects, teams and their steps are markdown. Rendered as elements, never as
// HTML: raw HTML in a text stays text. A link to a page of the hub is written as that page's
// address within a state (`/teams`) and leads there in the state at hand; a link to the web is
// made up like every link out of the hub, and opens nothing (components/mock.tsx). Images are
// not loaded, their description stands instead. An element carries nothing a writer could set
// but its children.

function linkIn(state: StateId) {
  return function MarkdownLink({ href = '', children }: { href?: string; children?: ReactNode }) {
    if (webLink(href)) return <Out>{children}</Out>
    if (/^(?:\/[A-Za-z0-9_-]+)+$/.test(href)) {
      return <Link href={at(state, href.slice(1))}>{children}</Link>
    }
    return <>{children}</>
  }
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

const optionsIn = (state: StateId): MarkdownToJSX.Options => ({
  forceBlock: true,
  wrapper: Fragment,
  disableParsingRawHTML: true,
  // Lines between two --- at the top of a text are text, not settings to drop.
  preserveFrontmatter: true,
  createElement: element as MarkdownToJSX.Options['createElement'],
  overrides: {
    a: linkIn(state),
    img: ({ alt }: { alt?: string }) => <>{alt}</>,
    // A text's headings stay below the page's own.
    h1: { component: 'h3' },
    h2: { component: 'h3' },
    h3: { component: 'h4' },
    h5: { component: 'h4' },
    h6: { component: 'h4' },
  },
})

/** `state`: the state of the page the text stands on, for its links into the hub. */
export function Markdown({ state, children }: { state: StateId; children: string }) {
  let text: ReactNode
  try {
    text = compiler(children, optionsIn(state))
  } catch (error) {
    // A text the library cannot read is shown as it was typed, and the page stays up.
    console.error('[markdown] could not render a text', error)
    text = <p className="whitespace-pre-wrap">{children}</p>
  }
  return <div className="prose">{text}</div>
}
