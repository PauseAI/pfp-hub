import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  CheckBox,
  Choice,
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
import { getManaged, type ManagedGroup } from '@/data/manage'
import { listMembers } from '@/data/memberships'
import { keptFor } from '@/lib/kept'
import { isProject } from '@/lib/kinds'
import { groupPath, managePath } from '@/lib/links'
import { holdersOf, MINUTES_MAX, WHO } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { deleteTask, saveTask } from '../actions'

// A project's task's form in Manage (the project ",create hub v2", Spec 14.1, 14.2; rule 45),
// while the project runs: its title, and who does it (since 2026-12-10, in place of the box
// "Several people can claim it" and of a quest's step's form of its own: the vault's item
// "consider revamping projects so it's not project level quest vs collab but task level", Spec
// 2), one choice of three, below which the form shows the fields of the one picked (CSS alone:
// `group/who`).
// A task for one or several people has whose it is ("Claimed by", a box for each of the
// project's members; since 2026-12-04, the vault's item "let several people claim one hub task
// and replace Open with a Claim button"); its due date; whether it is done, and where its result
// is, which whoever marked it done wrote and ticking Done here needs none of (the vault's
// project ",get protest project template live on the hub", Spec 11 and 18); and its steps, one
// to a line, which whoever has it ticks on its page (Spec 17 there). A task for everyone has
// what a quest's step had: whether it is an event, and then its day, its link to RSVP and its
// recording's link, which makes it a workshop (the fields show while the box is ticked); the
// minutes it takes; and the question of one that asks for a report. A task of Get started,
// which admins alone manage, is for everyone and has a button besides: its link, a page of the
// web or of the hub, with what it says, or "Connect Discord" in the link's place; its link is
// also an event's RSVP. Every task has its how-to, which its page shows.
// A template's task is nobody's and not done, and its copies get no due date: its form has none
// of that (since 2026-11-28), and saving it makes it not done, as one of a project that was
// made a template may not be (nobody has one of its tasks: rule 47). With `?id=` the task of
// that id, to change or to remove; without, a new one, which goes to the end of the list and is
// not done. With `?from=page` it was opened by "Add a task" on the project's page, and leads
// back there. A form that was not saved comes back as it was sent (`?kept=`, lib/kept.ts),
// saying why; where it can no longer be shown (the project has ended, the task is gone), what
// was typed stands to copy (`NotSaved`).
const TEXTS = {
  title: 'Title',
  result: 'Result',
  body: 'How-to',
  steps: 'Steps',
  reportQuestion: 'Question to report back on',
}

// The note above "Steps": how its lines are read, and what a step is to whoever has the task
// (rule 5; since 2026-11-29, Simon: "not entirely sure whether steps is well enough documented
// on how it works").
const STEPS_NOTE =
  'One to a line. Whoever has the task checks them off on its page as they go, and anyone who opens the project sees them. Checking them off doesn’t mark the task done.'

// What shows while "Who does it" is "Everyone", and what shows while it is not.
const FOR_EVERYONE = 'hidden flex-col gap-5 group-has-[[value=everyone]:checked]/who:flex'
const FOR_PEOPLE = 'flex flex-col gap-5 group-has-[[value=everyone]:checked]/who:hidden'

/** Who does the task, as "Who does it" says it (`WHO`); a new one is one person's. */
function whoOf(task: ManagedGroup['tasks'][number] | null): keyof typeof WHO {
  return task?.everyone ? 'everyone' : task?.several ? 'several' : 'one'
}

