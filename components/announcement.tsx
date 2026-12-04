import Link from 'next/link'
import type { CurrentAnnouncement } from '@/data/announcement'
import { ANNOUNCEMENTS_PATH, announcementFormPath, announcementPath } from '@/lib/links'
import { Icon } from './icon'
import { quietAction, textLink } from './ui'

// The current announcement (rule 16; data/announcement.ts) in one line, as the line below the
// event line's: on Projects below its title (`AnnouncementLine`), or, through the last day an
// admin set for that, the bar below the top bar of every page instead (`AnnouncementBar`, which
// components/hub-frame.tsx shows): its title, which opens its page where it has instructions or
// is a task; "Done" once the reader marked a task done; the way to the past announcements; and
// for admins Edit. Mark done is on its page, below its instructions, and never in the line
// (Simon, 2026-12-04).

/** What the line and the bar say. */
function AnnouncementText({ announcement }: { announcement: CurrentAnnouncement }) {
  return (
    <>
      <Icon name="megaphone" className="mr-1.5 text-blue" />
      {announcement.opens ? (
        <Link
          href={announcementPath(announcement.id)}
          className={`${textLink} font-bold`}
          data-testid="announcement-title"
        >
          {announcement.title}
        </Link>
      ) : (
        <strong data-testid="announcement-title">{announcement.title}</strong>
      )}
      {announcement.done && (
        <span className="font-semibold whitespace-nowrap" data-testid="announcement-done">
          {' '}
          · <Icon name="check" /> Done
        </span>
      )}{' '}
      ·{' '}
      <Link
        href={ANNOUNCEMENTS_PATH}
        className={`${textLink} whitespace-nowrap`}
        data-testid="past-announcements"
      >
        Past announcements
      </Link>
    </>
  )
}

/** For admins: the current one's form. */
function Edit({ id }: { id: number }) {
  return (
    <Link
      href={announcementFormPath(id)}
      className={`${quietAction} flex-none`}
      data-testid="edit-announcement"
    >
      Edit
    </Link>
  )
}

/** On Projects, below its title: the current announcement, while it is no bar. */
export function AnnouncementLine({ announcement }: { announcement: CurrentAnnouncement }) {
  return (
    <p className="text-[15px]" data-testid="announcement-line">
      <AnnouncementText announcement={announcement} />
      {announcement.edit && (
        <>
          {' '}
          · <Edit id={announcement.id} />
        </>
      )}
    </p>
  )
}

/** Below the top bar of every page: the current announcement, through the last day of its bar. */
export function AnnouncementBar({ announcement }: { announcement: CurrentAnnouncement }) {
  return (
    <div className="border-b border-line bg-blue-tint">
      <div className="mx-auto flex w-full max-w-[1040px] items-baseline gap-4 px-4 py-2.5 sm:px-6">
        <p className="min-w-0 flex-1 text-[15px]" data-testid="announcement">
          <AnnouncementText announcement={announcement} />
        </p>
        {announcement.edit && <Edit id={announcement.id} />}
      </div>
    </div>
  )
}
