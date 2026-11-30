'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from 'react'
import { edit, type EditState } from '@/app/messages/actions'
import { button, quietAction } from '../ui'

// A message's edit (the vault's project ",implement messaging in the hub", Spec 22; the
// prototype's Spec 10, its EditBox): the page at the message's `edit` address shows it in place of
// its text (lib/links.ts, `editPath`), so that it works without scripts too, where Save posts
// the form and the page comes back without it. With scripts it sends itself and then leads to the
// page without it, in place; Enter saves where there is a keyboard, and Escape is Cancel. What was
// not saved stays in it, with why.

type Refusal = NonNullable<EditState>['refused'] | 'failed'

const NOTICE: Record<Refusal, string> = {
  ended: 'Not saved: this project has ended.',
  gone: 'Not saved: you can no longer write here.',
  failed: 'Not saved: the hub couldn’t be reached. Try again.',
}

/** `message`: its id; `text`: what it says; `back`: the page without the edit. */
export function EditForm({ message, text, back }: { message: string; text: string; back: string }) {
  const [state, action] = useActionState(edit, null)
  const [notice, setNotice] = useState<Refusal | null>(state?.refused ?? null)
  const router = useRouter()
  const field = useRef<HTMLTextAreaElement>(null)
  // As it opens, the focus in it, and the caret at the end of the text, where an edit mostly goes.
  useEffect(() => {
    const box = field.current
    if (!box) return
    box.focus()
    box.setSelectionRange(box.value.length, box.value.length)
  }, [])
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    startTransition(async () => {
      let answer: EditState | 'failed'
      try {
        answer = await edit(null, form)
      } catch {
        answer = 'failed'
      }
      if (answer === null) router.replace(back, { scroll: false })
      else setNotice(answer === 'failed' ? 'failed' : answer.refused)
    })
  }
  return (
    <form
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
            router.replace(back, { scroll: false })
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
        <Link href={back} replace scroll={false} className={quietAction} data-testid="cancel-edit">
          Cancel
        </Link>
      </div>
    </form>
  )
}
