import Link from 'next/link'
import type { ReactNode } from 'react'
import { join, joinAsAdmin } from '@/app/s/[slug]/actions'
import { listGroups, type GroupPage } from '@/data/groups'
import { listMembers } from '@/data/memberships'
import type { Person } from '@/data/people'
import { firstNameOf, initialsOf, milesLabel, minutesLabel, webLink } from '@/lib/format'
import { applyPath, groupPath, managePath, START_A_GROUP_SLUG, stepPath } from '@/lib/links'
import { discordFor, discordLink } from '@/lib/discord'
import { FIELDS, hasSteps } from '@/lib/manage'
import { ConnectDiscord, DiscordConsent, DiscordNotice } from './discord'
import { KIND, milesTo } from './group-cards'
import { HubFrame } from './hub-frame'
import { Icon } from './icon'
import { Markdown } from './markdown'
import {
  Block,
  button,
  Crumb,
  ExternalMark,
  HiddenBadge,
  MetaItem,
  MetaList,
  PageHead,
  StatusBadge,
  textLink,
  WaitingCount,
} from './ui'

// The page of a stream, of Quick actions, of a local group and of a vacancy: one page in every
// state (Spec 11–13, 16), the same for everyone. What only members get (the instructions, the
// resources, the next meeting, the other members, their own progress) follows from the data
// alone: `group.memberContent` is there for a member and for whoever manages the group,
// `group.membership` says where the person stands. Nothing here asks who the person is.
//
// Its lead and admins get Manage beside the link back (Spec 18; `group.canManage`), with the
// number of applications that wait, where they change all of it and decide the applications
// (app/manage/).
//
// Discord (Spec 23): a member of a stream or a local group gets "Connect Discord" as the call
// to action, "Open Discord" once connected, and the channel's line in `MemberParts`, between
// the instructions and the resources. An admin, who may connect without being a member (rule
// 15), has the channel's line on every such page, and "Join stream" ("Join group") where they
// are no member (rule 17; `group.canJoin`). The way in is app/api/discord/ (lib/discord.ts).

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
  const miles = group.kind === 'local_group' ? milesTo(person, group) : null
  const members = group.kind === 'local_group' ? await listMembers(person, group.id) : null
  const about = <About group={group} />

  return (
    <HubFrame person={person}>
      <Crumb
        href={isListed ? '/vacancies' : '/'}
        aside={group.canManage && <ManageLink group={group} />}
      >
        {isListed ? 'Volunteer vacancies' : 'Your hub'}
      </Crumb>
      <PageHead
        eyebrow={isVacancy && !isListed ? 'Local groups' : KIND[group.kind]}
        title={group.name}
        badge={
          <>
            <StatusBadge status={group.membership} vacancy={isVacancy} />
            <HiddenBadge hidden={group.hidden} />
          </>
        }
        action={<CallToAction person={person} group={group} />}
      >
        <MetaList>
          {group.lead && (
            <MetaItem icon="user">
              Led by{' '}
              <Link href={`/p/${group.lead.id}`} className={textLink} data-testid="lead">
                {group.lead.name}
              </Link>
            </MetaItem>
          )}
          {group.commitment && (
            <MetaItem icon={group.kind === 'local_group' ? 'calendar' : 'clock'}>
              {group.commitment}
            </MetaItem>
          )}
          {(group.place || miles !== null) && (
            <MetaItem icon="pin">
              {[group.place, miles === null ? null : milesLabel(miles)].filter(Boolean).join(' · ')}
            </MetaItem>
          )}
        </MetaList>
        {group.membership === 'pending' && <Pending person={person} group={group} />}
        {connectsHere(person, group) && <DiscordConsent />}
        <DiscordNotice status={discord} />
      </PageHead>

      {group.memberContent ? (
        <details className="group border-2 border-ink bg-paper" data-testid="about">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-bold [&::-webkit-details-marker]:hidden">
            About {group.name}
            <Icon name="down" className="text-red group-open:rotate-180" />
          </summary>
          <div className="px-4 pb-4">{about}</div>
        </details>
      ) : (
        about
      )}

      {group.memberContent && (
        <MemberParts
          person={person}
          group={group}
          content={group.memberContent}
          members={members}
        />
      )}
      {!group.memberContent && hasSteps(group.kind) && <Steps group={group} />}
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
 * The call to action beside the title. For a member of a stream or a local group, Discord.
 * While the person is not in and does not wait: Join for Quick actions; "Apply to join" for a
 * stream or a local group and "Apply" for a vacancy, to its apply page (Spec 14, 16), again
 * after a rejection. A lead does not apply to their own group, and a hidden one takes no
 * applications (rule 14). An admin joins a stream or a local group at once (rule 17): "Join
 * stream", "Join group".
 */
function CallToAction({ person, group }: { person: Person; group: GroupPage }) {
  if (group.canJoin) {
    const label = group.kind === 'stream' ? 'Join stream' : 'Join group'
    return <Join action={joinAsAdmin} slug={group.slug} label={label} />
  }
  if (group.membership === 'member' && hasDiscord(person, group)) {
    return <DiscordLink person={person} group={group} button />
  }
  if (group.membership === 'member' || group.membership === 'pending') return null
  if (group.kind === 'quick_actions') return <Join action={join} slug={group.slug} label="Join" />
  if (group.lead?.id === person.id || group.hidden) return null
  return (
    <Link href={applyPath(group)} className={`${button.primary} min-w-[150px]`} data-testid="apply">
      {group.kind === 'vacancy' ? 'Apply' : 'Apply to join'}
    </Link>
  )
}

/** A button that makes a member at once: of Quick actions anybody, of a stream or a local group an admin. */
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

/** Whether the head's call to action is "Connect Discord" (`CallToAction`). */
function connectsHere(person: Person, group: GroupPage): boolean {
  return (
    !group.canJoin &&
    group.membership === 'member' &&
    hasDiscord(person, group) &&
    person.discordUserId === null
  )
}

/**
 * Whether this page offers the person Discord (Spec 23): a member of this stream or local
 * group, and an admin, who reads its member parts and may connect too (rule 15).
 */
function hasDiscord(person: Person, group: GroupPage): boolean {
  return discordFor(group.kind) && (group.membership === 'member' || person.isAdmin)
}

/**
 * "Connect Discord" until the person has connected it, then "Open Discord", to the group's
 * channel: as the head's button or as a link in the channel's line.
 */
function DiscordLink({
  person,
  group,
  button: isButton = false,
}: {
  person: Person
  group: GroupPage
  button?: boolean
}) {
  if (person.discordUserId === null) {
    return <ConnectDiscord back={groupPath(group)} button={isButton} />
  }
  return (
    <a
      href={discordLink(group.memberContent?.discordChannelId ?? null)}
      target="_blank"
      rel="noopener noreferrer"
      className={isButton ? `${button.discord} min-w-[150px]` : textLink}
      data-testid="open-discord"
    >
      {isButton ? 'Open Discord' : 'Open'}
    </a>
  )
}

/** What follows a sent application (Spec 14, 16), until its lead has decided. */
async function Pending({ person, group }: { person: Person; group: GroupPage }) {
  const [quick] = group.kind === 'vacancy' ? [] : await listGroups(person, 'quick_actions')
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
        <p>We’ll email you within a week to set up a call.</p>
      ) : (
        <p>
          {group.lead ? firstNameOf(group.lead.name) : 'The lead'} usually reviews applications
          within two days.
        </p>
      )}
      {quick && quick.membership !== 'member' && (
        <p className="mt-1.5" data-testid="meanwhile">
          Meanwhile:{' '}
          <Link href={groupPath(quick)} className={textLink}>
            {quick.name}
          </Link>{' '}
          needs no application.
        </p>
      )}
    </section>
  )
}

