import MarkdownToJsx, { type MarkdownToJSX } from 'markdown-to-jsx'
import Link from 'next/link'
import { Fragment, type ReactNode } from 'react'
import { webLink } from '@/lib/format'
import { ExternalMark } from './ui'

// The texts of a stream, group or vacancy and of their steps are markdown (Spec 20), written
// by leads and the core team in Manage. Rendered as elements, never as HTML: raw HTML in a
// text stays text. Links go to the web (a new tab, marked), to a page of the hub, or to an
// email address, and nowhere else; images are not loaded, their description stands instead.

// A page of the hub, as the hub writes its addresses: /s/town-halls, /groups, /s/town-halls/2.
// Nothing with dots, backslashes, empty segments or escapes, which a browser may read as
// another site (/..//example.org).
const HUB_PATH = /^(\/[A-Za-z0-9_-]+)+\/?$|^\/$/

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
  if (HUB_PATH.test(href)) return <Link href={href}>{children}</Link>
  if (/^mailto:[^\s?]+$/i.test(href)) return <a href={href}>{children}</a>
  return <>{children}</>
}

const options: MarkdownToJSX.Options = {
  forceBlock: true,
  wrapper: Fragment,
  disableParsingRawHTML: true,
  overrides: {
    a: MarkdownLink,
    img: ({ alt }: { alt?: string }) => <>{alt}</>,
    // A text's headings stay below the page's own.
    h1: { component: 'h3' },
    h2: { component: 'h3' },
    h3: { component: 'h4' },
    h5: { component: 'h4' },
    h6: { component: 'h4' },
  },
}

export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose">
      <MarkdownToJsx options={options}>{children}</MarkdownToJsx>
    </div>
  )
}
