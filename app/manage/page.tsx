import { notFound } from 'next/navigation'
import { Choice, FormActions, FormCard, NOT_BLANK, TextField } from '@/components/form'
import { KIND } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { button, Crumb, PageHead } from '@/components/ui'
import { NAME_MAX } from '@/lib/manage'
import { requireOnboarded } from '@/lib/session'
import { add } from './actions'

// Where an admin adds a stream, a local group, a vacancy or Quick actions to the hub (Spec 15):
// its kind and its name, then the form of its content, where the rest is filled in. From the
// main page's "Add to the hub", which only admins have; anybody else finds nothing here.
export default async function AddPage({ searchParams }: PageProps<'/manage'>) {
  const person = await requireOnboarded()
  if (!person.isAdmin) notFound()
  const { error } = await searchParams

  return (
    <HubFrame person={person}>
      <Crumb href="/">Your hub</Crumb>
      <PageHead tool eyebrow="Manage" title="Add to the hub" />
      <FormCard
        action={add}
        notice={error ? 'A kind and a name are needed.' : undefined}
        testId="add-form"
      >
        <Choice name="kind" legend="Kind" options={KIND} defaultValue={null} testId="kind" />
        <TextField
          name="name"
          label="Name"
          defaultValue=""
          required
          pattern={NOT_BLANK}
          maxLength={NAME_MAX}
        />
        <FormActions>
          <button className={button.ink} data-testid="add">
            Add
          </button>
        </FormActions>
      </FormCard>
    </HubFrame>
  )
}
