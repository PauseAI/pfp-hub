import Link from 'next/link'
import { notFound } from 'next/navigation'
import { KIND } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { button, Crumb, Empty, PageHead, WaitingCount } from '@/components/ui'
import { listWaiting } from '@/data/memberships'
import { dayOf } from '@/lib/format'
import { managePath } from '@/lib/links'
import { requireOnboarded } from '@/lib/session'
import { stateName } from '@/lib/zip'

// Every application that waits, in one place (Spec 18), from the main page, where only admins
// have it; anybody else finds nothing here. By what was applied to, Start a local group and
// the vacancies like the streams and local groups, whichever has waited longest first: each
// with who waits and the way to its Manage, where the applications are read and decided.
export default async function ApplicationsPage() {
  const person = await requireOnboarded()
  const waiting = await listWaiting(person)
  if (!waiting) notFound()
  const groups = Map.groupBy(waiting, ({ group }) => group.id)

  return (
    <HubFrame person={person}>
      <Crumb href="/">Your hub</Crumb>
      <PageHead tool eyebrow="Manage" title="Applications" />
      {groups.size > 0 ? (
        <ul className="flex flex-col gap-4">
          {[...groups.values()].map((applications) => {
            const [{ group }] = applications
            return (
              <li key={group.id} className="border-2 border-ink bg-paper" data-testid="waiting-in">
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <p>
                    <span className="block text-[13px] font-bold tracking-[0.07em] text-muted uppercase">
                      {KIND[group.kind]}
                    </span>
                    <span className="text-[19px] font-extrabold">{group.name}</span>
                  </p>
                  <Link
                    href={`${managePath(group)}#applications`}
                    className={`${button.tool} gap-2`}
                    data-testid="review"
                  >
                    Review <WaitingCount count={applications.length} />
                  </Link>
                </div>
                <ul>
                  {applications.map(({ id, user, createdAt }) => (
                    <li key={id} className="border-t border-line px-4 py-2.5">
                      <span className="font-bold">{user.name}</span>{' '}
                      <span className="text-[15px] text-muted">
                        {[user.state && stateName(user.state), `applied ${dayOf(createdAt)}`]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            )
          })}
        </ul>
      ) : (
        <Empty testId="no-applications">No applications waiting.</Empty>
      )}
    </HubFrame>
  )
}
