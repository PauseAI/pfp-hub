import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Replies } from '@/components/feedback-replies'
import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { Empty, PageHead, button, quietAction, textLink } from '@/components/ui'
import { listFeedback } from '@/data/feedback'
import { dayOf } from '@/lib/format'
import { FEEDBACK_KINDS } from '@/lib/feedback'
import { dmPath, feedbackAnchor, profilePath, replyPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'
import { reopenFeedback, resolveFeedback } from './actions'

const when = (date: Date) =>
  date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
    timeZoneName: 'short',
  })

type Feedback = NonNullable<Awaited<ReturnType<typeof listFeedback>>>['open'][number]

// What came in through the feedback button (rule 18): what is open, newest first, each with
// what kind it is (none on what was sent before the form asked), who, from which page, when,
// and Resolve; below it, folded, what an admin resolved, the last resolved first, with when, by
// whom, and Reopen (since 2026-11-29). From the main page, where only admins have it, with the
// number of what is open; anybody else finds nothing here. With messaging, "Reply in a DM" on
// each whose writer has it too (the vault's project ",implement messaging in the hub", Spec
// 31.2; its prototype's Spec 18 and Uncertain choice 36, screens 25 and 26): the DM with them,
// whose first message carries the feedback as its card. On every other one, also of somebody
// outside the hub, "Reply by email" (the vault's item `let admins reply to feedback by email
// from the hub`, Spec 1 and 4). Neither resolves it. Under what was written, its replies in the
// order they went (`Replies`; Spec 7 and 8 there): each by email a line that opens to its text,
// and an answer in a DM a line alone. From a DM's card of a piece of feedback (`feedbackPath`; the
// vault's item "let the feedback card of a message open its feedback"), the page scrolls to it,
// which stands marked, and opens what is resolved where it is among it.
export default async function FeedbackPage({ searchParams }: PageProps<'/feedback'>) {
  const person = await requireInHub()
  const [feedback, { id: marked }] = await Promise.all([listFeedback(person), searchParams])
  if (!feedback) notFound()
  const { open, resolved } = feedback

  return (
    <HubFrame person={person}>
      <Crumb href="/">Projects</Crumb>
      <PageHead title="Feedback" />
      {open.length > 0 ? (
        <ul className="flex flex-col gap-4" data-testid="open-feedback">
          {open.map((one) => (
            <Item key={one.id} feedback={one} marked={one.id === marked} />
          ))}
        </ul>
      ) : (
        <Empty testId="no-feedback">
          {resolved.length > 0 ? 'No open feedback.' : 'No feedback yet.'}
        </Empty>
      )}
      {resolved.length > 0 && (
        <details
          className="mt-8"
          open={resolved.some((one) => one.id === marked) || undefined}
          data-testid="resolved-feedback"
        >
          <summary className={`${quietAction} text-muted`}>Resolved ({resolved.length})</summary>
          <ul className="mt-4 flex flex-col gap-4">
            {resolved.map((one) => (
              <Item key={one.id} feedback={one} marked={one.id === marked} />
            ))}
          </ul>
        </details>
      )}
    </HubFrame>
  )
}

/**
 * One feedback, with its replies so far, its one way to reply, "Reply in a DM" where its writer
 * has messaging, else "Reply by email", and Resolve while it is open, Reopen once it is resolved;
 * `marked` where the address names it.
 */
function Item({ feedback, marked }: { feedback: Feedback; marked: boolean }) {
  const { id, kind, text, page, createdAt, resolvedAt, resolvedBy, user, dm, replies } = feedback
  return (
    <li
      id={feedbackAnchor(id)}
      className={`scroll-mt-24 panel px-4 py-3 ${marked ? 'outline-2 outline-ink' : ''}`}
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
        {resolvedAt && (
          <>
            {' '}
            <span className="whitespace-nowrap" data-testid="resolved-on">
              · resolved {dayOf(resolvedAt)}
              {resolvedBy && ` by ${resolvedBy.name || resolvedBy.email}`}
            </span>
          </>
        )}
      </p>
      <p className="mt-2 whitespace-pre-line">{text}</p>
      {replies.length > 0 && (
        <div className="mt-2">
          <Replies replies={replies} />
        </div>
      )}
      <form
        action={resolvedAt ? reopenFeedback : resolveFeedback}
        className="mt-3 flex flex-wrap gap-2"
      >
        <input type="hidden" name="feedback" value={id} />
        {dm ? (
          <Link
            href={dmPath(user.id, { feedback: id })}
            className={button.tool}
            data-testid="reply-in-dm"
          >
            Reply in a DM
          </Link>
        ) : (
          <Link href={replyPath(id)} className={button.tool} data-testid="reply-by-email">
            Reply by email
          </Link>
        )}
        <button className={button.tool} data-testid={resolvedAt ? 'reopen' : 'resolve'}>
          {resolvedAt ? 'Reopen' : 'Resolve'}
        </button>
      </form>
    </li>
  )
}
