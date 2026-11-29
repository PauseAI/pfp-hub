import type { ReactNode } from 'react'
import { withdrawApplication } from '@/app/projects/actions'
import type { Person } from '@/data/people'
import { discordLink } from '@/lib/discord'
import { firstNameOf } from '@/lib/format'
import { ConnectDiscord, DiscordConsent } from './discord'
import { button, quietAction } from './ui'

// What the page of a project and the page of a team share (components/project-view.tsx,
// team-view.tsx): a button that does one thing to what the page is of, the quiet lines at its
// foot, what follows a sent application, and the Discord channel its members have.

type Action = (formData: FormData) => Promise<void>

/** A button that does one thing to the project or team at `slug`: a form of its own. */
export function Act({
  action,
  slug,
  how,
  className = button.secondary,
  testId,
  children,
}: {
  action: Action
  slug: string
  how?: string
  className?: string
  testId: string
  children: ReactNode
}) {
  return (
    <form action={action}>
      <input type="hidden" name="slug" value={slug} />
      {how && <input type="hidden" name="how" value={how} />}
      <button className={className} data-testid={testId}>
        {children}
      </button>
    </form>
  )
}

/**
 * "Invite people", the main action beside the title of whoever brings people in, which opens
 * the address to copy and send: a project's creator its page's (Spec 14.3), a team's members
 * its invite link (rule 52). Beside another main action (an admin's Join) it is the second
 * one (`main` false).
 */
export function InvitePeople({
  link,
  label,
  main = true,
}: {
  link: string
  label: string
  main?: boolean
}) {
  return (
    <details className="relative" data-testid="invite">
      <summary
        className={`${main ? button.primary : button.secondary} min-w-[150px] list-none [&::-webkit-details-marker]:hidden`}
      >
        Invite people
      </summary>
      <div className="panel mt-3 p-4 shadow-lg sm:absolute sm:right-0 sm:z-[5] sm:w-[420px]">
        <label htmlFor="invite-link" className="text-[15px] font-bold">
          {label}
        </label>
        <input
          id="invite-link"
          readOnly
          value={link}
          className="input-box mt-1.5 w-full px-3 py-2.5"
          data-testid="invite-link"
        />
      </div>
    </details>
  )
}

/** At the foot of the page: a quiet line that opens what it does, so that no click does it alone. */
export function Foot({
  summary,
  testId,
  children,
}: {
  summary: string
  testId: string
  children: ReactNode
}) {
  return (
    <details data-testid={testId}>
      <summary className={quietAction}>{summary}</summary>
      <div className="mt-3 flex flex-col gap-3">{children}</div>
    </details>
  )
}

/**
 * What follows a sent application, until whoever reviews it (`reviewer`, else the core team)
 * has decided, or `line` in its place; and the way back, Withdraw (rule 21).
 */
export function Pending({
  slug,
  reviewer,
  line,
}: {
  slug: string
  reviewer?: string
  line?: string
}) {
  const who = reviewer ? firstNameOf(reviewer) : 'The core team'
  return (
    <section className="mt-[22px] panel p-[18px] sm:px-6 sm:py-5" data-testid="pending">
      <p>{line ?? `${who} usually reviews applications within two days.`}</p>
      <details className="mt-3" data-testid="withdraw">
        <summary className={quietAction}>Withdraw application</summary>
        <div className="mt-3">
          <Act
            action={withdrawApplication}
            slug={slug}
            className={button.danger}
            testId="withdraw-confirm"
          >
            Withdraw
          </Act>
        </div>
      </details>
    </section>
  )
}

type Channel = { name: string; channelId: string | null }

/**
 * The Discord channel a member has (Spec 17): a national team's own, a project's own where it
 * is listed for everyone, its team's on a team's project, a local group's where it has one from
 * before 2026-11-24. One bar in Discord's blurple: "Connect Discord" with the line on what
 * Discord asks, until the person has connected; then the way to the channel, and below it the
 * way to `also`: the channel a local group's members have besides their own, #local-organizing,
 * which shows alone where the group has none, to whoever has connected. Nothing where there is
 * no channel to show: a local group without one offers no "Connect Discord" (Spec 17.3).
 */
export function DiscordBar({
  person,
  channel,
  also,
  back,
}: {
  person: Person
  channel: Channel | null
  also?: Channel
  back: string
}) {
  const connected = person.discordUserId !== null
  const channels = [channel ?? [], connected && also ? also : []].flat()
  if (channels.length === 0) return null
  return (
    <section
      className="mt-[22px] flex flex-col gap-3.5 rounded-box bg-[#5865F2] px-[18px] py-4 text-white sm:px-6"
      data-testid="discord"
    >
      {channels.map((each) => (
        <div
          key={each.name}
          className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-white/30 not-first:border-t not-first:pt-3.5"
        >
          <div className="min-w-0 flex-1 basis-[260px]">
            <p className="text-xl leading-tight font-extrabold">{each.name} on Discord</p>
            {!connected && <DiscordConsent className="mt-1 text-white/85" />}
          </div>
          {connected ? (
            <a
              href={discordLink(each.channelId)}
              target="_blank"
              rel="noopener noreferrer"
              className={`${button.onDiscord} min-w-[150px]`}
              data-testid={each === also ? 'open-discord-also' : 'open-discord'}
            >
              {each.channelId ? 'Open channel' : 'Open Discord'}
            </a>
          ) : (
            <ConnectDiscord back={back} className={button.onDiscord} />
          )}
        </div>
      ))}
    </section>
  )
}

/**
 * Leave, at the foot of the page (rule 21): it opens the button that takes the person out.
 * Its lead leaves only once someone else leads it, and is told how.
 */
export function Leave({
  action,
  what,
  name,
  slug,
  lead,
  admin,
}: {
  action: Action
  /** "project", "team". */
  what: string
  name: string
  slug: string
  lead: boolean
  admin: boolean
}) {
  return (
    <Foot summary={`Leave ${what}`} testId="leave">
      {lead ? (
        <p data-testid="leave-lead">
          You lead {name}.{' '}
          {admin
            ? 'To leave, name another lead in Manage first.'
            : 'Before you can leave, someone else has to take over. Write to us with the Feedback button in the corner of this page.'}
        </p>
      ) : (
        <Act action={action} slug={slug} className={button.danger} testId="leave-confirm">
          Leave
        </Act>
      )}
    </Foot>
  )
}
