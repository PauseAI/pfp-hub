import Link from 'next/link'
import { notFound } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { Crumb } from '@/components/crumb'
import { button, Empty, PageHead, Stamp, textLink } from '@/components/ui'
import { listAnnouncements } from '@/data/announcement'
import { eventDayLabel } from '@/lib/format'
import { announcementFormPath, announcementPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// Every announcement, for admins alone (rule 16; data/announcement.ts), from "Announcements" beside the title of Projects (since 2026-12-04;
// before, from "Add to the hub"):
// the current ones, marked, then the past ones, each the newest first. Of each the day it was
// posted, its title, which opens its page where it has instructions or is a task, "Done" where
// the reader marked a task done, and of a task how many marked it done; "New announcement"
// beside the title. Anybody else finds no such page.
export default async function AnnouncementsPage() {
  const person = await requireInHub()
  const announcements = await listAnnouncements(person)
  if (!announcements) notFound()

  return (
    <HubFrame person={person} tab="projects">
      <Crumb href="/">Projects</Crumb>
      <PageHead
        title="Announcements"
        action={
          <Link href={announcementFormPath()} className={button.tool} data-testid="new">
            New announcement
          </Link>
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
