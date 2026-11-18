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
import { LINE_MAX, MINUTES_MAX, TEXT_MAX, URL_MAX } from '@/lib/manage'
import { requireOnboarded } from '@/lib/session'
import { deleteStep, saveStep } from '../actions'

// A step's form in Manage (Spec 18): its title, whether it is an event (Spec 11) and then its day
// (the revamp's Spec 5; the field shows while the box is ticked), the minutes it takes, the link
// of its button and its how-to. With `?id=` the step of that id, to change or to remove;
// without, a new one, which goes to the end of the list.
export default async function StepFormPage({
  params,
  searchParams,
}: PageProps<'/manage/[slug]/step'>) {
  const person = await requireOnboarded()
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
        notice={error ? 'Check the title, the day, the minutes and the link.' : undefined}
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
              actionUrl: step.actionUrl,
              isEvent: step.isEvent,
              day: step.day,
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
          <div className="hidden group-has-checked/event:block">
            <TextField
              name="day"
              label="Day of the event"
              type="date"
              defaultValue={step?.day ?? ''}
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
        <TextField
          name="actionUrl"
          label="Link of its button"
          type="url"
          pattern="https?://.+"
          maxLength={URL_MAX}
          defaultValue={step?.actionUrl ?? ''}
        />
        <TextArea
          name="body"
          label="How-to"
          rows={10}
          maxLength={TEXT_MAX}
          defaultValue={step?.body ?? ''}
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
