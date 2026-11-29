import Link from 'next/link'
import { GroupCard } from '@/components/group-card'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { TaskCount } from '@/components/messages/discussion'
import { MessageLink } from '@/components/person'
import {
  Badge,
  Block,
  button,
  Crumb,
  Folded,
  Grid,
  MetaItem,
  MetaList,
  PageHead,
  textLink,
} from '@/components/ui'
import { initialsOf, membersLabel, milesLabel, weekdayLabel } from '@/lib/format'
import {
  askPage,
  at,
  groupPage,
  messagesPage,
  personPage,
  PROJECTS,
  taskPage,
  TEAMS,
} from '@/lib/links'
import {
  GROUPS,
  milesBetween,
  person,
  placeOf,
  RALLY_TASKS,
  type Group,
  type Task,
  type View,
} from '@/world'

/**
 * A team's or a project's page, as on `main` (its components/team-view.tsx, project-view.tsx),
 * with what messaging adds (Spec 14–16) and little else: for a member "Open channel", a link
 * without any of the channel's messages, as the page's action; for anyone else "Ask a
 * question" beside the way in, where there is a lead; a count on each task that has a
 * discussion; "Message" beside each member. No Discord.
 */
export function GroupPage({ view, group }: { view: View; group: Group }) {
  const { state, me } = view
  const inside = group.members.includes(me.id)
  const isTeam = group.kind === 'team'
  const team = GROUPS.find((each) => each.slug === group.team)
  const lead = group.lead ? person(group.lead) : null
  const projects = GROUPS.filter((each) => each.team === group.slug)
  const about = (
    <div className="prose">
      {group.description.split('\n\n').map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
    </div>
  )
  return (
    <HubFrame view={view} tab={isTeam ? 'teams' : 'projects'} wide={isTeam}>
      <Crumb href={at(state, team ? groupPage(team) : isTeam ? TEAMS : PROJECTS)}>
        {team ? team.name : isTeam ? 'Teams' : 'Projects'}
      </Crumb>
      <PageHead
        title={group.name}
        badge={
          <>
            {isTeam && (
              <Badge tone="ink" testId="status">
                Established
              </Badge>
            )}
            {inside && (
              <Badge icon="check">
                {isTeam ? (group.lead === me.id ? 'Lead' : 'Team member') : 'Joined'}
              </Badge>
            )}
          </>
        }
        action={
          inside ? (
            <Link
              href={at(state, messagesPage(group.slug))}
              className={`${button.secondary} min-w-[150px]`}
              data-testid="open-channel"
            >
              <Icon name="message" /> Open channel
            </Link>
          ) : (
            <div className="flex flex-wrap gap-3">
              {team ? (
                <Link
                  href={at(state, groupPage(team))}
                  className={`${button.primary} min-w-[150px]`}
                  data-testid="join-team"
                >
                  Join the team first
                </Link>
              ) : (
                <button
                  type="button"
                  className={`${button.primary} min-w-[150px]`}
                  data-testid="join"
                >
                  Join
                </button>
              )}
              {lead && (
                <Link
                  href={at(state, askPage(group))}
                  className={button.secondary}
                  data-testid="ask"
                >
                  Ask a question
                </Link>
              )}
            </div>
          )
        }
      >
        <MetaList>
          <MetaItem>{group.what}</MetaItem>
          {group.town && (
            <MetaItem icon="pin">
              {placeOf(group.town)} · {milesLabel(milesBetween(me.town, group.town))}
            </MetaItem>
          )}
          {group.time && <MetaItem icon="clock">{group.time}</MetaItem>}
          {team && (
            <MetaItem icon="users">
              <Link href={at(state, groupPage(team))} className={textLink}>
                {team.name}
              </Link>
            </MetaItem>
          )}
          {lead && (
            <MetaItem icon="user">
              Led by{' '}
              <Link
                href={at(state, personPage(lead.id, me.id))}
                className={textLink}
                data-testid="lead"
              >
                {lead.name}
              </Link>
            </MetaItem>
          )}
          {!team && (
            <MetaItem icon="users">{membersLabel(group.count ?? group.members.length)}</MetaItem>
          )}
        </MetaList>
      </PageHead>

      {isTeam && inside ? (
        <Folded title={`About ${group.name}`}>{about}</Folded>
      ) : (
        <div data-testid="about">{about}</div>
      )}

      {group.slug === 'raleigh-rally' && <Tasks view={view} group={group} inside={inside} />}

      {projects.length > 0 && (
        <Block title="Projects" testId="projects">
          <Grid>
            {projects.map((project) => (
              <GroupCard key={project.slug} view={view} group={project} ofTeam />
            ))}
          </Grid>
        </Block>
      )}

      {!group.oneClick && (
        <Block title="Members" testId="members">
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-x-6 gap-y-1 text-[15px]">
            {group.members.map(person).map((member) => (
              <li key={member.id} className="flex min-h-10 items-center gap-2">
                <span
                  className="grid size-[26px] flex-none place-items-center rounded-full border border-line bg-paper text-[11px] font-extrabold"
                  aria-hidden="true"
                >
                  {initialsOf(member.name)}
                </span>
                <span className="min-w-0 flex-1 sm:flex-none">
                  <Link href={at(state, personPage(member.id, me.id))} className="hover:underline">
                    {member.name}
                  </Link>
                  {member.id === group.lead && <span className="text-muted"> · lead</span>}
                </span>
                {member.id !== me.id && (
                  <MessageLink
                    state={state}
                    person={member}
                    className="grid size-10 flex-none place-items-center rounded-full text-lg text-blue hover:bg-blue-tint"
                  />
                )}
              </li>
            ))}
          </ul>
        </Block>
      )}
    </HubFrame>
  )
}

/**
 * The rally's tasks, as on `main`: each with who has it, or "Open", and whether it is done or
 * else the day it is due; a member's own that is not done stands out. New: for the project's
 * members, a count on each task whose discussion has messages (Spec 15).
 */
function Tasks({ view, group, inside }: { view: View; group: Group; inside: boolean }) {
  return (
    <Block title="Tasks" id="tasks" testId="tasks">
      <ul className="panel overflow-hidden">
        {RALLY_TASKS.map((task) => {
          const toDo = task.who === view.me.id && !task.done
          return (
            <li
              key={task.slug}
              className={`relative flex items-start gap-3.5 border-line px-4 py-3.5 not-first:border-t ${toDo ? 'bg-blue-tint shadow-[inset_6px_0_0_var(--color-blue)]' : ''}`}
              data-testid={task.done ? 'task-done' : task.who ? 'task' : 'task-open'}
            >
              <span
                className={`grid size-7 flex-none place-items-center rounded-full border-2 bg-paper ${task.done ? 'border-ink text-ink' : 'border-line-strong'}`}
              >
                {task.done && <Icon name="check" />}
              </span>
              <div className="min-w-0 flex-1">
                <Link
                  href={at(view.state, taskPage(group.slug, task.slug))}
                  className={`text-[17px] font-bold after:absolute after:inset-0 hover:underline ${task.done ? 'text-muted' : ''}`}
                >
                  {task.title}
                </Link>
                <TaskFacts task={task} me={view.me.id} />
              </div>
              {inside && <TaskCount view={view} project={group.slug} task={task.slug} />}
            </li>
          )
        })}
      </ul>
    </Block>
  )
}

/** Below a task's title: who has it ("You", their name, or "Open"), and done or the day it is due. */
function TaskFacts({ task, me }: { task: Task; me: string }) {
  return (
    <p className="text-[15px] text-muted">
      {task.who ? (
        task.who === me ? (
          'You'
        ) : (
          person(task.who).name
        )
      ) : (
        <span className="text-xs font-extrabold tracking-[0.07em] text-red uppercase">Open</span>
      )}
      {task.done ? ' · Done' : task.due && ` · Due ${weekdayLabel(task.due)}`}
    </p>
  )
}
