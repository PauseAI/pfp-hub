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
import { listMembers } from '@/data/memberships'
import { keptFor } from '@/lib/kept'
import { groupPath, managePath } from '@/lib/links'
import { holdersOf } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { deleteTask, saveTask } from '../actions'

// A collab's task's form in Manage (the project ",create hub v2", Spec 14.1; rule 45), while the
// project runs: its title; whether several people can claim it (a box, not ticked for a new
// one; Simon, 2026-12-04: "not like a number we want to enter") and whose it is ("Claimed by",
// a box for each of the project's members; since 2026-12-04, the vault's item "let several
// people claim one hub task and replace Open with a Claim button", before which a task was one
// member's or open); its due date; whether it is done, and where its
// result is, which whoever marked it done wrote and ticking Done here needs none of (the
// vault's project ",get protest project template live on the hub", Spec 11 and 18); its how-to,
// which its page shows; and its steps, one to a line, which whoever has it ticks on its page
// (Spec 17 there). A template's task is nobody's and not done, and its copies get no due date:
// its form has its title, whether several people can claim it, which its copies get, its
// how-to and its steps alone (since 2026-11-28), and saving it makes it not done, as one of a project that was
// made a template may not be (nobody has one of its tasks: rule 47). With `?id=` the task of
// that id, to change or to remove; without, a new one, which goes to the end of the list and is
// not done. With `?from=page` it was opened by "Add a task" on the project's page, and leads
// back there. A form that was not saved comes
// back as it was sent (`?kept=`, lib/kept.ts), saying why; where it can no longer be shown (the
// project has ended, the task is gone), what was typed stands to copy (`NotSaved`).
const TEXTS = { title: 'Title', result: 'Result', body: 'How-to', steps: 'Steps' }

// The note above "Steps": how its lines are read, and what a step is to whoever has the task
// (rule 5; since 2026-11-29, Simon: "not entirely sure whether steps is well enough documented
// on how it works").
const STEPS_NOTE =
  'One to a line. Whoever has the task checks them off on its page as they go, and anyone who opens the project sees them. Checking them off doesn’t mark the task done.'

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
  if (!group || group.kind !== 'collab' || group.ended || (id !== undefined && !task)) {
    if (kept) return <NotSaved person={person} kept={kept} fields={TEXTS} />
    notFound()
  }
  // Whose it is, its due date, whether it is done and its result: a project's, not a template's.
  const status = !group.template
  const members = status ? ((await listMembers(person, group.id)) ?? []) : []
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
              steps: task.steps,
              several: task.several,
              ...(status && {
                people: holdersOf(has).join(','),
                done: task.done,
                result: task.result,
                due: task.due,
              }),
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
        {/* Sent ticked or not, so that a form of before the box leaves whose the task is (lib/manage.ts, `readTask`). */}
        <input type="hidden" name="several" value="" />
        <CheckBox
          name="several"
          label="Several people can claim it"
          defaultChecked={task?.several ?? false}
          kept={kept}
          testId="task-several"
        />
        {status && (
          <>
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
          </>
        )}
        {task && status && (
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
        <TextArea
          name="body"
          label={TEXTS.body}
          rows={8}
          defaultValue={task?.body ?? ''}
          kept={kept}
          markdown
          testId="task-body"
        />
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
              “{task.title}”.
            </p>
          </form>
        </details>
      )}
    </HubFrame>
  )
}
