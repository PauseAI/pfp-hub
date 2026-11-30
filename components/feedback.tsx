'use client'

import { usePathname } from 'next/navigation'
import { useActionState, useState } from 'react'
import { sendFeedback, type FeedbackState } from '@/app/feedback/actions'
import { FEEDBACK_KINDS } from '@/lib/feedback'
import { Icon } from './icon'
import { SizeCheck } from './size-check'
import { button, quietAction } from './ui'

// The feedback button in the bottom right corner of every page for whoever is signed in, in
// the hub or before it (HubFrame): it opens a short form above itself, which asks what kind of
// feedback it is (the project ",create hub v2", Spec 21.1) and answers in place, so that the
// page stays as it was. A client component: a form that answers with `redirect()` would
// reload the page under it. The browser opens and closes the form (`popover`), with or without
// JavaScript. A feedback that is not sent stays in the form, its kind picked, to send later or
// to copy.

const NOTICE: Record<Exclude<FeedbackState, 'sent' | null>['refused'], string> = {
  error: 'Pick what it is, and write a few words.',
  limit: 'That’s five today. Please try again tomorrow.',
}

// Ink on white: it stands on every screen, and tips none of them to red or blue (Spec 27).
const FEEDBACK =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-line-strong bg-paper py-2.5 leading-tight font-bold text-ink hover:bg-paper-2'

/**
 * `compact`: its mark alone at every width, as on a phone. For the page that fills the window
 * (the map), whose panel reaches the corner: the word would lie over the panel's buttons.
 * `messages`: on Messages, where a box to write in fills the foot of a conversation (the
 * vault's project ",create messaging prototype", Uncertain choice 35): on a laptop it stands
 * bottom left, below the list of conversations, and on a phone on that list alone
 * (`offPhone`: a conversation is open, and the phone shows no list).
 */
export function FeedbackButton({
  compact = false,
  messages = false,
  offPhone = false,
}: {
  compact?: boolean
  messages?: boolean
  offPhone?: boolean
}) {
  // A new form each time it is closed: what was sent or said is gone when it opens again.
  const [round, setRound] = useState(0)
  const side = messages ? 'right-3 sm:right-5 lg:right-auto lg:left-5' : 'right-3 sm:right-5'
  return (
    <>
      <button
        type="button"
        popoverTarget="feedback"
        className={`${FEEDBACK} fixed bottom-3 z-20 px-3 shadow-[0_2px_8px_rgba(14,17,22,0.18)] sm:bottom-5 ${side} ${compact ? '' : 'sm:px-[18px]'} ${offPhone ? 'max-lg:hidden' : ''}`}
        aria-label="Feedback"
        data-testid="feedback-button"
      >
        <Icon name="message" />
        {!compact && <span className="hidden sm:inline">Feedback</span>}
      </button>
      <div
        id="feedback"
        popover="auto"
        onToggle={(event) => {
          if (event.newState === 'closed') setRound((n) => n + 1)
        }}
        className={`fixed inset-auto bottom-[64px] m-0 w-[min(380px,calc(100vw-24px))] panel p-[18px] shadow-lg sm:bottom-[76px] ${side}`}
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
      <SizeCheck />
      <fieldset>
        <legend className="mb-2.5 text-[17px] font-bold">Feedback</legend>
        <div className="flex flex-wrap gap-2" data-testid="feedback-kinds">
          {Object.entries(FEEDBACK_KINDS).map(([kind, label]) => (
            <label
              key={kind}
              className="inline-flex cursor-pointer items-center gap-2 rounded-control border-2 border-line bg-paper px-3 py-1.5 text-[15px] font-semibold hover:border-blue has-checked:border-blue has-checked:bg-blue-tint has-checked:text-blue"
            >
              <input
                type="radio"
                name="kind"
                value={kind}
                defaultChecked={state?.kind === kind}
                required
                className="size-4 accent-blue"
                data-testid={`feedback-${kind}`}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {state && (
        <p role="status" className="border-l-4 border-red pl-3 font-bold" data-testid="notice">
          {NOTICE[state.refused]}
        </p>
      )}
      <textarea
        name="text"
        rows={4}
        defaultValue={state?.text}
        required
        aria-label="Your feedback"
        className="input-box w-full resize-y px-3 py-2.5 leading-[1.45]"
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
