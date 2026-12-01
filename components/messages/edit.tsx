'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from 'react'
import { edit, type EditState } from '@/app/messages/actions'
import { LONGEST, tooLong } from '@/lib/messages'
import { button, quietAction } from '../ui'

// A message's edit (the vault's project ",implement messaging in the hub", Spec 22; the
// prototype's Spec 10, its EditBox): the page at the message's `edit` address shows it in place of
// its text (lib/links.ts, `editPath`), so that it works without scripts too, where Save posts
// the form and the page comes back without it. With scripts it sends itself and then leads to the
// page without it, in place; Enter saves where there is a keyboard, and Escape is Cancel. What was
// not saved stays in it, with why; a text longer than a message may be (M 14) is not sent at all.
// Left with the focus in it, the focus stands on the message's ⋯.

type Refusal = NonNullable<EditState>['refused'] | 'failed'

const NOTICE: Record<Refusal, string> = {
  ended: 'Not saved: this project has ended.',
  gone: 'Not saved: you can no longer write here.',
  minute: 'Not saved: too many messages in a minute. Try again in a moment.',
  day: 'Not saved: too much written today. Try again tomorrow.',
  long: `Not saved: longer than ${LONGEST.toLocaleString('en-US')} characters.`,
  failed: 'Not saved: the hub couldn’t be reached. Try again.',
}

/** `message`: its id; `text`: what it says; `back`: the page without the edit. */
export function EditForm({ message, text, back }: { message: string; text: string; back: string }) {
  const [state, action] = useActionState(edit, null)
  const [notice, setNotice] = useState<Refusal | null>(state?.refused ?? null)
  const router = useRouter()
  const field = useRef<HTMLTextAreaElement>(null)
  const form = useRef<HTMLFormElement>(null)
  // Whether the focus was in it as it was left: once the page is without it, on the message's ⋯.
  const returning = useRef(false)
  const leave = () => {
    returning.current = form.current?.contains(document.activeElement) ?? false
    router.replace(back, { scroll: false })
  }
  useEffect(
    () => () => {
      if (!returning.current) return
      const menu = `[data-id="${CSS.escape(message)}"] [data-testid="message-menu"] summary`
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>(menu)?.focus({ preventScroll: true }),
      )
    },
    [message],
  )
  // As it opens, the focus in it, and the caret at the end of the text, where an edit mostly goes.
  useEffect(() => {
    const box = field.current
    if (!box) return
    box.focus()
    box.setSelectionRange(box.value.length, box.value.length)
  }, [])
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (tooLong(field.current?.value.trim() ?? '')) {
      setNotice('long')
      return
    }
    const form = new FormData(event.currentTarget)
    startTransition(async () => {
      let answer: EditState | 'failed'
      try {
        answer = await edit(null, form)
      } catch {
        answer = 'failed'
      }
      if (answer === null) leave()
      else setNotice(answer === 'failed' ? 'failed' : answer.refused)
    })
  }
  return (
    <form
      ref={form}
      action={action}
      onSubmit={submit}
      className="mt-1 flex flex-col gap-2"
      data-testid="edit-form"
    >
      <input type="hidden" name="message" value={message} />
      <input type="hidden" name="back" value={back} />
      {notice && (
        <p role="status" className="border-l-4 border-red pl-3 font-bold" data-testid="notice">
          {NOTICE[notice]}
        </p>
      )}
      <textarea
        ref={field}
        name="text"
        rows={3}
        required
        defaultValue={state?.text ?? text}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            leave()
            return
          }
          if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
          // A phone's Enter is a new line: its Save saves.
          if (!matchMedia('(pointer: fine)').matches) return
          event.preventDefault()
          event.currentTarget.form?.requestSubmit()
        }}
        aria-label="Edit the message"
        className="input-box w-full resize-none px-3 py-2"
        data-testid="edit-text"
      />
      <div className="flex items-center gap-4">
        <button className={button.tool} data-testid="save-edit">
          Save
        </button>
        <Link
          href={back}
          replace
          scroll={false}
          onClick={() => {
            returning.current = form.current?.contains(document.activeElement) ?? false
          }}
          className={quietAction}
          data-testid="cancel-edit"
        >
          Cancel
        </Link>
      </div>
    </form>
  )
}
