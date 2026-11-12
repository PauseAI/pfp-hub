import Link from 'next/link'
import type { ReactNode } from 'react'
import { LocalGroupCard, milesTo, OwnCard, StreamCard, streamOrder } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { button, Empty, Grid, PageHead, Section, WaitingCount } from '@/components/ui'
import { isPastActivity, listGroups, listOwnGroups } from '@/data/groups'
import { listWaiting } from '@/data/memberships'
import { firstNameOf } from '@/lib/format'
import { groupPath, NEARBY_MILES, START_A_GROUP_SLUG } from '@/lib/links'
import { requireOnboarded } from '@/lib/session'

// The order of your cards, Getting started first.
const ORDER = ['getting_started', 'local_group', 'stream', 'open_stream', 'vacancy']
const byKind = (a: { kind: string }, b: { kind: string }) =>
  ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)

// The main page (Spec 7–10), top to bottom: your current activities, which are Getting started
// and what you are in, wait on or lead until it has ended, with the way to your past activities
// below them; the local groups near you, while you are in none and wait on none; the streams
// open for applications that you are not in, the nearest day to apply by first, with the way to
// all streams; and in every state "Want to do more?", the two ways to more. An admin has three
// tools here: every application that waits, with their number (Spec 18), what came in through
// the feedback button, and "Add to the hub" (Spec 15), behind which is all they add, the
// announcement bar included.
export default async function MainPage() {
  const person = await requireOnboarded()
  const [groups, own, waiting] = await Promise.all([
    listGroups(person),
    listOwnGroups(person),
    listWaiting(person),
  ])

  // A vacancy is nothing you are in: an application to one shows on the vacancies page. A
  // stream that has ended is off this page, for its members and its lead too.
  const yours = own
    .filter((group) => group.kind !== 'vacancy' && group.phase !== 'past')
    .sort(byKind)
  const isYours = new Set(own.map((group) => group.id))
  const inLocalGroup = yours.some((group) => group.kind === 'local_group')
  const hasPast = groups.some((group) => isPastActivity(person, group))

  const nearby = groups
    .filter((group) => group.kind === 'local_group')
    .map((group) => ({ group, miles: milesTo(person, group) ?? Infinity }))
    .filter(({ miles }) => miles <= NEARBY_MILES)
    .sort((a, b) => a.miles - b.miles)
  const streams = groups
    .filter((group) => group.kind === 'stream' || group.kind === 'open_stream')
    .filter((group) => !isYours.has(group.id) && group.phase === 'open')
    .sort(streamOrder)
  const startAGroup = groups.find(
    (group) => group.kind === 'vacancy' && group.slug === START_A_GROUP_SLUG,
  )

  const first = firstNameOf(person.name)
  const browse = (color: string) => (
    <Link href="/groups" className={`underline ${color}`} data-testid="browse-groups">
      Browse all local groups
    </Link>
  )

  return (
    <HubFrame person={person} wide>
      <PageHead
        title={first ? `Hi ${first}` : 'Hi'}
        action={
          waiting && (
            <div className="flex flex-wrap gap-2">
              <Link
                href="/applications"
                className={`${button.tool} gap-2`}
                data-testid="applications-link"
              >
                Applications <WaitingCount count={waiting.length} />
              </Link>
              <Link href="/feedback" className={button.tool} data-testid="feedback-link">
                Feedback
              </Link>
              <Link href="/manage" className={button.tool} data-testid="add-to-hub">
                Add to the hub
              </Link>
            </div>
          )
        }
      />

      <Section title="Your current activities" testId="yours">
        {yours.length > 0 ? (
          <Grid>
            {yours.map((group) => (
              <OwnCard key={group.id} group={group} />
            ))}
          </Grid>
        ) : (
          <Empty testId="yours-empty">You’re in no group or stream yet.</Empty>
        )}
        {(inLocalGroup || hasPast) && (
          <SmallLinks>
            {inLocalGroup && browse('text-blue hover:text-blue-deep')}
            {hasPast && (
              <Link
                href="/past"
                className="text-blue underline hover:text-blue-deep"
                data-testid="past-link"
              >
                Your past activities
              </Link>
            )}
          </SmallLinks>
        )}
      </Section>

      {!inLocalGroup && (
        <Section title="Join a local group" testId="join-group">
          {nearby.length > 0 ? (
            <Grid>
              {nearby.map(({ group, miles }) => (
                <LocalGroupCard key={group.id} group={group} miles={miles} />
              ))}
            </Grid>
          ) : (
            <Empty testId="none-nearby">No local groups nearby.</Empty>
          )}
          <SmallLinks>{browse('text-red hover:text-red-deep')}</SmallLinks>
        </Section>
      )}

      <Section title="Join a stream" testId="join-stream">
        {streams.length > 0 ? (
          <Grid>
            {streams.map((group) => (
              <StreamCard key={group.id} group={group} />
            ))}
          </Grid>
        ) : (
          <Empty testId="no-streams">No streams to join right now.</Empty>
        )}
        <SmallLinks>
          <Link
            href="/streams"
            className="text-red underline hover:text-red-deep"
            data-testid="browse-streams"
          >
            Browse all streams
          </Link>
        </SmallLinks>
      </Section>

      <Section title="Want to do more?" testId="do-more">
        <ul className="flex list-[square] flex-col gap-2 pl-6 text-xl font-bold marker:text-ink sm:text-[22px]">
          <li>
            <Link
              href={startAGroup ? groupPath(startAGroup) : '/vacancies'}
              className="text-red underline hover:text-red-deep"
              data-testid="start-a-group"
            >
              Apply to lead a local group
            </Link>
          </li>
          <li>
            <Link
              href="/vacancies"
              className="text-blue underline hover:text-blue-deep"
              data-testid="vacancies-link"
            >
              Check out our volunteer vacancies
            </Link>
          </li>
        </ul>
      </Section>
    </HubFrame>
  )
}

/** The small links below a section's cards: to all of a kind, to your past activities. */
function SmallLinks({ children }: { children: ReactNode }) {
  return <p className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">{children}</p>
}
