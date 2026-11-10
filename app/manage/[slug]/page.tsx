import { notFound } from 'next/navigation'
import { Marks, NOT_BLANK, TextArea, TextField } from '@/components/form'
import { MemberList } from '@/components/group-view'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import Link from 'next/link'
import {
  Block,
  button,
  Crumb,
  Empty,
  HiddenBadge,
  MarkdownLink,
  PageHead,
  quietAction,
  textLink,
} from '@/components/ui'
import { getManaged, type ManagedGroup } from '@/data/manage'
import { listApplications, listMembers } from '@/data/memberships'
import type { GroupKind } from '@/generated/prisma/client'
import { discordOn } from '@/lib/discord'
import { minutesLabel } from '@/lib/format'
import { groupPath } from '@/lib/links'
import { HOURS } from '@/lib/profile'
import { stateName } from '@/lib/zip'
import {
  FIELDS,
  FOR_MEMBERS,
  hasLead,
  hasSteps,
  LINE_MAX,
  NAME_MAX,
  SLUG_MAX,
  TEXT_MAX,
  URL_MAX,
  type ContentField,
} from '@/lib/manage'
import { requireOnboarded } from '@/lib/session'
import {
  acceptApplication,
  deleteGroup,
  moveStepDown,
  moveStepUp,
  openStep,
  rejectApplication,
  saveManage,
  undoApplication,
} from './actions'

// Manage (Spec 18): the one page of a group's lead and of admins, for a stream, a local group,
// Quick actions and a vacancy. Top to bottom: the members; what the group's pages show, first
// what everyone reads, then what is kept for members; the steps as a list; and for admins
// alone the lead, the page's address and the way out of the hub (Spec 15). Anybody else finds
// nothing here.
//
// The whole page is one form with one Save at its foot. Every other button in it (a step's
// arrows, its line, "Add a step") saves too before doing its part (./actions.ts), so that no
// button takes typed text away. A step's own texts are in a form of its own, behind its line.
//
// First come the applications that wait, with Accept and Reject, and the decided ones with
// Undo: buttons of this form like the arrows (Spec 18). Quick actions takes no applications.
//
// Discord (Spec 23): the members who have connected it are marked; admins tie an existing
// channel of the server to a stream or a local group by its id or link (lib/discord.ts).

const NOTICES: Record<string, string> = {
  content: 'Check the name, the ZIP code and the link.',
  invalid: 'Check the address and the lead’s email.',
  'unknown-lead': 'Nobody has signed up with that email.',
  'address-taken': 'Another page has that address.',
  'unknown-channel': 'The server has no such channel.',
  discord: 'Discord did not answer. Try again.',
}

const LABELS: Record<ContentField, string> = {
  name: 'Name',
  commitment: 'Commitment',
  place: 'Where',
  zip: 'ZIP code',
  meetingLine: 'Next meeting',
  lumaUrl: 'Luma link',
  description: 'Description',
  expectations: 'Expectations',
  instructions: 'Instructions',
  resources: 'Resources',
}
// A local group has a rhythm and a place where a stream has a commitment and a where (Spec 12).
const LOCAL_LABELS: Partial<Record<ContentField, string>> = {
  commitment: 'Meeting rhythm',
  place: 'Place',
}
const ROWS: Partial<Record<ContentField, number>> = { description: 8 }

const isForMembers = (field: ContentField) => FOR_MEMBERS.includes(field)

// What goes with a group that is removed: the status line beside the button, after its name.
const LOST: Record<GroupKind, string> = {
  stream: 'with its steps, members and applications.',
  quick_actions: 'with its steps and members.',
  local_group: 'with its members and applications.',
  vacancy: 'with its applications.',
}

