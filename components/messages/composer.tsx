'use client'

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from 'react'
import { send, type SendState } from '@/app/messages/actions'
import type { ChannelTask } from '@/data/messages'
import { dueLabel } from '@/lib/format'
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
//
// A thread's box has "Also send to" and its channel's name below it (the prototype's Spec 7); a
// project's channel's box has "+", "Link to a task", with its tasks (its Spec 8, its Uncertain
// choice 30; no "Attach a file": M 2.1): a `<details>` whose choices are the form's own, so that
// both work without scripts too. With scripts the task picked stands in the box, and goes with
// the message, as the tick does.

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
 * `to`: the conversation, as its form names it to the action, a channel by its group's id,
 * with its thread's first message in a thread's box, or a DM by the other person's; `path`, its
 * page's address. `sentAs`: the id the page made for a message sent without scripts. `alsoTo`:
 * of a thread's box, the channel's name. `tasks`: of a project's channel, its tasks.
 */
export function Composer({
  to,
  path,
  placeholder,
  sentAs,
  alsoTo,
  tasks = [],
}: {
  to: { channel: string; thread?: string } | { dm: string }
  path: string
  placeholder: string
  sentAs: string
  alsoTo?: string
  tasks?: ChannelTask[]
}) {
  // The page's answer to a form that was sent without scripts (`useActionState`).
  const [state, action] = useActionState(send, null)
  const [notice, setNotice] = useState<Refusal | null>(state?.refused ?? null)
  const { add, toEnd } = useConversation()
  const box = useRef<HTMLTextAreaElement>(null)
  // What was not sent, with its id: sent again unchanged, it is the same message.
  const unsent = useRef<{ text: string; key: string } | null>(null)
  // The task the message is linked to, and whether it goes to the channel too.
  const [task, setTask] = useState<string | null>(null)
  const [also, setAlso] = useState(false)
  const picker = useRef<HTMLDetailsElement>(null)
  const picked = tasks.find(({ id }) => id === task)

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
    const linked = { task, also }
    field.value = ''
    fit()
    keep(path, '')
    setTask(null)
    setAlso(false)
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
      setTask(linked.task)
      setAlso(linked.also)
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
        <>
          <input type="hidden" name="channel" value={to.channel} />
          {to.thread && <input type="hidden" name="thread" value={to.thread} />}
        </>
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
        {picked && (
          <div className="flex flex-wrap gap-1.5 px-1 pt-0.5 pb-1.5">
            <span
              className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-tag border border-line bg-paper-2 py-1 pr-1 pl-2 text-[14px] font-semibold"
              data-testid="linked-task"
            >
              <Icon name="task" className="text-blue" />
              <span className="truncate">{picked.title}</span>
              <button
                type="button"
                onClick={() => setTask(null)}
                className="grid size-6 flex-none cursor-pointer place-items-center rounded-full text-muted hover:bg-paper hover:text-ink"
                aria-label="Unlink the task"
                data-testid="unlink-task"
              >
                <Icon name="close" />
              </button>
            </span>
          </div>
        )}
        <div className="flex items-end gap-1.5">
          {tasks.length > 0 && (
            <TaskPicker
              tasks={tasks}
              task={task}
              pick={(id) => {
                setTask(id)
                if (picker.current) picker.current.open = false
                box.current?.focus()
              }}
              picker={picker}
            />
          )}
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
      {alsoTo && (
        <label className="mt-2 flex cursor-pointer items-center gap-2 text-[14px] text-muted">
          <input
            type="checkbox"
            name="also"
            checked={also}
            onChange={(event) => setAlso(event.target.checked)}
            className="size-4 flex-none accent-[var(--color-blue)]"
            data-testid="also-send"
          />
          <span className="truncate">
            Also send to <span className="font-semibold text-ink">{alsoTo}</span>
          </span>
        </label>
      )}
    </form>
  )
}

/**
 * The box's "+" of a project's channel: "Link to a task", with every task of the project, done
 * ones grey, each with whose it is and its day or that it is done (the prototype's Uncertain
 * choice 30; screen 7). A `<details>`, which opens without scripts, whose choices are the
 * form's: the task picked goes with the message; with scripts, picking one closes it, and a
 * click elsewhere does too.
 */
function TaskPicker({
  tasks,
  task,
  pick,
  picker,
}: {
  tasks: ChannelTask[]
  task: string | null
  pick: (id: string) => void
  picker: RefObject<HTMLDetailsElement | null>
}) {
  useEffect(() => {
    const close = (event: MouseEvent) => {
      const open = picker.current
      if (open?.open && !open.contains(event.target as Node)) open.open = false
    }
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [picker])
  return (
    <details ref={picker} className="flex-none" data-testid="composer-plus">
      <summary
        className="grid size-9 cursor-pointer list-none place-items-center rounded-full text-xl text-muted hover:bg-paper-2 hover:text-ink [&::-webkit-details-marker]:hidden"
        aria-label="Link to a task"
        title="Link to a task"
      >
        <Icon name="plus" />
      </summary>
      <div
        className="absolute right-3 bottom-full left-3 z-10 mb-1 panel py-2 shadow-lg sm:right-auto sm:w-[300px]"
        data-testid="task-picker"
      >
        <p className="px-4 pt-1 pb-2 text-[13px] font-extrabold tracking-[0.07em] text-muted uppercase">
          Link to a task
        </p>
        <ul className="max-h-[min(360px,50dvh)] overflow-y-auto">
          {tasks.map((each) => (
            <li key={each.id}>
              <label
                className="flex w-full cursor-pointer flex-col px-4 py-2 text-left hover:bg-paper-2 has-checked:bg-blue-tint"
                data-testid="task-option"
              >
                <input
                  type="radio"
                  name="task"
                  value={each.id}
                  checked={task === each.id}
                  onChange={() => pick(each.id)}
                  className="sr-only"
                />
                <span className={`font-semibold ${each.done ? 'text-muted' : ''}`}>
                  {each.title}
                </span>
                <span className="text-[13px] text-muted">
                  {each.who ?? 'Open'}
                  {each.done ? ' · Done' : each.due ? ` · ${dueLabel(each.due)}` : ''}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </div>
    </details>
  )
}
