import Link from 'next/link'
import { notFound } from 'next/navigation'
import { inkLink } from '@/components/hub-application'
import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { Block, Empty, MetaItem, MetaList, PageHead } from '@/components/ui'
import { countHeardFrom } from '@/data/hub'
import { dayOf } from '@/lib/format'
import { profilePath } from '@/lib/links'
import { HEARD_FROM } from '@/lib/profile'
import { requireInHub } from '@/lib/session'

// How people heard about us (the vault's item "add how did you hear about us after signup";
// Simon, 2026-11-30), for admins, from beside the title of Applications: how many answered the
// application's question, how many picked each answer, in its order (one may pick several),
// and what "Other" says and what "Web search" was for (since 2026-12-09), with who wrote it,
// whose profile it opens, and the day they applied, newest first; and how many came in through
// a direct link, which asks none of it, with the way to the direct links, which say who came in
// through each. Anybody else finds nothing here.
export default async function HeardPage() {
  const person = await requireInHub()
  const heard = await countHeardFrom(person)
  if (!heard) notFound()
  const { answered, picked, other, searched, byLink } = heard

  return (
    <HubFrame person={person}>
      <Crumb href="/applications">Applications</Crumb>
      <PageHead title="How people heard about us">
        <MetaList>
          <MetaItem icon="users">
            <span data-testid="answered">
              {answered === 1 ? '1 person answered' : `${answered} people answered`}
            </span>
          </MetaItem>
          {byLink > 0 && (
            <MetaItem icon="join">
              <Link href="/direct-links" className={inkLink} data-testid="by-link">
                {byLink} came in through a direct link
              </Link>
            </MetaItem>
          )}
        </MetaList>
      </PageHead>
      {answered > 0 ? (
        <>
          <ul className="panel" data-testid="heard-counts">
            {picked.map(({ key, count }) => (
              <li
                key={key}
                className="flex items-baseline justify-between gap-4 border-line px-4 py-2.5 not-first:border-t"
                data-testid="heard-count"
              >
                <span>{HEARD_FROM[key]}</span>
                <span className="font-bold tabular-nums">{count}</span>
              </li>
            ))}
          </ul>
          <Written title="Web search" lines={searched} testId="heard-search" />
          <Written title="Other" lines={other} testId="heard-other" />
        </>
      ) : (
        <Empty testId="nobody-answered">Nobody has answered yet.</Empty>
      )}
    </HubFrame>
  )
}

/** What people wrote below an answer, each with who wrote it and the day they applied. */
function Written({
  title,
  lines,
  testId,
}: {
  title: string
  lines: NonNullable<Awaited<ReturnType<typeof countHeardFrom>>>['other']
  testId: string
}) {
  if (lines.length === 0) return null
  return (
    <Block title={title} testId={testId}>
      <ul className="panel">
        {lines.map(({ id, name, text, appliedAt }) => (
          <li
            key={id}
            className="border-line px-4 py-3 not-first:border-t"
            data-testid={`${testId}-answer`}
          >
            <p>{text}</p>
            <p className="text-[15px] text-muted">
              <Link href={profilePath(id)} className={inkLink}>
                {name}
              </Link>
              {appliedAt && ` · applied ${dayOf(appliedAt)}`}
            </p>
          </li>
        ))}
      </ul>
    </Block>
  )
}
