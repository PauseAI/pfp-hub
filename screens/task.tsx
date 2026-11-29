import Link from 'next/link'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { Discussion } from '@/components/messages/discussion'
import {
  button,
  Crumb,
  DoneLine,
  MetaItem,
  MetaList,
  PageHead,
  quietAction,
  textLink,
} from '@/components/ui'
import { weekdayLabel } from '@/lib/format'
import { at, groupPage, personPage } from '@/lib/links'
import { person, RALLY_TASKS, type Group, type Task, type View } from '@/world'

/**
 * A task's page, as on `main` (its components/task-view.tsx): its title, whose it is, the day
 * it is due, its how-to, its steps, and what one can do with it, which does nothing here.
 * New, for the project's members: its discussion at the foot, behind "Discussion (n)" (Spec 7).
 */
export function TaskPage({ view, group, task }: { view: View; group: Group; task: Task }) {
  const { state, me } = view
  const isMember = group.members.includes(me.id)
  const mine = isMember && task.who === me.id
  let actions = null
  if (mine && task.done) {
    actions = (
      <DoneLine
        undo={
          <button type="button" className={`${quietAction} min-h-11 px-1.5`}>
            Undo
          </button>
        }
      />
    )
  } else if (mine) {
    actions = (
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={button.primary} data-testid="mark-done">
          <Icon name="check" /> Mark done
        </button>
        <button type="button" className={button.secondary}>
          Give this task back
        </button>
      </div>
    )
  } else if (isMember && !task.who && !task.done) {
    actions = (
      <button type="button" className={button.primary} data-testid="take-task">
        Take this task
      </button>
    )
  }
  const bar = actions && (
    <div className="mt-8 border-t border-line pt-6" data-testid="task-actions">
      {actions}
    </div>
  )
  return (
    <HubFrame view={view} tab="projects">
      <Crumb href={at(state, groupPage(group))}>{group.name}</Crumb>
      <PageHead title={task.title}>
        <MetaList>
          <MetaItem>
            Task {RALLY_TASKS.indexOf(task) + 1} of {RALLY_TASKS.length}
          </MetaItem>
          <MetaItem icon="user">
            {task.who ? (
              <Link
                href={at(state, personPage(task.who, me.id))}
                className={textLink}
                data-testid="assignee"
              >
                {task.who === me.id ? 'You' : person(task.who).name}
              </Link>
            ) : (
              'Open'
            )}
          </MetaItem>
          {task.due && <MetaItem icon="calendar">Due {weekdayLabel(task.due)}</MetaItem>}
          {task.done && !mine && <MetaItem icon="check">Done</MetaItem>}
        </MetaList>
      </PageHead>
      <p className="prose" data-testid="how-to">
        {task.body}
      </p>
      {task.steps && (
        <section className="mt-9" data-testid="task-steps">
          <p className="text-[17px] font-bold">Steps</p>
          <ul className="mt-2 panel overflow-hidden">
            {task.steps.map((step, index) => {
              const done = index < (task.ticked ?? 0)
              return (
                <li
                  key={step}
                  className="flex items-start gap-3 border-line px-4 py-3 not-first:border-t"
                >
                  <span
                    className={`grid size-6 flex-none place-items-center rounded-full border-2 bg-paper ${done ? 'border-ink text-ink' : 'border-line-strong'}`}
                  >
                    {done && <Icon name="check" />}
                  </span>
                  <span className={done ? 'text-muted' : undefined}>{step}</span>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {task.done && task.result && isMember && (
        <div className="mt-9 border-l-4 border-line-strong pl-4" data-testid="task-result">
          <p className="text-[17px] font-bold">Result</p>
          <p className="prose mt-1.5">{task.result}</p>
        </div>
      )}
      {mine && !task.done ? (
        <div className="mt-9">
          <label htmlFor="result" className="text-[17px] font-bold">
            Where is the result?
          </label>
          <textarea
            id="result"
            rows={2}
            className="input-box mt-1.5 block w-full resize-y px-3 py-2.5 leading-[1.45]"
          />
          {bar}
        </div>
      ) : (
        bar
      )}
      <Discussion view={view} project={group.slug} task={task.slug} />
    </HubFrame>
  )
}