export default async function TaskFormPage({
  params,
  searchParams,
}: PageProps<'/manage/[slug]/task'>) {
  const person = await requireInHub()
  const group = await getManaged(person, { slug: (await params).slug })
  const { id, kept: keptId, from } = await searchParams
  const kept = keptFor(person, keptId)
  const tasks = group?.tasks ?? []
  const index = tasks.findIndex((task) => task.id === id)
  const task = index < 0 ? null : tasks[index]
  if (!group || !isProject(group.kind) || group.ended || (id !== undefined && !task)) {
    if (kept) return <NotSaved person={person} kept={kept} fields={TEXTS} />
    notFound()
  }
  // Get started's tasks are for everyone, and they alone have a button (Spec 14.2).
  const buttons = group.enrolls === 'everyone'
  // Whose it is, its due date, whether it is done and its result: a project's, not a template's.
  const status = !group.template
  const members = status && !buttons ? ((await listMembers(person, group.id)) ?? []) : []
  const has = task?.people.map(({ id }) => id) ?? []
  const people = kept ? kept.values('person') : has
  // A box for each member, and for whoever did the task and has left the project since, who
  // keeps it (rule 38).
  const left = (task?.people ?? []).filter(({ id }) => !members.some((one) => one.id === id))
  const boxes = [
    ...members.map((one) => ({ ...one, left: false })),
    ...left.map((one) => ({ ...one, left: true })),
  ]
  const fromPage = from === 'page'
  const back = `${fromPage ? groupPath(group) : managePath(group)}#tasks`
  const link = (label: string) => (
    <TextField
      name="actionUrl"
      label={label}
      optional
      pattern="(https?://.+|/.*)"
      defaultValue={task?.actionUrl ?? ''}
      kept={kept}
    />
  )

  return (
    <HubFrame person={person}>
      <Crumb href={back}>{fromPage ? group.name : 'Manage'}</Crumb>
      <PageHead title={task ? task.title : 'New task'} />
      <FormCard action={saveTask} kept={kept} testId="task-form">
        <input type="hidden" name="group" value={group.id} />
        {task && <input type="hidden" name="task" value={task.id} />}
        {fromPage && <input type="hidden" name="from" value="page" />}
        {task && (
          <Marks
            kept={kept}
            of={{
              title: task.title,
              body: task.body,
              everyone: task.everyone,
              several: task.several,
              steps: task.steps,
              ...(status && {
                people: holdersOf(has).join(','),
                done: task.done,
                result: task.result,
                due: task.due,
              }),
              minutes: task.minutes,
              actionUrl: task.actionUrl,
              ...(buttons && {
                actionLabel: task.actionLabel,
                connectsDiscord: task.connectsDiscord,
              }),
              isEvent: task.isEvent,
              day: task.day,
              recordingUrl: task.recordingUrl,
              reportQuestion: task.reportQuestion,
            }}
          />
        )}
        <TextField
          name="title"
          label={TEXTS.title}
          defaultValue={task?.title ?? ''}
          kept={kept}
          required
          pattern={NOT_BLANK}
        />
        <div className="group/who flex flex-col gap-5">
          {!buttons && (
            <Choice
              name="who"
              legend="Who does it"
              options={WHO}
              defaultValue={whoOf(task)}
              kept={kept}
              testId="task-who"
            />
          )}
          {!buttons && status && (
            <div className={FOR_PEOPLE} data-testid="for-people">
              {boxes.length > 0 && (
                <fieldset>
                  <legend className="mb-2 text-[17px] font-bold">Claimed by</legend>
                  <div className="flex flex-col gap-2" data-testid="task-people-field">
                    {boxes.map((one) => (
                      <label key={one.id} className="flex cursor-pointer items-center gap-3">
                        <input
                          type="checkbox"
                          name="person"
                          value={one.id}
                          defaultChecked={people.includes(one.id)}
                          className="size-5 flex-none accent-ink"
                        />
                        <span>
                          {one.name}
                          {one.left && <span className="text-muted"> · left the project</span>}
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              <TextField
                name="due"
                label="Due date"
                type="date"
                optional
                defaultValue={task?.due ?? ''}
                kept={kept}
              />
              {task && (
                <>
                  <CheckBox
                    name="done"
                    label="Done"
                    defaultChecked={task.done}
                    kept={kept}
                    testId="task-done"
                  />
                  <TextArea
                    name="result"
                    label={TEXTS.result}
                    optional
                    rows={2}
                    defaultValue={task.result}
                    kept={kept}
                    markdown
                    testId="task-result-field"
                  />
                </>
              )}
            </div>
          )}
          <div
            className={buttons ? 'flex flex-col gap-5' : FOR_EVERYONE}
            data-testid="for-everyone"
          >
            <div className="group/event flex flex-col gap-5">
              <CheckBox
                name="isEvent"
                label="Event"
                defaultChecked={task?.isEvent ?? false}
                kept={kept}
                testId="is-event"
              />
              <div className="hidden flex-col gap-5 group-has-[[name=isEvent]:checked]/event:flex">
                <TextField
                  name="day"
                  label="Day of the event"
                  type="date"
                  defaultValue={task?.day ?? ''}
                  kept={kept}
                />
                {!buttons && link('Link to RSVP')}
                <TextField
                  name="recordingUrl"
                  label="Link to its recording"
                  type="url"
                  optional
                  pattern="https?://.+"
                  defaultValue={task?.recordingUrl ?? ''}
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
              optional
              defaultValue={task?.minutes?.toString() ?? ''}
              kept={kept}
            />
          </div>
          <TextArea
            name="body"
            label={TEXTS.body}
            rows={8}
            defaultValue={task?.body ?? ''}
            kept={kept}
            markdown
            testId="task-body"
          />
          {!buttons && (
            <div className={FOR_PEOPLE}>
              <TextArea
                name="steps"
                label={TEXTS.steps}
                optional
                rows={3}
                note={STEPS_NOTE}
                defaultValue={task?.steps ?? ''}
                kept={kept}
                testId="task-steps-field"
              />
            </div>
          )}
          <div className={buttons ? 'flex flex-col gap-5' : FOR_EVERYONE}>
            {buttons && (
              <div className="group/discord flex flex-col gap-5" data-testid="task-button">
                <CheckBox
                  name="connectsDiscord"
                  label="Its button is “Connect Discord”"
                  defaultChecked={task?.connectsDiscord ?? false}
                  kept={kept}
                  testId="connects-discord"
                />
                <div className="flex flex-col gap-5 group-has-[[name=connectsDiscord]:checked]/discord:hidden">
                  {link('Link of its button')}
                  <TextField
                    name="actionLabel"
                    label="What its button says"
                    optional
                    defaultValue={task?.actionLabel ?? ''}
                    kept={kept}
                  />
                </div>
              </div>
            )}
            <TextField
              name="reportQuestion"
              label={TEXTS.reportQuestion}
              optional
              defaultValue={task?.reportQuestion ?? ''}
              kept={kept}
            />
          </div>
        </div>
        <FormActions>
          <button className={button.ink} data-testid="save-task">
            Save
          </button>
          <Link href={back} className={`${quietAction} px-1.5`}>
            Cancel
          </Link>
          <MarkdownLink />
        </FormActions>
      </FormCard>
      {task && (
        <details className="mt-5" data-testid="remove">
          <summary className={`${quietAction} text-red`}>Remove this task</summary>
          <form action={deleteTask} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <input type="hidden" name="task" value={task.id} />
            <button className={button.danger} data-testid="remove-confirm">
              Remove
            </button>
            <p className="text-[15px] text-muted" data-testid="remove-what">
              {task.everyone ? `“${task.title}”, with who has done it.` : `“${task.title}”.`}
            </p>
          </form>
        </details>
      )}
    </HubFrame>
  )
}
