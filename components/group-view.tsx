import Link from 'next/link'
import type { ReactNode } from 'react'
import { join, joinAsAdmin, leaveGroup, withdrawApplication } from '@/app/projects/actions'
import type { GroupPage } from '@/data/groups'
import { listMembers } from '@/data/memberships'
import type { Person } from '@/data/people'
import { leavable } from '@/data/rules'
import { eventDayLabel, firstNameOf, initialsOf, milesLabel, minutesLabel } from '@/lib/format'
import { applyPath, groupPath, managePath, START_A_GROUP_SLUG, stepPath } from '@/lib/links'
import { discordFor, discordLink } from '@/lib/discord'
import { hasSteps, isLocal, isProject, isTeam } from '@/lib/kinds'
import { fieldsOf } from '@/lib/manage'
import { ConnectDiscord, DiscordConsent, DiscordNotice } from './discord'
import { endedLine, EventMark, kindOf, milesTo } from './group-cards'
import { HubFrame } from './hub-frame'
import { Icon } from './icon'
import { Markdown } from './markdown'
import {
  Block,
  button,
  Crumb,
  HiddenBadge,
  MetaItem,
  MetaList,
  PageHead,
  quietAction,
  StatusBadge,
  textLink,
  WaitingCount,
} from './ui'

// The page of a project, a team and a vacancy, as it was before v2 for a stream, a local
// group and a vacancy, on v2's kinds (the pages of v2 replace it): one page in every state,
// the same for everyone. What only members get (the instructions, the resources, the other
// members, their own progress) follows from the data alone: `group.memberContent` is there
// for a member and for whoever manages the group, `group.membership` says where the person
// stands (in Get started everyone is a member). Nothing here asks who the person is.
//
// Its lead and admins get Manage beside the link back (`group.canManage`), with the number of
// applications that wait, where they change all of it and decide the applications
// (app/manage/).
//
// Discord: a member of what carries a role (lib/kinds.ts) gets one blurple bar at the top,
// `DiscordBar`: "Connect Discord" with the line on what Discord asks, then "Open channel".
// Whoever is no member sees nothing of Discord here, admins too (they connect on their
// profile, rule 15). An admin has "Join stream" ("Join group") where they are no member (rule
// 17; `group.canJoin`). The way in is app/api/discord/ (lib/discord.ts).
//
// "About …" is open for whoever is no member, and folded for a member or the lead, whose page is
// the steps.
//
// The way out (rule 21): "Withdraw application" below an application that waits, and "Leave
// stream" ("Leave group") at the foot of the page of a project or a team, for a member; each
// opens the button that does it. Its lead is told there how someone else takes over first.
//
// A project that has ended says so where Apply or Join was; for its members and its lead the
// page stays as it was. A quest's next event stands first among the facts of its head, to
// everyone.

export async function GroupView({
  person,
  group,
  discord,
}: {
  person: Person
  group: GroupPage
  /** How "Connect Discord" ended, from the query. */
  discord?: string | string[]
}) {
  const isVacancy = group.kind === 'vacancy'
  // Start a local group is no volunteer vacancy (Spec 16): it leads back to the main page.
  const isListed = isVacancy && group.slug !== START_A_GROUP_SLUG
  const miles = isLocal(group.kind) ? milesTo(person, group) : null
  const members = isTeam(group.kind) ? await listMembers(person, group.id) : null
  const about = <About group={group} />

  return (
    <HubFrame person={person} tab={isProject(group.kind) ? 'projects' : 'teams'}>
      <Crumb
        href={isListed ? '/vacancies' : '/'}
        aside={group.canManage && <ManageLink group={group} />}
      >
        {isListed ? 'Volunteer vacancies' : 'Projects'}
      </Crumb>
      <PageHead
        eyebrow={isVacancy && !isListed ? 'Local groups' : kindOf(group)}
        title={group.name}
        badge={
          <>
            {/* Nobody joined a quest nobody joins (rule 7). */}
            {group.enrolls === null && (
              <StatusBadge status={group.membership} vacancy={isVacancy} />
            )}
            <HiddenBadge hidden={group.hidden} />
          </>
        }
        action={<CallToAction person={person} group={group} />}
      >
        <MetaList>
          {group.nextEvent && (
            <MetaItem icon="calendar">
              <span data-testid="next-event">
                Next event: <strong>{eventDayLabel(group.nextEvent)}</strong>
              </span>
            </MetaItem>
          )}
          {group.lead && (
            <MetaItem icon="user">
              Led by{' '}
              <Link href={`/p/${group.lead.id}`} className={textLink} data-testid="lead">
                {group.lead.name}
              </Link>
            </MetaItem>
          )}
          {group.commitment && (
            <MetaItem icon={isTeam(group.kind) ? 'calendar' : 'clock'}>{group.commitment}</MetaItem>
          )}
          {(group.place || miles !== null) && (
            <MetaItem icon="pin">
              {[group.place, miles === null ? null : milesLabel(miles)].filter(Boolean).join(' · ')}
            </MetaItem>
          )}
        </MetaList>
        {group.membership === 'pending' && <Pending group={group} />}
        {hasDiscord(group) && <DiscordBar person={person} group={group} />}
        <DiscordNotice status={discord} />
      </PageHead>

      {group.membership === 'member' || group.lead?.id === person.id ? (
        <details className="group border-2 border-ink bg-paper" data-testid="about">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-bold [&::-webkit-details-marker]:hidden">
            About {group.name}
            <Icon name="down" className="text-red group-open:rotate-180" />
          </summary>
          <div className="px-4 pb-4">{about}</div>
        </details>
      ) : (
        <div data-testid="about">{about}</div>
      )}

      {group.memberContent && (
        <MemberParts group={group} content={group.memberContent} members={members} />
      )}
      {!group.memberContent && hasSteps(group.kind) && <Steps group={group} />}
      {offersLeave(person, group) && <Leave person={person} group={group} />}
    </HubFrame>
  )
}

