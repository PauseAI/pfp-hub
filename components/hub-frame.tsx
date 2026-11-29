import { headers } from 'next/headers'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { join, joinAsAdmin } from '@/app/projects/actions'
import { dismissGroupInvite } from '@/app/teams/actions'
import { currentAnnouncement, type Announcement } from '@/data/announcement'
import type { Person } from '@/data/people'
import { inHub } from '@/data/rules'
import { type Invitation, invitedTo } from '@/data/teams'
import { hubToday } from '@/lib/days'
import { initialsOf, webLink } from '@/lib/format'
import { groupInvite } from '@/lib/group-invite'
import { applyPath, ASKED_FOR, groupPath, PRIVACY_URL } from '@/lib/links'
import { FeedbackButton } from './feedback'
import { Icon } from './icon'
import { Act } from './joining'
import { ThemeSwitch } from './theme-switch'
import { button, ExternalMark, quietAction, textLink } from './ui'

/**
 * The tabs of the top bar, in their order, each at its address (P; Spec 21). Map stands where
 * People stood (the vault's task "add a events and groups map", Spec, Tabs and pages): a
 * profile, which the map's panel leads to, stands under it (`tab="people"`).
 */
export const TABS = {
  projects: 'Projects',
  teams: 'Teams',
  map: 'Map',
  resources: 'Resources',
} as const
export type Tab = keyof typeof TABS | 'people'

/**
 * The frame of every page, signed in or not: the top bar and the page's column, `wide` for the
 * card grids, narrow for reading, and none at all for the map (`full`: the page lays out the
 * window's whole width itself, down to the foot, which then spans it too). The bar is sticky, so its red and blue ribbon is in every
 * screenful. The name is navy and red in about equal parts (since 2026-11-28; Matilda: black
 * and red reads as radical), "People for" in blue and "a Pause." in red: "a Pause" is one
 * thing, and a red "Pause." alone leaves the name almost twice as blue. It holds the switch between light and dark at its right end (`ThemeSwitch`; Spec
 * 21.1). Before acceptance it holds the name and the switch alone (Spec 6): whoever is signed
 * out, has signed up, is invited or has applied sees no tab and no announcement. For whoever
 * is in the hub: the four tabs, the one the page belongs to (`tab`) in red, beside the blue of
 * "Volunteer hub" and with no line of its own above the ribbon; their initials, which open
 * their profile, right of the switch; and below the bar, while there is one, the announcement
 * an admin set (`/announcement`, which its Edit opens for admins), and below it the team
 * whose invite link they opened, to join or not (rule 52; since 2026-11-29). Whoever is signed in, in
 * the hub or before it, has the feedback button in the bottom right corner (on the map's `full`
 * width its mark alone, as on a phone: the panel reaches that corner). At the foot of
 * every page, at the bottom of the window however short the page, the website's privacy page:
 * small and in grey, so that it draws no eye; it stands on the line of the feedback button, at
 * the other end, so that the button covers nothing.
 */
