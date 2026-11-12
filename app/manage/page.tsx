import Link from 'next/link'
import { notFound } from 'next/navigation'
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
import type { GroupKind } from '@/generated/prisma/client'
import { discordFor } from '@/lib/discord'
import { hasLead, KINDS, OPEN, readKind } from '@/lib/manage'
import { requireOnboarded } from '@/lib/session'
import { create } from './actions'

// "Add to the hub" (Spec 15), from the main page, where only admins have it; anybody else finds
// nothing here. What an admin adds: a stream, a local group or a vacancy, each opening its form
// at `?kind=`; and the announcement bar, which has its own page. Nothing is added before the
// form's "Create …": whoever leaves it leaves nothing behind. A stream's form has "People can
// join without applying": ticked, it adds a stream of Quick actions' kind (Spec 13), and the
// fields such a stream has not are hidden (`data-field` in app/globals.css).

export default async function AddPage({ searchParams }: PageProps<'/manage'>) {
  const person = await requireOnboarded()
  if (!person.isAdmin) notFound()
  const { kind, error, [OPEN]: open } = await searchParams
  const adding = readKind(kind)
  if (adding) return <NewForm person={person} kind={adding} open={open === 'on'} error={error} />

  return (
    <HubFrame person={person}>
      <Crumb href="/">Your hub</Crumb>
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
        <Link href="/announcement" className={button.tool} data-testid="announcement-link">
          Announcement
        </Link>
      </div>
    </HubFrame>
  )
}

/**
 * The form of what is added: Manage's fields for its kind, empty, and what admins set of it.
 * A stream's or local group's lead is the admin who fills it in, unless they name another
 * (Spec 18). The bot
 * makes the Discord role and channel of a stream and of a local group once it is created.
 */
function NewForm({
  person,
  kind,
  open,
  error,
}: {
  person: Person
  kind: GroupKind
  open: boolean
  error: unknown
}) {
  const word = KIND[kind].toLowerCase()
  const discord = discordFor(kind) && (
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
        <Notice>{noticeOf(error, kind)}</Notice>
        {kind === 'stream' && (
          <label className="mb-7 flex cursor-pointer items-center gap-3 text-[17px] font-bold">
            <input
              type="checkbox"
              name={OPEN}
              defaultChecked={open}
              className="size-5 accent-ink"
              data-testid="open"
            />
            People can join without applying
          </label>
        )}
        <ContentBlocks group={blank(kind)} />
        <Block title="Admin" testId="admin">
          <AdminFields
            kind={kind}
            leadEmail={hasLead(kind) ? person.email : ''}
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
