import Link from 'next/link'
import { LocalGroupCard, milesTo, OwnCard, StreamCard } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { button, Empty, Grid, PageHead, Section, WaitingCount } from '@/components/ui'
import { listGroups, listOwnGroups } from '@/data/groups'
import { listWaiting } from '@/data/memberships'
import { firstNameOf } from '@/lib/format'
import { groupPath, NEARBY_MILES, START_A_GROUP_SLUG } from '@/lib/links'
import { requireOnboarded } from '@/lib/session'

// The order of your cards, Getting started first, and of the streams to join: those without
// application last (Spec 10).
const ORDER = ['getting_started', 'local_group', 'stream', 'open_stream', 'vacancy']
const byKind = (a: { kind: string }, b: { kind: string }) =>
  ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)

// The main page (Spec 7–10), top to bottom: your current activities, which are Getting started
// and what you are in, wait on or lead; the local groups near you, while you are in none and
// wait on none; the streams you are not in, those without application last; and in every state
// "Want to do more?", the two ways to more. An admin has three tools here: every application
// that waits, with their number (Spec 18), what came in through the feedback button, and "Add
// to the hub" (Spec 15), behind which is all they add, the announcement bar included.
export default async function MainPage() {
  const person = await requireOnboarded()
  const [groups, own, waiting] = await Promise.all([
    listGroups(person),
    listOwnGroups(person),
    listWaiting(person),
  ])

  // A vacancy is nothing you are in: an application to one shows on the vacancies page.
  const yours = own.filter((group) => group.kind !== 'vacancy').sort(byKind)
  const isYours = new Set(yours.map((group) => group.id))
  const inLocalGroup = yours.some((group) => group.kind === 'local_group')

  const nearby = groups
    .filter((group) => group.kind === 'local_group')
    .map((group) => ({ group, miles: milesTo(person, group) ?? Infinity }))
    .filter(({ miles }) => miles <= NEARBY_MILES)
    .sort((a, b) => a.miles - b.miles)
  const streams = groups
    .filter((group) => group.kind === 'stream' || group.kind === 'open_stream')
    .filter((group) => !isYours.has(group.id))
    .sort(byKind)
  const startAGroup = groups.find(
    (group) => group.kind === 'vacancy' && group.slug === START_A_GROUP_SLUG,
  )

  const first = firstNameOf(person.name)
  const browse = (color: string) => (
    <p className="mt-4 text-[15px]">
      <Link href="/groups" className={`underline ${color}`} data-testid="browse-groups">
        Browse all local groups
      </Link>
    </p>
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
        {inLocalGroup && browse('text-blue hover:text-blue-deep')}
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
          {browse('text-red hover:text-red-deep')}
        </Section>
      )}

      {streams.length > 0 && (
        <Section title="Join a stream" testId="join-stream">
          <Grid>
            {streams.map((group) => (
              <StreamCard key={group.id} group={group} />
            ))}
          </Grid>
        </Section>
      )}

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
