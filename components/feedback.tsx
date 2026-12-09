'use client'

import { usePathname } from 'next/navigation'
import { useActionState, useEffect, useRef, useState } from 'react'
import { sendFeedback, type FeedbackState } from '@/app/feedback/actions'
import type { FeedbackKind } from '@/generated/prisma/client'
import { kindsFor } from '@/lib/feedback'
import { Icon } from './icon'
import { SizeCheck } from './size-check'
import { button, quietAction } from './ui'

// The feedback button in the bottom right corner of every page for whoever is signed in, in
// the hub or before it (HubFrame): it opens a short form above itself, which asks what kind of
// feedback it is (the project ",create hub v2", Spec 21.1) and answers in place, so that the
// page stays as it was. A client component: a form that answers with `redirect()` would
// reload the page under it. The browser opens and closes the form (`popover`), with or without
// JavaScript. A feedback that is not sent stays in the form, its kind picked, to send later or
// to copy. What the form holds is kept in the browser for the person (`localStorage`, as
// Messages' box keeps its drafts), until it is sent or Cancel takes it away: a click elsewhere
// closes the form, and another page opens a form of its own, both with it still in.
//
// For whoever has messaging (`messaging`; the vault's project ",implement messaging in the hub",
// Spec 31, and its prototype's Spec 17 and 18, Uncertain choice 35, screens 13 and 14) it is
// "Help & feedback", with a question mark, as the speech bubble is Messages' now: titled "Write
// to the PFP team", with "Report someone" among its kinds, where a message is reported, and
// after a question "The answer comes in Messages.", where an admin answers it ("Reply in a DM"
// on /feedback). "Ask the PFP team" (`AskTheTeam`) opens it with Question picked. For anybody
// else it is as it was.

/** The event by which "Ask the PFP team" opens the form with a kind picked (`AskTheTeam`). */
const OPEN = 'pfp-feedback'

const NOTICE: Record<Extract<FeedbackState, { refused: string }>['refused'], string> = {
  error: 'Pick what it is, and write a few words.',
  limit: 'That’s five today. Please try again tomorrow.',
}

/** Where this browser keeps what the form held, for the person signed in (`reader`). */
const draftOf = (reader: string) => `pfp-hub-feedback:${reader}`

/** Keeps what the form holds; `null`, once it is sent or Cancel is pressed, forgets it. */
function keep(reader: string, form: HTMLFormElement | null) {
  const data = form ? new FormData(form) : null
  const draft = { kind: data?.get('kind') ?? null, text: data?.get('text') ?? '' }
  try {
    if (draft.kind || draft.text) localStorage.setItem(draftOf(reader), JSON.stringify(draft))
    else localStorage.removeItem(draftOf(reader))
  } catch {
    // A browser that keeps nothing: the form holds it still, until it is closed.
  }
}

/** What the form held, as `keep` left it. */
function kept(reader: string): { kind: unknown; text: unknown } | null {
  try {
    return JSON.parse(localStorage.getItem(draftOf(reader)) ?? 'null')
  } catch {
    return null
  }
}

/** What the form says once it was sent, by its kind, to whoever has messaging. */
const THANKS: Record<FeedbackKind, string> = {
  question: 'Thanks! The answer comes in Messages.',
  problem: 'Thanks! We’ll read it.',
  report: 'Thanks. An admin will look into it.',
  other: 'Thanks! We’ll read it.',
}

// Ink on white: it stands on every screen, and tips none of them to red or blue (Spec 27).
const FEEDBACK =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-line-strong bg-paper py-2.5 leading-tight font-bold text-ink hover:bg-paper-2'

/**
 * `compact`: its mark alone at every width, as on a phone. For the pages that fill the window:
 * the map, whose panel reaches the corner, where the word would lie over the panel's buttons;
 * and Messages, where a box to write in fills the foot of a conversation, and on a laptop leaves
 * the corner free beside its Send (`feedbackRoom` in components/ui.tsx; Simon, 2026-12-09:
 * bottom right everywhere). `offPhone`: on a phone it stands on Messages' list alone (a
 * conversation is open, and the phone shows no list, but its box).
 */
