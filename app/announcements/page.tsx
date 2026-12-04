import Link from 'next/link'
import { notFound } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { button, Crumb, Empty, PageHead, Stamp, textLink } from '@/components/ui'
import { listAnnouncements } from '@/data/announcement'
import { eventDayLabel } from '@/lib/format'
import { announcementFormPath, announcementPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// Every announcement, the newest first (rule 16; data/announcement.ts), from "Past
// announcements" in the current one's line, its bar and its page's way back: the day each was
// posted, its title, which opens its page where it has instructions or is a task, the current
// one marked, and "Done" where the reader marked a task done. Admins have "New announcement"
// beside the title, and of each task how many marked it done.
export default async function AnnouncementsPage() {
  const person = await requireInHub()
  const list = await listAnnouncements(person)
  if (!list) notFound()
  const { announcements, post } = list

  return (
    <HubFrame person={person} tab="projects">
      <Crumb href="/projects">Projects</Crumb>
      <PageHead
        title="Announcements"
        action={
          post && (
            <Link href={announcementFormPath()} className={button.tool} data-testid="new">
              New announcement
            </Link>
          )
        }
      />
      {announcements.length > 0 ? (
        <ul className="divide-y divide-line border-y border-line" data-testid="announcements">
          {announcements.map((announcement) => (
            <li
              key={announcement.id}
              className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3.5"
              data-testid={`announcement-${announcement.id}`}
            >
              <span className="w-24 flex-none text-[15px] text-muted">
                {eventDayLabel(announcement.day)}
              </span>
              <span className="min-w-0 flex-1 basis-60">
                {announcement.opens ? (
                  <Link
                    href={announcementPath(announcement.id)}
                    className={`${textLink} font-bold`}
                  >
                    {announcement.title}
                  </Link>
                ) : (
                  <strong>{announcement.title}</strong>
                )}
                {announcement.current && (
                  <>
                    {' '}
                    <Stamp tone="blue">Current</Stamp>
                  </>
                )}
              </span>
              {announcement.done && (
                <span className="text-[15px] font-semibold" data-testid="done">
                  <Icon name="check" /> Done
                </span>
              )}
              {announcement.doneCount !== null && (
                <span className="text-[15px]" data-testid="done-count">
                  {announcement.doneCount} marked done
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Empty testId="no-announcements">No announcements yet.</Empty>
      )}
    </HubFrame>
  )
}
