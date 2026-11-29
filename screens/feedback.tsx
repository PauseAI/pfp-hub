import Link from 'next/link'
import { HubFrame } from '@/components/hub-frame'
import { button, Crumb, PageHead, quietAction, textLink } from '@/components/ui'
import { clockLabel, dayLabel } from '@/lib/format'
import { at, personPage, PROJECTS, replyPage } from '@/lib/links'
import { FEEDBACK, FEEDBACK_KINDS, PEOPLE, type Feedback, type View } from '@/world'

/**
 * What came in through the Feedback button, as on `main` (its app/feedback/page.tsx): what is
 * open, newest first, each with its kind, who, when, from which page, and Resolve; below it,
 * folded, what an admin resolved. New (Spec 18): "Reply in a DM", which opens the DM with its
 * writer, starting with a card that quotes it. Only admins have this page, from Projects.
 * `pages`: the admin's pages, to link the page a feedback came from where the prototype has it.
 */
export function FeedbackPage({ view, pages }: { view: View; pages: string[] }) {
  const newest = [...FEEDBACK].sort((a, b) => b.at.localeCompare(a.at))
  const open = newest.filter((each) => !each.resolved)
  const resolved = newest.filter((each) => each.resolved)
  const item = (feedback: Feedback) => (
    <Item
      key={feedback.id}
      view={view}
      feedback={feedback}
      linked={pages.includes(feedback.page)}
    />
  )
  return (
    <HubFrame view={view} tab="projects">
      <Crumb href={at(view.state, PROJECTS)}>Projects</Crumb>
      <PageHead title="Feedback" />
      <ul className="flex flex-col gap-4" data-testid="open-feedback">
        {open.map(item)}
      </ul>
      {resolved.length > 0 && (
        <details className="mt-8" data-testid="resolved-feedback">
          <summary className={`${quietAction} text-muted`}>Resolved ({resolved.length})</summary>
          <ul className="mt-4 flex flex-col gap-4">{resolved.map(item)}</ul>
        </details>
      )}
    </HubFrame>
  )
}

/** One feedback: Reply in a DM, and Resolve while it is open, Reopen once it is resolved. */
function Item({ view, feedback, linked }: { view: View; feedback: Feedback; linked: boolean }) {
  const { by, kind, at: when, page, text, resolved } = feedback
  const path = `/${page}/`
  return (
    <li className="panel px-4 py-3" data-testid="feedback-item">
      <p className="mb-1 font-bold" data-testid="feedback-kind">
        {FEEDBACK_KINDS[kind]}
      </p>
      <p className="text-[15px] text-muted">
        <Link
          href={at(view.state, personPage(by, view.me.id))}
          className="font-bold text-ink hover:underline"
        >
          {PEOPLE[by].name}
        </Link>{' '}
        · {dayLabel(when)}, {clockLabel(when)} ·{' '}
        {linked ? (
          <Link href={at(view.state, page)} className={textLink}>
            {path}
          </Link>
        ) : (
          path
        )}
        {resolved && (
          <span className="whitespace-nowrap" data-testid="resolved-on">
            {' '}
            · resolved {dayLabel(resolved.at)} by {PEOPLE[resolved.by].name}
          </span>
        )}
      </p>
      <p className="mt-2 whitespace-pre-line">{text}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link
          href={at(view.state, replyPage(feedback))}
          className={`${button.tool} gap-2`}
          data-testid="reply-in-dm"
        >
          Reply in a DM
        </Link>
        <button type="button" className={button.tool} data-testid={resolved ? 'reopen' : 'resolve'}>
          {resolved ? 'Reopen' : 'Resolve'}
        </button>
      </div>
    </li>
  )
}
