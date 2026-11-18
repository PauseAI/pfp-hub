import Link from 'next/link'
import type { ReactNode } from 'react'
import { initialsOf } from '@/lib/format'
import { at, PRIVACY_URL } from '@/lib/links'
import type { View } from '@/world'
import { ExternalMark, textLink } from './ui'

/** The tabs of the top bar, in their order. Each is a page of every state past acceptance. */
export const TABS = {
  projects: 'Projects',
  teams: 'Teams',
  people: 'People',
  resources: 'Resources',
} as const
export type Tab = keyof typeof TABS

/**
 * The frame of every page of the hub: the top bar and the page's column, `wide` for the card
 * grids, narrow for reading. The bar is sticky, so its red and blue ribbon is in every
 * screenful. Before acceptance it holds the name alone. After it: the tabs, the one the page
 * belongs to (`tab`) in red, beside the blue of "Volunteer hub" and with no line of its own
 * above the ribbon, and the volunteer's initials, which open their profile. At the foot
 * of every page, the website's privacy page.
 */
export function HubFrame({
  view,
  tab,
  wide = false,
  children,
}: {
  view: View
  tab?: Tab
  wide?: boolean
  children: ReactNode
}) {
  const inside = view.hub === 'accepted'
  const column = wide ? 'max-w-[1040px]' : 'max-w-[800px]'
  return (
    <>
      <header className="sticky top-0 z-10 bg-paper">
        <div className="mx-auto flex min-h-14 w-full max-w-[1040px] flex-wrap items-center gap-x-8 px-4 sm:min-h-16 sm:px-6">
          <Link
            href={inside ? at(view.state, 'projects') : at(view.state)}
            className="flex flex-col py-2 sm:flex-row sm:items-baseline sm:gap-3"
            data-testid="home"
          >
            <span className="text-lg font-black tracking-[-0.03em] whitespace-nowrap sm:text-xl">
              People for a Pause<span className="text-red">.</span>
            </span>
            <span className="text-[13px] font-bold whitespace-nowrap text-blue sm:border-l sm:border-line sm:pl-3 sm:text-[15px]">
              Volunteer hub
            </span>
          </Link>
          {inside && (
            <>
              <nav
                className="order-last flex w-full justify-between border-t border-line sm:justify-start sm:gap-7 lg:order-none lg:w-auto lg:self-stretch lg:border-t-0"
                data-testid="tabs"
              >
                {Object.entries(TABS).map(([page, label]) => (
                  <Link
                    key={page}
                    href={at(view.state, page)}
                    aria-current={page === tab ? 'page' : undefined}
                    className={`flex items-center px-1 py-2.5 text-base font-bold ${
                      page === tab ? 'text-red' : 'hover:text-red'
                    }`}
                    data-testid={`tab-${page}`}
                  >
                    {label}
                  </Link>
                ))}
              </nav>
              <Link
                href={at(view.state, 'me')}
                className="ml-auto grid size-[38px] flex-none place-items-center bg-ink text-sm font-extrabold text-white hover:bg-[#3a3e46]"
                title="Your profile"
                aria-label="Your profile"
                data-testid="me"
              >
                {initialsOf(view.me.name)}
              </Link>
            </>
          )}
        </div>
        <div className="h-[5px] bg-[linear-gradient(90deg,var(--color-red)_50%,var(--color-blue)_50%)]" />
      </header>
      <main className={`mx-auto w-full px-4 pt-6 pb-12 sm:px-6 sm:pt-8 ${column}`}>{children}</main>
      <footer className={`mx-auto w-full px-4 pb-20 sm:px-6 ${column}`}>
        <div className="border-t border-line pt-4">
          <a
            href={PRIVACY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`${textLink} text-[15px]`}
            data-testid="footer-privacy"
          >
            Privacy
            <ExternalMark />
          </a>
        </div>
      </footer>
    </>
  )
}
