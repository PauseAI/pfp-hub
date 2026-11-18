import type { ReactNode } from 'react'
import { PageHead } from './ui'

// An email of the hub, shown as a page: its subject as the page's head, then the email as it
// arrives. No top bar: whoever reads it is in their inbox, not in the hub.

export function EmailPage({ subject, children }: { subject: string; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-[640px] px-4 pt-6 pb-20 sm:px-6 sm:pt-10">
      <PageHead eyebrow="Email" title={subject} />
      <article
        className="flex flex-col gap-4 border-2 border-ink bg-paper p-5 text-[17px] leading-[1.5] sm:p-8"
        data-testid="email"
      >
        <p className="font-bold">People for a Pause</p>
        {children}
      </article>
    </main>
  )
}

/** An email's buttons, in one row. */
export function EmailActions({ children }: { children: ReactNode }) {
  return <p className="flex flex-wrap gap-3 py-2">{children}</p>
}
