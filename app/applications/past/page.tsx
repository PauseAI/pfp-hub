import { notFound } from 'next/navigation'
import { HubAnswers, Who } from '@/components/hub-application'
import { HubFrame } from '@/components/hub-frame'
import { Crumb, Empty, PageHead, quietAction } from '@/components/ui'
import { listPastApplications } from '@/data/hub'
import { dayOf } from '@/lib/format'
import { requireInHub } from '@/lib/session'

// The past applications to the hub (the project ",create hub v2", Spec 19; rule 23), for
// admins, from beside the title of Applications: each decided one, newest first, with what
// was decided, when and by whom, and behind "Application" all it says, to read. Nothing here
// is decided again: whoever was let in by mistake is taken out on their profile (Spec 10),
// and whoever was rejected may apply again. A rejected one goes after 30 days, with what its
// applicant wrote (rule 28). Anybody else finds nothing here.
export default async function PastApplicationsPage() {
  const person = await requireInHub()
  const past = await listPastApplications(person)
  if (!past) notFound()

  return (
    <HubFrame person={person}>
      <Crumb href="/applications">Applications</Crumb>
      <PageHead tool eyebrow="Manage" title="Past applications to the hub" />
      {past.length > 0 ? (
        <ul className="border-2 border-ink bg-paper">
          {past.map(({ id, status, createdAt, decidedAt, decidedBy, user }) => (
            <li
              key={id}
              className="border-line px-4 py-3 not-first:border-t"
              data-testid="past-application"
            >
              <p>
                <Who user={user} />
              </p>
              <p className="text-[15px] text-muted" data-testid="past-decision">
                {[
                  status === 'accepted' ? 'Accepted' : 'Rejected',
                  decidedAt && dayOf(decidedAt),
                  decidedBy && `by ${decidedBy.name}`,
                  `applied ${dayOf(createdAt)}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <details className="mt-1" data-testid="past-written">
                <summary className={`${quietAction} text-muted`}>Application</summary>
                <div className="mt-2 text-[15px]">
                  <HubAnswers user={user} />
                </div>
              </details>
            </li>
          ))}
        </ul>
      ) : (
        <Empty testId="no-past-applications">No application has been decided yet.</Empty>
      )}
    </HubFrame>
  )
}
