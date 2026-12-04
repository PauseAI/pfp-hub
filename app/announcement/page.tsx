import { notFound } from 'next/navigation'
import {
  CheckBox,
  FormActions,
  FormCard,
  Marks,
  NOT_BLANK,
  NotSaved,
  TextArea,
  TextField,
} from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { button, Crumb, PageHead } from '@/components/ui'
import { getAnnouncement } from '@/data/announcement'
import { readAnnouncementId } from '@/lib/announcement'
import { hubToday } from '@/lib/days'
import { keptFor } from '@/lib/kept'
import { ANNOUNCEMENTS_PATH, announcementPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'
import { save, takeDown } from './actions'

// Where an admin posts an announcement, or with `?id=` changes one (rule 16; data/announcement.ts):
// its title; its instructions, markdown, on its page; whether it is a task, which whoever is in
// the hub marks done there; and the last day (Pacific time) on which it is also the bar below the
// top bar of every page, while it is the current one, for what everyone should see wherever they
// are in the hub. Post makes it the current one, and the one before it past. Take down, of the
// current one, leaves none current until the next. From "New announcement" on the list of
// announcements, which "Add to the hub" leads to, and from Edit on the current one's line, its
// bar and its page. A form that was not saved comes back as it was sent (`?kept=`, lib/kept.ts).
const TEXTS = { title: 'Title', body: 'Instructions' }

export default async function AnnouncementFormPage({ searchParams }: PageProps<'/announcement'>) {
  const person = await requireInHub()
  const { id: asked, kept: keptId } = await searchParams
  const id = asked === undefined ? null : readAnnouncementId(asked)
  const announcement = id === null ? null : await getAnnouncement(person, id)
  const kept = keptFor(person, keptId)
  if (!person.isAdmin || (asked !== undefined && !announcement?.edit)) {
    if (kept) return <NotSaved person={person} kept={kept} fields={TEXTS} />
    notFound()
  }
  const today = hubToday()
  // The bar of the one being changed that ended stays as it is (lib/announcement.ts).
  const ended = !!announcement?.barUntil && announcement.barUntil < today

  return (
    <HubFrame person={person} tab="projects">
      <Crumb href={announcement ? announcementPath(announcement.id) : ANNOUNCEMENTS_PATH}>
        {announcement ? announcement.title : 'Announcements'}
      </Crumb>
      <PageHead title={announcement ? 'Edit announcement' : 'New announcement'} />
      <FormCard action={save} kept={kept} testId="announcement-form">
        {announcement && (
          <>
            <input type="hidden" name="id" value={announcement.id} />
            <Marks
              kept={kept}
              of={{
                title: announcement.title,
                body: announcement.body,
                isTask: announcement.isTask,
                barUntil: announcement.barUntil,
              }}
            />
          </>
        )}
        <TextField
          name="title"
          label={TEXTS.title}
          defaultValue={announcement?.title ?? ''}
          kept={kept}
          required
          pattern={NOT_BLANK}
        />
        <TextArea
          name="body"
          label={TEXTS.body}
          rows={8}
          optional
          defaultValue={announcement?.body ?? ''}
          kept={kept}
          markdown
          testId="announcement-body"
        />
        <CheckBox
          name="isTask"
          label="It’s a task"
          defaultChecked={announcement?.isTask ?? false}
          kept={kept}
          testId="is-task"
        />
        <TextField
          name="barUntil"
          label="Also a bar on every page until"
          type="date"
          optional
          defaultValue={announcement?.barUntil ?? ''}
          kept={kept}
          min={ended ? undefined : today}
        />
        <FormActions>
          <button className={button.ink} data-testid="save">
            {announcement ? 'Save' : 'Post'}
          </button>
          {announcement?.current && (
            <button formAction={takeDown} className={button.danger} data-testid="take-down">
              Take down
            </button>
          )}
        </FormActions>
      </FormCard>
    </HubFrame>
  )
}
