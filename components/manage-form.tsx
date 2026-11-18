import type { ReactNode } from 'react'
import type { ManagedGroup } from '@/data/manage'
import { hasLead, isLocal, isTeam, type Joining } from '@/lib/kinds'
import {
  fieldsOf,
  FOR_MEMBERS,
  LINE_MAX,
  NAME_MAX,
  SLUG_MAX,
  TEXT_MAX,
  type ContentField,
} from '@/lib/manage'
import { soleQuestion } from '@/lib/applications'
import { groupPath } from '@/lib/links'
import { CheckBox, NOT_BLANK, TextArea, TextField } from './form'
import { KIND } from './group-cards'
import { Block, MarkdownLink } from './ui'

// What the form of Manage and the form that adds a group are both built from (app/manage/):
// the content of a group, what only admins set, the bar with the form's button, and the line
// that says why a form came back.

const NOTICES: Record<string, string> = {
  content: 'Check the name and the ZIP code.',
  // Only a local team has a ZIP code (lib/manage.ts, `readContent`).
  'content-name': 'Check the name.',
  invalid: 'Check the address and the lead’s email.',
  'unknown-lead': 'Nobody has signed up with that email.',
  'address-taken': 'Another page has that address.',
  'channel-format':
    'That is no channel’s link or ID. In Discord, right-click the channel and choose Copy Link.',
  'unknown-channel': 'The server has no text channel with that link or ID.',
  discord: 'Discord did not answer. Try again.',
}
/** Why a form came back, from its address's `?error=`; null for no error it knows. */
export function noticeOf(error: unknown, group: Joining): string | null {
  // After "Create": the group is there, and its lead is not who was named.
  if (error === 'new-lead') {
    return hasLead(group)
      ? `Nobody has signed up with the lead’s email you gave: you lead the ${KIND[group.kind].toLowerCase()} until you name somebody who has.`
      : null
  }
  if (error === 'content' && !isLocal(group.kind)) return NOTICES['content-name']
  return typeof error === 'string' && Object.hasOwn(NOTICES, error) ? NOTICES[error] : null
}

export function Notice({ children }: { children: ReactNode }) {
  return children ? (
    <p role="status" className="mb-5 border-l-4 border-red pl-3 font-bold" data-testid="notice">
      {children}
    </p>
  ) : null
}

const LABELS: Record<ContentField, string> = {
  name: 'Name',
  commitment: 'Commitment',
  place: 'Where',
  zip: 'ZIP code',
  description: 'Description',
  expectations: 'Expectations',
  questions: 'Application questions',
  instructions: 'Instructions',
  resources: 'Resources',
}
// A team has a rhythm and a place where a project has a commitment and a where.
const TEAM_LABELS: Partial<Record<ContentField, string>> = {
  commitment: 'Meeting rhythm',
  place: 'Place',
}
const ROWS: Partial<Record<ContentField, number>> = { description: 8 }

const isForMembers = (field: ContentField) => FOR_MEMBERS.includes(field)

const CARD = 'flex flex-col gap-5 border-2 border-ink bg-paper p-[18px] sm:p-6'

/** A group as its form shows it: its kind, how it is joined, and what its fields hold. */
export type Shown = Pick<ManagedGroup, keyof Joining | ContentField>

/** A group that is not there yet: its form, empty. */
export function blank(joining: Joining): Shown {
  const lines = { name: '', commitment: '', place: '', zip: null, questions: '' }
  const texts = { description: '', expectations: '', instructions: '', resources: '' }
  return { ...joining, ...lines, ...texts }
}

/** A group's content (`fieldsOf`): first what everyone reads, then what is kept for members. */
export function ContentBlocks({ group }: { group: Shown }) {
  const fields = fieldsOf(group)
  return (
    <>
      <Block title="Content" testId="content">
        <Fields group={group} fields={fields.filter((field) => !isForMembers(field))} />
      </Block>
      {fields.some(isForMembers) && (
        <Block title="For members" testId="for-members">
          <Fields group={group} fields={fields.filter(isForMembers)} />
        </Block>
      )}
    </>
  )
}

/** A line each, the texts as markdown, in a card. */
function Fields({ group, fields }: { group: Shown; fields: ContentField[] }) {
  return (
    <div className={CARD}>
      {fields.map((field) => (
        <Field key={field} group={group} field={field} />
      ))}
    </div>
  )
}

function Field({ group, field }: { group: Shown; field: ContentField }) {
  const label = (isTeam(group.kind) && TEAM_LABELS[field]) || LABELS[field]
  const shared = { name: field, label, defaultValue: group[field] ?? '' }
  switch (field) {
    case 'name':
      return <TextField {...shared} required pattern={NOT_BLANK} maxLength={NAME_MAX} />
    case 'zip':
      return <TextField {...shared} required inputMode="numeric" pattern="\d{5}" maxLength={5} />
    case 'commitment':
    case 'place':
      return <TextField {...shared} maxLength={LINE_MAX} />
    case 'questions':
      return (
        <TextArea
          {...shared}
          rows={4}
          maxLength={TEXT_MAX}
          note={`One to a line. A question with “(optional)” in it may be left unanswered. With none, the apply page asks “${soleQuestion(group.kind)}”`}
        />
      )
    default:
      return <TextArea {...shared} rows={ROWS[field]} maxLength={TEXT_MAX} />
  }
}

/**
 * What only admins set, in a card: the lead of what has one (lib/kinds.ts), by their email
 * address (required); the page's address, of a group that is there (a new one's comes from
 * its name); the Discord channel, where `discord` says what the group has or gets: the field
 * itself is only for a channel that exists already (lib/discord.ts); and whether the group is
 * hidden, which a quest nobody joins never is (rule 11).
 */
export function AdminFields({
  group,
  leadEmail,
  slug,
  discord,
  hidden,
}: {
  group: Joining
  leadEmail: string
  slug?: string
  discord?: ReactNode
  hidden: boolean
}) {
  const { kind } = group
  return (
    <div className={CARD}>
      {hasLead(group) && (
        <TextField
          name="leadEmail"
          label="Lead’s email"
          type="email"
          defaultValue={leadEmail}
          required
          maxLength={254}
        />
      )}
      {slug !== undefined && (
        <TextField
          name="slug"
          label="Address"
          before={groupPath({ kind, slug: '' })}
          defaultValue={slug}
          required
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          maxLength={SLUG_MAX}
        />
      )}
      {discord && (
        <TextField
          name="discordChannel"
          label="Discord channel"
          note={discord}
          defaultValue=""
          maxLength={200}
        />
      )}
      {group.enrolls === null && (
        <CheckBox
          name="hidden"
          label="Hide from volunteers"
          defaultChecked={hidden}
          testId="hide"
        />
      )}
    </div>
  )
}

/**
 * The foot of the form, which stays in sight: its button, what the button did, the link. Its
 * right end keeps clear of the feedback button wherever that stands over the column.
 */
export function SaveBar({ children }: { children: ReactNode }) {
  return (
    <div
      className="sticky bottom-0 mt-9 flex flex-wrap items-center gap-3 border-t-2 border-ink bg-paper py-3 pr-14 sm:pr-40 min-[1120px]:pr-0"
      data-testid="save-bar"
    >
      {children}
      <span className="ml-auto">
        <MarkdownLink />
      </span>
    </div>
  )
}
