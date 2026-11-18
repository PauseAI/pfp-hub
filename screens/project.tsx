import Link from 'next/link'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { Markdown } from '@/components/markdown'
import { Act, DiscordBar, DocList } from '@/components/mock'
import { Ended } from '@/components/project-card'
import {
  Badge,
  Block,
  button,
  Crumb,
  MetaItem,
  MetaList,
  PageHead,
  PersonList,
  quietAction,
  textLink,
} from '@/components/ui'
import { eventDayLabel, minutesLabel } from '@/lib/format'
import { at, personPage, projectApplyPage, projectPage, stepPage, teamPage } from '@/lib/links'
import { PROJECT_KINDS, START, stateThatShows, type ProjectView, type View } from '@/world'

/**
 * A project's page (Spec 15), the same for everyone who may see it: the description, then a
 * quest's steps or a collab's tasks, members and resources. What differs is what one can do: a
 * member marks steps done, takes tasks and has the Discord channel; whoever is not in it has
 * Join, or "Apply to join" where its creator asked for applications. Its creator ends it at the
 * foot of the page, and until the core team has approved one that is to be listed, the page
 * says that it waits.
 */
export function ProjectPage({ view, project }: { view: View; project: ProjectView }) {
  const isMine = project.creator?.id === view.me.id
  // Everyone is in Get started: nobody joined it, and Discord is its first step. Nobody joined
  // the quest that comes with a community either.
  const isStart = project.slug === START || project.enrolls !== undefined
  const isMember = project.joined && !project.ended
  // A team's project is talked about in the team's channel. A project that is listed for
  // everyone has a channel of its own, and no other has one.
  const channel = project.team?.name ?? (project.listing === 'listed' ? project.name : null)
  return (
    <HubFrame view={view} tab="projects">
      {project.ended ? (
        <Crumb href={at(view.state, 'projects/past')}>Past projects</Crumb>
      ) : (
        <Crumb href={at(view.state, 'projects')}>Projects</Crumb>
      )}
      <PageHead
        // A member of a quest reads how far they are in the red chip: the head has no red
        // button for them, since their next step is named in the list alone.
        eyebrow={
          isMember && project.steps.length > 0
            ? `${PROJECT_KINDS[project.kind]} · ${project.done.length} of ${project.steps.length} done`
            : PROJECT_KINDS[project.kind]
        }
        title={project.name}
        badge={
          project.ended ? (
            <Ended how={project.ended} />
          ) : project.listing === 'waiting' ? (
            <Badge icon="clock" tone="ink">
              Waiting for approval
            </Badge>
          ) : (
            isMember && !isStart && <Badge icon="check">Joined</Badge>
          )
        }
        action={!project.ended && <MainAction view={view} project={project} />}
      >
        <MetaList>
          <MetaItem icon="clock">{project.time}</MetaItem>
          {project.team && (
            <MetaItem icon="users">
              <Link
                href={at(view.state, teamPage(project.team.slug))}
                className={textLink}
                data-testid="team"
              >
                {project.team.name}
              </Link>
            </MetaItem>
          )}
          {project.creator && (
            <MetaItem icon="user">
              Started by{' '}
              <Link
                href={at(view.state, personPage(project.creator.id, view.me.id))}
                className={textLink}
                data-testid="creator"
              >
                {project.creator.name}
              </Link>
            </MetaItem>
          )}
        </MetaList>
        {project.listing === 'waiting' && isMine && (
          <p className="mt-4" data-testid="waiting">
            Until the core team approves it, only you and the people you invite see it.
          </p>
        )}
        {isMember && !isStart && channel && <DiscordBar name={channel} />}
      </PageHead>

      <div data-testid="about">
        <Markdown state={view.state}>
          {[project.line, project.about].filter(Boolean).join('\n\n')}
        </Markdown>
      </div>

      {project.kind === 'quest' ? (
        <Steps view={view} project={project} />
      ) : (
        <>
          <Tasks view={view} project={project} isMember={isMember} />
          <Block title="Members" testId="members">
            <PersonList
              people={project.members.map(({ id, name }) => ({
                id,
                name,
                href: at(view.state, personPage(id, view.me.id)),
              }))}
            />
          </Block>
        </>
      )}
      {project.docs.length > 0 && (
        <Block title="Resources" testId="resources">
          <DocList docs={project.docs} />
        </Block>
      )}

      {isMine && !project.ended && (
        <details className="mt-12" data-testid="end">
          <summary className={quietAction}>End project</summary>
          <p className="mt-3">It moves to Past projects. Nothing is deleted.</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Act className={button.secondary} testId="end-done">
              Set to Done
            </Act>
            <Act className={button.danger} testId="end-cancelled">
              Set to Cancelled
            </Act>
          </div>
        </details>
      )}
    </HubFrame>
  )
}

/**
 * The one main action, beside the title. For whoever is not in the project: Join with one
 * click, or "Apply to join", as its creator set, which opens the creator's questions where
 * there are any; Join leads to the state in which the volunteer is in it, where one is. A
 * project of a team that is not listed for everyone is joined from within the team: whoever is
 * not in it has "Join the team first", to the team's page. A member has none: a quest names
 * their next step in its list. Except the creator of a project that waits for approval, who
 * invites the people who may see it until then.
 */
