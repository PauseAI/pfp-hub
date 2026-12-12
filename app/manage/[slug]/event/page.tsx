import Link from 'next/link'
import { notFound } from 'next/navigation'
import { FormActions, FormCard, Marks, NOT_BLANK, NotSaved, TextField } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { button, PageHead, quietAction } from '@/components/ui'
import { getManaged } from '@/data/manage'
import { keptFor } from '@/lib/kept'
import { groupPath, managePath } from '@/lib/links'
import { requireInHub } from '@/lib/session'
import { deleteEvent, saveEvent } from '../actions'

// A project's or a team's event's form in Manage (rule 71; since 2026-12-10, round 2 of the
// vault's item "consider revamping projects so it's not project level quest vs collab but task
// level", Spec 10), built as a role's is, for whoever edits the group's texts (a local circle's
// members too): its title, and its day, the time it starts as one line says it ("8 pm ET"),
// where it is as one line says it ("Where"; since 2026-12-12) and its link where it has them.
// With `?id=` the event of that id, to change or to remove; without, a new one. Save and Cancel
// lead back to Manage's events; with `?from=page` it was opened by "Add an event" on the
// group's page (since 2026-12-11), and leads back there. Save of a new one emails the group's
// other members of it (rule 72). A form that was not saved comes back as it was sent (`?kept=`,
// lib/kept.ts), saying why; where it can no longer be shown (the event is gone, its user edits
// the group no more), what was typed stands to copy (`NotSaved`).
const TEXTS = { title: 'Title', time: 'Time', location: 'Where', link: 'Link' }

export default async function EventFormPage({
  params,
  searchParams,
}: PageProps<'/manage/[slug]/event'>) {
  const person = await requireInHub()
  const group = await getManaged(person, { slug: (await params).slug })
  const { id, from, kept: keptId } = await searchParams
  const kept = keptFor(person, keptId)
  const event = group?.events?.find((one) => one.id === id) ?? null
  if (!group?.events || (id !== undefined && !event)) {
    if (kept) return <NotSaved person={person} kept={kept} fields={TEXTS} />
    notFound()
  }
  const fromPage = event === null && from === 'page'
  const back = `${fromPage ? groupPath(group) : managePath(group)}#events`

  return (
    <HubFrame person={person}>
      <Crumb href={back}>{fromPage ? group.name : 'Manage'}</Crumb>
      <PageHead title={event ? event.title : 'New event'} />
      <FormCard action={saveEvent} kept={kept} testId="event-form">
        <input type="hidden" name="group" value={group.id} />
        {event && <input type="hidden" name="event" value={event.id} />}
        {fromPage && <input type="hidden" name="from" value="page" />}
        {event && (
          <Marks
            kept={kept}
            of={{
              title: event.title,
              day: event.day,
              time: event.time,
              location: event.location,
              link: event.link,
            }}
          />
        )}
        <TextField
          name="title"
          label={TEXTS.title}
          defaultValue={event?.title ?? ''}
          kept={kept}
          required
          pattern={NOT_BLANK}
        />
        <TextField
          name="day"
          label="Day"
          type="date"
          optional
          defaultValue={event?.day ?? ''}
          kept={kept}
        />
        <TextField
          name="time"
          label={TEXTS.time}
          optional
          defaultValue={event?.time ?? ''}
          kept={kept}
        />
        <TextField
          name="location"
          label={TEXTS.location}
          optional
          defaultValue={event?.location ?? ''}
          kept={kept}
        />
        <TextField
          name="link"
          label={TEXTS.link}
          type="url"
          optional
          pattern="https?://.+"
          defaultValue={event?.link ?? ''}
          kept={kept}
        />
        <FormActions>
          <button className={button.ink} data-testid="save-event">
            Save
          </button>
          <Link href={back} className={`${quietAction} px-1.5`}>
            Cancel
          </Link>
        </FormActions>
      </FormCard>
      {event && (
        <details className="mt-5" data-testid="remove">
          <summary className={`${quietAction} text-red`}>Remove this event</summary>
          <form action={deleteEvent} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <input type="hidden" name="event" value={event.id} />
            <button className={button.danger} data-testid="remove-confirm">
              Remove
            </button>
            <p className="text-[15px] text-muted" data-testid="remove-what">
              “{event.title}”. It can’t be undone.
            </p>
          </form>
        </details>
      )}
    </HubFrame>
  )
}
