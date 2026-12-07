import Link from 'next/link'
import type { Announcement } from '@/data/announcement'
import { announcementFormPath, announcementPath } from '@/lib/links'
import { Icon } from './icon'
import { button, quietAction, textLink } from './ui'

// A current announcement (rule 16; data/announcement.ts) in one line, as the event line's, where
// its admin put it, for as long as it is current: on Projects below its title (`AnnouncementLine`,
// one for each, the newest first), or a line of the bar below the top bar of every page
// (`AnnouncementBar`, which components/hub-frame.tsx shows, its lines stacked): its title, which
// opens its page where it has instructions or is a task; "Done" once the reader marked a task
// done; and for admins Edit. Mark done is on its page, below its instructions, and never in the
// line (Simon, 2026-12-04). The list of all announcements is the admins', from "Announcements"
// beside the title of Projects.

/** What the line and the bar say. */
function AnnouncementText({ announcement }: { announcement: Announcement }) {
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
      )}
    </>
  )
}

/** For admins: its form. */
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

/** On Projects, below its title: a current announcement that is not the bar. */
export function AnnouncementLine({ announcement }: { announcement: Announcement }) {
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

/**
 * Below the top bar of every page: the current announcements that are the bar, one line each,
 * the newest first.
 */
export function AnnouncementBar({ announcements }: { announcements: Announcement[] }) {
  return (
    <div className="border-b border-line bg-blue-tint" data-testid="announcement-bar">
      <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-1.5 px-4 py-2.5 sm:px-6">
        {announcements.map((announcement) => (
          <div key={announcement.id} className="flex items-baseline gap-4">
            <p className="min-w-0 flex-1 text-[15px]" data-testid="announcement">
              <AnnouncementText announcement={announcement} />
            </p>
            {announcement.edit && <Edit id={announcement.id} />}
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Take down, for admins, of a current announcement on the list of them all and on its own page:
 * opened first, then done, as Manage's End project is, since nothing puts it back up. `action`
 * is the list's or the page's (app/announcements/actions.ts).
 */
export function TakeDown({
  id,
  action,
}: {
  id: number
  action: (formData: FormData) => Promise<void>
}) {
  return (
    <details className="relative" data-testid="take-down">
      <summary className={quietAction}>Take down</summary>
      <form action={action} className="absolute top-full right-0 z-10 mt-2 panel p-3">
        <input type="hidden" name="id" value={id} />
        <button className={`${button.danger} whitespace-nowrap`} data-testid="take-down-confirm">
          Take down
        </button>
      </form>
    </details>
  )
}
