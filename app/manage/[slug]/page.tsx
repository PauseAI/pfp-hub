import { notFound } from 'next/navigation'
import { Marks, NOT_BLANK, TextArea, TextField } from '@/components/form'
import { MemberList } from '@/components/group-view'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { Block, button, Crumb, Empty, MarkdownLink, PageHead, quietAction } from '@/components/ui'
import { getManaged, type ManagedGroup } from '@/data/manage'
import { listMembers } from '@/data/memberships'
import type { GroupKind } from '@/generated/prisma/client'
import { minutesLabel } from '@/lib/format'
import { groupPath } from '@/lib/links'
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
import { deleteGroup, moveStepDown, moveStepUp, openStep, saveManage } from './actions'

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
// Where the later slices attach: the applications that wait and those decided come first, above
// the members (slice 2), their Accept and Reject buttons of this form like the arrows; who of
// the members has connected Discord, and the group's channel, among what admins set (slice 3).

const NOTICES: Record<string, string> = {
  content: 'Check the name, the ZIP code and the link.',
  invalid: 'Check the address and the lead’s email.',
  'unknown-lead': 'Nobody has signed up with that email.',
  'address-taken': 'Another page has that address.',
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
  const fields = FIELDS[group.kind]
  const settings: Record<string, string | null> = person.isAdmin
    ? { slug: group.slug, leadEmail: group.leadEmail }
    : {}

  return (
    <HubFrame person={person}>
      <Crumb href={groupPath(group)}>{group.name}</Crumb>
      <PageHead tool eyebrow="Manage" title={group.name} />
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

        {members && (
          <Block title="Members" testId="manage-members">
            {members.length > 0 ? (
              <MemberList members={members} leadId={group.leadId ?? undefined} />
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
