import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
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
import { GroupStatus } from '@/components/team-card'
import { Block, button, Crumb, Empty, PageHead } from '@/components/ui'
import type { Person } from '@/data/people'
import { listEnrolling, listTemplates } from '@/data/projects'
import { discordFor } from '@/lib/discord'
import { managePath } from '@/lib/links'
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
// what no list of Projects has for an admin, each with the way to its Manage: the templates
// (Spec 14.4), and the quests nobody joins (Spec 12), Get started and the quest that comes
// with a local community.

const ENROLLS = {
  everyone: 'everyone in the hub',
  communities: 'everyone in a forming local group',
}

export default async function AddPage({ searchParams }: PageProps<'/manage'>) {
  const person = await requireInHub()
  if (!person.isAdmin) notFound()
  const { kind, error } = await searchParams
  const adding = readKind(kind)
  if (adding) return <NewForm person={person} group={added(adding)} error={error} />
  const [templates, enrolling] = await Promise.all([listTemplates(person), listEnrolling(person)])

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
      <Block title="Templates" testId="templates">
        {templates.length > 0 ? (
          <Rows>
            {templates.map((template) => (
              <Row key={template.slug} of={template} fact={KIND[template.kind]} testId="template" />
            ))}
          </Rows>
        ) : (
          <Empty testId="no-templates">No templates yet.</Empty>
        )}
      </Block>
      {enrolling && enrolling.length > 0 && (
        <Block title="Quests everyone is in" testId="enrolling">
          <Rows>
            {enrolling.map((quest) => (
              <Row key={quest.slug} of={quest} fact={ENROLLS[quest.enrolls]} testId="enrolls" />
            ))}
          </Rows>
        </Block>
      )}
    </HubFrame>
  )
}

function Rows({ children }: { children: ReactNode }) {
  return <ul className="border-2 border-ink bg-paper">{children}</ul>
}

/** A project by name, with a word on what it is, and the way to its Manage. */
function Row({
  of,
  fact,
  testId,
}: {
  of: { slug: string; name: string }
  fact: string
  testId: string
}) {
  return (
    <li
      className="flex flex-wrap items-center justify-between gap-3 border-line px-4 py-2.5 not-first:border-t"
      data-testid={testId}
    >
      <p>
        <span className="font-bold">{of.name}</span>{' '}
        <span className="text-[15px] text-muted">· {fact}</span>
      </p>
      <Link href={managePath(of)} className={button.tool} data-testid="manage">
        Manage
      </Link>
    </li>
  )
}

/**
 * The form of what is added: Manage's fields for it, empty, and what admins set of it. Its
 * lead is the admin who fills it in, unless they name another. The bot makes a national team's
 * Discord role and channel once it is created; a local group gets none, and its form has no
 * "Discord channel" (Spec 17).
 */
function NewForm({ person, group, error }: { person: Person; group: Added; error: unknown }) {
  const { kind } = group
  const word = KIND[kind].toLowerCase()
  const carries = { kind, listed: false, teamId: null, enrolls: null, discordRoleId: null }
  const discord = discordFor(carries) && (
    <>
      The bot makes a role and a private channel named after the {word} when you create it. Fill
      this in only to use a channel that exists already instead: its link or ID.
    </>
  )
  return (
    <HubFrame person={person}>
      <Crumb href="/manage">Add to the hub</Crumb>
      <PageHead
        tool
        eyebrow="Manage"
        title={`New ${word}`}
        badge={kind === 'local_group' && <GroupStatus kind={kind} />}
      />
      <form action={create} data-testid="new-form">
        <input type="hidden" name="kind" value={kind} />
        <Notice>{noticeOf(error, group)}</Notice>
        <ContentBlocks group={blank(group)} />
        <Block title="Admin" testId="admin">
          <AdminFields group={group} leadEmail={person.email} discord={discord} hidden={false} />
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
