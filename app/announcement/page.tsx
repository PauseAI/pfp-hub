import { notFound } from 'next/navigation'
import { FormActions, FormCard, NOT_BLANK, NotSaved, TextField } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { button, Crumb, PageHead } from '@/components/ui'
import { getAnnouncement } from '@/data/announcement'
import { hubToday } from '@/lib/days'
import { keptFor } from '@/lib/kept'
import { requireInHub } from '@/lib/session'
import { save, takeDown } from './actions'

// Where an admin sets the bar below the top bar of every page: a text, a link, the last day it
// shows (Pacific time). From "Add to the hub", which only admins have. Not under /manage/,
// whose addresses are the groups'. A form that was not saved comes back as it was sent
// (`?kept=`, lib/kept.ts).
const TEXTS = { text: 'Text', url: 'Link' }

export default async function AnnouncementPage({ searchParams }: PageProps<'/announcement'>) {
  const person = await requireInHub()
  const [announcement, { kept: keptId, saved }] = await Promise.all([
    getAnnouncement(person),
    searchParams,
  ])
  const kept = keptFor(person, keptId)
  if (!person.isAdmin) {
    if (kept) return <NotSaved person={person} kept={kept} fields={TEXTS} />
    notFound()
  }
  const today = hubToday()

  return (
    <HubFrame person={person}>
      <Crumb href="/manage">Add to the hub</Crumb>
      <PageHead title="Announcement" />
      <FormCard action={save} kept={kept} testId="announcement-form">
        <TextField
          name="text"
          label={TEXTS.text}
          defaultValue={announcement?.text ?? ''}
          kept={kept}
          required
          pattern={NOT_BLANK}
        />
        <TextField
          name="url"
          label={TEXTS.url}
          type="url"
          defaultValue={announcement?.url ?? ''}
          kept={kept}
        />
        <TextField
          name="lastDay"
          label="Last day"
          type="date"
          defaultValue={announcement?.lastDay ?? ''}
          kept={kept}
          required
          min={today}
        />
        <FormActions>
          <button className={button.ink} data-testid="save">
            Save
          </button>
          {announcement && (
            <button
              formAction={takeDown}
              formNoValidate
              className={button.danger}
              data-testid="take-down"
            >
              Take down
            </button>
          )}
          {saved && (
            <p role="status" className="font-bold" data-testid="saved">
              <Icon name="check" className="text-blue" /> Saved
            </p>
          )}
        </FormActions>
      </FormCard>
    </HubFrame>
  )
}
