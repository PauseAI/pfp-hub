import Link from 'next/link'
import { notFound } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { Crumb, Empty, PageHead, textLink } from '@/components/ui'
import { listFeedback } from '@/data/feedback'
import { FEEDBACK_KINDS } from '@/lib/feedback'
import { profilePath } from '@/lib/links'
import { requireInHub } from '@/lib/session'

const when = (date: Date) =>
  date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
    timeZoneName: 'short',
  })

// What came in through the feedback button (rule 18), newest first: what kind it is (none on
// what was sent before the form asked), who, from which page, when. From the main page, where
// only admins have it; anybody else finds nothing here.
export default async function FeedbackPage() {
  const person = await requireInHub()
  const feedback = await listFeedback(person)
  if (!feedback) notFound()

  return (
    <HubFrame person={person}>
      <Crumb href="/">Projects</Crumb>
      <PageHead tool eyebrow="Manage" title="Feedback" />
      {feedback.length > 0 ? (
        <ul className="flex flex-col gap-4">
          {feedback.map(({ id, kind, text, page, createdAt, user }) => (
            <li
              key={id}
              className="border-2 border-ink bg-paper px-4 py-3"
              data-testid="feedback-item"
            >
              {kind && (
                <p className="mb-1 font-bold" data-testid="feedback-kind">
                  {FEEDBACK_KINDS[kind]}
                </p>
              )}
              <p className="text-[15px] text-muted">
                <Link href={profilePath(user.id)} className="font-bold text-ink hover:underline">
                  {user.name || user.email}
                </Link>{' '}
                · {user.email} · {when(createdAt)} ·{' '}
                <Link href={page} className={textLink}>
                  {page}
                </Link>
              </p>
              <p className="mt-2 whitespace-pre-line">{text}</p>
            </li>
          ))}
        </ul>
      ) : (
        <Empty testId="no-feedback">No feedback yet.</Empty>
      )}
    </HubFrame>
  )
}
