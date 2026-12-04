import Link from 'next/link'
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
import { button, MarkdownLink, PageHead, quietAction } from '@/components/ui'
import { getManaged } from '@/data/manage'
import { keptFor } from '@/lib/kept'
import { hasSteps } from '@/lib/kinds'
import { groupPath, managePath } from '@/lib/links'
import { MINUTES_MAX } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { deleteStep, saveStep } from '../actions'

// A step's form in Manage (the project ",create hub v2", Spec 14.1, 14.2): its title; whether
// it is an event, and then its day, its link to RSVP and its recording's link, which makes it a
// workshop (the fields show while the box is ticked); the minutes it takes; its how-to, where
// its links and what to read for it stand; and the question of a step that asks for a report.
// A step of Get started, which admins alone manage, has a button besides: its link, a page of
// the web or of the hub, with what it says, or "Connect Discord" in the link's place; its
// link is also an event's RSVP. With `?id=` the step of that id, to change or to remove;
// without, a new one, which goes to the end of the list. With `?from=page` it was opened by
// "Add a step" on the quest's page, and leads back there. A form that was not saved comes
// back as it was sent (`?kept=`, lib/kept.ts), saying why; where it can no longer be shown
// (the step is gone), what was typed stands to copy (`NotSaved`).
const TEXTS = { title: 'Title', body: 'How-to', reportQuestion: 'Question to report back on' }

export default async function StepFormPage({
  params,
  searchParams,
}: PageProps<'/manage/[slug]/step'>) {
  const person = await requireInHub()
  const group = await getManaged(person, { slug: (await params).slug })
  const { id, kept: keptId, from } = await searchParams
  const kept = keptFor(person, keptId)
  const steps = group?.steps ?? []
  const index = steps.findIndex((step) => step.id === id)
  const step = index < 0 ? null : steps[index]
  if (!group || !hasSteps(group.kind) || (id !== undefined && !step)) {
    if (kept) return <NotSaved person={person} kept={kept} fields={TEXTS} />
    notFound()
  }
  const fromPage = from === 'page'
  const back = `${fromPage ? groupPath(group) : managePath(group)}#steps`
  // Get started's steps alone have a button (Spec 14.2).
  const buttons = group.enrolls === 'everyone'
  const link = (label: string) => (
    <TextField
      name="actionUrl"
      label={label}
      optional
      pattern="(https?://.+|/.*)"
      defaultValue={step?.actionUrl ?? ''}
      kept={kept}
    />
  )

  return (
    <HubFrame person={person}>
      <Crumb href={back}>{fromPage ? group.name : 'Manage'}</Crumb>
      <PageHead title={step ? step.title : 'New step'} />
      <FormCard action={saveStep} kept={kept} testId="step-form">
        <input type="hidden" name="group" value={group.id} />
        {step && <input type="hidden" name="step" value={step.id} />}
        {fromPage && <input type="hidden" name="from" value="page" />}
        {step && (
          <Marks
            kept={kept}
            of={{
              title: step.title,
              minutes: step.minutes,
              body: step.body,
              actionUrl: step.actionUrl,
              ...(buttons && {
                actionLabel: step.actionLabel,
                connectsDiscord: step.connectsDiscord,
              }),
              isEvent: step.isEvent,
              day: step.day,
              recordingUrl: step.recordingUrl,
              reportQuestion: step.reportQuestion,
            }}
          />
        )}
        <TextField
          name="title"
          label={TEXTS.title}
          defaultValue={step?.title ?? ''}
          kept={kept}
          required
          pattern={NOT_BLANK}
        />
        <div className="group/event flex flex-col gap-5">
          <CheckBox
            name="isEvent"
            label="Event"
            defaultChecked={step?.isEvent ?? false}
            kept={kept}
            testId="is-event"
          />
          <div className="hidden flex-col gap-5 group-has-[[name=isEvent]:checked]/event:flex">
            <TextField
              name="day"
              label="Day of the event"
              type="date"
              defaultValue={step?.day ?? ''}
              kept={kept}
            />
            {!buttons && link('Link to RSVP')}
            <TextField
              name="recordingUrl"
              label="Link to its recording"
              type="url"
              optional
              pattern="https?://.+"
              defaultValue={step?.recordingUrl ?? ''}
              kept={kept}
            />
          </div>
        </div>
        <TextField
          name="minutes"
          label="Minutes"
          type="number"
          inputMode="numeric"
          min={1}
          max={MINUTES_MAX}
          defaultValue={step?.minutes?.toString() ?? ''}
          kept={kept}
        />
        <TextArea
          name="body"
          label={TEXTS.body}
          rows={10}
          defaultValue={step?.body ?? ''}
          kept={kept}
          markdown
          testId="step-body"
        />
        {buttons && (
          <div className="group/discord flex flex-col gap-5" data-testid="step-button">
            <CheckBox
              name="connectsDiscord"
              label="Its button is “Connect Discord”"
              defaultChecked={step?.connectsDiscord ?? false}
              kept={kept}
              testId="connects-discord"
            />
            <div className="flex flex-col gap-5 group-has-[[name=connectsDiscord]:checked]/discord:hidden">
              {link('Link of its button')}
              <TextField
                name="actionLabel"
                label="What its button says"
                optional
                defaultValue={step?.actionLabel ?? ''}
                kept={kept}
              />
            </div>
          </div>
        )}
        <TextField
          name="reportQuestion"
          label={TEXTS.reportQuestion}
          optional
          defaultValue={step?.reportQuestion ?? ''}
          kept={kept}
        />
        <FormActions>
          <button className={button.ink} data-testid="save-step">
            Save
          </button>
          <Link href={back} className={`${quietAction} px-1.5`}>
            Cancel
          </Link>
          <MarkdownLink />
        </FormActions>
      </FormCard>
      {step && (
        <details className="mt-5" data-testid="remove">
          <summary className={`${quietAction} text-red`}>Remove this step</summary>
          <form action={deleteStep} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <input type="hidden" name="step" value={step.id} />
            <button className={button.danger} data-testid="remove-confirm">
              Remove
            </button>
            <p className="text-[15px] text-muted" data-testid="remove-what">
              “{step.title}”, with who has marked it done.
            </p>
          </form>
        </details>
      )}
    </HubFrame>
  )
}