/** The way to Manage, for the group's lead and for admins, with the applications that wait. */
function ManageLink({ group }: { group: GroupPage }) {
  return (
    <Link href={managePath(group)} className={`${button.tool} gap-2`} data-testid="manage">
      Manage <WaitingCount count={group.waiting} />
    </Link>
  )
}

/** The description, always on top (Spec 11), and what the lead expects of applicants (14). */
function About({ group }: { group: GroupPage }) {
  return (
    <>
      {group.description && <Markdown>{group.description}</Markdown>}
      {group.expectations && (
        <Block
          title={group.lead ? `What ${firstNameOf(group.lead.name)} expects` : 'What we expect'}
          testId="expectations"
        >
          <div className="border-l-4 border-blue py-1 pl-[18px]">
            <Markdown>{group.expectations}</Markdown>
          </div>
        </Block>
      )}
    </>
  )
}

/**
 * The call to action beside the title; a member has none (Discord is `DiscordBar`), and
 * nobody joins a quest nobody joins. While the person is not in and does not wait: Join for
 * what anybody joins; "Apply to join" for what is joined by application and "Apply" for a
 * vacancy, to its apply page, again after a rejection. A project that has ended says so in
 * their place. A lead does not apply to their own group, and a hidden one takes no
 * applications (rule 14). An admin joins what others apply to at once (rule 17): "Join
 * stream", "Join group".
 */
function CallToAction({ person, group }: { person: Person; group: GroupPage }) {
  if (group.canJoin) {
    const label = isProject(group.kind) ? 'Join stream' : 'Join group'
    return <Join action={joinAsAdmin} slug={group.slug} label={label} />
  }
  if (group.enrolls !== null) return null
  if (group.membership === 'member' || group.membership === 'pending') return null
  if (group.ended) {
    return (
      <p
        className="inline-flex min-h-11 min-w-[150px] items-center justify-center border-2 border-dashed border-[#b9b9b3] px-[18px] py-2.5 font-bold text-muted"
        data-testid="closed"
      >
        {endedLine(group)}
      </p>
    )
  }
  if (!group.byApplication) return <Join action={join} slug={group.slug} label="Join" />
  if (group.lead?.id === person.id || group.hidden) return null
  return (
    <Link href={applyPath(group)} className={`${button.primary} min-w-[150px]`} data-testid="apply">
      {group.kind === 'vacancy' ? 'Apply' : 'Apply to join'}
    </Link>
  )
}

/** A button that makes a member at once: anybody of what anybody joins, an admin of the rest. */
function Join({
  action,
  slug,
  label,
}: {
  action: (formData: FormData) => Promise<void>
  slug: string
  label: string
}) {
  return (
    <form action={action}>
      <input type="hidden" name="slug" value={slug} />
      <button className={`${button.primary} min-w-[150px]`} data-testid="join">
        {label}
      </button>
    </form>
  )
}

/** Whether this page offers Discord: to a member of what carries a role (lib/kinds.ts). */
function hasDiscord(group: GroupPage): boolean {
  return discordFor(group) && group.membership === 'member'
}

/**
 * Discord's one place on the page, at its top, in Discord's blurple: "Connect Discord" with the
 * line on what Discord will ask, until the person has connected; then the way to the channel.
 */
