import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { Marks, NOT_BLANK } from '@/components/form'
import { EventMark } from '@/components/group-cards'
import { MoreAnswers } from '@/components/profile'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { AdminFields, ContentBlocks, Notice, noticeOf, SaveBar } from '@/components/manage-form'
import {
  Block,
  button,
  Crumb,
  Empty,
  ExternalMark,
  HiddenBadge,
  PageHead,
  quietAction,
  textLink,
} from '@/components/ui'
import { getManaged, listReports, type ManagedGroup } from '@/data/manage'
import { listApplications, listMembers } from '@/data/memberships'
import { channelNameOf, discordFor, discordLink } from '@/lib/discord'
import { dayOf, eventDayLabel, firstNameOf, minutesLabel } from '@/lib/format'
import { hasSteps, isProject, isTeam } from '@/lib/kinds'
import { groupPath, profilePath } from '@/lib/links'
import { fieldsOf, LINE_MAX, NEW_TASK, projectSettingsOf, taskField } from '@/lib/manage'
import { HOURS } from '@/lib/profile'
import { requireInHub } from '@/lib/session'
import { stateName } from '@/lib/zip'
import {
  acceptApplication,
  addTaskOf,
  deleteGroup,
  endManaged,
  makeMember,
  moveStepDown,
  moveStepUp,
  openStep,
  rejectApplication,
  removeMemberOf,
  removeTaskOf,
  reopenManaged,
  saveManage,
  undoApplication,
} from './actions'

// Manage (the project ",create hub v2", Spec 14.1): the one page of whoever manages a project,
// a team or a vacancy (its lead; a project's creator and its team's lead; a community's
// creator; admins). Top to bottom: the applications; the members, each but the lead with
// Remove, and beside a team's trial team member "Make team member"; what the group's pages
// show, first what everyone reads, then what is kept for members; a quest's steps as a list,
// and the reports its members sent; a collab's tasks, to add, change, give to a member and
// reopen; "End project", or the way back for one that has ended; and for admins alone the
// lead, the page's address, of a project whether it is listed, its place among the
// recommended ones and Template, and the way out of the hub. A quest nobody joins has no
// members to list, and stays in the hub. Anybody else finds nothing here.
//
// The whole page is one form with one Save at its foot. Every other button in it (a step's
// arrows, its line, "Add a step", "Add task", a task's Remove, "Make team member", "End
// project") saves too before doing its part (./actions.ts), so that no button takes typed
// text away. A step's own texts are in a form of its own, behind its line.
//
// First come the applications that wait, with Accept and Reject, and the decided ones with
// Undo: buttons of this form like the arrows. Each shows what its applicant wrote: their
// answers under the questions as they were asked, or the one text; a decided one behind
// "Application". What anybody joins and a quest nobody joins take none.
//
// Discord: the members who have connected it are marked; Admin names the channel the
// group has, and takes the link or id of one that exists already to use in its place
// (lib/discord.ts). Why a form came back stands where its fields are: at the top for the
// content, in Admin for what admins set, where the page then opens.

// What goes with a group that is removed: the status line beside the button, after its name.
// A quest nobody joins is not removed (rule 11).
function lostWith({ kind, byApplication }: ManagedGroup): string {
  if (kind === 'vacancy') return 'with its applications.'
  const people = byApplication ? 'members and applications' : 'members'
  if (isProject(kind)) return `with its ${kind === 'quest' ? 'steps' : 'tasks'} and ${people}.`
  return `with its ${people} and its projects.`
}

