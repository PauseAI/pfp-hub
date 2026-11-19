import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  CheckBox,
  FormActions,
  FormCard,
  Marks,
  NOT_BLANK,
  TextArea,
  TextField,
} from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { button, Crumb, MarkdownLink, PageHead, quietAction } from '@/components/ui'
import { getManaged } from '@/data/manage'
import { hasSteps } from '@/lib/kinds'
import { managePath } from '@/lib/links'
import { LABEL_MAX, LINE_MAX, MINUTES_MAX, TEXT_MAX, URL_MAX } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { deleteStep, saveStep } from '../actions'

// A step's form in Manage (the project ",create hub v2", Spec 14.1, 14.2): its title; whether
// it is an event, and then its day and its recording's link, which makes it a workshop (the
// two fields show while the box is ticked); the minutes it takes; its how-to and its
// resources; the link of its button, a page of the web or of the hub, with what the button
// says, or "Connect Discord" in the link's place; and the question of a step that asks for a
// report. With `?id=` the step of that id, to change or to remove; without, a new one, which
// goes to the end of the list.
export default async function StepFormPage({
  params,
  searchParams,
}: PageProps<'/manage/[slug]/step'>) {
  const person = await requireInHub()
  const group = await getManaged(person, { slug: (await params).slug })
  if (!group || !hasSteps(group.kind)) notFound()
  const { id, error } = await searchParams
  const index = group.steps.findIndex((step) => step.id === id)
  const step = index < 0 ? null : group.steps[index]
  if (id !== undefined && !step) notFound()
  const back = `${managePath(group)}#steps`

  return (
    <HubFrame person={person}>
      <Crumb href={back}>Manage</Crumb>
      <PageHead
        tool
        eyebrow={step ? `Step ${index + 1} of ${group.steps.length}` : group.name}
        title={step ? step.title : 'New step'}
      />
      <FormCard
        action={saveStep}
        notice={error ? 'Check the title, the day, the minutes and the links.' : undefined}
        testId="step-form"
      >
        <input type="hidden" name="group" value={group.id} />
        {step && <input type="hidden" name="step" value={step.id} />}
        {step && (
          <Marks
            of={{
              title: step.title,
              minutes: step.minutes,
              body: step.body,
              resources: step.resources,
              actionUrl: step.actionUrl,
              actionLabel: step.actionLabel,
              connectsDiscord: step.connectsDiscord,
              isEvent: step.isEvent,
              day: step.day,
              recordingUrl: step.recordingUrl,
              reportQuestion: step.reportQuestion,
            }}
          />
        )}
        <TextField
          name="title"
          label="Title"
          defaultValue={step?.title ?? ''}
          required
          pattern={NOT_BLANK}
          maxLength={LINE_MAX}
        />
        <div className="group/event flex flex-col gap-5">
          <CheckBox
            name="isEvent"
            label="Event"
            defaultChecked={step?.isEvent ?? false}
            testId="is-event"
          />
          <div className="hidden flex-col gap-5 group-has-[[name=isEvent]:checked]/event:flex">
            <TextField
              name="day"
              label="Day of the event"
              type="date"
              defaultValue={step?.day ?? ''}
            />
            <TextField
              name="recordingUrl"
              label="Link to its recording"
              type="url"
              optional
              pattern="https?://.+"
              maxLength={URL_MAX}
              defaultValue={step?.recordingUrl ?? ''}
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
        />
        <TextArea
          name="body"
          label="How-to"
          rows={10}
          maxLength={TEXT_MAX}
          defaultValue={step?.body ?? ''}
        />
        <TextArea
          name="resources"
          label="Resources"
          rows={3}
          maxLength={TEXT_MAX}
          defaultValue={step?.resources ?? ''}
        />
        <div className="group/discord flex flex-col gap-5">
          <CheckBox
            name="connectsDiscord"
            label="Its button is “Connect Discord”"
            defaultChecked={step?.connectsDiscord ?? false}
            testId="connects-discord"
          />
          <div className="flex flex-col gap-5 group-has-[[name=connectsDiscord]:checked]/discord:hidden">
            <TextField
              name="actionUrl"
              label="Link of its button"
              pattern="(https?://.+|/.*)"
              maxLength={URL_MAX}
              defaultValue={step?.actionUrl ?? ''}
            />
            <TextField
              name="actionLabel"
              label="What its button says"
              optional
              maxLength={LABEL_MAX}
              defaultValue={step?.actionLabel ?? ''}
            />
          </div>
        </div>
        <TextField
          name="reportQuestion"
          label="Question to report back on"
          optional
          maxLength={LINE_MAX}
          defaultValue={step?.reportQuestion ?? ''}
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