/**
 * What a member gets (Spec 11–13): a local group's next meeting; the steps, first, since they
 * are what a member comes for; below them a stream's instructions and the resources; a local
 * group's members.
 */
function MemberParts({
  person,
  group,
  content,
  members,
}: {
  person: Person
  group: GroupPage
  content: NonNullable<GroupPage['memberContent']>
  members: { id: string; name: string }[] | null
}) {
  const luma = webLink(content.lumaUrl)
  return (
    <>
      {group.kind === 'local_group' && (content.meetingLine || luma) && (
        <div
          className="mt-7 flex items-start gap-3 border-2 border-ink bg-paper px-4 py-3.5"
          data-testid="next-meeting"
        >
          <Icon name="calendar" className="mt-0.5 text-[22px] text-blue" />
          <div>
            <p className="font-bold">Next meeting</p>
            {content.meetingLine && <p>{content.meetingLine}</p>}
            {luma && (
              <a
                href={luma.href}
                target="_blank"
                rel="noopener noreferrer"
                className={`${textLink} text-[15px]`}
                data-testid="luma"
              >
                {luma.text}
                <ExternalMark />
              </a>
            )}
          </div>
        </div>
      )}
      {hasSteps(group.kind) && <Steps group={group} />}
      {/* A local group has no instructions (Spec 12): what may be left from before stays unshown. */}
      {content.instructions && FIELDS[group.kind].includes('instructions') && (
        <Block title="Instructions" testId="instructions">
          <Markdown>{content.instructions}</Markdown>
        </Block>
      )}
      {hasDiscord(person, group) && content.discordChannelId && (
        <div
          className="mt-7 flex items-center justify-between gap-3 border-2 border-ink bg-paper px-4 py-3.5"
          data-testid="discord-channel"
        >
          <p className="font-bold">Discord channel</p>
          <DiscordLink person={person} group={group} />
        </div>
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

/** The members of a group by name, each opening their profile (Spec 12, 17, 18). */
export function MemberList({
  members,
  leadId,
  showDiscord = false,
}: {
  members: { id: string; name: string; discord?: boolean }[]
  leadId?: string
  /** Manage's list: who has connected Discord (Spec 18). */
  showDiscord?: boolean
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
            {showDiscord && member.discord && (
              <span className="text-muted" data-testid="member-discord">
                {' '}
                · Discord
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}

/**
 * A stream's steps with their times (Spec 11). A member sees their progress, the next step
 * highlighted with Start; whoever reads the member parts can open each step's page.
 */
function Steps({ group }: { group: GroupPage }) {
  if (group.steps.length === 0) return null
  const isMember = group.membership === 'member'
  const linked = group.memberContent !== null
  const done = group.steps.filter((step) => step.done).length
  const next = isMember ? group.steps.find((step) => !step.done) : undefined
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
              {step.title}
            </Link>
          ) : (
            <span className="text-[17px] font-semibold">{step.title}</span>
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
                {isNext && (
                  <span
                    className="mt-2.5 flex w-fit items-center gap-1.5 bg-red px-3.5 py-1.5 text-[15px] font-bold text-white"
                    aria-hidden="true"
                  >
                    Start <Icon name="right" />
                  </span>
                )}
              </div>
              <StepTime>
                {isDone ? 'Done' : step.minutes ? minutesLabel(step.minutes) : null}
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
