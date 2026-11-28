import Link from 'next/link'
import { redirect } from 'next/navigation'
import { FormActions, FormCard, NOT_BLANK, TextArea, TextField } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { button, Crumb, PageHead, quietAction } from '@/components/ui'
import { listTeams } from '@/data/teams'
import { TEXT_MAX } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { COMMUNITY_SUFFIX, TOWN_MAX } from '@/lib/teams'
import { placeOf, townOfZip } from '@/lib/zip'
import { createLocalCommunity } from '../actions'

// "Create your local group" (P 18; Spec 21.7; rule 42), from Teams: the town, behind which
// stands the rest of the name that follows from it ("for a Pause": Spec 14.8, since 2026-11-28),
// and a description if they like. The town is filled in
// with the person's own, unless a local group of that town exists already. "Create local
// group" makes it, a forming one (the data's local community), and opens its page. Whoever is
// in a local group has no way here.
export default async function NewCommunityPage({ searchParams }: PageProps<'/teams/new'>) {
  const person = await requireInHub()
  const { local, inLocal } = await listTeams(person)
  if (inLocal) redirect('/teams')
  const town = person.zip ? townOfZip(person.zip) : null
  const taken = local.some((team) => team.place === placeOf(person))

  return (
    <HubFrame person={person} tab="teams">
      <Crumb href="/teams">Teams</Crumb>
      <PageHead eyebrow="Get started with local organizing" title="Create your local group" />
      <FormCard
        action={createLocalCommunity}
        notice={(await searchParams).error ? 'Name the town.' : undefined}
        testId="community-form"
      >
        <TextField
          name="town"
          label="Town"
          after={COMMUNITY_SUFFIX}
          defaultValue={town && !taken ? town : ''}
          required
          pattern={NOT_BLANK}
          maxLength={TOWN_MAX}
        />
        <TextArea
          name="description"
          label="Description"
          defaultValue=""
          optional
          rows={3}
          maxLength={TEXT_MAX}
          markdown
          testId="description"
        />
        <FormActions>
          <button className={button.primary} data-testid="create">
            Create local group
          </button>
          <Link href="/teams" className={`${quietAction} px-1.5`} data-testid="cancel">
            Cancel
          </Link>
        </FormActions>
      </FormCard>
    </HubFrame>
  )
}