function DiscordBar({ person, group }: { person: Person; group: GroupPage }) {
  const connected = person.discordUserId !== null
  return (
    <section
      className="mt-[22px] flex flex-wrap items-center justify-between gap-x-5 gap-y-3 bg-[#5865F2] px-[18px] py-4 text-white sm:px-6"
      data-testid="discord"
    >
      <div className="min-w-0 flex-1 basis-[260px]">
        <p className="text-xl font-extrabold">{group.name} on Discord</p>
        {!connected && <DiscordConsent className="mt-1 text-white/85" />}
      </div>
      {connected ? (
        <a
          href={discordLink(group.memberContent?.discordChannelId ?? null)}
          target="_blank"
          rel="noopener noreferrer"
          className={`${button.onDiscord} min-w-[150px]`}
          data-testid="open-discord"
        >
          {group.memberContent?.discordChannelId ? 'Open channel' : 'Open Discord'}
        </a>
      ) : (
        <ConnectDiscord back={groupPath(group)} className={button.onDiscord} />
      )}
    </section>
  )
}

/** What follows a sent application (Spec 14, 16), until its lead has decided. */
function Pending({ group }: { group: GroupPage }) {
  return (
    <section
      className="mt-[22px] border-2 border-ink bg-paper p-[18px] sm:px-6 sm:py-5"
      data-testid="pending"
    >
      <p className="mb-1.5 flex items-center gap-2 text-xl font-extrabold">
        <Icon name={group.kind === 'vacancy' ? 'check' : 'clock'} className="text-blue" />{' '}
        Application sent
      </p>
      {group.kind === 'vacancy' ? (
        <p>We’ll get in touch by email.</p>
      ) : (
        <p>
          {group.lead ? firstNameOf(group.lead.name) : 'The lead'} usually reviews applications
          within two days.
        </p>
      )}
      <details className="mt-3" data-testid="withdraw">
        <summary className={quietAction}>Withdraw application</summary>
        <form action={withdrawApplication} className="mt-3">
          <input type="hidden" name="slug" value={group.slug} />
          <button className={button.danger} data-testid="withdraw-confirm">
            Withdraw
          </button>
        </form>
      </details>
    </section>
  )
}

/** Whether the page offers Leave (rule 21): to a member of a project or a team, and to its lead. */
function offersLeave(person: Person, group: GroupPage): boolean {
  const isLead = group.lead?.id === person.id
  return leavable(group) && (group.membership === 'member' || isLead)
}

/**
 * Leave, at the foot of the page: it opens the button that takes the person out, as Remove in
 * Manage would (rule 19). Its lead leaves only once someone else leads it, and is told how: an
 * admin names another lead in Manage, anybody else writes to the team.
 */
function Leave({ person, group }: { person: Person; group: GroupPage }) {
  return (
    <details className="mt-12" data-testid="leave">
      <summary className={quietAction}>
        {isTeam(group.kind) ? 'Leave group' : 'Leave stream'}
      </summary>
      {group.lead?.id === person.id ? (
        <p className="mt-3" data-testid="leave-lead">
          You lead {group.name}.{' '}
          {person.isAdmin
            ? 'To leave, name another lead in Manage first.'
            : 'Before you can leave, someone else has to take over. Write to us with the Feedback button in the corner of this page.'}
        </p>
      ) : (
        <form action={leaveGroup} className="mt-3">
          <input type="hidden" name="slug" value={group.slug} />
          <button className={button.danger} data-testid="leave-confirm">
            Leave
          </button>
        </form>
      )}
    </details>
  )
}

/**
 * What a member gets: the steps, first, since they are what a member comes for; below them a
 * project's instructions and the resources; a team's members.
 */
function MemberParts({
  group,
  content,
  members,
}: {
  group: GroupPage
  content: NonNullable<GroupPage['memberContent']>
  members: { id: string; name: string }[] | null
}) {
  return (
    <>
      {hasSteps(group.kind) && <Steps group={group} />}
      {/* A team has no instructions: what may be left from before stays unshown. */}
      {content.instructions && fieldsOf(group).includes('instructions') && (
        <Block title="Instructions" testId="instructions">
          <Markdown>{content.instructions}</Markdown>
        </Block>
      )}
      {content.resources && (
        <Block title="Resources" testId="resources">
          <Markdown>{content.resources}</Markdown>
        </Block>
      )}
      {members && members.length > 0 && (
        <Block title="Members" testId="members">
          <MemberList members={members} leadId={group.lead?.id} />
        </Block>
      )}
    </>
  )
}

