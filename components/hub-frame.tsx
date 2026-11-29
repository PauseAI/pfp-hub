import Link from 'next/link'
import type { ReactNode } from 'react'
import { pagesOf } from '@/app/pages'
import { initialsOf } from '@/lib/format'
import { at, ME, PRIVACY_URL, PROJECTS } from '@/lib/links'
import type { View } from '@/world'
import { FeedbackButton } from './feedback'
import { Icon } from './icon'
import { TabCount } from './messages/tab-count'

/** The tabs of the top bar, in their order; Messages last, with its count (Spec 9). */
export const TABS = {
  projects: 'Projects',
  teams: 'Teams',
  people: 'People',
  resources: 'Resources',
  messages: 'Messages',
} as const
export type Tab = keyof typeof TABS

/**
 * The frame of every page of the hub, as on `main` (its components/hub-frame.tsx): the sticky
 * top bar, "People for" in blue and "a Pause." in red, the tabs, the one the page belongs to
 * (`tab`) in red, the person's initials, which open their profile, the red and blue ribbon;
 * the page's column, `wide` for card grids, narrow for reading; at the foot the privacy page;
 * the Feedback button in the bottom right corner. `fill`: the page fills the window below the
 * bar and scrolls within itself, without the foot, and places the Feedback button itself
 * (Messages), up to 1280 px wide; the bar keeps its width there too, so that no tab moves when
 * one goes from tab to tab. A tab whose page the prototype does not have is no link (Resources).
 */
export function HubFrame({
  view,
  tab,
  wide = false,
  fill = false,
  children,
}: {
  view: View
  tab?: Tab
  wide?: boolean
  fill?: boolean
  children: ReactNode
}) {
  const pages = pagesOf(view.state)
  const column = fill ? 'max-w-[1280px]' : wide ? 'max-w-[1040px]' : 'max-w-[800px]'
  return (
    <div className={fill ? 'flex min-h-0 flex-1 flex-col' : 'flex min-h-dvh flex-col'}>
      <header className="sticky top-0 z-10 bg-paper">
        <div className="mx-auto flex min-h-14 w-full max-w-[1040px] flex-wrap items-center gap-x-8 px-4 sm:min-h-16 sm:px-6">
          <Link
            href={at(view.state, PROJECTS)}
            className="flex flex-col py-2 sm:flex-row sm:items-baseline sm:gap-3"
            data-testid="home"
          >
            <span className="text-lg font-black tracking-[-0.03em] whitespace-nowrap sm:text-xl">
              <span className="text-blue">People for</span>{' '}
              <span className="text-red">a Pause.</span>
            </span>
            <span className="text-[13px] font-bold whitespace-nowrap text-blue sm:border-l sm:border-line sm:pl-3 sm:text-[15px]">
              Volunteer hub
            </span>
          </Link>
          <nav
            className="order-last flex w-full justify-between border-t border-line sm:justify-start sm:gap-7 lg:order-none lg:w-auto lg:self-stretch lg:border-t-0"
            data-testid="tabs"
          >
            {Object.entries(TABS).map(([page, label]) => {
              const className = `flex items-center py-2.5 text-[14px] font-bold whitespace-nowrap sm:px-1 sm:text-base ${
                page === tab ? 'text-red' : ''
              }`
              const content = (
                <>
                  {label}
                  {page === 'messages' && <TabCount view={view} />}
                </>
              )
              return Object.hasOwn(pages, page) ? (
                <Link
                  key={page}
                  href={at(view.state, page)}
                  aria-current={page === tab ? 'page' : undefined}
                  className={`${className} hover:text-red`}
                  data-testid={`tab-${page}`}
                >
                  {content}
                </Link>
              ) : (
                <span key={page} className={className} data-testid={`tab-${page}`}>
                  {content}
                </span>
              )
            })}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Link
              href={at(view.state, ME)}
              className="grid size-[38px] flex-none place-items-center rounded-full bg-ink text-sm font-extrabold text-paper hover:bg-ink-hover"
              title="Your profile"
              aria-label="Your profile"
              data-testid="me"
            >
              {initialsOf(view.me.name)}
            </Link>
          </div>
        </div>
        <div className="h-[5px] bg-[linear-gradient(90deg,var(--color-red)_50%,var(--color-blue)_50%)]" />
      </header>
      {fill ? (
        <div className={`mx-auto flex min-h-0 w-full flex-1 ${column}`}>{children}</div>
      ) : (
        <>
          <main className={`mx-auto w-full grow px-4 pt-6 pb-12 sm:px-6 sm:pt-8 ${column}`}>
            {children}
          </main>
          <footer className={`mx-auto w-full px-4 pb-6 sm:px-6 sm:pb-8 ${column}`}>
            <div className="border-t border-line pt-4">
              <a
                href={PRIVACY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-muted hover:text-ink hover:underline"
                data-testid="footer-privacy"
              >
                Privacy
                <Icon name="external" className="ml-1" />
              </a>
            </div>
          </footer>
          <FeedbackButton />
        </>
      )}
    </div>
  )
}
