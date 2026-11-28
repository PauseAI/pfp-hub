import type { ReactNode } from 'react'
import type { ManagedGroup } from '@/data/manage'
import { hasLead, isLocal, isProject, type Joining } from '@/lib/kinds'
import {
  fieldsOf,
  forMembers,
  LINE_MAX,
  NAME_MAX,
  PLACE_MAX,
  SLUG_MAX,
  TEXT_MAX,
  type ContentField,
  type ProjectSettings,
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
  // A collab's tasks stand in the same form.
  'content-tasks': 'Check the name and the tasks.',
  invalid: 'Check the address and the lead’s email.',
  // A project has its place among the recommended ones too.
  'invalid-project': 'Check the address, the lead’s email and the place.',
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
  if (error === 'content' && group.kind === 'collab') return NOTICES['content-tasks']
  if (error === 'content' && !isLocal(group.kind)) return NOTICES['content-name']
  if (error === 'invalid' && isProject(group.kind)) return NOTICES['invalid-project']
  return typeof error === 'string' && Object.hasOwn(NOTICES, error) ? NOTICES[error] : null
}

export function Notice({ children }: { children: ReactNode }) {
  return children ? (
    <p role="status" className="mb-5 border-l-4 border-red pl-3 font-bold" data-testid="notice">
      {children}
    </p>
  ) : null
}

// A project's `commitment` is the time it takes, a local team's `place` its town.
const LABELS: Record<ContentField, string> = {
  name: 'Name',
  commitment: 'Time it takes',
  place: 'Town',
  zip: 'ZIP code',
  description: 'Description',
  expectations: 'Expectations',
  questions: 'Application questions',
  instructions: 'Instructions',
  resources: 'Resources',
}
const ROWS: Partial<Record<ContentField, number>> = { description: 8 }

const CARD = 'flex flex-col gap-5 panel p-[18px] sm:p-6'

/** A group as its form shows it: its kind, how it is joined, and what its fields hold. */
export type Shown = Pick<ManagedGroup, keyof Joining | ContentField>

/** A group that is not there yet: its form, empty. */
export function blank(joining: Joining): Shown {
  const lines = { name: '', commitment: '', place: '', zip: null, questions: '' }
  const texts = { description: '', expectations: '', instructions: '', resources: '' }
  return { ...joining, ...lines, ...texts }
}

/**
 * A group's content (`fieldsOf`, or of them `fields`: what a community's member edits), first
 * what everyone reads, then what is kept for members.
 */
export function ContentBlocks({
  group,
  fields = fieldsOf(group),
}: {
  group: Shown
  fields?: readonly ContentField[]
}) {
  const isForMembers = (field: ContentField) => forMembers(group.kind).includes(field)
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

/**
 * A project's resources, which its Manage has below its steps or tasks, as its page has them
 * (the vault's project ",get protest project template live on the hub", Spec 21; since
 * 2026-11-28): `ContentBlocks` is given its other fields.
 */
export function ResourcesBlock({ group }: { group: Shown }) {
  return (
    <Block title="Resources" testId="manage-resources">
      <Fields group={group} fields={['resources']} />
    </Block>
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
  const shared = { name: field, label: LABELS[field], defaultValue: group[field] ?? '' }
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
      return <TextArea {...shared} rows={ROWS[field]} maxLength={TEXT_MAX} markdown />
  }
}

/**
 * What only admins set, in a card: the lead of what has one (lib/kinds.ts), by their email
 * address (required), and of a local community, which has none, the lead whose naming makes
 * it a local group (Spec 15); the page's address, of a project or a team that is there (a new
 * one's comes from its name; a vacancy's stays), below /templates/ for a template; the Discord
 * channel, where `discord` says what the group has or gets: the field itself is only for a
 * channel that exists already (lib/discord.ts); of a project
 * (`project`: lib/manage.ts, `projectSettingsOf`) whether it is listed for everyone, its
 * place among the recommended ones, and whether it is a template (Spec 14.1), with the line on
 * its card in Resources that says what it is a template for (the vault's project ",get protest
 * project template live on the hub", Spec 14.1); and whether the group is hidden, which a
 * quest nobody joins never is (rule 11).
 */
export function AdminFields({
  group,
  leadEmail,
  slug,
  discord,
  project,
  hidden,
}: {
  group: Joining
  leadEmail: string
  slug?: string
  discord?: ReactNode
  project?: Partial<ProjectSettings>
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
      {kind === 'local_community' && slug !== undefined && (
        <TextField
          name="leadEmail"
          label="Lead’s email"
          type="email"
          note="A forming local group has no lead. Naming one makes it established."
          defaultValue=""
          maxLength={254}
        />
      )}
      {/* A vacancy has no page of its own, and "Apply to lead a local group" finds its one by
          its address (lib/links.ts): it stays as it is. */}
      {slug !== undefined && kind === 'vacancy' && <input type="hidden" name="slug" value={slug} />}
      {slug !== undefined && kind !== 'vacancy' && (
        <TextField
          name="slug"
          label="Address"
          before={groupPath({ kind, slug: '', template: project?.template })}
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
      {project?.listed !== undefined && (
        <>
          <CheckBox
            name="listed"
            label="Listed for everyone"
            defaultChecked={project.listed}
            testId="listed"
          />
          <TextField
            name="recommended"
            label="Place among the recommended projects"
            type="number"
            inputMode="numeric"
            optional
            min={1}
            max={PLACE_MAX}
            defaultValue={project.recommended?.toString() ?? ''}
          />
        </>
      )}
      {project?.template !== undefined && (
        <>
          <CheckBox
            name="template"
            label="Template"
            defaultChecked={project.template}
            testId="template"
          />
          <TextField
            name="templateLine"
            label="What it is a template for"
            optional
            defaultValue={project.templateLine ?? ''}
            maxLength={LINE_MAX}
          />
        </>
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
      className="sticky bottom-0 mt-9 flex flex-wrap items-center gap-3 border-t border-line bg-paper py-3 pr-14 sm:pr-40 min-[1120px]:pr-0"
      data-testid="save-bar"
    >
      {children}
      <span className="ml-auto">
        <MarkdownLink />
      </span>
    </div>
  )
}
