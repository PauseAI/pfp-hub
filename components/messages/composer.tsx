'use client'

import { useActionState, useEffect, useRef } from 'react'
import { send, type SendState } from '@/app/messages/actions'
import { Icon } from '../icon'
import { SizeCheck } from '../size-check'
import { button } from '../ui'

// The box to write in, at the foot of a conversation (the vault's project ",implement
// messaging in the hub", Spec 22, 25): a form whose action answers in place
// (app/messages/actions.ts), so that the conversation stays as it is around it; without
// scripts the same form is sent, and the page comes back. A message that was not sent stays
// in the box, with why.

const NOTICE: Record<NonNullable<SendState>['refused'], string> = {
  ended: 'Not sent: this project has ended.',
  gone: 'Not sent: you can no longer write here.',
}

/** `channel`: the id of the group whose channel the message goes into. */
export function Composer({ channel, placeholder }: { channel: string; placeholder: string }) {
  const [state, action, pending] = useActionState(send, null)
  const box = useRef<HTMLTextAreaElement>(null)
  // As tall as what it holds, up to a few lines: also once a sent form has emptied it.
  const fit = () => {
    const field = box.current
    if (!field) return
    field.style.height = 'auto'
    field.style.height = `${Math.min(field.scrollHeight, 160)}px`
  }
  useEffect(fit, [state, pending])
  return (
    <form
      action={action}
      className="relative flex-none border-t border-line bg-paper px-3 pt-3 pb-3 sm:px-4"
      data-testid="composer"
    >
      <SizeCheck className="mb-2" />
      <input type="hidden" name="channel" value={channel} />
      {state && (
        <p role="status" className="mb-2 border-l-4 border-red pl-3 font-bold" data-testid="notice">
          {NOTICE[state.refused]}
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
            onInput={fit}
            placeholder={placeholder}
            aria-label={placeholder}
            className="min-h-9 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-1.5 leading-snug outline-none placeholder:text-muted focus-visible:outline-none!"
            data-testid="composer-text"
          />
          <button
            className={`${button.primary} min-h-9 px-3 py-1.5`}
            disabled={pending}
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