export default async function ManagePage({ params, searchParams }: PageProps<'/manage/[slug]'>) {
  const person = await requireInHub()
  const group = await getManaged(person, { slug: (await params).slug })
  if (!group) notFound()
  const { error, saved } = await searchParams
  // Why the form came back: the content's reason at the top, what admins set in Admin.
  const notices = [error]
    .flat()
    .map((one) => noticeOf(one, group))
    .filter((notice) => notice !== null)
  const atTop = error === 'content'
  // A vacancy has applicants and no members; whom a quest nobody joins enrolls is in it (rule 7).
  const members =
    group.kind === 'vacancy' || group.enrolls !== null ? null : await listMembers(person, group.id)
  const applications = group.byApplication ? await listApplications(person, group.id) : null
  const reports = hasSteps(group.kind) ? await listReports(person, group.id) : null
  const fields = fieldsOf(group)
  // What admins set of a project: Template, and of one that is no team's its listing too.
  const has = person.isAdmin ? projectSettingsOf(group) : null
  const project = has
    ? {
        template: group.template,
        ...(has === 'all' && { listed: group.listed, recommended: group.recommended }),
      }
    : undefined
  const settings: Record<string, string | number | boolean | null> = person.isAdmin
    ? { slug: group.slug, leadEmail: group.leadEmail, hidden: group.hidden, ...project }
    : {}
  // A collab's tasks change while it runs (rule 45).
  const tasks = group.kind === 'collab' && !group.ended ? group.tasks : null
  const taskMarks = (tasks ?? []).flatMap((task) => [
    [taskField(task.id, 'title'), task.title],
    [taskField(task.id, 'assigneeId'), task.assigneeId],
    [taskField(task.id, 'done'), task.done],
  ])
  const hasDiscord = discordFor(group)
  const channel = hasDiscord && person.isAdmin ? <Channel group={group} /> : null
  // A project of its own is ended, and reopened (rule 35): not a quest nobody joins, nor a template.
  const ends = isProject(group.kind) && group.enrolls === null && !group.template

  return (
    <HubFrame person={person}>
      <Crumb href={groupPath(group)}>{group.name}</Crumb>
      <PageHead
        tool
        eyebrow="Manage"
        title={group.name}
        badge={<HiddenBadge hidden={group.hidden} />}
      />
      <form action={saveManage} data-testid="manage-form">
        <input type="hidden" name="group" value={group.id} />
        {/* The first button of a form is what Enter in a field presses: Save, not a step's line. */}
        <button className="sr-only" tabIndex={-1} aria-hidden="true" />
        <Marks
          of={{
            ...Object.fromEntries(fields.map((field) => [field, group[field]])),
            ...Object.fromEntries(taskMarks),
            ...settings,
          }}
        />
        {atTop && <Notice>{notices[0]}</Notice>}

        {applications && (
          <Applications
            applications={applications.filter(({ user }) => user.id !== group.leadId)}
          />
        )}

        {members && (
          <Block title="Members" id="members" testId="manage-members">
            {members.length > 0 ? (
              <Members
                members={members}
                leadId={group.leadId}
                showDiscord={hasDiscord}
                isTeam={isTeam(group.kind)}
              />
            ) : (
              <Empty testId="no-members">No members yet.</Empty>
            )}
          </Block>
        )}

        <ContentBlocks group={group} />

        {hasSteps(group.kind) && <Steps group={group} />}
        {reports && reports.length > 0 && <Reports reports={reports} />}
        {tasks && <Tasks tasks={tasks} members={members ?? []} />}

        {ends && (
          <section id="end" className="mt-9 scroll-mt-24" data-testid="manage-end">
            {group.ended ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <button formAction={reopenManaged} className={button.tool} data-testid="reopen">
                  Reopen project
                </button>
                <p className="text-[15px] text-muted" data-testid="ended">
                  {group.ended === 'done' ? 'Done' : 'Cancelled'}: it is among the past projects.
                </p>
              </div>
            ) : (
              <details data-testid="end">
                <summary className={quietAction}>End project</summary>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button
                    formAction={endManaged.bind(null, 'done')}
                    className={button.tool}
                    data-testid="end-done"
                  >
                    Set to Done
                  </button>
                  <button
                    formAction={endManaged.bind(null, 'cancelled')}
                    className={button.danger}
                    data-testid="end-cancelled"
                  >
                    Set to Cancelled
                  </button>
                  <p className="text-[15px] text-muted">
                    It moves to Past projects. Nothing is deleted.
                  </p>
                </div>
              </details>
            )}
          </section>
        )}

        {person.isAdmin && (
          <Block title="Admin" id="admin" testId="admin">
            {!atTop && notices.map((notice) => <Notice key={notice}>{notice}</Notice>)}
            <AdminFields
              group={group}
              leadEmail={group.leadEmail ?? ''}
              slug={group.slug}
              discord={channel}
              project={project}
              hidden={group.hidden}
            />
            {group.enrolls === null && (
              <details className="mt-5" data-testid="remove">
                <summary className={`${quietAction} text-red`}>Remove from the hub</summary>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <button
                    formAction={deleteGroup}
                    formNoValidate
                    className={button.danger}
                    data-testid="remove-confirm"
                  >
                    Remove
                  </button>
                  <p className="text-[15px] text-muted" data-testid="remove-what">
                    {group.name}, {lostWith(group)}
                  </p>
                </div>
              </details>
            )}
          </Block>
        )}

        <SaveBar>
          <button className={button.ink} data-testid="save">
            Save
          </button>
          {saved && notices.length === 0 && (
            <p role="status" className="font-bold" data-testid="saved">
              <Icon name="check" className="text-blue" /> Saved
            </p>
          )}
        </SaveBar>
      </form>
    </HubFrame>
  )
}

