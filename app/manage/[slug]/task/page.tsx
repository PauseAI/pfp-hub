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
import { listMembers } from '@/data/memberships'
import { groupPath, managePath } from '@/lib/links'
import { LINE_MAX, TASK_STEPS_MAX, TEXT_MAX } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { deleteTask, saveTask } from '../actions'

// A collab's task's form in Manage (the project ",create hub v2", Spec 14.1; rule 45), while the
// project runs: its title; whose it is, one of the project's members or open; its due date;
// whether it is done, and where its result is, which whoever marked it done wrote and ticking
// Done here needs none of (the vault's project ",get protest project template live on the
// hub", Spec 11 and 18); its how-to, which its page shows; and its steps, one to a line, which
// whoever has it ticks on its page (Spec 17 there). A template's task is nobody's and not done,
// and its copies get no due date: its form has its title, how-to and steps alone (since
// 2026-11-28), and saving it makes it nobody's and not done, as one of a project that was made
// a template may not be. With `?id=` the task of that id, to change or to remove; without, a
// new one, which goes to the end of the list and is not done. With `?from=page` it was opened
// by "Add a task" on the project's page, and leads back there.
export default async function TaskFormPage({
  params,
  searchParams,
}: PageProps<'/manage/[slug]/task'>) {
  const person = await requireInHub()
  const group = await getManaged(person, { slug: (await params).slug })
  if (!group || group.kind !== 'collab' || group.ended) notFound()
  const { id, error, from } = await searchParams
  const index = group.tasks.findIndex((task) => task.id === id)
  const task = index < 0 ? null : group.tasks[index]
  if (id !== undefined && !task) notFound()
  // Whose it is, its due date, whether it is done and its result: a project's, not a template's.
  const status = !group.template
  const members = status ? ((await listMembers(person, group.id)) ?? []) : []
  const fromPage = from === 'page'
  const back = `${fromPage ? groupPath(group) : managePath(group)}#tasks`

  return (
    <HubFrame person={person}>
      <Crumb href={back}>{fromPage ? group.name : 'Manage'}</Crumb>
      <PageHead
        tool
        eyebrow={task ? `Task ${index + 1} of ${group.tasks.length}` : group.name}
        title={task ? task.title : 'New task'}
      />
      <FormCard
        action={saveTask}
        notice={error ? 'Check the title, the due date and the steps.' : undefined}
        testId="task-form"
      >
        <input type="hidden" name="group" value={group.id} />
        {task && <input type="hidden" name="task" value={task.id} />}
        {fromPage && <input type="hidden" name="from" value="page" />}
        {task && (
          <Marks
            of={{
              title: task.title,
              body: task.body,
              steps: task.steps,
              ...(status && {
                assigneeId: task.assigneeId,
                done: task.done,
                result: task.result,
                due: task.due,
              }),
            }}
          />
        )}
        <TextField
          name="title"
          label="Title"
          defaultValue={task?.title ?? ''}
          required
          pattern={NOT_BLANK}
          maxLength={LINE_MAX}
        />
        {status && (
          <>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="assignee" className="text-[17px] font-bold">
                Whose it is
              </label>
              <select
                id="assignee"
                name="assigneeId"
                defaultValue={task?.assigneeId ?? ''}
                className="input-box w-full cursor-pointer px-3 py-2.5 leading-[1.45]"
                data-testid="task-assignee"
              >
                <option value="">Open</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </div>
            <TextField
              name="due"
              label="Due date"
              type="date"
              optional
              defaultValue={task?.due ?? ''}
            />
          </>
        )}
        {task && status && (
          <>
            <CheckBox name="done" label="Done" defaultChecked={task.done} testId="task-done" />
            <TextArea
              name="result"
              label="Result"
              optional
              rows={2}
              maxLength={TEXT_MAX}
              defaultValue={task.result}
              markdown
              testId="task-result-field"
            />
          </>
        )}
        <TextArea
          name="body"
          label="How-to"
          rows={8}
          maxLength={TEXT_MAX}
          defaultValue={task?.body ?? ''}
          markdown
          testId="task-body"
        />
        <TextArea
          name="steps"
          label="Steps"
          optional
          rows={3}
          maxLength={TASK_STEPS_MAX * (LINE_MAX + 1)}
          note="One to a line."
          defaultValue={task?.steps ?? ''}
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