export function FeedbackButton({
  reader,
  compact = false,
  offPhone = false,
  messaging = false,
}: {
  /** The person signed in, whose the form's draft is (`draftOf`). */
  reader: string
  compact?: boolean
  offPhone?: boolean
  /** The person has messaging: "Help & feedback", with its kinds and words (the head). */
  messaging?: boolean
}) {
  // A new form each time it is closed: what was sent or said is gone when it opens again.
  const [round, setRound] = useState(0)
  // The kind "Ask the PFP team" picked, until the form is closed.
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
  const label = messaging ? 'Help & feedback' : 'Feedback'
  return (
    <>
      <button
        type="button"
        popoverTarget="feedback"
        className={`${FEEDBACK} fixed bottom-3 z-20 px-3 shadow-[0_2px_8px_rgba(14,17,22,0.18)] right-3 sm:right-5 sm:bottom-5 ${compact ? '' : 'sm:px-[18px]'} ${offPhone ? 'max-lg:hidden' : ''}`}
        aria-label={label}
        data-testid="feedback-button"
      >
        <Icon name={messaging ? 'help' : 'message'} />
        {!compact && <span className="hidden sm:inline">{label}</span>}
      </button>
      <div
        ref={panel}
        id="feedback"
        popover="auto"
        onToggle={(event) => {
          if (event.newState !== 'closed') return
          setKind(null)
          setRound((n) => n + 1)
        }}
        className="fixed inset-auto right-3 bottom-[64px] m-0 w-[min(380px,calc(100vw-24px))] panel p-[18px] shadow-lg sm:right-5 sm:bottom-[76px]"
        data-testid="feedback"
      >
        <FeedbackForm key={round} kind={kind} messaging={messaging} reader={reader} />
      </div>
    </>
  )
}

/**
 * "Ask the PFP team" (the vault's project ",create messaging prototype", Spec 17; screens 13 and
 * 14): it opens the feedback form with Question picked. Without scripts the browser opens the
 * form all the same, and the kind is picked there.
 */
export function AskTheTeam() {
  return (
    <button
      type="button"
      popoverTarget="feedback"
      popoverTargetAction="show"
      onClick={() => window.dispatchEvent(new CustomEvent(OPEN, { detail: 'question' }))}
      className={`${button.secondary} flex-none`}
      data-testid="ask-team"
    >
      Ask the PFP team
    </button>
  )
}

function FeedbackForm({
  kind,
  messaging,
  reader,
}: {
  kind: FeedbackKind | null
  messaging: boolean
  reader: string
}) {
  const [state, action, pending] = useActionState(sendFeedback, null)
  const page = usePathname()
  const form = useRef<HTMLFormElement>(null)
  const sent = state !== null && 'sent' in state

  // What it held before it was closed, or on another page, once React has hydrated it
  // (CLAUDE.md, Layout, 10.6); the kind that "Ask the PFP team" picked stands.
  useEffect(() => {
    const fields = form.current
    const draft = kept(reader)
    if (!fields || !draft) return
    const text = fields.elements.namedItem('text') as HTMLTextAreaElement
    if (!text.value && typeof draft.text === 'string') text.value = draft.text
    const radios = Array.from(fields.querySelectorAll<HTMLInputElement>('input[name=kind]'))
    const picked = radios.find((radio) => radio.value === draft.kind)
    if (!kind && picked) picked.checked = true
    keep(reader, fields)
  }, [kind, reader])

  useEffect(() => {
    if (sent) keep(reader, null)
  }, [sent, reader])

  if (state && 'sent' in state) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="font-bold" data-testid="feedback-sent">
          <Icon name="check" className="text-blue" />{' '}
          {messaging ? THANKS[state.sent] : 'Thanks! We’ll read it.'}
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
      ref={form}
      action={action}
      onChange={(event) => keep(reader, event.currentTarget)}
      className="flex flex-col gap-3"
      data-testid="feedback-form"
    >
      <SizeCheck />
      <fieldset>
        <legend className="mb-2.5 text-[17px] font-bold">
          {messaging ? 'Write to the PFP team' : 'Feedback'}
        </legend>
        <div className="flex flex-wrap gap-2" data-testid="feedback-kinds">
          {kindsFor(messaging).map(([each, label]) => (
            <label
              key={each}
              className="inline-flex cursor-pointer items-center gap-2 rounded-control border-2 border-line bg-paper px-3 py-1.5 text-[15px] font-semibold hover:border-blue has-checked:border-blue has-checked:bg-blue-tint has-checked:text-blue"
            >
              <input
                type="radio"
                name="kind"
                value={each}
                defaultChecked={(state?.kind ?? kind) === each}
                required
                className="size-4 accent-blue"
                data-testid={`feedback-${each}`}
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
        aria-label={messaging ? 'What you’d like to tell us' : 'Your feedback'}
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
          onClick={() => keep(reader, null)}
          className={quietAction}
          data-testid="feedback-cancel"
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
