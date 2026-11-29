import Link from 'next/link'
import { notFound } from 'next/navigation'
import { KIND } from '@/components/group-cards'
import { NotSaved, Refused } from '@/components/form'
import { SizeCheck } from '@/components/size-check'
import { HubFrame } from '@/components/hub-frame'
import { AdminFields, blank, ContentBlocks, LABELS, SaveBar } from '@/components/manage-form'
import { GroupStatus } from '@/components/team-card'
import { Block, button, Crumb, ManageRow, ManageRows, PageHead } from '@/components/ui'
import type { Person } from '@/data/people'
import { listEnrolling } from '@/data/projects'
import { discordFor } from '@/lib/discord'
import { keptFor, type Kept } from '@/lib/kept'
import { added, KINDS, readKind, type Added } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { create } from './actions'

// "Add to the hub" (the project ",create hub v2", Spec 18), from Projects, where only admins
// have it; anybody else finds nothing here. What an admin adds: a national team or a local
// group, each opening its form at `?kind=`; a direct link (Spec 8) and the announcement bar,
// which have their own pages. Nothing is added before the form's "Create …": whoever leaves it
// leaves nothing behind. A local group is added for whoever will lead it (Spec 15): the form
// names its lead. A project is not added here: an admin creates one like anyone, with "Create
// a project", and lists it, recommends it or makes it a template in its Manage. Below stand
// the quests nobody joins (Spec 12), Get started and the quest that comes with a local
// community, which no list of Projects has for an admin, each with the way to its Manage. The
// templates stand on Resources since 2026-11-28 (the project ",get protest project template
// live on the hub", Spec 14), and "Create a template" below them since 2026-11-29.

const ENROLLS = {
  everyone: 'everyone in the hub',
  communities: 'everyone in a forming local group',
}

export default async function AddPage({ searchParams }: PageProps<'/manage'>) {
  const person = await requireInHub()
  const { kind, kept: keptId } = await searchParams
  const kept = keptFor(person, keptId)
  if (!person.isAdmin) {
    if (kept) return <NotSaved person={person} kept={kept} fields={LABELS} />
    notFound()
  }
  const adding = readKind(kind)
  if (adding) return <NewForm person={person} group={added(adding)} kept={kept} />
  const enrolling = await listEnrolling(person)

  return (
    <HubFrame person={person}>
      <Crumb href="/">Projects</Crumb>
      <PageHead title="Add to the hub" />
      <div className="flex flex-wrap gap-3">
        {KINDS.map((kind) => (
          <Link
            key={kind}
            href={`/manage?kind=${kind}`}
            className={button.tool}
            data-testid={`add-${kind}`}
          >
            {KIND[kind]}
          </Link>
        ))}
        <Link href="/direct-links" className={button.tool} data-testid="direct-links-link">
          Direct link
        </Link>
        <Link href="/announcement" className={button.tool} data-testid="announcement-link">
          Announcement
        </Link>
      </div>
      {enrolling && enrolling.length > 0 && (
        <Block title="Quests everyone is in" testId="enrolling">
          <ManageRows>
            {enrolling.map((quest) => (
              <ManageRow
                key={quest.slug}
                of={quest}
                fact={ENROLLS[quest.enrolls]}
                testId="enrolls"
              />
            ))}
          </ManageRows>
        </Block>
      )}
    </HubFrame>
  )
}

/**
 * The form of what is added: Manage's fields for it, empty, and what admins set of it. Its
 * lead is the admin who fills it in, unless they name another. The bot makes a national team's
 * Discord role and channel once it is created; a local group gets none, and its form has no
 * "Discord channel" (Spec 17). One that was not saved comes back as it was sent (`kept`).
 */
function NewForm({ person, group, kept }: { person: Person; group: Added; kept: Kept | null }) {
  const { kind } = group
  const word = KIND[kind].toLowerCase()
  const carries = {
    kind,
    listed: false,
    teamId: null,
    enrolls: null,
    template: false,
    discordRoleId: null,
  }
  const discord = discordFor(carries) && (
    <>
      The bot makes a Discord role and a private channel named after the {word} when you create it.
      Fill this in only to use a channel that exists already instead: its link or ID.
    </>
  )
  return (
    <HubFrame person={person}>
      <Crumb href="/manage">Add to the hub</Crumb>
      <PageHead
        title={`New ${word}`}
        badge={kind === 'local_group' && <GroupStatus kind={kind} />}
      />
      <form action={create} data-testid="new-form">
        <input type="hidden" name="kind" value={kind} />
        <Refused kept={kept} className="mb-5" />
        <SizeCheck className="mb-5" />
        <ContentBlocks group={blank(group)} kept={kept} />
        <Block title="Admin" testId="admin">
          <AdminFields
            group={group}
            leadEmail={person.email}
            discord={discord}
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
