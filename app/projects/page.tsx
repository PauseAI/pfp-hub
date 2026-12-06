import Link from 'next/link'
import { AnnouncementLine } from '@/components/announcement'
import { EventMark } from '@/components/group-cards'
import { HEAD_PHOTOS } from '@/components/head-photo'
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
import { currentAnnouncements } from '@/data/announcement'
import { countOpenFeedback } from '@/data/feedback'
import { trialMonthOf } from '@/data/hub'
import { nextOnlineEvent, type NextEvent } from '@/data/map'
import { listProjects, type ProjectCard as Card } from '@/data/projects'
import { countAllWaiting } from '@/data/requests'
import { ANNOUNCEMENTS_PATH, EVENTS_URL, groupPath, newProjectPath } from '@/lib/links'
import { hasProfile } from '@/lib/profile'
import { requireInHub } from '@/lib/session'

// Projects, the page the hub opens on (P 14; Spec 21.2), top to bottom: a photo of us, which
// fades into the page behind its title (components/head-photo.tsx); the title, in ink; below
// it, small, a line for each current announcement, the newest first (components/announcement.tsx),
// but those that are lines of the bar below the top bar today, and one line, our next online event, with the way to RSVP on Luma, and all
// our events on Luma, which the line holds alone while no online event is ahead (the vault's task
// "add an editable message box and a next-event reminder to the hub home page"); what the hub
// asks at this moment, if anything (components/way-in.tsx: whether to become a
// permanent member, once the trial month is over; the answers a profile shows, of whoever is
// in without them); your projects, Get started among them from the first minute, and below them,
// small, your past projects; the recommended projects you are not in, with the way to all of
// them; "Create a project". The local team near you is on Teams, at its top. An admin has
// four tools beside the title: every application and request that waits, with their number,
// what came in through the feedback button, with the number of what is open, every
// announcement (`/announcements`), and "Advanced": the direct links and the quests nobody joins
// (since 2026-12-04, the vault's task "make Advanced replace Add to the hub, with Announcements
// on Projects"; before, "Add to the hub", which had the announcements too); and at the foot
// "Past projects", every one of them.
export default async function ProjectsPage() {
  const person = await requireInHub()
  const [{ yours, yoursPast, recommended, past }, waiting, feedback, month, event, announcements] =
    await Promise.all([
      listProjects(person),
      countAllWaiting(person),
      countOpenFeedback(person),
      trialMonthOf(person),
      nextOnlineEvent(person),
      currentAnnouncements(person),
    ])
  const asksMonth = month === 'over' || month === 'requested'

  return (
    <HubFrame person={person} tab="projects" wide>
      <PageHead
        title="Projects"
        photo={HEAD_PHOTOS.crowd}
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
              <Link
                href={ANNOUNCEMENTS_PATH}
                className={button.tool}
                data-testid="announcements-link"
              >
                Announcements
              </Link>
              <Link href="/advanced" className={button.tool} data-testid="advanced-link">
                Advanced
              </Link>
            </div>
          )
        }
      >
        <div className="mt-4 flex flex-col gap-2">
          {announcements
            ?.filter((announcement) => !announcement.bar)
            .map((announcement) => (
              <AnnouncementLine key={announcement.id} announcement={announcement} />
            ))}
          <NextOnlineEvent event={event} />
        </div>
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

/**
 * Below the title, small: our next online event, and RSVP, which opens its page at Luma; then
 * all our events, the calendar at Luma. Without an online event ahead, the calendar alone.
 */
function NextOnlineEvent({ event }: { event: NextEvent | null }) {
  return (
    <p className="text-[15px]" data-testid="next-online-event">
      <EventMark />
      {event ? (
        <>
          Next online event: <strong>{event.title}</strong> ·{' '}
          <span className="whitespace-nowrap">{`${event.day}, ${event.time} ·`}</span>{' '}
          <OutLink href={event.url} testId="next-online-event-rsvp">
            RSVP
          </OutLink>
        </>
      ) : (
        'No online events coming up'
      )}{' '}
      ·{' '}
      <OutLink href={EVENTS_URL} testId="all-events">
        All events
      </OutLink>
    </p>
  )
}

/** A link of the event line, to Luma: in a new tab. */
function OutLink({ href, testId, children }: { href: string; testId: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`${textLink} whitespace-nowrap`}
      data-testid={testId}
    >
      {children}
      <ExternalMark />
    </a>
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