export async function HubFrame({
  person,
  tab,
  wide = false,
  full = false,
  children,
}: {
  person: Person | null
  tab?: Tab
  wide?: boolean
  full?: boolean
  children: ReactNode
}) {
  const inside = person !== null && inHub(person)
  const announcement = inside ? await currentAnnouncement(person, hubToday()) : null
  const invite = inside ? await groupInvite() : null
  const invitation = invite ? await invitedTo(person!, invite) : null
  const column = full ? '' : wide ? 'max-w-[1040px]' : 'max-w-[800px]'
  const current = tab === 'people' ? 'map' : tab
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-10 bg-paper">
        <div className="mx-auto flex min-h-14 w-full max-w-[1040px] flex-wrap items-center gap-x-8 px-4 sm:min-h-16 sm:px-6">
          <Link
            href="/"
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
          {inside && (
            <nav
              className="order-last flex w-full justify-between border-t border-line sm:justify-start sm:gap-7 lg:order-none lg:w-auto lg:self-stretch lg:border-t-0"
              data-testid="tabs"
            >
              {Object.entries(TABS).map(([page, label]) => (
                <Link
                  key={page}
                  href={`/${page}`}
                  aria-current={page === current ? 'page' : undefined}
                  className={`flex items-center px-1 py-2.5 text-base font-bold ${
                    page === current ? 'text-red' : 'hover:text-red'
                  }`}
                  data-testid={`tab-${page}`}
                >
                  {label}
                </Link>
              ))}
            </nav>
          )}
          <div className="ml-auto flex items-center gap-2">
            <ThemeSwitch />
            {inside && (
              <Link
                href="/me"
                className="grid size-[38px] flex-none place-items-center rounded-full bg-ink text-sm font-extrabold text-paper hover:bg-ink-hover"
                title="Your profile"
                aria-label="Your profile"
                data-testid="me"
              >
                {initialsOf(person.name, person.email)}
              </Link>
            )}
          </div>
        </div>
        <div className="h-[5px] bg-[linear-gradient(90deg,var(--color-red)_50%,var(--color-blue)_50%)]" />
      </header>
      {announcement && <AnnouncementBar announcement={announcement} edit={person!.isAdmin} />}
      {invitation && (
        <GroupInviteBar team={invitation} back={(await headers()).get(ASKED_FOR) ?? '/'} />
      )}
      <main
        className={
          full ? 'w-full grow' : `mx-auto w-full grow px-4 pt-6 pb-12 sm:px-6 sm:pt-8 ${column}`
        }
      >
        {children}
      </main>
      <footer className={`mx-auto w-full px-4 pb-6 sm:px-6 sm:pb-8 ${column}`}>
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2 border-t border-line pt-4">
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
      {person && <FeedbackButton compact={full} />}
    </div>
  )
}

/** The announcement: its text, all of it the link where it has one; for admins, its Edit. */
function AnnouncementBar({ announcement, edit }: { announcement: Announcement; edit: boolean }) {
  const link = webLink(announcement.url)
  return (
    <div className="border-b border-line bg-blue-tint">
      <div className="mx-auto flex w-full max-w-[1040px] items-baseline gap-4 px-4 py-2.5 sm:px-6">
        <p className="min-w-0 flex-1 text-[15px] font-bold" data-testid="announcement">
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
        {edit && (
          <Link
            href="/announcement"
            className={`${quietAction} flex-none`}
            data-testid="edit-announcement"
          >
            Edit
          </Link>
        )}
      </div>
    </div>
  )
}

/**
 * The team whose invite link the person opened (rule 52), on every page once they are in the
 * hub, until they join it, here or on its page, apply to it, or say no: the way in its page
 * offers them, Join, with one click, which leads to its page, or "Apply to join", which leads to
 * its application, and "Not now", which forgets it and shows the page again (`back`).
 */
function GroupInviteBar({ team, back }: { team: Invitation; back: string }) {
  return (
    <div className="border-b border-line bg-paper" data-testid="group-invite">
      <div className="mx-auto flex w-full max-w-[1040px] flex-wrap items-center gap-x-5 gap-y-2.5 px-4 py-3 sm:px-6">
        <p className="min-w-0 flex-1 basis-[240px] text-[17px] font-bold">
          You’re invited to join{' '}
          <Link href={groupPath(team)} className={textLink}>
            {team.name}
          </Link>
          .
        </p>
        <div className="flex items-center gap-4">
          {team.way === 'apply' ? (
            <Link
              href={applyPath(team)}
              className={button.primary}
              data-testid="group-invite-apply"
            >
              Apply to join
            </Link>
          ) : (
            <Act
              action={team.way === 'admin' ? joinAsAdmin : join}
              slug={team.slug}
              className={button.primary}
              testId="group-invite-join"
            >
              Join
            </Act>
          )}
          <form action={dismissGroupInvite}>
            <input type="hidden" name="back" value={back} />
            <button className={quietAction} data-testid="group-invite-dismiss">
              Not now
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
