import Link from 'next/link'
import { notFound } from 'next/navigation'
import { FormActions, FormCard, Marks, TextArea } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { button, Crumb, MarkdownLink, PageHead, quietAction } from '@/components/ui'
import { getResources } from '@/data/resources'
import { TEXT_MAX } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { saveResources } from './actions'

// Where admins edit the Resources page (rule 16; the project ",create hub v2", Spec 14.5): its
// one markdown text, from Edit on the page. Anybody else finds nothing here.
export default async function EditResourcesPage({ searchParams }: PageProps<'/resources/edit'>) {
  const person = await requireInHub()
  if (!person.isAdmin) notFound()
  const [text, { error }] = await Promise.all([getResources(person), searchParams])

  return (
    <HubFrame person={person}>
      <Crumb href="/resources">Resources</Crumb>
      <PageHead tool eyebrow="Manage" title="Resources" />
      <FormCard
        action={saveResources}
        notice={error ? `At most ${TEXT_MAX.toLocaleString('en-US')} characters.` : undefined}
        testId="resources-form"
      >
        <Marks of={{ text }} />
        <TextArea
          name="text"
          label="Text"
          defaultValue={text ?? ''}
          rows={18}
          maxLength={TEXT_MAX}
          markdown
          testId="resources-text"
        />
        <FormActions>
          <button className={button.ink} data-testid="save">
            Save
          </button>
          <Link href="/resources" className={`${quietAction} px-1.5`}>
            Cancel
          </Link>
          <MarkdownLink />
        </FormActions>
      </FormCard>
    </HubFrame>
  )
}
