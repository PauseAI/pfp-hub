import Link from 'next/link'
import type { ReactNode } from 'react'
import { LocalGroupCard, milesTo, OwnCard, StreamCard } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { button, Empty, Grid, PageHead, Section, WaitingCount } from '@/components/ui'
import { AnswersCallout, MonthEnd } from '@/components/way-in'
import { isPastActivity, listGroups, listOwnGroups, type OwnGroup } from '@/data/groups'
import { listRequests, trialMonthOf } from '@/data/hub'
import { listWaiting } from '@/data/memberships'
import { firstNameOf } from '@/lib/format'
import { isLocal, isProject, isTeam } from '@/lib/kinds'
import { groupPath, NEARBY_MILES, START_A_GROUP_SLUG } from '@/lib/links'
import { hasAnswers } from '@/lib/profile'
import { requireInHub } from '@/lib/session'

// The order of your cards, Get started first, then your teams, then your projects.
const rank = (group: OwnGroup) =>
  group.enrolls === 'everyone' ? 0 : isTeam(group.kind) ? 1 : group.byApplication ? 2 : 3
const byKind = (a: OwnGroup, b: OwnGroup) => rank(a) - rank(b)

// Projects, the page the hub opens on (the project ",create hub v2", Spec 21): still the main
// page as it was before v2, on v2's kinds, until that project's item on Projects replaces it.
// What the way in puts above it stays (components/way-in.tsx): the box at the end of the trial
// month (P 14.4; Spec 9), and the way to the application's questions for whoever came in
// without answering them (Spec 8). Below, top to bottom: your current activities, which are Get
// started and what you are in, wait on or lead until it has ended, with the way to your past
// activities below them; the local teams near you, while you are in none and wait on none;
// the listed projects that you are not in, with the way to all of them; and in every state
// "Want to do more?", the two ways to more. An admin has three tools here: every application
// and request that waits, with their number, what came in through the feedback button, and
// "Add to the hub", behind which is all they add, the announcement bar included.
export default async function ProjectsPage() {
  const person = await requireInHub()
  const [groups, own, waiting, requests, month] = await Promise.all([
    listGroups(person),
    listOwnGroups(person),
    listWaiting(person),
    listRequests(person),
    trialMonthOf(person),
  ])

  // A vacancy is nothing you are in: an application to one shows on the vacancies page. A
  // project that has ended is off this page, for its members and its lead too.
  const yours = own.filter((group) => group.kind !== 'vacancy' && group.ended === null).sort(byKind)
  const isYours = new Set(own.map((group) => group.id))
  const inLocalGroup = yours.some((group) => isLocal(group.kind))
  const hasPast = groups.some((group) => isPastActivity(person, group))

  const nearby = groups
    .filter((group) => isLocal(group.kind))
    .map((group) => ({ group, miles: milesTo(person, group) ?? Infinity }))
    .filter(({ miles }) => miles <= NEARBY_MILES)
    .sort((a, b) => a.miles - b.miles)
  // The projects that are listed for everyone: a team's own stand on its team's page.
  const streams = groups
    .filter((group) => isProject(group.kind) && group.listed)
    .filter((group) => !isYours.has(group.id) && group.ended === null)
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
    <HubFrame person={person} tab="projects" wide>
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
                Applications{' '}
                <WaitingCount count={waiting.length + (requests?.waiting.length ?? 0)} />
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
      >
        {month && month !== 'running' && <MonthEnd month={month} />}
        {!hasAnswers(person) && <AnswersCallout />}
      </PageHead>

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
