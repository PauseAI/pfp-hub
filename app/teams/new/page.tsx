import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import {
  FormActions,
  FormCard,
  NOT_BLANK,
  NotSaved,
  Refused,
  TextArea,
  TextField,
} from '@/components/form'
import { KIND } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { AdminFields, blank, ContentBlocks, LABELS, SaveBar } from '@/components/manage-form'
import { SizeCheck } from '@/components/size-check'
import { Block, button, PageHead, quietAction } from '@/components/ui'
import type { Person } from '@/data/people'
import { listTeams } from '@/data/teams'
import { keptFor, type Kept } from '@/lib/kept'
import { added, readKind, type Added } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { COMMUNITY_SUFFIX } from '@/lib/teams'
import { isState, placeOf, STATES_BY_NAME, townOfZip } from '@/lib/zip'
import { createLocalCommunity, createTeam } from '../actions'

// "Start a local circle" (P 18; Spec 21.7; rule 42; since 2026-12-01, before "Create
// your local group"), from Teams: the town, behind which stands the rest of the name that
// follows from it ("circle": since 2026-12-01; "for a Pause", Spec 14.8, from 2026-11-28, which
// a local group's is now), its state (since 2026-11-29: it
// stands at its town's point, lib/places.ts), and a description if they like. The town is
// filled in with the person's own, unless a local group or circle of that town
// exists already, and the state with theirs. "Start local circle" makes it (the data's
// local community) and opens its page. Whoever is in a local team has no way here. A form that
// was not saved comes back as it was sent (`?kept=`, lib/kept.ts), and to whoever has joined a
// local team meanwhile, to copy. At `?kind=` (`national_team`, `local_group`) it is an admin's
// form of a new national team or local group instead (`NewTeamForm`), which "New national team"
// and "New local group" beside the title of Teams open (since 2026-11-30, the vault's task "let
// admins create national teams and local groups anywhere from Teams"; at /manage?kind= until
// 2026-12-04, which leads here now): for anybody else it is not there.
const TEXTS = { town: 'Town', description: 'Description' }

export default async function NewTeamPage({ searchParams }: PageProps<'/teams/new'>) {
  const person = await requireInHub()
  const { kind, kept: keptId } = await searchParams
  const kept = keptFor(person, keptId)
  const adding = readKind(kind)
  if (adding) {
    if (person.isAdmin) return <NewTeamForm person={person} group={added(adding)} kept={kept} />
    if (kept) return <NotSaved person={person} kept={kept} fields={LABELS} />
    notFound()
  }
  const { local, inLocal } = await listTeams(person)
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

/**
 * An admin's form of a new national team or local group (the project ",create hub v2", Spec
 * 18): Manage's fields for it, empty, and what admins set of it. Nothing is added before its
 * "Create …": whoever leaves it leaves nothing behind. A national team's lead is the admin who
 * fills it in, unless they name another; a local group's lead field is empty, and without one it
 * is a local circle (since 2026-11-30; Spec 15). Nothing new goes on Discord (since
 * 2026-12-01). One that was not saved comes back as it was sent (`kept`).
 */
function NewTeamForm({ person, group, kept }: { person: Person; group: Added; kept: Kept | null }) {
  const { kind } = group
  const word = KIND[kind].toLowerCase()
  return (
    <HubFrame person={person} tab="teams">
      <Crumb href="/teams">Teams</Crumb>
      <PageHead title={`New ${word}`} />
      <form action={createTeam} data-testid="new-form">
        <input type="hidden" name="kind" value={kind} />
        <Refused kept={kept} className="mb-5" />
        <SizeCheck className="mb-5" />
        <ContentBlocks group={blank(group)} kept={kept} />
        <Block title="Admin" testId="admin">
          <AdminFields
            group={group}
            leadEmail={kind === 'local_group' ? '' : person.email}
            hidden={false}
            kept={kept}
          />
        </Block>
        <SaveBar>
          <button className={button.ink} data-testid="create">
            Create {word}
          </button>
        </SaveBar>
      </form>
    </HubFrame>
  )
}
