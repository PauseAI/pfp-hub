import Link from 'next/link'
import { notFound } from 'next/navigation'
import { TakeDown } from '@/components/announcement'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { Markdown } from '@/components/markdown'
import { Crumb } from '@/components/crumb'
import { button, DoneLine, MetaItem, MetaList, PageHead, quietAction } from '@/components/ui'
import { getAnnouncement } from '@/data/announcement'
import { readAnnouncementId } from '@/lib/announcement'
import { eventDayLabel } from '@/lib/format'
import { ANNOUNCEMENTS_PATH, announcementFormPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'
import { markAnnouncementDone, takeDownFrom, undoAnnouncementDone } from '../actions'

// An announcement's own page (rule 16; data/announcement.ts), which its title opens from its
// line on Projects, its bar and the admins' list of announcements, and whose address can be
// shared, also once it is past: the way back to that list for admins, to Projects for anybody
// else; its title; whether it is the current one or a past one, and the day it was posted; its
// instructions; and of a task Mark done, as a project's task for everyone has it, which says "Done" once
// marked, with Undo, also of a past one. Admins have Edit beside the way back, and of a task
// how many marked it done, and of a current one Take down beside Edit (Simon, 2026-12-07). A
// draft's page is the admins' alone, a look at it before it is posted: "Draft" and the day it was
// last saved, and no Mark done.
export default async function AnnouncementPage({ params }: PageProps<'/announcements/[id]'>) {
  const person = await requireInHub()
  const id = readAnnouncementId((await params).id)
  const announcement = id === null ? null : await getAnnouncement(person, id)
  if (!announcement) notFound()
  const idField = <input type="hidden" name="id" value={announcement.id} />

  return (
    <HubFrame person={person} tab="projects">
      <Crumb
        href={announcement.edit ? ANNOUNCEMENTS_PATH : '/projects'}
        aside={
          announcement.edit && (
            <div className="flex items-center gap-4">
              {announcement.current && (
                <TakeDown id={announcement.id} action={takeDownFrom.bind(null, 'page')} />
              )}
              <Link
                href={announcementFormPath(announcement.id)}
                className={button.tool}
                data-testid="edit"
              >
                Edit
              </Link>
            </div>
          )
        }
      >
        {announcement.edit ? 'Announcements' : 'Projects'}
      </Crumb>
      <PageHead title={announcement.title}>
        <MetaList>
          <MetaItem>
            {announcement.draft
              ? 'Draft'
              : announcement.current
                ? 'Announcement'
                : 'Past announcement'}
          </MetaItem>
          <MetaItem icon="calendar">
            {announcement.draft ? 'Saved' : 'Posted'} {eventDayLabel(announcement.day)}
          </MetaItem>
          {announcement.doneCount !== null && (
            <MetaItem>
              <span data-testid="done-count">
                {announcement.doneCount === 1
                  ? '1 person marked it done'
                  : `${announcement.doneCount} people marked it done`}
              </span>
            </MetaItem>
          )}
        </MetaList>
      </PageHead>
      {announcement.body && (
        <div data-testid="instructions">
          <Markdown>{announcement.body}</Markdown>
        </div>
      )}
      {announcement.isTask && !announcement.draft && (
        <div className="mt-8 border-t border-line pt-6" data-testid="announcement-actions">
          {announcement.done ? (
            <DoneLine
              undo={
                <form action={undoAnnouncementDone}>
                  {idField}
                  <button className={`${quietAction} min-h-11 px-1.5`} data-testid="undo">
                    Undo
                  </button>
                </form>
              }
            />
          ) : (
            <form action={markAnnouncementDone}>
              {idField}
              <button className={button.primary} data-testid="mark-done">
                <Icon name="check" /> Mark done
              </button>
            </form>
          )}
        </div>
      )}
    </HubFrame>
  )
}
