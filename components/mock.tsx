import Link from 'next/link'
import type { ReactNode } from 'react'
import { DOCS, type DocId } from '@/world'
import { Icon } from './icon'
import { button, ExternalMark, textLink } from './ui'

// What a prototype can only show: nothing here saves or sends anything, and no link leaves it.

/**
 * A button that would save something. Where a state shows its result, `to` is that page
 * (the community's page for "Create community") and the button leads there; without `to` it
 * does nothing.
 */
export function Act({
  to,
  className,
  testId,
  children,
}: {
  to?: string
  className: string
  testId?: string
  children: ReactNode
}) {
  return to ? (
    <Link href={to} className={className} data-testid={testId}>
      {children}
    </Link>
  ) : (
    <button type="button" className={className} data-testid={testId}>
      {children}
    </button>
  )
}

/**
 * A link out of the hub (Luma, Discord, a Google Doc): made up, so it opens nothing. It looks
 * like the link it stands for, mark included; `solid` where it is a button with a fill, on
 * which the mark takes the color of the words.
 */
export function Out({
  className = '',
  solid = false,
  testId,
  children,
}: {
  className?: string
  solid?: boolean
  testId?: string
  children: ReactNode
}) {
  return (
    <a role="link" tabIndex={0} className={`cursor-pointer ${className}`} data-testid={testId}>
      {children}
      {solid ? <Icon name="external" /> : <ExternalMark />}
    </a>
  )
}

/** Resources: Google Docs by their titles, as links that open nothing. */
export function DocList({ docs }: { docs: readonly DocId[] }) {
  return (
    <ul className="flex flex-col gap-2.5" data-testid="docs">
      {docs.map((doc) => (
        <li key={doc} className="flex items-baseline gap-2.5">
          <Icon name="file" className="translate-y-0.5 text-blue" />
          <span>
            <Out className={textLink}>{DOCS[doc]}</Out>
            <span className="ml-2.5 text-sm whitespace-nowrap text-muted">Google Doc</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

/**
 * The Discord channel that a project or a team gives its members: one bar in Discord's
 * blurple, below the page's head, with the way to the channel.
 */
export function DiscordBar({ name }: { name: string }) {
  return (
    <section
      className="mt-[22px] flex flex-wrap items-center justify-between gap-x-5 gap-y-3 bg-[#5865F2] px-[18px] py-4 text-white sm:px-6"
      data-testid="discord"
    >
      <p className="min-w-0 flex-1 basis-[260px] text-xl leading-tight font-extrabold">
        {name} on Discord
      </p>
      <Out className={`${button.onDiscord} min-w-[150px]`} solid testId="open-discord">
        Open channel
      </Out>
    </section>
  )
}
