import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { KIND } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { Block, button, Crumb, Empty, PageHead, WaitingCount } from '@/components/ui'
import { listRequests } from '@/data/hub'
import { listLeadApplications, listWaiting } from '@/data/memberships'
import { listGroupRequests } from '@/data/requests'
import { dayOf, lineOf, membersLabel } from '@/lib/format'
import { groupPath, managePath, profilePath, START_A_GROUP_SLUG } from '@/lib/links'
import { HOURS, INTERESTS, type Interest } from '@/lib/profile'
import { requireInHub } from '@/lib/session'
import { stateName } from '@/lib/zip'
import {
  acceptLead,
  acceptRequest,
  rejectLead,
  rejectRequest,
  undoRequestDecision,
} from './actions'

/**
 * A name that opens a page, underlined in ink: what only admins get tips no screen's balance
 * of red and blue (CLAUDE.md, rule 5), and this list holds many names.
 */
const inkLink = 'font-semibold underline decoration-2 underline-offset-2 hover:decoration-blue'

type Requests = NonNullable<Awaited<ReturnType<typeof listRequests>>>
type GroupRequests = NonNullable<Awaited<ReturnType<typeof listGroupRequests>>>
type Action = (formData: FormData) => Promise<void>

/** What a decision made, in the list of what was decided. */
const DECIDED = {
  hub: { accepted: 'Accepted into the hub', rejected: 'Rejected' },
  member: { accepted: 'Made a member', rejected: 'Declined as a member' },
  listing: { accepted: 'Listed for everyone', rejected: 'Not listed' },
  local_group: { accepted: 'Made a local group', rejected: 'Not made a local group' },
}

