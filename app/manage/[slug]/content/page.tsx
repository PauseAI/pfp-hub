import Link from 'next/link'
import { notFound } from 'next/navigation'
import { FormActions, FormCard, Marks, NOT_BLANK, TextArea, TextField } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { button, Crumb, MarkdownLink, PageHead, quietAction } from '@/components/ui'
import { getManaged, type ManagedGroup } from '@/data/manage'
import { managePath } from '@/lib/links'
import {
  FIELDS,
  FOR_MEMBERS,
  LINE_MAX,
  NAME_MAX,
  TEXT_MAX,
  URL_MAX,
  type ContentField,
} from '@/lib/manage'
import { requireOnboarded } from '@/lib/session'
import { saveContent } from '../actions'

// The form of a group's content in Manage (Spec 18): what its pages show, each kind with its
// own fields (lib/manage.ts), first what everyone reads, then what is kept for members. Save
// goes on to the group's page, which shows what was saved.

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
const isPublic = (field: ContentField) => !isForMembers(field)

export default async function ContentFormPage({
  params,
  searchParams,
}: PageProps<'/manage/[slug]/content'>) {
  const person = await requireOnboarded()
  const group = await getManaged(person, { slug: (await params).slug })
  if (!group) notFound()
  const { error } = await searchParams
  const fields = FIELDS[group.kind]
  const back = managePath(group)

  return (
    <HubFrame person={person}>
      <Crumb href={back}>Manage</Crumb>
      <PageHead tool eyebrow="Content" title={group.name} />
      <FormCard
        action={saveContent}
        notice={error ? 'Check the name, the ZIP code and the link.' : undefined}
        testId="content-form"
      >
        <input type="hidden" name="group" value={group.id} />
        <Marks of={Object.fromEntries(fields.map((field) => [field, group[field]]))} />
        <Fields group={group} fields={fields.filter(isPublic)} />
        {fields.some(isForMembers) && (
          <div
            className="flex flex-col gap-5 border-t-2 border-ink pt-5"
            role="group"
            aria-labelledby="for-members"
          >
            <h2 id="for-members" className="text-xl font-extrabold tracking-[-0.02em]">
              For members
            </h2>
            <Fields group={group} fields={fields.filter(isForMembers)} />
          </div>
        )}
        <FormActions>
          <button className={button.ink} data-testid="save-content">
            Save
          </button>
          <Link href={back} className={`${quietAction} px-1.5`}>
            Cancel
          </Link>
          <MarkdownLink />
        </FormActions>
      </FormCard>
    </HubFrame>
  )
}

/** A line each, the texts as markdown. */
function Fields({ group, fields }: { group: ManagedGroup; fields: ContentField[] }) {
  return fields.map((field) => <Field key={field} group={group} field={field} />)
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
