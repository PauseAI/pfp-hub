'use client'

import { useEffect, useRef, useState } from 'react'
import { FEEDBACK_KINDS, type FeedbackKind } from '@/world'
import { Icon } from './icon'
import { button, quietAction } from './ui'

// The Feedback button, as on `main` (its components/feedback.tsx): in the bottom right corner of
// every page, a short form above it that asks what kind of feedback it is and answers in place.
// New (Spec 17, 18): the kind "Report someone", reporting a message or a person, which has no
// button of its own; and "Ask the PFP team" on an empty Messages opens it with "Question"
// picked (`openFeedback`). Its words say what it now holds: help as well as feedback, read by
// the PFP team, who answer a question in Messages. Nothing is sent.

const OPEN = 'pfp-feedback'

/** Opens the form, with `kind` picked. */
export function openFeedback(kind: FeedbackKind) {
  window.dispatchEvent(new CustomEvent<FeedbackKind>(OPEN, { detail: kind }))
}

const THANKS: Record<FeedbackKind, string> = {
  question: 'Thanks! The answer comes in Messages.',
  report: 'Thanks. An admin will look into it.',
  problem: 'Thanks! We’ll read it.',
  other: 'Thanks! We’ll read it.',
}

// Ink on white: it stands on every screen, and tips none of them to red or blue.
const BUTTON =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-line-strong bg-paper py-2.5 leading-tight font-bold text-ink hover:bg-paper-2'

/**
 * `messages`: on Messages, where a box to write in fills the foot of the panes: on a laptop the
 * button stands bottom left, over the list of conversations, and on a phone only on that list
 * (`hidden` elsewhere).
 */
export function FeedbackButton({
  messages = false,
  hidden = false,
}: {
  messages?: boolean
  hidden?: boolean
}) {
  // A new form each time it is closed: what was sent or said is gone when it opens again.
  const [round, setRound] = useState(0)
  const [kind, setKind] = useState<FeedbackKind | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const open = (event: Event) => {
      setKind((event as CustomEvent<FeedbackKind>).detail)
      setRound((n) => n + 1)
      panel.current?.showPopover()
    }
    window.addEventListener(OPEN, open)
    return () => window.removeEventListener(OPEN, open)
  }, [])
  const side = messages ? 'right-3 sm:right-5 lg:right-auto lg:left-5' : 'right-3 sm:right-5'
  return (
    <>
      <button
        type="button"
        popoverTarget="feedback"
        className={`${BUTTON} fixed bottom-3 z-20 px-3 shadow-[0_2px_8px_rgba(14,17,22,0.18)] sm:bottom-5 sm:px-[18px] ${side} ${hidden ? 'max-lg:hidden' : ''}`}
        aria-label="Help & feedback"
        data-testid="feedback-button"
      >
        <Icon name="help" />
        <span className="hidden sm:inline">Help & feedback</span>
      </button>
      <div
        ref={panel}
        id="feedback"
        popover="auto"
        onToggle={(event) => {
          if (event.newState === 'closed') {
            setKind(null)
            setRound((n) => n + 1)
          }
        }}
        className={`fixed inset-auto bottom-[64px] m-0 w-[min(380px,calc(100vw-24px))] panel p-[18px] shadow-lg sm:bottom-[76px] ${side}`}
        data-testid="feedback"
      >
        <FeedbackForm key={round} kind={kind} />
      </div>
    </>
  )
}

function FeedbackForm({ kind }: { kind: FeedbackKind | null }) {
  const [picked, setPicked] = useState<FeedbackKind | null>(kind)
  const [text, setText] = useState('')
  const [sent, setSent] = useState(false)
  const [refused, setRefused] = useState(false)

  if (sent && picked) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="font-bold" data-testid="feedback-sent">
          <Icon name="check" className="text-blue" /> {THANKS[picked]}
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
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (picked && text.trim()) setSent(true)
        else setRefused(true)
      }}
      className="flex flex-col gap-3"
      data-testid="feedback-form"
    >
      <fieldset>
        <legend className="mb-2.5 text-[17px] font-bold">Write to the PFP team</legend>
        <div className="flex flex-wrap gap-2" data-testid="feedback-kinds">
          {(Object.keys(FEEDBACK_KINDS) as FeedbackKind[]).map((each) => (
            <label
              key={each}
              className="inline-flex cursor-pointer items-center gap-2 rounded-control border-2 border-line bg-paper px-3 py-1.5 text-[15px] font-semibold hover:border-blue has-checked:border-blue has-checked:bg-blue-tint has-checked:text-blue"
            >
              <input
                type="radio"
                name="kind"
                value={each}
                checked={picked === each}
                onChange={() => setPicked(each)}
                className="size-4 accent-blue"
                data-testid={`feedback-${each}`}
              />
              {FEEDBACK_KINDS[each]}
            </label>
          ))}
        </div>
      </fieldset>
      {refused && (
        <p role="status" className="border-l-4 border-red pl-3 font-bold" data-testid="notice">
          Pick what it is, and write a few words.
        </p>
      )}
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={4}
        aria-label="What you’d like to tell us"
        className="input-box w-full resize-y px-3 py-2.5 leading-[1.45]"
        data-testid="feedback-text"
      />
      <div className="flex flex-wrap items-center gap-3">
        <button className={button.primary} data-testid="feedback-send">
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
