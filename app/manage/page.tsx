import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CheckBox } from '@/components/form'
import { KIND } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import {
  AdminFields,
  blank,
  ContentBlocks,
  Notice,
  noticeOf,
  SaveBar,
} from '@/components/manage-form'
import { Block, button, Crumb, PageHead } from '@/components/ui'
import type { Person } from '@/data/people'
import { discordFor } from '@/lib/discord'
import { hasLead, isProject } from '@/lib/kinds'
import { added, KINDS, OPEN, readKind, type Added } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { create } from './actions'

// "Add to the hub", from the main page, where only admins have it; anybody else finds nothing
// here. What an admin adds, as before v2 (the project ",create hub v2", Spec 18, changes it):
// a quest, a local group or a vacancy, each opening its form at `?kind=`; a direct link (Spec
// 8) and the announcement bar, which have their own pages. Nothing is added before the form's "Create …":
// whoever leaves it leaves nothing behind. A quest's form has "People can join without
// applying": ticked, it adds one that anybody joins, and the fields such a quest has not are
// hidden (`data-field` in app/globals.css). A quest nobody joins is never added.

export default async function AddPage({ searchParams }: PageProps<'/manage'>) {
  const person = await requireInHub()
  if (!person.isAdmin) notFound()
  const { kind, error, [OPEN]: open } = await searchParams
  const adding = readKind(kind)
  if (adding) {
    return <NewForm person={person} group={added(adding, open === 'on')} error={error} />
  }

  return (
    <HubFrame person={person}>
      <Crumb href="/">Projects</Crumb>
      <PageHead tool eyebrow="Manage" title="Add to the hub" />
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
    </HubFrame>
  )
}

/**
 * The form of what is added: Manage's fields for it, empty, and what admins set of it. The
 * lead of what has one is the admin who fills it in, unless they name another. The bot makes
 * the Discord role and channel of what carries them once it is created (lib/kinds.ts): a
 * project an admin adds is listed for everyone.
 */
function NewForm({ person, group, error }: { person: Person; group: Added; error: unknown }) {
  const { kind } = group
  const word = KIND[kind].toLowerCase()
  // The form shows every field of a quest by application: the box hides what one that anybody
  // joins has not, in the browser.
  const shown = added(kind, false)
  const carries = { kind, listed: isProject(kind), teamId: null, enrolls: null }
  const discord = discordFor(carries) && (
    <>
      The bot makes a role and a private channel named after the {word} when you create it. Fill
      this in only to use a channel that exists already instead: its link or ID.
    </>
  )
  return (
    <HubFrame person={person}>
      <Crumb href="/manage">Add to the hub</Crumb>
      <PageHead tool eyebrow="Manage" title={`New ${word}`} />
      <form action={create} data-testid="new-form">
        <input type="hidden" name="kind" value={kind} />
        <Notice>{noticeOf(error, shown)}</Notice>
        {isProject(kind) && (
          <CheckBox
            name={OPEN}
            label="People can join without applying"
            defaultChecked={!group.byApplication}
            testId="open"
            className="mb-7"
          />
        )}
        <ContentBlocks group={blank(shown)} />
        <Block title="Admin" testId="admin">
          <AdminFields
            group={shown}
            leadEmail={hasLead(shown) ? person.email : ''}
            discord={discord}
            hidden={false}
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
