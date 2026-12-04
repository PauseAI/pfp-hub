import Link from 'next/link'
import { notFound } from 'next/navigation'
import { FormActions, FormCard, Marks, NOT_BLANK, NotSaved, TextField } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { button, PageHead, quietAction } from '@/components/ui'
import { getResources } from '@/data/resources'
import { keptFor } from '@/lib/kept'
import { requireInHub } from '@/lib/session'
import { deleteSection, saveSection } from '../actions'

// A section's form, for admins (rule 16), from the Resources page's Edit: its name. With `?id=` the
// section of that id, to rename or to remove with its resources; without, a new one at the end
// of the page. Anybody else finds nothing. A form that was not saved comes back as it was sent
// (`?kept=`, lib/kept.ts), and where the section is gone, to copy.
export default async function SectionFormPage({
  searchParams,
}: PageProps<'/resources/edit/section'>) {
  const person = await requireInHub()
  const [sections, { id, kept: keptId }] = await Promise.all([getResources(person), searchParams])
  const kept = keptFor(person, keptId)
  const section = sections?.find((one) => one.id === id)
  if (!person.isAdmin || (id !== undefined && !section)) {
    if (kept) return <NotSaved person={person} kept={kept} fields={{ name: 'Name' }} />
    notFound()
  }
  const back = section ? `/resources/edit#section-${section.id}` : '/resources/edit'
  const count = section?.resources.length ?? 0

  return (
    <HubFrame person={person}>
      <Crumb href={back}>Manage</Crumb>
      <PageHead title={section ? section.name : 'New section'} />
      <FormCard action={saveSection} kept={kept} testId="section-form">
        {section && (
          <>
            <input type="hidden" name="id" value={section.id} />
            <Marks of={{ name: section.name }} kept={kept} />
          </>
        )}
        <TextField
          name="name"
          label="Name"
          defaultValue={section?.name ?? ''}
          kept={kept}
          required
          pattern={NOT_BLANK}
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