export default async function ManagePage({ params, searchParams }: PageProps<'/manage/[slug]'>) {
  const person = await requireOnboarded()
  const group = await getManaged(person, { slug: (await params).slug })
  if (!group) notFound()
  const { error, saved } = await searchParams
  const notice = typeof error === 'string' && Object.hasOwn(NOTICES, error) ? NOTICES[error] : null
  // A vacancy has applicants and no members (Spec 16).
  const members = group.kind === 'vacancy' ? null : await listMembers(person, group.id)
  const applications =
    group.kind === 'quick_actions' ? null : await listApplications(person, group.id)
  const fields = FIELDS[group.kind]
  const settings: Record<string, string | boolean | null> = person.isAdmin
    ? {
        slug: group.slug,
        leadEmail: group.leadEmail,
        hidden: group.hidden,
        discordChannel: group.discordChannelId,
      }
    : {}
  const hasDiscord = discordOn() && (group.kind === 'stream' || group.kind === 'local_group')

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
          of={{ ...Object.fromEntries(fields.map((field) => [field, group[field]])), ...settings }}
        />
        {notice && (
          <p role="status" className="border-l-4 border-red pl-3 font-bold" data-testid="notice">
            {notice}
          </p>
        )}

        {applications && (
          <Applications
            applications={applications.filter(({ user }) => user.id !== group.leadId)}
          />
        )}

        {members && (
          <Block title="Members" testId="manage-members">
            {members.length > 0 ? (
              <MemberList
                members={members}
                leadId={group.leadId ?? undefined}
                showDiscord={hasDiscord}
              />
            ) : (
              <Empty testId="no-members">No members yet.</Empty>
            )}
          </Block>
        )}

        <Block title="Content" testId="content">
          <Fields group={group} fields={fields.filter((field) => !isForMembers(field))} />
        </Block>
        {fields.some(isForMembers) && (
          <Block title="For members" testId="for-members">
            <Fields group={group} fields={fields.filter(isForMembers)} />
          </Block>
        )}

        {hasSteps(group.kind) && <Steps group={group} />}

        {person.isAdmin && (
          <Block title="Admin" id="admin" testId="admin">
            <div className="flex flex-col gap-5 border-2 border-ink bg-paper p-[18px] sm:p-6">
              {hasLead(group.kind) && (
                <TextField
                  name="leadEmail"
                  label="Lead’s email"
                  type="email"
                  defaultValue={group.leadEmail ?? ''}
                  maxLength={254}
                />
              )}
              <TextField
                name="slug"
                label="Address"
                before={groupPath({ kind: group.kind, slug: '' })}
                defaultValue={group.slug}
                required
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                maxLength={SLUG_MAX}
              />
              {hasDiscord && (
                <TextField
                  name="discordChannel"
                  label="Discord channel"
                  defaultValue={group.discordChannelId ?? ''}
                  maxLength={200}
                />
              )}
              <label className="flex cursor-pointer items-center gap-3 text-[17px] font-bold">
                <input
                  type="checkbox"
                  name="hidden"
                  defaultChecked={group.hidden}
                  className="size-5 accent-ink"
                  data-testid="hide"
                />
                Hide from volunteers
              </label>
            </div>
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
                  {group.name}, {LOST[group.kind]}
                </p>
              </div>
            </details>
          </Block>
        )}

        <div
          className="sticky bottom-0 mt-9 flex flex-wrap items-center gap-3 border-t-2 border-ink bg-paper py-3"
          data-testid="save-bar"
        >
          <button className={button.ink} data-testid="save">
            Save
          </button>
          {saved && !notice && (
            <p role="status" className="font-bold" data-testid="saved">
              <Icon name="check" className="text-blue" /> Saved
            </p>
          )}
          <span className="ml-auto">
            <MarkdownLink />
          </span>
        </div>
      </form>
    </HubFrame>
  )
}

/** A line each, the texts as markdown, in a card. */
function Fields({ group, fields }: { group: ManagedGroup; fields: ContentField[] }) {
  return (
    <div className="flex flex-col gap-5 border-2 border-ink bg-paper p-[18px] sm:p-6">
      {fields.map((field) => (
        <Field key={field} group={group} field={field} />
      ))}
    </div>
  )
}

function Field({ group, field }: { group: ManagedGroup; field: ContentField }) {
  const label = (group.kind === 'local_group' && LOCAL_LABELS[field]) || LABELS[field]
  const shared = { name: field, label, defaultValue: group[field] ?? '' }
  switch (field) {
    case 'name':
      return <TextField {...shared} required pattern={NOT_BLANK} maxLength={NAME_MAX} />
    case 'zip':
      return <TextField {...shared} required inputMode="numeric" pattern="\d{5}" maxLength={5} />
    case 'lumaUrl':
      return <TextField {...shared} type="url" pattern="https?://.+" maxLength={URL_MAX} />
    case 'commitment':
    case 'place':
    case 'meetingLine':
      return <TextField {...shared} maxLength={LINE_MAX} />
    default:
      return <TextArea {...shared} rows={ROWS[field]} maxLength={TEXT_MAX} />
  }
}

/**
 * The steps as a list (Spec 18): each line opens the step's form; the arrows move it; below,
 * a new one. All of them buttons of Manage's form, which save it first.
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
              <span className="grid size-7 flex-none place-items-center border-2 border-[#9a9b9f] bg-white text-sm font-extrabold text-muted">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <button
                  formAction={openStep.bind(null, step.id)}
                  className="cursor-pointer text-left text-[17px] font-bold after:absolute after:inset-0 hover:underline"
                  data-testid="open-step"
                >
                  {step.title}
                </button>
                {step.minutes !== null && (
                  <span className="block text-sm text-muted">{minutesLabel(step.minutes)}</span>
                )}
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
      className={`${button.tool} disabled:cursor-default disabled:opacity-25 disabled:hover:bg-white`}
      aria-label={up ? 'Move up' : 'Move down'}
      data-testid={up ? 'move-up' : 'move-down'}
    >
      <Icon name={up ? 'up' : 'down'} />
    </button>
  )
}

type ApplicationRows = NonNullable<Awaited<ReturnType<typeof listApplications>>>

const dayOf = (date: Date) =>
  date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })

/**
 * The applications (Spec 17, 18): those that wait, oldest first, each with what the applicant
 * wrote and what a lead reviews of them, Accept and Reject; below, the decided ones, newest
 * first, with Undo, which makes one wait again. The lead's own membership is none of them.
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
                className="flex flex-wrap items-center gap-x-3 gap-y-1 border-line px-4 py-2.5 not-first:border-t"
                data-testid="decided-application"
              >
                <Link href={`/p/${application.user.id}`} className="font-bold hover:underline">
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
              </li>
            ))}
          </ul>
        </>
      )}
    </Block>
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
        <Link href={`/p/${user.id}`} className={textLink}>
          {user.name}
        </Link>
      </p>
      <p className="mb-3 text-[15px] text-muted">{facts.join(' · ')}</p>
      {application.applicationText && (
        <p className="mb-3 whitespace-pre-line" data-testid="application-text">
          {application.applicationText}
        </p>
      )}
      {user.about && (
        <div className="mb-4 border-l-4 border-line pl-3 text-[15px]">
          <p className="font-bold">About</p>
          <p className="whitespace-pre-line">{user.about}</p>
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