function MainAction({ view, project }: { view: View; project: ProjectView }) {
  const wide = `${button.primary} min-w-[150px]`
  if (project.joined) {
    return project.listing === 'waiting' && project.creator?.id === view.me.id ? (
      <Act className={wide} testId="invite">
        Invite people
      </Act>
    ) : null
  }
  // A team's own project is its members': whoever is not in the team gets the way to the team.
  if (project.team && project.listing === 'unlisted' && !project.team.joined) {
    return (
      <Link
        href={at(view.state, teamPage(project.team.slug))}
        className={wide}
        data-testid="join-team"
      >
        Join the team first
      </Link>
    )
  }
  if (project.join === 'application') {
    return project.questions ? (
      <Link
        href={at(view.state, projectApplyPage(project.slug))}
        className={wide}
        data-testid="apply"
      >
        Apply to join
      </Link>
    ) : (
      <Act className={wide} testId="apply">
        Apply to join
      </Act>
    )
  }
  const joined = stateThatShows(view, (later) =>
    later.projects.some(({ slug, joined }) => slug === project.slug && joined),
  )
  return (
    <Act
      to={joined ? at(joined, projectPage(project.slug)) : undefined}
      className={wide}
      testId="join"
    >
      Join
    </Act>
  )
}

/**
 * A quest's steps with their times, each opening its page. A member sees their progress: the
 * done marks, and the next step highlighted with Start. A workshop has its calendar mark, and
 * below its title its day and that there is a recording.
 */
function Steps({ view, project }: { view: View; project: ProjectView }) {
  const { steps, done, joined, next } = project
  const percent = Math.round((100 * done.length) / steps.length)
  return (
    <Block title={joined ? 'Your steps' : 'Steps'} testId="steps">
      {joined && (
        <>
          <div
            className="h-2 bg-line"
            role="img"
            aria-label={`${done.length} of ${steps.length} done`}
          >
            <span className="block h-full bg-ink" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-1.5 mb-3 text-[13px] font-semibold text-muted" data-testid="progress">
            {done.length} of {steps.length} done
          </p>
        </>
      )}
      <ol className="border-2 border-ink bg-paper">
        {steps.map((step, index) => {
          const isDone = done.includes(index)
          const isNext = index === next
          const mark = isDone || isNext ? 'border-blue text-blue' : 'border-[#9a9b9f] text-muted'
          return (
            <li
              key={index}
              className={`relative flex items-start gap-3.5 border-line px-4 py-3.5 not-first:border-t ${isNext ? 'bg-blue-tint shadow-[inset_6px_0_0_var(--color-blue)]' : ''}`}
              data-testid={isNext ? 'step-next' : isDone ? 'step-done' : 'step'}
            >
              <span
                className={`grid size-7 flex-none place-items-center border-2 bg-white text-sm font-extrabold ${mark}`}
              >
                {isDone ? <Icon name="check" /> : index + 1}
              </span>
              <div className="min-w-0 flex-1">
                {isNext && (
                  <span className="block text-xs font-extrabold tracking-[0.07em] text-blue uppercase">
                    Up next
                  </span>
                )}
                <Link
                  href={at(view.state, stepPage(project.slug, index + 1))}
                  className={`font-bold after:absolute after:inset-0 hover:underline ${isNext ? 'text-[19px]' : 'text-[17px]'} ${isDone ? 'text-muted' : ''}`}
                >
                  {step.workshop && <Icon name="calendar" className="mr-1.5 text-red" />}
                  {step.title}
                </Link>
                {step.workshop && !isDone && (
                  <span className="block text-[15px] font-semibold" data-testid="workshop-day">
                    {eventDayLabel(step.workshop)}, or the recording
                  </span>
                )}
                {isNext && (
                  <span
                    className="mt-2.5 flex w-fit items-center gap-1.5 bg-red px-3.5 py-1.5 text-[15px] font-bold text-white"
                    aria-hidden="true"
                  >
                    Start <Icon name="right" />
                  </span>
                )}
              </div>
              <span className="flex-none pt-[3px] text-sm text-muted">
                {isDone ? 'Done' : minutesLabel(step.minutes)}
              </span>
            </li>
          )
        })}
      </ol>
    </Block>
  )
}

/**
 * A collab's tasks: each with who has it, or "Open", and whether it is done. A member takes an
 * open one, and marks their own done.
 */
function Tasks({
  view,
  project,
  isMember,
}: {
  view: View
  project: ProjectView
  isMember: boolean
}) {
  return (
    <Block title="Tasks" testId="tasks">
      <ul className="border-2 border-ink bg-paper">
        {project.tasks.map((task) => {
          const isMine = task.mine && !task.done && isMember
          return (
            <li
              key={task.title}
              className={`flex items-start gap-3.5 border-line px-4 py-3.5 not-first:border-t ${isMine ? 'bg-blue-tint shadow-[inset_6px_0_0_var(--color-blue)]' : ''}`}
              data-testid={task.done ? 'task-done' : task.who ? 'task' : 'task-open'}
            >
              <span
                className={`grid size-7 flex-none place-items-center border-2 bg-white ${task.done ? 'border-blue text-blue' : 'border-[#9a9b9f]'}`}
              >
                {task.done && <Icon name="check" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className={`text-[17px] font-bold ${task.done ? 'text-muted' : ''}`}>
                  {task.title}
                </p>
                <p className="text-[15px] text-muted">
                  {task.who ? (
                    <Link
                      href={at(view.state, personPage(task.who.id, view.me.id))}
                      className="hover:underline"
                    >
                      {task.mine ? 'You' : task.who.name}
                    </Link>
                  ) : (
                    <span className="text-xs font-extrabold tracking-[0.07em] text-red uppercase">
                      Open
                    </span>
                  )}
                  {task.done && ' · Done'}
                </p>
                {isMember && !task.who && (
                  <Act className={`${button.small} mt-2.5`} testId="take-task">
                    Take this task
                  </Act>
                )}
                {isMine && (
                  <Act className={`${button.small} mt-2.5`} testId="task-mark-done">
                    <Icon name="check" /> Mark done
                  </Act>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </Block>
  )
}
