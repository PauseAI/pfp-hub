import Link from 'next/link'
import { HubFrame } from '@/components/hub-frame'
import { ProjectCard } from '@/components/project-card'
import { NearbyTeam } from '@/components/team-card'
import {
  button,
  Grid,
  PageHead,
  Section,
  SmallLinks,
  textLink,
  WaitingCount,
} from '@/components/ui'
import { AnswersCallout, MonthEnd } from '@/components/way-in'
import { listRequests, trialMonthOf } from '@/data/hub'
import { listWaiting } from '@/data/memberships'
import { listProjects } from '@/data/projects'
import { listTeams } from '@/data/teams'
import { firstNameOf } from '@/lib/format'
import { newProjectPath } from '@/lib/links'
import { hasAnswers } from '@/lib/profile'
import { requireInHub } from '@/lib/session'

// Projects, the page the hub opens on (P 14; Spec 21), top to bottom: what the hub asks at
// this moment, if anything (components/way-in.tsx: whether to become a permanent member, once
// the trial month is over; the application's answers of whoever came in without them; and for
// whoever is in no local team the nearest one within 50 miles, with its way in: P 14.4); your
// projects, Get started among them from the first minute; the recommended projects you are
// not in, with the way to all of them; "Create a project" and "Past projects". An admin has
// three tools beside the title: every application and request that waits, with their number,
// what came in through the feedback button, and "Add to the hub", behind which is all they
// add, the announcement bar included.
export default async function ProjectsPage() {
  const person = await requireInHub()
  const [{ yours, recommended }, teams, waiting, requests, month] = await Promise.all([
    listProjects(person),
    listTeams(person),
    listWaiting(person),
    listRequests(person),
    trialMonthOf(person),
  ])
  const first = firstNameOf(person.name)
  const near = teams.inLocal ? undefined : teams.nearby.at(0)
  const asksMonth = month === 'over' || month === 'requested'
  const asksAnswers = !hasAnswers(person)

  return (
    <HubFrame person={person} tab="projects" wide>
      <PageHead
        eyebrow={first ? `Hi ${first}` : 'Hi'}
        title="Projects"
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
        {asksMonth && <MonthEnd month={month} />}
        {asksAnswers && <AnswersCallout />}
        {/* Its way in is the page's main action unless the hub asks something above it. */}
        {near && <NearbyTeam team={near} label="Near you" main={!asksMonth && !asksAnswers} />}
      </PageHead>

      <Section title="Your projects" testId="yours">
        <Grid>
          {yours.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </Grid>
      </Section>

      <Section title="Join national projects" testId="join">
        <Grid>
          {recommended.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </Grid>
        <SmallLinks>
          <Link
            href="/projects/browse"
            className="text-red underline hover:text-red-deep"
            data-testid="browse"
          >
            Browse more national projects
          </Link>
        </SmallLinks>
      </Section>

      <div className="mt-11 flex flex-wrap items-center gap-x-6 gap-y-3 border-t-2 border-ink pt-6">
        <Link href={newProjectPath()} className={button.secondary} data-testid="create">
          Create a project
        </Link>
        <Link href="/projects/past" className={textLink} data-testid="past">
          Past projects
        </Link>
      </div>
    </HubFrame>
  )
}
