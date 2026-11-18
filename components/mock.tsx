import Link from 'next/link'
import type { ReactNode } from 'react'
import { ExternalMark } from './ui'

// What a prototype can only show: nothing here saves or sends anything, and no link leaves it.

/**
 * A button that would save something. Where a state shows its result, `to` is that page
 * (`at('waiting')` for Apply) and the button leads there; without `to` it does nothing.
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
 * like the link it stands for, mark included.
 */
export function Out({
  className = '',
  testId,
  children,
}: {
  className?: string
  testId?: string
  children: ReactNode
}) {
  return (
    <a role="link" tabIndex={0} className={`cursor-pointer ${className}`} data-testid={testId}>
      {children}
      <ExternalMark />
    </a>
  )
}
