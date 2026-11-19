import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { KIND } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { Block, button, Crumb, Empty, PageHead, textLink, WaitingCount } from '@/components/ui'
import { listRequests } from '@/data/hub'
import { listWaiting } from '@/data/memberships'
import { dayOf } from '@/lib/format'
import { managePath } from '@/lib/links'
import { HOURS, INTERESTS, type Interest } from '@/lib/profile'
import { requireInHub } from '@/lib/session'
import { stateName } from '@/lib/zip'
import { acceptRequest, rejectRequest, undoRequestDecision } from './actions'

type Requests = NonNullable<Awaited<ReturnType<typeof listRequests>>>
type Waiting = Requests['waiting'][number]

const DECIDED = {
  hub: { accepted: 'Accepted into the hub', rejected: 'Rejected' },
  member: { accepted: 'Made a member', rejected: 'Declined as a member' },
}

// Everything that waits for a decision, in one place, from Projects, where only admins have
// it; anybody else finds nothing here. First what waits for the core team (the project
// ",create hub v2", Spec 19): the applications to the hub, each with all it says and Accept
// and Reject (Spec 7), and the requests to become a member, with Accept and Decline (Spec 9);
// what was decided of them in the last 30 days stands below, each with Undo. Then, as before
// v2, the applications to a project, a team or the vacancy, by what was applied to, whichever
// has waited longest first: each with who waits and the way to its Manage, where they are read
// and decided.
export default async function ApplicationsPage() {
  const person = await requireInHub()
  const [waiting, requests] = await Promise.all([listWaiting(person), listRequests(person)])
  if (!waiting || !requests) notFound()
  const groups = Map.groupBy(waiting, ({ group }) => group.id)
  const toHub = requests.waiting.filter(({ kind }) => kind === 'hub')
  const toMember = requests.waiting.filter(({ kind }) => kind === 'member')
  const nothing = groups.size === 0 && requests.waiting.length === 0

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
              <li key={id} className="border-2 border-ink bg-paper" data-testid="member-request">
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <p>
                    <Who user={user} />
                    <span className="block text-[15px] text-muted">
                      {[
                        user.acceptedAt && `in the hub since ${dayOf(user.acceptedAt)}`,
                        `asked ${dayOf(createdAt)}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </p>
                  <Decide id={id} reject="Decline" />
                </div>
              </li>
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

      {requests.decided.length > 0 && (
        <Block title="Decided" id="decided" testId="decided">
          <ul className="border-2 border-ink bg-paper">
            {requests.decided.map(({ id, kind, status, user, decidedAt, decidedBy }) => (
              <li
                key={id}
                className="flex items-center justify-between gap-x-4 border-t border-line px-4 py-2.5 first:border-t-0"
                data-testid="decided-request"
              >
                <p className="min-w-0 flex-1">
                  <Who user={user} />
                  <span className="block text-[15px] text-muted">
                    {[
                      kind !== 'hub' && kind !== 'member'
                        ? null
                        : DECIDED[kind][status === 'accepted' ? 'accepted' : 'rejected'],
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
      <Link href={`/p/${user.id}`} className={`${textLink} text-[19px] font-extrabold`}>
        {user.name}
      </Link>{' '}
      <span className="text-[15px] text-muted">{user.email}</span>
    </>
  )
}

/** Accept and Reject (or Decline), of a request that waits. */
function Decide({ id, reject }: { id: string; reject: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <form action={acceptRequest} data-testid="accept-form">
        <input type="hidden" name="request" value={id} />
        <button className={button.ink} data-testid="accept">
          Accept
        </button>
      </form>
      <form action={rejectRequest} data-testid="reject-form">
        <input type="hidden" name="request" value={id} />
        <button className={button.tool} data-testid="reject">
          {reject}
        </button>
      </form>
    </div>
  )
}

/** An application to the hub, with all it says (Spec 7; P 11). */
function HubApplication({ request: { id, user, createdAt } }: { request: Waiting }) {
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
    <li className="border-2 border-ink bg-paper" data-testid="hub-application">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <p>
          <Who user={user} />
          <span className="block text-[15px] text-muted">
            {[user.state && stateName(user.state), `applied ${dayOf(createdAt)}`]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </p>
        <Decide id={id} reject="Reject" />
      </div>
      <dl className="border-t border-line px-4 py-3 text-[15px]">
        {answers.map(
          ([question, answer]) =>
            answer && (
              <div key={question} className="mt-2.5 first:mt-0">
                <dt className="font-bold">{question}</dt>
                <dd className="whitespace-pre-line">{answer}</dd>
              </div>
            ),
        )}
      </dl>
    </li>
  )
}
