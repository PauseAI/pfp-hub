import Link from 'next/link'
import type { ReactNode } from 'react'
import { MetaItem, MetaList, PageHead } from './ui'

// An email of the hub, shown as a page: its subject as the page's head, then the email as it
// arrives, built like the hub's emails on `main` (its emails/layout.tsx): Helvetica on white
// below a red line, square buttons. No top bar: whoever reads it is in their inbox.

export function EmailPage({
  subject,
  to,
  sent,
  children,
}: {
  subject: string
  to: string
  sent: string
  children: ReactNode
}) {
  return (
    <main className="mx-auto w-full max-w-[640px] px-4 pt-6 pb-20 sm:px-6 sm:pt-10">
      <PageHead title={subject}>
        <MetaList>
          <MetaItem>Email</MetaItem>
          <MetaItem icon="user">To {to}</MetaItem>
          <MetaItem icon="clock">{sent}</MetaItem>
        </MetaList>
      </PageHead>
      <article
        className="border border-t-4 border-line border-t-red bg-paper px-6 py-8 text-base leading-6 [&>p]:mb-4"
        style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}
        data-testid="email"
      >
        <p className="font-bold">People for a Pause</p>
        {children}
      </article>
    </main>
  )
}

/** An email's button, which opens a page of the hub: alone in its row, so blue, as on `main`. */
export function EmailButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <p>
      <Link
        href={href}
        className="inline-block bg-blue px-6 py-3 font-bold text-paper"
        data-testid="email-button"
      >
        {children}
      </Link>
    </p>
  )
}
