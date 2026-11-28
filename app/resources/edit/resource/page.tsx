import Link from 'next/link'
import { notFound } from 'next/navigation'
import { FormActions, FormCard, Marks, NOT_BLANK, TextField } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { button, Crumb, PageHead, quietAction } from '@/components/ui'
import { getResources } from '@/data/resources'
import { LINE_MAX, NAME_MAX, URL_MAX } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { deleteResource, saveResource } from '../actions'

// A resource's form, for admins (rule 16), from the Resources page's Edit: its section, title,
// link (a page of the web or of the hub) and a line on it. With `?id=` the
// resource of that id, to change, to move into another section or to remove; without, a new
// one at the end of the section `?section=` names, or of the first. Anybody else finds nothing.
export default async function ResourceFormPage({
  searchParams,
}: PageProps<'/resources/edit/resource'>) {
  const person = await requireInHub()
  if (!person.isAdmin) notFound()
  const [sections, { id, section: asked, error }] = await Promise.all([
    getResources(person),
    searchParams,
  ])
  if (!sections?.length) notFound()
  const resource = sections
    .flatMap(({ id: sectionId, resources }) => resources.map((one) => ({ ...one, sectionId })))
    .find((one) => one.id === id)
  if (id !== undefined && !resource) notFound()
  const sectionId =
    resource?.sectionId ?? sections.find((one) => one.id === asked)?.id ?? sections[0].id
  const back = `/resources/edit#section-${sectionId}`

  return (
    <HubFrame person={person}>
      <Crumb href={back}>Manage</Crumb>
      <PageHead tool eyebrow="Resource" title={resource ? resource.title : 'New resource'} />
      <FormCard
        action={saveResource}
        notice={error ? 'A title, and a link starting with https or /.' : undefined}
        testId="resource-form"
      >
        {resource && (
          <>
            <input type="hidden" name="id" value={resource.id} />
            <Marks
              of={{
                sectionId: resource.sectionId,
                title: resource.title,
                url: resource.url,
                description: resource.description,
              }}
            />
          </>
        )}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="section" className="text-[17px] font-bold">
            Section
          </label>
          <select
            id="section"
            name="sectionId"
            defaultValue={sectionId}
            className="w-full cursor-pointer border-2 border-ink bg-paper px-3 py-2.5 leading-[1.45] focus:border-blue focus:outline-none"
            data-testid="resource-section"
          >
            {sections.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
        </div>
        <TextField
          name="title"
          label="Title"
          defaultValue={resource?.title ?? ''}
          required
          pattern={NOT_BLANK}
          maxLength={NAME_MAX}
        />
        <TextField
          name="url"
          label="Link"
          required
          pattern="(https?://.+|/.*)"
          maxLength={URL_MAX}
          defaultValue={resource?.url ?? ''}
        />
        <TextField
          name="description"
          label="Description"
          optional
          maxLength={LINE_MAX}
          defaultValue={resource?.description ?? ''}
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
      {resource && (
        <details className="mt-5" data-testid="remove">
          <summary className={`${quietAction} text-red`}>Remove this resource</summary>
          <form
            action={deleteResource}
            className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2"
          >
            <input type="hidden" name="id" value={resource.id} />
            <button className={button.danger} data-testid="remove-confirm">
              Remove
            </button>
            <p className="text-[15px] text-muted" data-testid="remove-what">
              “{resource.title}”.
            </p>
          </form>
        </details>
      )}
    </HubFrame>
  )
}