/**
 * What stands above the field "Discord channel" in Admin: the channel the group has, and what
 * the field is for.
 */
function Channel({ group }: { group: ManagedGroup }) {
  const id = group.discordChannelId
  return (
    <>
      {id ? (
        <>
          Now{' '}
          <a
            href={discordLink(id)}
            target="_blank"
            rel="noopener noreferrer"
            className={textLink}
            data-testid="channel-now"
          >
            <Suspense fallback={UNNAMED}>
              <ChannelName id={id} />
            </Suspense>
            <ExternalMark />
          </a>
          .
        </>
      ) : (
        <>None yet: the bot makes a role and a private channel when you save.</>
      )}{' '}
      Fill this in only to use a channel that exists already instead: its link or ID.
    </>
  )
}

const UNNAMED = 'this channel'

/**
 * The channel by its name on the server. Discord is asked for it while the page is on its
 * way already: the name follows when Discord has answered, and stays away when it does not.
 */
async function ChannelName({ id }: { id: string }) {
  const name = await channelNameOf(id)
  return name ? `#${name}` : UNNAMED
}

/**
 * The steps as a list (Spec 14.1), an event with its calendar mark: each line opens the step's
 * form; the arrows move it; below, a new one. All of them buttons of Manage's form, which save
 * it first.
 */
function Steps({ group }: { group: ManagedGroup }) {
  const last = group.steps.length - 1
  return (
    <Block title="Steps" id="steps" testId="manage-steps">
      {group.steps.length > 0 && (
        <ol className="mb-4 border-2 border-ink bg-paper">
          {group.steps.map((step, index) => (
            <li
              key={step.id}
              className="relative flex items-center gap-3.5 border-line px-4 py-3 not-first:border-t"
              data-testid="manage-step"
            >
              <span className="grid size-7 flex-none place-items-center border-2 border-line-strong bg-paper text-sm font-extrabold text-muted">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <button
                  formAction={openStep.bind(null, step.id)}
                  className="cursor-pointer text-left text-[17px] font-bold after:absolute after:inset-0 hover:underline"
                  data-testid="open-step"
                >
                  {step.isEvent && <EventMark />}
                  {step.title}
                </button>
                <StepFacts step={step} />
              </div>
              <div className="relative flex flex-none gap-1.5">
                <Move action={moveStepUp} step={step.id} off={index === 0} up />
                <Move action={moveStepDown} step={step.id} off={index === last} />
              </div>
            </li>
          ))}
        </ol>
      )}
      <button formAction={openStep.bind(null, '')} className={button.tool} data-testid="add-step">
        Add a step
      </button>
    </Block>
  )
}

