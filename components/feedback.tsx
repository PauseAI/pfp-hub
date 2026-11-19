'use client'

import { usePathname } from 'next/navigation'
import { useActionState, useState } from 'react'
import { sendFeedback, type FeedbackState } from '@/app/feedback/actions'
import { FEEDBACK_MAX } from '@/lib/feedback'
import { Icon } from './icon'
import { button, quietAction } from './ui'

// The feedback button in the bottom right corner of every page behind sign-in (HubFrame): it
// opens a short form above itself, which answers in place, so that the page stays as it was.
// The one client component: a form that answers with `redirect()` would reload the page under
// it. The browser opens and closes the form (`popover`), with or without JavaScript.

const NOTICE: Record<Exclude<FeedbackState, 'sent' | null>, string> = {
  error: 'Write a few words first.',
  limit: 'That’s five today. Please try again tomorrow.',
}

// Ink on white: it stands on every screen, and tips none of them to red or blue (Spec 27).
const FEEDBACK =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 border-2 border-ink bg-paper py-2.5 leading-tight font-bold text-ink hover:bg-paper-2'

export function FeedbackButton() {
  // A new form each time it is closed: what was sent or said is gone when it opens again.
  const [round, setRound] = useState(0)
  return (
    <>
      <button
        type="button"
        popoverTarget="feedback"
        className={`${FEEDBACK} fixed right-3 bottom-3 z-20 px-3 shadow-[0_2px_8px_rgba(14,17,22,0.18)] sm:right-5 sm:bottom-5 sm:px-[18px]`}
        aria-label="Feedback"
        data-testid="feedback-button"
      >
        <Icon name="message" />
        <span className="hidden sm:inline">Feedback</span>
      </button>
      <div
        id="feedback"
        popover="auto"
        onToggle={(event) => {
          if (event.newState === 'closed') setRound((n) => n + 1)
        }}
        className="fixed inset-auto right-3 bottom-[64px] m-0 w-[min(380px,calc(100vw-24px))] border-2 border-ink bg-paper p-[18px] shadow-[0_4px_16px_rgba(14,17,22,0.2)] sm:right-5 sm:bottom-[76px]"
        data-testid="feedback"
      >
        <FeedbackForm key={round} />
      </div>
    </>
  )
}

function FeedbackForm() {
  const [state, action, pending] = useActionState(sendFeedback, null)
  const page = usePathname()

  if (state === 'sent') {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="font-bold" data-testid="feedback-sent">
          <Icon name="check" className="text-blue" /> Thanks! We’ll read it.
        </p>
        <button
          type="button"
          popoverTarget="feedback"
          popoverTargetAction="hide"
          className={`${quietAction} self-start`}
        >
          Close
        </button>
      </div>
    )
  }

  return (
    <form action={action} className="flex flex-col gap-3" data-testid="feedback-form">
      <label htmlFor="feedback-text" className="text-[17px] font-bold">
        Feedback or a bug
      </label>
      {state && (
        <p role="status" className="border-l-4 border-red pl-3 font-bold" data-testid="notice">
          {NOTICE[state]}
        </p>
      )}
      <textarea
        id="feedback-text"
        name="text"
        rows={4}
        required
        maxLength={FEEDBACK_MAX}
        className="w-full resize-y border-2 border-ink bg-paper px-3 py-2.5 leading-[1.45] focus:border-blue focus:outline-none"
        data-testid="feedback-text"
      />
      <input type="hidden" name="page" value={page} />
      <div className="flex flex-wrap items-center gap-3">
        <button className={button.primary} disabled={pending} data-testid="feedback-send">
          Send
        </button>
        <button
          type="button"
          popoverTarget="feedback"
          popoverTargetAction="hide"
          className={quietAction}
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
