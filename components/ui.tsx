import Link from 'next/link'
import type { ReactNode } from 'react'
import type { MembershipStatus } from '@/generated/prisma/client'
import { PRIVACY_URL } from '@/lib/links'
import { Icon, type IconName } from './icon'

// The pieces the pages are built from. Colors follow the roles in app/globals.css.

const BUTTON =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 border-2 px-[18px] py-2.5 text-center text-base leading-tight font-bold'

/** A page's one main action is `primary`, red; an action beside it `secondary`, blue. */
export const button = {
  primary: `${BUTTON} border-red bg-red text-white hover:border-red-deep hover:bg-red-deep`,
  secondary: `${BUTTON} border-blue bg-white text-blue hover:bg-blue-tint`,
}

/** A link in a line of text: in the color of the text around it, underlined in blue. */
export const textLink =
  'font-semibold underline decoration-blue decoration-2 underline-offset-2 hover:text-blue'

/** A small action that should not draw the eye: Cancel, Undo, Sign out. */
export const quietAction = 'cursor-pointer text-[15px] font-semibold underline'

/** The link back, above a page's head. */
export function Crumb({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="mb-6 inline-flex items-center gap-1.5 text-[15px] font-semibold hover:underline"
      data-testid="back"
    >
      <Icon name="left" /> {children}
    </Link>
  )
}

/**
 * A page's head: the red chip, the blue title with a badge, and beside the title (on a phone
 * right below it) the page's call to action, so that both colors stand in the first screen.
 * `before` stands left of it all: a profile's initials.
 */
export function PageHead({
  eyebrow,
  title,
  badge,
  action,
  before,
  children,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  badge?: ReactNode
  action?: ReactNode
  before?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="mb-7 flex items-center gap-5" data-testid="page-head">
      {before}
      <div className="min-w-0 flex-1">
        {eyebrow && (
          <p className="mb-2.5 inline-block bg-red px-2 py-[3px] text-[13px] font-extrabold tracking-[0.07em] text-white uppercase">
            {eyebrow}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3.5">
          <h1 className="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-[34px] leading-[1.05] font-black tracking-[-0.035em] text-blue sm:text-[44px]">
            {title}
            {badge}
          </h1>
          {action}
        </div>
        {children}
      </div>
    </div>
  )
}

/** The line of facts below a title: who leads, how much time, where. */
export function MetaList({ children }: { children: ReactNode }) {
  return (
    <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[15px] font-medium text-blue">
      {children}
    </ul>
  )
}

export function MetaItem({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <li className="inline-flex items-center gap-1.5">
      <Icon name={icon} /> <span>{children}</span>
    </li>
  )
}

/** A section of the main page. */
export function Section({
  title,
  testId,
  children,
}: {
  title: string
  testId: string
  children: ReactNode
}) {
  return (
    <section className="mt-9 sm:mt-11" data-testid={testId}>
      <h2 className="mb-4 text-[26px] leading-[1.1] font-black tracking-[-0.03em] sm:text-[30px]">
        {title}
      </h2>
      {children}
    </section>
  )
}

/** A block of a reading page. */
export function Block({
  title,
  testId,
  children,
}: {
  title: string
  testId?: string
  children: ReactNode
}) {
  return (
    <section className="mt-9" data-testid={testId}>
      <h2 className="mb-3 text-2xl leading-[1.2] font-extrabold tracking-[-0.02em]">{title}</h2>
      {children}
    </section>
  )
}

export function Grid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(290px,1fr))]">
      {children}
    </div>
  )
}

/** What stands where a list has nothing: one status line. */
export function Empty({ testId, children }: { testId?: string; children: ReactNode }) {
  return (
    <p
      className="border-2 border-dashed border-[#b9b9b3] px-[18px] py-4 text-muted"
      data-testid={testId}
    >
      {children}
    </p>
  )
}

/**
 * A card has no button (Spec 7): its title is a link stretched over the whole card, and the
 * arrow only says that it opens a page.
 */
export function Card({
  href,
  title,
  kind,
  badge,
  testId,
  children,
}: {
  href: string
  title: string
  kind?: string
  badge?: ReactNode
  testId: string
  children?: ReactNode
}) {
  return (
    <article
      className="relative flex flex-col gap-2 border-2 border-ink bg-paper p-5 has-[h3_a:hover]:shadow-[5px_5px_0_var(--color-ink)]"
      data-testid={testId}
    >
      {(kind || badge) && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-bold tracking-[0.07em] text-red uppercase">{kind}</span>
          {badge}
        </div>
      )}
      <h3 className="text-[22px] leading-[1.15] font-extrabold tracking-[-0.02em]">
        <Link href={href} className="after:absolute after:inset-0">
          {title}
        </Link>
        <Icon name="right" className="ml-2 align-[-0.05em] text-[0.85em] text-red" />
      </h3>
      {children}
    </article>
  )
}

/** A line of facts on a card, its parts set apart by dots. */
export function CardMeta({ icon, parts }: { icon: IconName; parts: (string | null)[] }) {
  const shown = parts.filter(Boolean)
  if (shown.length === 0) return null
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm text-muted">
      <Icon name={icon} className="text-blue" />
      {shown.map((part, index) => (
        <span key={index}>{index > 0 ? `· ${part}` : part}</span>
      ))}
    </p>
  )
}

const BADGE =
  'inline-flex items-center gap-[5px] border-2 bg-white px-2 py-px text-[13px] leading-[1.3] font-bold tracking-[0.02em] whitespace-nowrap'

/**
 * A person's standing in a group, next to its name: Joined, or Pending while an application
 * waits (for a vacancy, where nobody becomes a member, Sent). Nothing otherwise.
 */
export function StatusBadge({
  status,
  vacancy = false,
}: {
  status: MembershipStatus | null
  vacancy?: boolean
}) {
  if (status === 'member') {
    return (
      <span className={`${BADGE} border-blue text-blue`} data-testid="badge">
        <Icon name="check" /> Joined
      </span>
    )
  }
  if (status === 'pending') {
    return (
      <span className={`${BADGE} border-ink text-ink`} data-testid="badge">
        <Icon name={vacancy ? 'check' : 'clock'} /> {vacancy ? 'Sent' : 'Pending'}
      </span>
    )
  }
  return null
}

/** Follows the words of a link that leaves the hub. */
export function ExternalMark() {
  return <Icon name="external" className="ml-1 text-red" />
}

/** Stands wherever the hub asks for data: the website's privacy page. */
export function PrivacyLink() {
  return (
    <a
      href={PRIVACY_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={`${textLink} ml-auto text-[15px]`}
      data-testid="privacy"
    >
      Privacy
      <ExternalMark />
    </a>
  )
}
