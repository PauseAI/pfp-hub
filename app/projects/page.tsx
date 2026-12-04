import Link from 'next/link'
import { EventMark } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { ProjectCard } from '@/components/project-card'
import {
  button,
  ExternalMark,
  Grid,
  PageHead,
  Section,
  SmallLinks,
  textLink,
  WaitingCount,
} from '@/components/ui'
import { AnswersCallout, MonthEnd } from '@/components/way-in'
import { countOpenFeedback } from '@/data/feedback'
import { trialMonthOf } from '@/data/hub'
import { nextOnlineEvent, type NextEvent } from '@/data/map'
import { listProjects, type ProjectCard as Card } from '@/data/projects'
import { countAllWaiting } from '@/data/requests'
import { groupPath, newProjectPath } from '@/lib/links'
import { hasProfile } from '@/lib/profile'
import { requireInHub } from '@/lib/session'

// Projects, the page the hub opens on (P 14; Spec 21.2), top to bottom: its title, in ink; below
// it, one small line, our next online event, with the way to RSVP on Luma (the vault's task "add
// an editable message box and a next-event reminder to the hub home page"; none while there is
// none); what the hub asks at this moment, if anything (components/way-in.tsx: whether to become a
// permanent member, once the trial month is over; the answers a profile shows, of whoever is
// in without them); your projects, Get started among them from the first minute, and below them,
// small, your past projects; the recommended projects you are not in, with the way to all of
// them; "Create a project". The local team near you is on Teams, at its top. An admin has
// three tools beside the title: every application and request that waits, with their number,
// what came in through the feedback button, with the number of what is open, and "Add to the
// hub", behind which is all they add, the announcement bar included; and at the foot "Past
// projects", every one of them.
export default async function ProjectsPage() {
  const person = await requireInHub()
  const [{ yours, yoursPast, recommended, past }, waiting, feedback, month, event] =
    await Promise.all([
      listProjects(person),
      countAllWaiting(person),
      countOpenFeedback(person),
      trialMonthOf(person),
      nextOnlineEvent(person),
    ])
  const asksMonth = month === 'over' || month === 'requested'

  return (
    <HubFrame person={person} tab="projects" wide>
      <PageHead
        title="Projects"
        action={
          waiting !== null && (
            <div className="flex flex-wrap gap-2">
              <Link
                href="/applications"
                className={`${button.tool} gap-2`}
                data-testid="applications-link"
              >
                Applications <WaitingCount count={waiting} />
              </Link>
              <Link href="/feedback" className={`${button.tool} gap-2`} data-testid="feedback-link">
                Feedback <WaitingCount count={feedback} />
              </Link>
              <Link href="/manage" className={button.tool} data-testid="add-to-hub">
                Add to the hub
              </Link>
            </div>
          )
        }
      >
        {event && <NextOnlineEvent event={event} />}
        {asksMonth && <MonthEnd month={month} />}
        {!hasProfile(person) && <AnswersCallout />}
      </PageHead>

      <Section title="Your projects" testId="yours">
        <Grid>
          {yours.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </Grid>
        {yoursPast.length > 0 && <YoursPast projects={yoursPast} />}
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

      <div className="mt-11 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-6">
        <Link href={newProjectPath()} className={button.secondary} data-testid="create">
          Create a project
        </Link>
        {past !== null && (
          <Link href="/projects/past" className={button.tool} data-testid="past">
            Past projects
          </Link>
        )}
      </div>
    </HubFrame>
  )
}

/** Below the title, small: our next online event, and RSVP, which opens its page at Luma. */
function NextOnlineEvent({ event }: { event: NextEvent }) {
  return (
    <p className="mt-4 text-[15px]" data-testid="next-online-event">
      <EventMark />
      Next online event: <strong>{event.title}</strong> ·{' '}
      <span className="whitespace-nowrap">{`${event.day}, ${event.time} ·`}</span>{' '}
      <a
        href={event.url}
        target="_blank"
        rel="noopener noreferrer"
        className={textLink}
        data-testid="next-online-event-rsvp"
      >
        RSVP
        <ExternalMark />
      </a>
    </p>
  )
}

/** Below your projects, small: those of yours that have ended, each with how (P 15.5). */
function YoursPast({ projects }: { projects: Card[] }) {
  return (
    <div className="mt-5" data-testid="yours-past">
      <h3 className="text-[13px] font-extrabold tracking-[0.07em] text-muted uppercase">
        Your past projects
      </h3>
      <ul className="mt-1.5 flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
        {projects.map((project) => (
          <li key={project.id} data-testid={`past-${project.slug}`}>
            <Link href={groupPath(project)} className="font-semibold hover:underline">
              {project.name}
            </Link>
            <span className="text-muted"> · {project.ended === 'done' ? 'Done' : 'Cancelled'}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