// Everything that waits for a decision, in one list (the project ",create hub v2", Spec 19),
// from Projects, where only admins have it; anybody else finds nothing here. First what waits
// for the core team, each decided here: the applications to the hub, with all they say (Spec
// 7); the requests to become a member (Spec 9); the requests to list a project (Spec 14.3);
// the communities' applications to become a local group, with the lead each names and what it
// has done; and the applications to lead a local group, with their answers (Spec 15). Then
// every application to a project, a team or another vacancy, by what was applied to, whichever
// has waited longest first: each with who waits and the way to its Manage, where they are read
// and decided. Last what was decided of the requests in the last 30 days, each with Undo.
export default async function ApplicationsPage() {
  const person = await requireInHub()
  const [waiting, requests, groupRequests, leads] = await Promise.all([
    listWaiting(person),
    listRequests(person),
    listGroupRequests(person),
    listLeadApplications(person),
  ])
  if (!waiting || !requests || !groupRequests || !leads) notFound()
  // The applications to lead a local group stand in the part of their own.
  const elsewhere = waiting.filter(({ group }) => group.slug !== START_A_GROUP_SLUG)
  const groups = Map.groupBy(elsewhere, ({ group }) => group.id)
  const toHub = requests.waiting.filter(({ kind }) => kind === 'hub')
  const toMember = requests.waiting.filter(({ kind }) => kind === 'member')
  const toList = groupRequests.waiting.filter(({ kind }) => kind === 'listing')
  const toGroup = groupRequests.waiting.filter(({ kind }) => kind === 'local_group')
  const nothing =
    waiting.length === 0 && requests.waiting.length === 0 && groupRequests.waiting.length === 0
  const decided = [
    ...requests.decided.map(({ user, ...request }) => ({ ...request, of: <Who user={user} /> })),
    ...groupRequests.decided.map(({ group, ...request }) => ({
      ...request,
      of: <What group={group} />,
    })),
  ].sort((a, b) => (b.decidedAt?.getTime() ?? 0) - (a.decidedAt?.getTime() ?? 0))

  return (
    <HubFrame person={person}>
      <Crumb href="/">Projects</Crumb>
      <PageHead tool eyebrow="Manage" title="Applications" />
      {nothing && <Empty testId="no-applications">No applications waiting.</Empty>}

      {toHub.length > 0 && (
        <Block title="To the hub" testId="hub-applications">
          <ul className="flex flex-col gap-4">
            {toHub.map((request) => (
              <HubApplication key={request.id} request={request} />
            ))}
          </ul>
        </Block>
      )}

      {toMember.length > 0 && (
        <Block title="To become a member" testId="member-requests">
          <ul className="flex flex-col gap-4">
            {toMember.map(({ id, user, createdAt }) => (
              <Waiting
                key={id}
                testId="member-request"
                of={<Who user={user} />}
                facts={[
                  user.acceptedAt && `in the hub since ${dayOf(user.acceptedAt)}`,
                  `asked ${dayOf(createdAt)}`,
                ]}
                decide={<Decide id={id} reject="Decline" />}
              />
            ))}
          </ul>
        </Block>
      )}

      {toList.length > 0 && (
        <Block title="To list a project" testId="listing-requests">
          <ul className="flex flex-col gap-4">
            {toList.map(({ id, group, sender, createdAt }) => (
              <Waiting
                key={id}
                testId="listing-request"
                of={<What group={group} />}
                facts={[
                  KIND[group.kind],
                  sender && `by ${sender.name}`,
                  membersLabel(group.size),
                  `asked ${dayOf(createdAt)}`,
                ]}
                decide={<Decide id={id} reject="Decline" />}
              >
                {group.description && <p>{lineOf(group.description)}</p>}
              </Waiting>
            ))}
          </ul>
        </Block>
      )}

      {toGroup.length > 0 && (
        <Block title="To become a local group" testId="local-group-requests">
          <ul className="flex flex-col gap-4">
            {toGroup.map(({ id, group, sender, lead, leadStands, text, createdAt }) => (
              <Waiting
                key={id}
                testId="local-group-request"
                of={<What group={group} />}
                facts={[
                  group.place,
                  membersLabel(group.size),
                  sender && `sent by ${sender.name}`,
                  `applied ${dayOf(createdAt)}`,
                ]}
                decide={<Decide id={id} reject="Decline" accept={leadStands} />}
              >
                <dl>
                  <Answer question="Who would lead it">
                    {lead ? (
                      <Link href={profilePath(lead.id)} className={inkLink} data-testid="lead">
                        {lead.name}
                      </Link>
                    ) : (
                      'Nobody'
                    )}
                    {!leadStands && (
                      <span className="font-bold" data-testid="lead-gone">
                        {lead ? ', who is no longer in it' : ': their account is gone'}
                      </span>
                    )}
                  </Answer>
                  <Answer question="What it has done so far">{text}</Answer>
                </dl>
              </Waiting>
            ))}
          </ul>
        </Block>
      )}

      {leads.length > 0 && (
        <Block title="To lead a local group" testId="lead-applications">
          <ul className="flex flex-col gap-4">
            {leads.map(({ id, user, answers, applicationText, createdAt }) => (
              <Waiting
                key={id}
                testId="lead-application"
                of={<Who user={user} />}
                facts={[user.state && stateName(user.state), `applied ${dayOf(createdAt)}`]}
                decide={
                  <Buttons
                    name="application"
                    id={id}
                    accept={acceptLead}
                    reject={rejectLead}
                    rejectLabel="Reject"
                  />
                }
              >
                <dl>
                  {answers.map(({ question, answer }) => (
                    <Answer key={question} question={question}>
                      {answer || '–'}
                    </Answer>
                  ))}
                  {applicationText && <Answer question="Application">{applicationText}</Answer>}
                </dl>
              </Waiting>
            ))}
          </ul>
        </Block>
      )}

      {groups.size > 0 && (
        <Block title="To projects and teams" testId="group-applications">
          <ul className="flex flex-col gap-4">
            {[...groups.values()].map((applications) => {
              const [{ group }] = applications
              return (
                <li
                  key={group.id}
                  className="border-2 border-ink bg-paper"
                  data-testid="waiting-in"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <p>
                      <span className="block text-[13px] font-bold tracking-[0.07em] text-muted uppercase">
                        {KIND[group.kind]}
                      </span>
                      <span className="text-[19px] font-extrabold">{group.name}</span>
                    </p>
                    <Link
                      href={`${managePath(group)}#applications`}
                      className={`${button.tool} gap-2`}
                      data-testid="review"
                    >
                      Review <WaitingCount count={applications.length} />
                    </Link>
                  </div>
                  <ul>
                    {applications.map(({ id, user, createdAt }) => (
                      <li key={id} className="border-t border-line px-4 py-2.5">
                        <span className="font-bold">{user.name}</span>{' '}
                        <span className="text-[15px] text-muted">
                          {[user.state && stateName(user.state), `applied ${dayOf(createdAt)}`]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              )
            })}
          </ul>
        </Block>
      )}

      {decided.length > 0 && (
        <Block title="Decided" id="decided" testId="decided">
          <ul className="border-2 border-ink bg-paper">
            {decided.map(({ id, kind, status, of, decidedAt, decidedBy }) => (
              <li
                key={id}
                className="flex items-center justify-between gap-x-4 border-t border-line px-4 py-2.5 first:border-t-0"
                data-testid="decided-request"
              >
                <p className="min-w-0 flex-1">
                  {of}
                  <span className="block text-[15px] text-muted">
                    {[
                      DECIDED[kind][status === 'accepted' ? 'accepted' : 'rejected'],
                      decidedAt && dayOf(decidedAt),
                      decidedBy && `by ${decidedBy.name}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </p>
                <form action={undoRequestDecision} data-testid="undo-form">
                  <input type="hidden" name="request" value={id} />
                  <button className={button.tool} data-testid="undo-request">
                    Undo
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </Block>
      )}
    </HubFrame>
  )
}

/** A person by name, opening their profile, with their address, which admins alone read. */
function Who({ user }: { user: { id: string; name: string; email: string } }) {
  return (
    <>
      <Link href={profilePath(user.id)} className={`${inkLink} text-[19px] font-extrabold`}>
        {user.name}
      </Link>{' '}
      <span className="text-[15px] text-muted">{user.email}</span>
    </>
  )
}

/** A project or a team by name, opening its page. */
function What({ group }: { group: GroupRequests['waiting'][number]['group'] }) {
  return (
    <Link href={groupPath(group)} className={`${inkLink} text-[19px] font-extrabold`}>
      {group.name}
    </Link>
  )
}

/**
 * What waits, as one card: whose or what's it is, a line of facts, the buttons that decide
 * it, and below them all it says.
 */
function Waiting({
  testId,
  of,
  facts,
  decide,
  children,
}: {
  testId: string
  of: ReactNode
  facts: (string | null | false | undefined)[]
  decide: ReactNode
  children?: ReactNode
}) {
  return (
    <li className="border-2 border-ink bg-paper" data-testid={testId}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <p>
          {of}
          <span className="block text-[15px] text-muted">{facts.filter(Boolean).join(' · ')}</span>
        </p>
        {decide}
      </div>
      {children && <div className="border-t border-line px-4 py-3 text-[15px]">{children}</div>}
    </li>
  )
}

/** One of the things an application says, under what was asked. */
function Answer({ question, children }: { question: string; children: ReactNode }) {
  return (
    <div className="mt-2.5 first:mt-0">
      <dt className="font-bold">{question}</dt>
      <dd className="whitespace-pre-line">{children}</dd>
    </div>
  )
}

/** Accept and Reject (or Decline), each a form of its own, of what waits by `name` and `id`. */
function Buttons({
  name,
  id,
  accept,
  reject,
  rejectLabel,
}: {
  name: string
  id: string
  /** None: it cannot be accepted as it stands. */
  accept: Action | null
  reject: Action
  rejectLabel: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {accept && (
        <form action={accept} data-testid="accept-form">
          <input type="hidden" name={name} value={id} />
          <button className={button.ink} data-testid="accept">
            Accept
          </button>
        </form>
      )}
      <form action={reject} data-testid="reject-form">
        <input type="hidden" name={name} value={id} />
        <button className={button.tool} data-testid="reject">
          {rejectLabel}
        </button>
      </form>
    </div>
  )
}

/** Accept and Reject (or Decline), of a request that waits. */
function Decide({ id, reject, accept = true }: { id: string; reject: string; accept?: boolean }) {
  return (
    <Buttons
      name="request"
      id={id}
      accept={accept ? acceptRequest : null}
      reject={rejectRequest}
      rejectLabel={reject}
    />
  )
}

/** An application to the hub, with all it says (Spec 7; P 11). */
function HubApplication({
  request: { id, user, createdAt },
}: {
  request: Requests['waiting'][number]
}) {
  const interests = user.interests
    .filter((key): key is Interest => Object.hasOwn(INTERESTS, key))
    .map((key) => INTERESTS[key])
  const event =
    user.beenToEvent === null
      ? null
      : user.beenToEvent
        ? `Yes${user.whichEvent ? `: ${user.whichEvent}` : ''}`
        : 'No'
  const answers: [string, ReactNode][] = [
    ['About', user.about],
    ['Why AI risk', user.whyAiRisk],
    ['Would like to help with', [...interests, user.wantedWork].filter(Boolean).join(' · ')],
    ['Experience', user.experience],
    ['Hours a week', user.hours && HOURS[user.hours]],
    ['Been to an event', event],
  ]
  return (
    <Waiting
      testId="hub-application"
      of={<Who user={user} />}
      facts={[user.state && stateName(user.state), `applied ${dayOf(createdAt)}`]}
      decide={<Decide id={id} reject="Reject" />}
    >
      <dl>
        {answers.map(
          ([question, answer]) =>
            answer && (
              <Answer key={question} question={question}>
                {answer}
              </Answer>
            ),
        )}
      </dl>
    </Waiting>
  )
}
