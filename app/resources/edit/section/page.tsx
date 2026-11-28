import Link from 'next/link'
import { notFound } from 'next/navigation'
import { FormActions, FormCard, Marks, NOT_BLANK, TextField } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { button, Crumb, PageHead, quietAction } from '@/components/ui'
import { getResources } from '@/data/resources'
import { NAME_MAX } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { deleteSection, saveSection } from '../actions'

// A section's form, for admins (rule 16), from the Resources page's Edit: its name. With `?id=` the
// section of that id, to rename or to remove with its resources; without, a new one at the end
// of the page. Anybody else finds nothing.
export default async function SectionFormPage({
  searchParams,
}: PageProps<'/resources/edit/section'>) {
  const person = await requireInHub()
  if (!person.isAdmin) notFound()
  const [sections, { id, error }] = await Promise.all([getResources(person), searchParams])
  const section = sections?.find((one) => one.id === id)
  if (id !== undefined && !section) notFound()
  const back = section ? `/resources/edit#section-${section.id}` : '/resources/edit'
  const count = section?.resources.length ?? 0

  return (
    <HubFrame person={person}>
      <Crumb href={back}>Manage</Crumb>
      <PageHead tool eyebrow="Section" title={section ? section.name : 'New section'} />
      <FormCard
        action={saveSection}
        notice={error ? 'Give it a name.' : undefined}
        testId="section-form"
      >
        {section && (
          <>
            <input type="hidden" name="id" value={section.id} />
            <Marks of={{ name: section.name }} />
          </>
        )}
        <TextField
          name="name"
          label="Name"
          defaultValue={section?.name ?? ''}
          required
          pattern={NOT_BLANK}
          maxLength={NAME_MAX}
        />
        <FormActions>
          <button className={button.ink} data-testid="save">
            Save
          </button>
          <Link href={back} className={`${quietAction} px-1.5`}>
            Cancel
          </Link>
        </FormActions>
      </FormCard>
      {section && (
        <details className="mt-5" data-testid="remove">
          <summary className={`${quietAction} text-red`}>Remove this section</summary>
          <form action={deleteSection} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <input type="hidden" name="id" value={section.id} />
            <button className={button.danger} data-testid="remove-confirm">
              Remove
            </button>
            <p className="text-[15px] text-muted" data-testid="remove-what">
              “{section.name}”
              {count > 0 && `, with its ${count === 1 ? 'resource' : `${count} resources`}`}.
            </p>
          </form>
        </details>
      )}
    </HubFrame>
  )
}
