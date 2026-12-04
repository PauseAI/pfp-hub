import Link from 'next/link'
import { redirect } from 'next/navigation'
import { FormActions, FormCard, NOT_BLANK, NotSaved, TextArea, TextField } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { button, PageHead, quietAction } from '@/components/ui'
import { listTeams } from '@/data/teams'
import { keptFor } from '@/lib/kept'
import { requireInHub } from '@/lib/session'
import { COMMUNITY_SUFFIX } from '@/lib/teams'
import { isState, placeOf, STATES_BY_NAME, townOfZip } from '@/lib/zip'
import { createLocalCommunity } from '../actions'

// "Start a local circle" (P 18; Spec 21.7; rule 42; since 2026-12-01, before "Create
// your local group"), from Teams: the town, behind which stands the rest of the name that
// follows from it ("circle": since 2026-12-01; "for a Pause", Spec 14.8, from 2026-11-28, which
// a local group's is now), its state (since 2026-11-29: it
// stands at its town's point, lib/places.ts), and a description if they like. The town is
// filled in with the person's own, unless a local group or circle of that town
// exists already, and the state with theirs. "Start local circle" makes it (the data's
// local community) and opens its page. Whoever is in a local team has no way here. A form that
// was not saved comes back as it was sent (`?kept=`, lib/kept.ts), and to whoever has joined a
// local team meanwhile, to copy.
const TEXTS = { town: 'Town', description: 'Description' }

export default async function NewCommunityPage({ searchParams }: PageProps<'/teams/new'>) {
  const person = await requireInHub()
  const { local, inLocal } = await listTeams(person)
  const kept = keptFor(person, (await searchParams).kept)
  if (inLocal) {
    if (kept) return <NotSaved person={person} kept={kept} fields={TEXTS} />
    redirect('/teams')
  }
  const town = person.zip ? townOfZip(person.zip) : null
  const taken = local.some((team) => team.place === placeOf(person))
  const state = person.state && isState(person.state) ? person.state : ''

  return (
    <HubFrame person={person} tab="teams">
      <Crumb href="/teams">Teams</Crumb>
      <PageHead title="Start a local circle" />
      <FormCard action={createLocalCommunity} kept={kept} testId="community-form">
        <TextField
          name="town"
          label={TEXTS.town}
          after={COMMUNITY_SUFFIX}
          defaultValue={town && !taken ? town : ''}
          kept={kept}
          required
          pattern={NOT_BLANK}
        />
        <div className="flex flex-col gap-1.5" data-field="state">
          <label htmlFor="state" className="text-[17px] font-bold">
            State
          </label>
          <select
            id="state"
            name="state"
            defaultValue={kept?.value('state') ?? state}
            required
            className="input-box w-full cursor-pointer px-3 py-2.5 leading-[1.45]"
            data-testid="state"
          >
            {!state && <option value="" />}
            {STATES_BY_NAME.map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <TextArea
          name="description"
          label={TEXTS.description}
          defaultValue=""
          kept={kept}
          optional
          rows={3}
          markdown
          testId="description"
        />
        <FormActions>
          <button className={button.primary} data-testid="create">
            Start local circle
          </button>
          <Link href="/teams" className={`${quietAction} px-1.5`} data-testid="cancel">
            Cancel
          </Link>
        </FormActions>
      </FormCard>
    </HubFrame>
  )
}