/**
 * Below a step's title in Manage: an event's day, or "Past event" once it has passed, which
 * its lead then changes or removes (the revamp's Spec 5); the minutes it takes.
 */
function StepFacts({ step }: { step: ManagedGroup['steps'][number] }) {
  const day = step.isEvent && step.day ? (step.past ? 'Past event' : eventDayLabel(step.day)) : null
  const minutes = step.minutes !== null ? minutesLabel(step.minutes) : null
  if (!day && !minutes) return null
  return (
    <span className="block text-sm text-muted" data-testid="step-facts">
      {day && (
        <span className={step.past ? 'font-bold text-ink' : undefined}>
          {day}
          {minutes && ' · '}
        </span>
      )}
      {minutes}
    </span>
  )
}

/** A step's way one place up or down; at the end of the list it is there and does nothing. */
function Move({
  action,
  step,
  off,
  up = false,
}: {
  action: (step: string, formData: FormData) => Promise<void>
  step: string
  off: boolean
  up?: boolean
}) {
  return (
    <button
      // Bound: React takes a button's own name for the action it names.
      formAction={action.bind(null, step)}
      disabled={off}
      className={`${button.tool} disabled:cursor-default disabled:opacity-25 disabled:hover:bg-paper`}
      aria-label={up ? 'Move up' : 'Move down'}
      data-testid={up ? 'move-up' : 'move-down'}
    >
      <Icon name={up ? 'up' : 'down'} />
    </button>
  )
}

const FIELD =
  'border-2 border-ink bg-paper px-3 py-2 leading-[1.45] focus:border-blue focus:outline-none'

type Member = NonNullable<Awaited<ReturnType<typeof listMembers>>>[number]

/**
 * A collab's tasks (Spec 14.1; rule 45), fields of Manage's form: each with its title, whose
 * it is (one of the project's members, or open), whether it is done (unticked: open again),
 * and Remove; below them the fields of a new one, which "Add task" saves like every button.
 */
