import Link from 'next/link'
import type { ReactNode } from 'react'
import { currentAnnouncement, type Announcement } from '@/data/announcement'
import type { Person } from '@/data/people'
import { hubToday } from '@/lib/announcement'
import { initialsOf, webLink } from '@/lib/format'
import { FeedbackButton } from './feedback'
import { ExternalMark } from './ui'

/**
 * The frame of every page behind sign-in: the top bar and the page's column, `wide` for the
 * card grids, narrow for reading. The bar is sticky, so its red and blue ribbon is in every
 * screenful; the person's initials open their profile (Spec 17). Below it, while there is one,
 * the announcement an admin set (`/announcement`). In the bottom right corner, for whoever is
 * signed in, the feedback button; `main` ends with room enough that it covers nothing there.
 */
export async function HubFrame({
  person,
  wide = false,
  children,
}: {
  person: Person | null
  wide?: boolean
  children: ReactNode
}) {
  const announcement = person && (await currentAnnouncement(person, hubToday()))
  return (
    <>
      <header className="sticky top-0 z-10 bg-paper">
        <div className="mx-auto flex min-h-14 w-full max-w-[1040px] items-center justify-between gap-4 px-4 sm:min-h-16 sm:px-6">
          <Link
            href="/"
            className="flex flex-col sm:flex-row sm:items-baseline sm:gap-3"
            data-testid="home"
          >
            <span className="text-lg font-black tracking-[-0.03em] whitespace-nowrap sm:text-xl">
              People for a Pause<span className="text-red">.</span>
            </span>
            <span className="text-[13px] font-bold whitespace-nowrap text-blue sm:border-l sm:border-line sm:pl-3 sm:text-[15px]">
              Volunteer hub
            </span>
          </Link>
          {person && (
            <Link
              href="/me"
              className="grid size-[38px] flex-none place-items-center bg-ink text-sm font-extrabold text-white hover:bg-[#3a3e46]"
              title="Your profile"
              aria-label="Your profile"
              data-testid="me"
            >
              {initialsOf(person.name, person.email)}
            </Link>
          )}
        </div>
        <div className="h-[5px] bg-[linear-gradient(90deg,var(--color-red)_50%,var(--color-blue)_50%)]" />
      </header>
      {announcement && <AnnouncementBar announcement={announcement} />}
      <main
        className={`mx-auto w-full px-4 pt-6 pb-24 sm:px-6 sm:pt-8 ${wide ? 'max-w-[1040px]' : 'max-w-[800px]'}`}
      >
        {children}
      </main>
      {person && <FeedbackButton />}
    </>
  )
}

/** The announcement: its text, all of it the link where it has one. */
function AnnouncementBar({ announcement }: { announcement: Announcement }) {
  const link = webLink(announcement.url)
  return (
    <div className="border-b-2 border-ink bg-blue-tint" data-testid="announcement">
      <p className="mx-auto w-full max-w-[1040px] px-4 py-2.5 text-[15px] font-bold sm:px-6">
        {link ? (
          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-blue decoration-2 underline-offset-2 hover:text-blue"
          >
            {announcement.text}
            <ExternalMark />
          </a>
        ) : (
          announcement.text
        )}
      </p>
    </div>
  )
}
