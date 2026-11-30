'use client'

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from 'react'
import { send, type SendState } from '@/app/messages/actions'
import { Icon } from '../icon'
import { SizeCheck } from '../size-check'
import { button } from '../ui'
import { useConversation } from './conversation'

// The box to write in, at the foot of a conversation (the vault's project ",implement
// messaging in the hub", Spec 14, 22, 25; the prototype's Uncertain choice 6). Without
// scripts it is a plain form of the action (app/messages/actions.ts), whose page comes back.
// With them, it sends itself: Enter sends where there is a keyboard, Shift+Enter starts a new
// line, and on a phone Enter is a new line and the button sends; what is sent is out of the
// box at once and stands at the conversation's end, faded, until the hub's answer has it
// (conversation.tsx), so that the next one can be typed meanwhile. What was not sent goes
// back into the box, before what was typed since, with why. What the box holds is kept in the
// browser for the conversation (`localStorage`), across a reload and a deploy, until it is
// sent. Each message has an id of its own, which goes with it again where it is sent again
// unchanged: the hub stores it once (M 14).

type Refusal = NonNullable<SendState>['refused'] | 'failed'

const NOTICE: Record<Refusal, string> = {
  ended: 'Not sent: this project has ended.',
  gone: 'Not sent: you can no longer write here.',
  minute: 'Not sent: too many messages in a minute. Try again in a moment.',
  day: 'Not sent: too many new conversations today.',
  failed: 'Not sent: the hub couldn’t be reached. Try again.',
}

/** What the box held of a conversation, in this browser. */
const draftOf = (path: string) => `pfp-hub-draft:${path}`

function keep(path: string, text: string) {
  try {
    if (text) localStorage.setItem(draftOf(path), text)
    else localStorage.removeItem(draftOf(path))
  } catch {
    // A browser that keeps nothing (a private window that is full): the box holds it still.
  }
}

/**
 * `to`: the conversation, as its form names it to the action, a channel by its group's id or a
 * DM by the other person's; `path`, its page's address. `sentAs`: the id the page made for a
 * message sent without scripts.
 */
export function Composer({
  to,
  path,
  placeholder,
  sentAs,
}: {
  to: { channel: string } | { dm: string }
  path: string
  placeholder: string
  sentAs: string
}) {
  // The page's answer to a form that was sent without scripts (`useActionState`).
  const [state, action] = useActionState(send, null)
  const [notice, setNotice] = useState<Refusal | null>(state?.refused ?? null)
  const { add, toEnd } = useConversation()
  const box = useRef<HTMLTextAreaElement>(null)
  // What was not sent, with its id: sent again unchanged, it is the same message.
  const unsent = useRef<{ text: string; key: string } | null>(null)

  // As tall as what it holds, up to a few lines.
  const fit = () => {
    const field = box.current
    if (!field) return
    field.style.height = 'auto'
    field.style.height = `${Math.min(field.scrollHeight, 160)}px`
  }

  // What it held before the page loaded, once React has hydrated it (CLAUDE.md, Layout: forms).
  useEffect(() => {
    const field = box.current
    if (!field || field.value) return
    try {
      field.value = localStorage.getItem(draftOf(path)) ?? ''
    } catch {
      return
    }
    fit()
  }, [path])

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const field = box.current
    if (!field || !field.value.trim()) return
    const text = field.value
    const key = unsent.current?.text === text ? unsent.current.key : crypto.randomUUID()
    const form = new FormData(event.currentTarget)
    form.set('text', text)
    form.set('key', key)
    field.value = ''
    fit()
    keep(path, '')
    setNotice(null)
    toEnd()
    startTransition(async () => {
      add({ key, text })
      let answer: SendState | 'failed'
      try {
        answer = await send(null, form)
      } catch {
        answer = 'failed'
      }
      if (answer === null) {
        unsent.current = null
        return
      }
      unsent.current = { text, key }
      field.value = field.value ? `${text}\n${field.value}` : text
      keep(path, field.value)
      fit()
      setNotice(answer === 'failed' ? 'failed' : answer.refused)
    })
  }

  return (
    <form
      action={action}
      onSubmit={submit}
      className="relative flex-none border-t border-line bg-paper px-3 pt-3 pb-3 sm:px-4"
      data-testid="composer"
    >
      <SizeCheck className="mb-2" />
      {'channel' in to ? (
        <input type="hidden" name="channel" value={to.channel} />
      ) : (
        <input type="hidden" name="dm" value={to.dm} />
      )}
      <input type="hidden" name="key" value={sentAs} />
      {notice && (
        <p role="status" className="mb-2 border-l-4 border-red pl-3 font-bold" data-testid="notice">
          {NOTICE[notice]}
        </p>
      )}
      <div className="rounded-control border border-line-strong bg-paper p-1.5 focus-within:border-blue">
        <div className="flex items-end gap-1.5">
          <textarea
            ref={box}
            name="text"
            rows={1}
            required
            defaultValue={state?.text}
            onInput={(event) => {
              fit()
              keep(path, event.currentTarget.value)
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
              // A phone's Enter is a new line: its button sends.
              if (!matchMedia('(pointer: fine)').matches) return
              event.preventDefault()
              // An empty box sends nothing, and says nothing either.
              if (event.currentTarget.value.trim()) event.currentTarget.form?.requestSubmit()
            }}
            placeholder={placeholder}
            aria-label={placeholder}
            className="min-h-9 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-1.5 leading-snug outline-none placeholder:text-muted focus-visible:outline-none!"
            data-testid="composer-text"
          />
          <button
            className={`${button.primary} min-h-9 px-3 py-1.5`}
            aria-label="Send"
            data-testid="send"
          >
            <Icon name="send" />
          </button>
        </div>
      </div>
    </form>
  )
}