function Tasks({ tasks, members }: { tasks: ManagedGroup['tasks']; members: Member[] }) {
  const whose = (name: string, value: string | null, label: string) => (
    <select
      name={name}
      defaultValue={value ?? ''}
      aria-label={label}
      className={`${FIELD} min-w-0 cursor-pointer sm:w-[200px]`}
      data-testid="task-assignee"
    >
      <option value="">Open</option>
      {members.map((member) => (
        <option key={member.id} value={member.id}>
          {member.name}
        </option>
      ))}
    </select>
  )
  return (
    <Block title="Tasks" id="tasks" testId="manage-tasks">
      {tasks.length > 0 && (
        <ul className="mb-4 border-2 border-ink bg-paper">
          {tasks.map((task) => (
            <li
              key={task.id}
              className="flex flex-col gap-2.5 border-line px-4 py-3 not-first:border-t sm:flex-row sm:items-center"
              data-testid="manage-task"
            >
              <input
                name={taskField(task.id, 'title')}
                defaultValue={task.title}
                aria-label="Task"
                required
                pattern={NOT_BLANK}
                maxLength={LINE_MAX}
                className={`${FIELD} min-w-0 flex-1`}
                data-testid="task-title"
              />
              {whose(taskField(task.id, 'assigneeId'), task.assigneeId, 'Whose it is')}
              <div className="flex flex-none items-center justify-between gap-4">
                <label className="flex cursor-pointer items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    name={taskField(task.id, 'done')}
                    defaultChecked={task.done}
                    className="size-5 flex-none accent-ink"
                    data-testid="task-done"
                  />
                  Done
                </label>
                <button
                  formAction={removeTaskOf.bind(null, task.id)}
                  formNoValidate
                  className={quietAction}
                  data-testid="remove-task"
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <input
          name={NEW_TASK.title}
          aria-label="New task"
          placeholder="New task"
          maxLength={LINE_MAX}
          className={`${FIELD} min-w-0 flex-1`}
          data-testid="new-task"
        />
        {whose(NEW_TASK.assigneeId, null, 'Whose the new task is')}
        <button formAction={addTaskOf} className={`${button.tool} min-h-11`} data-testid="add-task">
          Add task
        </button>
      </div>
    </Block>
  )
}

type ReportRows = NonNullable<Awaited<ReturnType<typeof listReports>>>

/**
 * What a quest's members reported back (Spec 14.2; rule 46): each step that asks for a
 * report, with its question and how many came in; the reports open behind it, newest first,
 * each with who sent it and when.
 */
function Reports({ reports }: { reports: ReportRows }) {
  return (
    <Block title="Reports" id="reports" testId="manage-reports">
      <ul className="border-2 border-ink bg-paper">
        {reports.map((step) => (
          <li
            key={step.id}
            className="border-line px-4 py-3 not-first:border-t"
            data-testid="step-reports"
          >
            <details open={step.reports.length > 0 && reports.length === 1}>
              <summary className="cursor-pointer">
                <span className="text-[17px] font-bold">{step.title}</span>{' '}
                <span className="text-[15px] text-muted" data-testid="report-count">
                  · {step.reports.length === 1 ? '1 report' : `${step.reports.length} reports`}
                </span>
              </summary>
              {step.reportQuestion && <p className="mt-2 font-bold">{step.reportQuestion}</p>}
              {step.reports.map(({ user, doneAt, report }) => (
                <div
                  key={user.id}
                  className="mt-3 border-l-4 border-line pl-3"
                  data-testid="report"
                >
                  <p className="text-[15px] text-muted">
                    <Link href={profilePath(user.id)} className={`${textLink} text-ink`}>
                      {user.name}
                    </Link>
                    {`, ${dayOf(doneAt)}`}
                  </p>
                  <p className="whitespace-pre-line">{report}</p>
                </div>
              ))}
            </details>
          </li>
        ))}
      </ul>
    </Block>
  )
}

/**
 * The members (Spec 14.1), each with whether they have connected Discord, and Remove (rule
 * 19): it opens the button that removes them, a button of Manage's form like Undo. Beside the
 * lead there is none: an admin names another lead first. A team's trial team member is named
 * as one, with "Make team member" (rule 44): a team's trial has no end of its own.
 */
function Members({
  members,
  leadId,
  showDiscord,
  isTeam,
}: {
  members: Member[]
  leadId: string | null
  showDiscord: boolean
  isTeam: boolean
}) {
  return (
    <ul className="border-2 border-ink bg-paper">
      {members.map((member) => (
        <li
          key={member.id}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 border-line px-4 py-2.5 not-first:border-t"
          data-testid="manage-member"
        >
          <span>
            <Link href={profilePath(member.id)} className="font-bold hover:underline">
              {member.name}
            </Link>
            {member.id === leadId && <span className="text-muted"> · lead</span>}
            {isTeam && member.trial && (
              <span className="text-muted" data-testid="member-trial">
                {' '}
                · trial team member
              </span>
            )}
            {showDiscord && member.discord && (
              <span className="text-muted" data-testid="member-discord">
                {' '}
                · Discord
              </span>
            )}
          </span>
          <span className="ml-auto flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
            {isTeam && member.trial && (
              <button
                formAction={makeMember.bind(null, member.id)}
                className={button.tool}
                data-testid="make-member"
              >
                Make team member
              </button>
            )}
            {member.id !== leadId && (
              <details className="text-right" data-testid="remove-member">
                <summary className={quietAction}>Remove</summary>
                <button
                  formAction={removeMemberOf.bind(null, member.id)}
                  className={`${button.danger} mt-2`}
                  data-testid="remove-member-confirm"
                >
                  Remove {member.name}
                </button>
              </details>
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}

type ApplicationRows = NonNullable<Awaited<ReturnType<typeof listApplications>>>

/**
 * The applications (Spec 17, 18): those that wait, oldest first, each with what the applicant
 * wrote and what a lead reviews of them, Accept and Reject; below, the decided ones, newest
 * first, with Undo, which makes one wait again, and what they wrote behind "Application" (a
 * call follows an accepted vacancy). The lead's own membership is none of them.
 */
function Applications({ applications }: { applications: ApplicationRows }) {
  const waiting = applications.filter(({ status }) => status === 'pending')
  const decided = applications
    .filter(({ status, decidedAt }) => status !== 'pending' && decidedAt)
    .sort((a, b) => Number(b.decidedAt) - Number(a.decidedAt))
  return (
    <Block title="Applications" id="applications" testId="applications">
      {waiting.length > 0 ? (
        <ul className="flex flex-col gap-4">
          {waiting.map((application) => (
            <Waiting key={application.id} application={application} />
          ))}
        </ul>
      ) : (
        <Empty testId="no-applications">No applications waiting.</Empty>
      )}
      {decided.length > 0 && (
        <>
          <h3 className="mt-6 mb-2 text-lg font-extrabold">Decided</h3>
          <ul className="border-2 border-ink bg-paper" data-testid="decided">
            {decided.map((application) => (
              <li
                key={application.id}
                className="border-line px-4 py-2.5 not-first:border-t"
                data-testid="decided-application"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link
                    href={profilePath(application.user.id)}
                    className="font-bold hover:underline"
                  >
                    {application.user.name}
                  </Link>
                  <span className="text-[15px] text-muted">
                    {application.status === 'member' ? 'Accepted' : 'Rejected'}
                    {application.decidedBy && ` by ${application.decidedBy.name}`}
                    {application.decidedAt && `, ${dayOf(application.decidedAt)}`}
                  </span>
                  <button
                    formAction={undoApplication.bind(null, application.id)}
                    className={`${quietAction} ml-auto`}
                    data-testid="undo-decision"
                  >
                    Undo
                  </button>
                </div>
                {(application.answers.length > 0 || application.applicationText) && (
                  <details data-testid="decided-written">
                    <summary className={`${quietAction} text-muted`}>Application</summary>
                    <div className="mt-2">
                      <Written application={application} />
                    </div>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </Block>
  )
}

/** What an applicant wrote: their answers, each under its question, or the one text. */
function Written({ application }: { application: ApplicationRows[number] }) {
  return (
    <>
      {application.answers.map(({ question, answer }) => (
        <div key={question} className="mb-3" data-testid="application-answer">
          <p className="font-bold">{question}</p>
          <p className="whitespace-pre-line">{answer || '–'}</p>
        </div>
      ))}
      {application.applicationText && (
        <p className="mb-3 whitespace-pre-line" data-testid="application-text">
          {application.applicationText}
        </p>
      )}
    </>
  )
}

/** An application that waits: who, from where, how many hours, what they wrote. */
function Waiting({ application }: { application: ApplicationRows[number] }) {
  const { user } = application
  const facts = [
    user.state && stateName(user.state),
    user.hours && `${HOURS[user.hours]} a week`,
    `applied ${dayOf(application.createdAt)}`,
  ].filter(Boolean)
  return (
    <li className="border-2 border-ink bg-paper p-[18px] sm:p-6" data-testid="application">
      <p className="text-[19px] font-extrabold">
        <Link href={profilePath(user.id)} className={textLink}>
          {user.name}
        </Link>
      </p>
      <p className="mb-3 text-[15px] text-muted">{facts.join(' · ')}</p>
      <Written application={application} />
      {(user.about || user.whyAiRisk || user.wantedWork) && (
        <div className="mb-4 border-l-4 border-line pl-3 text-[15px]">
          {user.about && (
            <>
              <p className="font-bold">About</p>
              <p className="whitespace-pre-line">{user.about}</p>
            </>
          )}
          <MoreAnswers person={user} first={firstNameOf(user.name)} />
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          formAction={acceptApplication.bind(null, application.id)}
          className={button.ink}
          data-testid="accept"
        >
          Accept
        </button>
        <button
          formAction={rejectApplication.bind(null, application.id)}
          className={button.tool}
          data-testid="reject"
        >
          Reject
        </button>
      </div>
    </li>
  )
}
