import type { ReactNode } from 'react'
import type { ManagedGroup } from '@/data/manage'
import type { GroupKind } from '@/generated/prisma/client'
import {
  DAYS,
  FIELDS,
  FOR_MEMBERS,
  hasLead,
  hasRound,
  LINE_MAX,
  NAME_MAX,
  SLUG_MAX,
  TEXT_MAX,
  URL_MAX,
  type ContentField,
  type DayField,
} from '@/lib/manage'
import { soleQuestion } from '@/lib/applications'
import { groupPath } from '@/lib/links'
import { CheckBox, NOT_BLANK, TextArea, TextField } from './form'
import { Block, MarkdownLink } from './ui'

// What the form of Manage and the form that adds a group are both built from (app/manage/,
// Spec 15 and 18): the content of a kind, what only admins set, the bar with the form's
// button, and the line that says why a form came back.

const NOTICES: Record<string, string> = {
  content: 'Check the name, the ZIP code and the link.',
  // A stream has no ZIP code or link, and has days (lib/manage.ts, `readContent`).
  'content-round': 'Check the name, and that the last day is not before the first.',
  invalid: 'Check the address and the lead’s email.',
  'unknown-lead': 'Nobody has signed up with that email.',
  'address-taken': 'Another page has that address.',
  'channel-format':
    'That is no channel’s link or ID. In Discord, right-click the channel and choose Copy Link.',
  'unknown-channel': 'The server has no text channel with that link or ID.',
  discord: 'Discord did not answer. Try again.',
}
// After "Create": the group is there, and its lead is not who was named.
const NEW_LEAD: Partial<Record<GroupKind, string>> = {
  stream:
    'Nobody has signed up with the lead’s email you gave: you lead the stream until you name somebody who has.',
  local_group:
    'Nobody has signed up with the lead’s email you gave: you lead the local group until you name somebody who has.',
}

/** Why a form came back, from its address's `?error=`; null for no error it knows. */
export function noticeOf(error: unknown, kind: GroupKind): string | null {
  if (error === 'new-lead') return NEW_LEAD[kind] ?? null
  if (error === 'content' && hasRound(kind)) return NOTICES['content-round']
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
  meetingLine: 'Next meeting',
  lumaUrl: 'Luma link',
  description: 'Description',
  expectations: 'Expectations',
  questions: 'Application questions',
  instructions: 'Instructions',
  resources: 'Resources',
  firstDay: 'First day',
  lastDay: 'Last day',
  applyBy: 'Apply by',
}
// A local group has a rhythm and a place where a stream has a commitment and a where (Spec 12);
// nobody applies to a stream without application, which one joins.
const KIND_LABELS: Partial<Record<GroupKind, Partial<Record<ContentField, string>>>> = {
  local_group: { commitment: 'Meeting rhythm', place: 'Place' },
  open_stream: { applyBy: 'Join by' },
}
const ROWS: Partial<Record<ContentField, number>> = { description: 8 }

const isForMembers = (field: ContentField) => FOR_MEMBERS.includes(field)
const isDayField = (field: ContentField): field is DayField =>
  (DAYS as readonly string[]).includes(field)

const CARD = 'flex flex-col gap-5 border-2 border-ink bg-paper p-[18px] sm:p-6'

/** A group as its form shows it: its kind, and what its fields hold. */
export type Shown = Pick<ManagedGroup, 'kind' | ContentField>

/** A group that is not there yet: its kind's form, empty. */
export function blank(kind: GroupKind): Shown {
  const empty = { name: '', commitment: '', place: '', meetingLine: '' }
  const texts = { description: '', expectations: '', instructions: '', resources: '' }
  const days = { firstDay: null, lastDay: null, applyBy: null }
  return { kind, ...empty, ...texts, ...days, questions: '', zip: null, lumaUrl: null }
}

/** The content of a kind (`FIELDS`): first what everyone reads, then what is kept for members. */
export function ContentBlocks({ group }: { group: Shown }) {
  const fields = FIELDS[group.kind]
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

/** A line each, the texts as markdown, in a card; a stream's three days side by side. */
function Fields({ group, fields }: { group: Shown; fields: ContentField[] }) {
  const days = fields.filter(isDayField)
  return (
    <div className={CARD}>
      {fields.map((field) =>
        !isDayField(field) ? (
          <Field key={field} group={group} field={field} />
        ) : (
          field === days[0] && (
            <div key="days" className="grid gap-5 sm:grid-cols-3" data-testid="days">
              {days.map((day) => (
                <Field key={day} group={group} field={day} />
              ))}
            </div>
          )
        ),
      )}
    </div>
  )
}

function Field({ group, field }: { group: Shown; field: ContentField }) {
  const label = KIND_LABELS[group.kind]?.[field] ?? LABELS[field]
  const shared = { name: field, label, defaultValue: group[field] ?? '' }
  switch (field) {
    case 'firstDay':
    case 'lastDay':
    case 'applyBy':
      return <TextField {...shared} type="date" />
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
 * What only admins set (Spec 15), in a card: the lead of a stream or a local group, by their
 * email address (required); the page's address, of a group that is there (a new
 * one's comes from its name); the Discord channel, where `discord` says what the group has or
 * gets: the field itself is only for a channel that exists already (lib/discord.ts); and
 * whether the group is hidden, which Getting started never is (rule 11).
 */
export function AdminFields({
  kind,
  leadEmail,
  slug,
  discord,
  hidden,
}: {
  kind: GroupKind
  leadEmail: string
  slug?: string
  discord?: ReactNode
  hidden: boolean
}) {
  return (
    <div className={CARD}>
      {hasLead(kind) && (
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
      {kind !== 'getting_started' && (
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