/** The members of a group by name, each opening their profile (Spec 12, 17). */
function MemberList({
  members,
  leadId,
}: {
  members: { id: string; name: string }[]
  leadId?: string
}) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-x-4 gap-y-2.5 text-[15px]">
      {members.map((member) => (
        <li key={member.id} className="flex items-center gap-2">
          <span
            className="grid size-[26px] flex-none place-items-center border border-line bg-paper text-[11px] font-extrabold"
            aria-hidden="true"
          >
            {initialsOf(member.name)}
          </span>
          <span>
            <Link href={`/p/${member.id}`} className="hover:underline">
              {member.name}
            </Link>
            {member.id === leadId && <span className="text-muted"> · lead</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}

/**
 * A stream's steps with their times (Spec 11). A member sees their progress, the next step
 * highlighted with Start; whoever reads the member parts can open each step's page. An event
 * has its calendar mark and its day below its title, RSVP in place of Start, and is RSVPed
 * where another step is done. Once its day has passed it says "Past event" in place of its day
 * (where it is not RSVPed), and is nobody's next step.
 */
function Steps({ group }: { group: GroupPage }) {
  if (group.steps.length === 0) return null
  const isMember = group.membership === 'member'
  const linked = group.memberContent !== null
  const done = group.steps.filter((step) => step.done).length
  const next = isMember ? group.steps.find((step) => !step.done && !step.past) : undefined
  const percent = Math.round((100 * done) / group.steps.length)

  return (
    <Block title={isMember ? 'Your steps' : 'Steps'} testId="steps">
      {isMember && (
        <>
          <div
            className="h-2 bg-line"
            role="img"
            aria-label={`${done} of ${group.steps.length} done`}
          >
            <span className="block h-full bg-ink" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-1.5 mb-3 text-[13px] font-semibold text-muted" data-testid="progress">
            {done} of {group.steps.length} done
          </p>
        </>
      )}
      <ol className="border-2 border-ink bg-paper">
        {group.steps.map((step, index) => {
          const isDone = isMember && step.done
          const isNext = step.id === next?.id
          const mark = isDone || isNext ? 'border-blue text-blue' : 'border-[#9a9b9f] text-muted'
          const title = linked ? (
            <Link
              href={stepPath(group, index + 1)}
              className={`font-bold after:absolute after:inset-0 hover:underline ${isNext ? 'text-[19px]' : 'text-[17px]'} ${isDone ? 'text-muted' : ''}`}
            >
              {step.isEvent && <EventMark />}
              {step.title}
            </Link>
          ) : (
            <span className="text-[17px] font-semibold">
              {step.isEvent && <EventMark />}
              {step.title}
            </span>
          )
          return (
            <li
              key={step.id}
              className={`relative flex items-start gap-3.5 border-line px-4 py-3.5 not-first:border-t ${isNext ? 'bg-blue-tint shadow-[inset_6px_0_0_var(--color-blue)]' : ''}`}
              data-testid={isNext ? 'step-next' : isDone ? 'step-done' : 'step'}
            >
              <span
                className={`grid size-7 flex-none place-items-center border-2 bg-white text-sm font-extrabold ${mark}`}
              >
                {isDone ? <Icon name="check" /> : index + 1}
              </span>
              <div className="min-w-0 flex-1">
                {isNext && (
                  <span className="block text-xs font-extrabold tracking-[0.07em] text-blue uppercase">
                    Up next
                  </span>
                )}
                {title}
                {step.isEvent && step.day && !(isDone && step.past) && (
                  <span
                    className={`block text-[15px] ${step.past ? 'text-muted' : 'font-semibold'}`}
                    data-testid="event-day"
                  >
                    {step.past ? 'Past event' : eventDayLabel(step.day)}
                  </span>
                )}
                {isNext && (
                  <span
                    className="mt-2.5 flex w-fit items-center gap-1.5 bg-red px-3.5 py-1.5 text-[15px] font-bold text-white"
                    aria-hidden="true"
                  >
                    {step.isEvent ? 'RSVP' : 'Start'} <Icon name="right" />
                  </span>
                )}
              </div>
              <StepTime>
                {isDone
                  ? step.isEvent
                    ? 'RSVPed'
                    : 'Done'
                  : step.minutes
                    ? minutesLabel(step.minutes)
                    : null}
              </StepTime>
            </li>
          )
        })}
      </ol>
    </Block>
  )
}

function StepTime({ children }: { children: ReactNode }) {
  return children ? <span className="flex-none pt-[3px] text-sm text-muted">{children}</span> : null
}
