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
import { Crumb } from '@/components/crumb'
import { button, PageHead, quietAction } from '@/components/ui'
import { getAnnouncement } from '@/data/announcement'
import { readAnnouncementId } from '@/lib/announcement'
import { hubToday } from '@/lib/days'
import { keptFor } from '@/lib/kept'
import { ANNOUNCEMENTS_PATH, announcementPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'
import { deleteDraft, save, saveDraft, takeDown } from './actions'

// Where an admin posts an announcement, or with `?id=` changes one (rule 16; data/announcement.ts):
// its title; its instructions, markdown, on its page; whether it is a task, which whoever is in
// the hub marks done there; whether it is the bar below the top bar of every page, else a line
// below the title of Projects; and the last day (Pacific time) it shows, none for until it is
// taken down. Post makes it current beside the current ones; Save draft keeps a new one, or a
// draft, from everybody but the admins until one of them posts it, and a draft has Delete below
// its form (Simon, 2026-12-07). Take down, of a current one, makes it past. From "New
// announcement" on the list of announcements, which "Announcements" on Projects leads to, and
// from Edit on the list, on a current one's line, its bar and its page. A form that was not saved
// comes back as it was sent (`?kept=`, lib/kept.ts).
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
  // A new one or a draft is posted; one posted is saved.
  const posting = !announcement || announcement.draft
  // The last day of the one being changed that has passed stays as it is (lib/announcement.ts).
  const passed = !!announcement?.showUntil && announcement.showUntil < today

  return (
    <HubFrame person={person} tab="projects">
      <Crumb href={announcement ? announcementPath(announcement.id) : ANNOUNCEMENTS_PATH}>
        {announcement ? announcement.title : 'Announcements'}
      </Crumb>
      <PageHead
        title={
          !announcement
            ? 'New announcement'
            : announcement.draft
              ? 'Edit draft'
              : 'Edit announcement'
        }
      />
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
                bar: announcement.bar,
                showUntil: announcement.showUntil,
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
        <CheckBox
          name="bar"
          label="Show as a bar on every page"
          defaultChecked={announcement?.bar ?? false}
          kept={kept}
          testId="bar"
        />
        <TextField
          name="showUntil"
          label="Show until"
          type="date"
          optional
          defaultValue={announcement?.showUntil ?? ''}
          kept={kept}
          min={passed ? undefined : today}
        />
        <FormActions>
          <button className={button.ink} data-testid="save">
            {posting ? 'Post' : 'Save'}
          </button>
          {posting && (
            <button formAction={saveDraft} className={button.tool} data-testid="save-draft">
              Save draft
            </button>
          )}
          {announcement?.current && (
            <button formAction={takeDown} className={button.danger} data-testid="take-down">
              Take down
            </button>
          )}
        </FormActions>
      </FormCard>
      {announcement?.draft && (
        <details className="mt-5" data-testid="delete">
          <summary className={`${quietAction} text-red`}>Delete this draft</summary>
          <form action={deleteDraft} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <input type="hidden" name="id" value={announcement.id} />
            <button className={button.danger} data-testid="delete-confirm">
              Delete
            </button>
            <p className="text-[15px] text-muted" data-testid="delete-what">
              “{announcement.title}”.
            </p>
          </form>
        </details>
      )}
    </HubFrame>
  )
}
