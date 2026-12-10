'use client'

import {
  startTransition,
  useActionState,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { send, type SendState } from '@/app/messages/actions'
import type { About, ChannelTask } from '@/data/messages'
import { dueLabel, membersLabel, whoHasLabel } from '@/lib/format'
import { draftKey, LONGEST, mentionsTyped, tooLong, type Mentionable } from '@/lib/messages'
import { Icon } from '../icon'
import { button, feedbackRoom } from '../ui'
import { Attachments, useAttachments } from './attach'
import { useConversation } from './conversation'
import { useScripts } from './menu'
import { Avatar } from './parts'

// The box to write in, at the foot of a conversation (the vault's project ",implement
// messaging in the hub", Spec 14, 22, 25; the prototype's Uncertain choice 6). Without
// scripts it is a plain form of the action (app/messages/actions.ts), whose page comes back.
// With them, it sends itself: Enter sends where there is a keyboard, Shift+Enter starts a new
// line, and on a phone Enter is a new line and the button sends; what is sent is out of the
// box at once and stands at the conversation's end, faded, until the hub's answer has it
// (conversation.tsx), so that the next one can be typed meanwhile. What was not sent goes
// back into the box, before what was typed since, with why. One longer than a message may be
// (M 14: `LONGEST`) is not sent at all, and says so; the hub refuses it too, also without
// scripts, and that keeps any form of the box below the 1 MB of an action's request
// (components/size-check.tsx). What the box holds is kept in the browser for the conversation
// (`localStorage`), across a reload and a deploy, until it is sent. Each message has an id of its
// own, which goes with it again where it is sent again unchanged: the hub stores it once (M 14).
//
// A thread's box has "Also send to" and its channel's name below it (the prototype's Spec 7); a
// project's channel's box has "+", "Link to a task", with its tasks (its Spec 8, its Uncertain
// choice 30): a `<details>` whose choices are the form's own, so that both work without scripts
// too. With scripts the task picked stands in the box, and goes with the message, as the tick
// does. With scripts, and where files are on (`attach`), every box's "+" has "Attach a file"
// first (rule 70; the vault's item "let people send files in the hub's messages", Files 1), and
// a file dropped on the box or pasted into it is attached too (attach.tsx): a message may then
// be its files alone.
//
// In a channel, an @ offers its people (M 9; the prototype's screen 10), and `@channel` first to
// whoever manages its group (M 4.3): picked, the name stands in the text, the first one where
// nobody else there has it, and the person goes with the message (`mention`), which tells two of
// the same name apart; the arrows move through what is offered, Enter and Tab pick, Escape
// closes it. Without scripts, @ and a name that only one of them has mentions them all the same
// (lib/messages.ts, `mentionsIn`). While it is typed, what will be a mention once it is sent, and
// `@channel` where it will reach everyone, stands on the blue of a sent mention (Simon,
// 2026-12-01: "people see oh, okay, the mention actually works"), drawn behind the box's own
// text (`Marks`), which stays the browser's to type, select and correct in. A DM's box carries
// the card its address named (`about`: M 10).

type Refusal = NonNullable<SendState>['refused'] | 'failed'

/** One whom an @ offers, with what picking them puts into the text (data/messages.ts). */
type Picked = Mentionable & { written: string }

const NOTICE: Record<Refusal, string> = {
  ended: 'Not sent: this project has ended.',
  gone: 'Not sent: you can no longer write here.',
  minute: 'Not sent: too many messages in a minute. Try again in a moment.',
  day: 'Not sent: too much written today. Try again tomorrow.',
  dms: 'Not sent: too many new conversations today.',
  long: `Not sent: longer than ${LONGEST.toLocaleString('en-US')} characters.`,
  files: 'Not sent: its files are gone. Attach them again.',
  failed: 'Not sent: the hub couldn’t be reached. Try again.',
}

/** What the box held of a conversation, in this browser, for the person signed in (`draftKey`). */
const draftOf = (path: string) =>
  draftKey(document.querySelector('[data-reader]')?.getAttribute('data-reader') ?? '', path)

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
 * with its thread's first message in a thread's box, or the task whose discussion its message
 * begins in the box of a task's page that has none yet, or a DM by the other person's; `path`,
 * the address its draft is kept by, its page's. `back`: where a form sent without scripts
 * leads back to, where that is not the conversation's own page (a task's). `sentAs`: the id
 * the page made for a message sent without scripts. `alsoTo`: of a thread's box, the channel's
 * name. `tasks`: of a project's channel, its tasks. `mentionable`: of a channel, whom an @
 * offers; `everyone`: how many `@channel` reaches, where the reader may write it. `about`: of a
 * DM, the card its next message carries. `focus`: the box takes the focus as it opens, where
 * there is a keyboard (a conversation or a thread opened on a laptop), so that one writes at once
 * and finds the newest messages right above it. `corner`: the box of Messages' rightmost pane,
 * beside the feedback button (`feedbackRoom`). `attach`: files are on (lib/file-store.ts).
 */
export function Composer({
  to,
  path,
  back,
  placeholder,
  sentAs,
  alsoTo,
  tasks = [],
  mentionable = [],
  everyone = null,
  about = null,
  focus = false,
  corner = false,
  attach = false,
}: {
  to: { channel: string; thread?: string; task?: string } | { dm: string }
  path: string
  back?: string
  placeholder: string
  sentAs: string
  alsoTo?: string
  tasks?: ChannelTask[]
  mentionable?: Picked[]
  everyone?: number | null
  about?: About | null
  focus?: boolean
  corner?: boolean
  attach?: boolean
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
  // The people the suggestions put in, and what is typed after an @ before the caret.
  const [mentions, setMentions] = useState<string[]>([])
  const [typed, setTyped] = useState<{ start: number; text: string } | null>(null)
  const [active, setActive] = useState(0)
  const offered = offeredFor(typed?.text ?? null, mentionable, everyone)
  // What it holds, for what of it will be a mention (`Marks`).
  const [text, setText] = useState('')
  const marks = text.includes('@')
    ? mentionsTyped(text, mentionable, mentions, everyone !== null)
    : []
  // Its files (rule 70), which need scripts, and the field that picks them.
  const attachments = useAttachments()
  const attaching = useScripts() && attach
  const picking = useRef<HTMLInputElement>(null)

  // As tall as what it holds, up to a few lines; and what it holds, for its marks.
  const fit = () => {
    const field = box.current
    if (!field) return
    field.style.height = 'auto'
    field.style.height = `${Math.min(field.scrollHeight, 160)}px`
    setText(field.value)
  }

  // What it held before the page loaded, once React has hydrated it (CLAUDE.md, Layout, 10.6).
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

  // As it opens on a laptop: a phone's keyboard would cover the conversation.
  useEffect(() => {
    if (focus && matchMedia('(pointer: fine)').matches) box.current?.focus({ preventScroll: true })
  }, [focus])

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const field = box.current
    // Its files go with it once each is uploaded; a message may be its files alone.
    const files = attachments.files.filter(({ id }) => id !== null)
    if (!field || attachments.busy || (!field.value.trim() && files.length === 0)) return
    if (tooLong(field.value.trim())) {
      setNotice('long')
      return
    }
    const text = field.value
    const key = unsent.current?.text === text ? unsent.current.key : crypto.randomUUID()
    const form = new FormData(event.currentTarget)
    form.set('text', text)
    form.set('key', key)
    const linked = { task, also, mentions }
    field.value = ''
    fit()
    keep(path, '')
    attachments.clear()
    setTask(null)
    setAlso(false)
    setMentions([])
    setTyped(null)
    setNotice(null)
    toEnd()
    startTransition(async () => {
      add({ key, text, files: files.map(({ name }) => name) })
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
      setMentions(linked.mentions)
      if (answer === 'failed' || answer.refused !== 'files') attachments.restore(files)
      setNotice(answer === 'failed' ? 'failed' : answer.refused)
    })
  }

  // What is typed after an @ that begins a word, up to the caret: what the suggestions match.
  const look = () => {
    const field = box.current
    if (!field || mentionable.length + (everyone === null ? 0 : 1) === 0) return
    const before = field.value.slice(0, field.selectionStart ?? 0)
    const at = /(?:^|[^\p{L}\p{M}\p{N}_])@(\p{L}*)$/u.exec(before)
    const next = at ? { start: before.length - at[1].length - 1, text: at[1] } : null
    if (next?.start !== typed?.start || next?.text !== typed?.text) setActive(0)
    setTyped(next)
  }

  // The one picked: its name in place of what was typed after the @, and a space after it.
  const mention = (who: Picked | 'channel') => {
    const field = box.current
    if (!field || !typed) return
    const name = who === 'channel' ? 'channel' : who.written
    const end = typed.start + 1 + typed.text.length
    field.value = `${field.value.slice(0, typed.start)}@${name} ${field.value.slice(end)}`
    const caret = typed.start + name.length + 2
    field.setSelectionRange(caret, caret)
    field.focus()
    fit()
    keep(path, field.value)
    if (who !== 'channel' && !mentions.includes(who.id)) setMentions([...mentions, who.id])
    setTyped(null)
  }

  return (
    <form
      action={action}
      onSubmit={submit}
      // A file dropped on the box is attached (rule 70).
      onDragOver={(event) => {
        if (attaching && event.dataTransfer.types.includes('Files')) event.preventDefault()
      }}
      onDrop={(event) => {
        if (!attaching || event.dataTransfer.files.length === 0) return
        event.preventDefault()
        attachments.add(event.dataTransfer.files)
      }}
      className={`relative flex-none border-t border-line bg-paper px-3 pt-3 pb-3 sm:px-4 ${corner ? feedbackRoom : ''}`}
      data-testid="composer"
    >
      {'channel' in to ? (
        <>
          <input type="hidden" name="channel" value={to.channel} />
          {to.thread && <input type="hidden" name="thread" value={to.thread} />}
          {to.task && <input type="hidden" name="task" value={to.task} />}
        </>
      ) : (
        <input type="hidden" name="dm" value={to.dm} />
      )}
      <input type="hidden" name="key" value={sentAs} />
      {back && <input type="hidden" name="back" value={back} />}
      {mentions.map((id) => (
        <input key={id} type="hidden" name="mention" value={id} />
      ))}
      {about?.group && <input type="hidden" name="about" value={about.group} />}
      {about?.feedback && <input type="hidden" name="feedback" value={about.feedback} />}
      {offered.length > 0 && typed && (
        <Suggestions offered={offered} active={active} everyone={everyone} pick={mention} />
      )}
      {notice && (
        <p role="status" className="mb-2 border-l-4 border-red pl-3 font-bold" data-testid="notice">
          {NOTICE[notice]}
        </p>
      )}
      {attachments.notice && (
        <p
          role="status"
          className="mb-2 border-l-4 border-red pl-3 font-bold"
          data-testid="attach-notice"
        >
          {attachments.notice}
        </p>
      )}
      <div className="rounded-control border border-line-strong bg-paper p-1.5 focus-within:border-blue focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-blue)_25%,transparent)]">
        <Attachments files={attachments.files} drop={attachments.drop} />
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
          {(tasks.length > 0 || attaching) && (
            <PlusMenu
              attach={
                attaching
                  ? () => {
                      if (picker.current) picker.current.open = false
                      picking.current?.click()
                    }
                  : null
              }
              tasks={tasks}
              task={task}
              mark={setTask}
              pick={(id) => {
                setTask(id)
                if (picker.current) picker.current.open = false
                box.current?.focus()
              }}
              picker={picker}
            />
          )}
          {attaching && (
            <input
              ref={picking}
              type="file"
              multiple
              hidden
              onChange={(event) => {
                const picked = event.target.files
                if (picked) attachments.add(picked)
                // Empty again, so that the same file can be picked once more.
                event.target.value = ''
              }}
              data-testid="attach-input"
            />
          )}
          <div className="relative min-w-0 flex-1">
            {marks.length > 0 && <Marks text={text} marks={marks} box={box} />}
            <textarea
              ref={box}
              name="text"
              rows={1}
              required={attachments.files.length === 0}
              defaultValue={state?.text}
              onInput={(event) => {
                fit()
                keep(path, event.currentTarget.value)
                look()
              }}
              onClick={look}
              // A file pasted, with no text beside it (a screenshot), is attached (rule 70).
              onPaste={(event) => {
                const { files, types } = event.clipboardData
                if (!attaching || files.length === 0 || types.includes('text/plain')) return
                event.preventDefault()
                attachments.add(files)
              }}
              // What is offered stays while the focus goes to one of it (a phone's tap may move it).
              onBlur={(event) => {
                if (!event.currentTarget.form?.contains(event.relatedTarget)) setTyped(null)
              }}
              onKeyUp={(event) => {
                // The caret moved along the text: what it stands after is looked at anew.
                if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) look()
              }}
              onKeyDown={(event) => {
                if (offered.length > 0 && typed && !event.nativeEvent.isComposing) {
                  const keys: Record<string, () => void> = {
                    ArrowDown: () => setActive((active + 1) % offered.length),
                    ArrowUp: () => setActive((active + offered.length - 1) % offered.length),
                    Enter: () => mention(offered[active] ?? offered[0]),
                    Tab: () => mention(offered[active] ?? offered[0]),
                    Escape: () => setTyped(null),
                  }
                  const key = !event.shiftKey ? keys[event.key] : undefined
                  if (key) {
                    event.preventDefault()
                    key()
                    return
                  }
                }
                if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
                // A phone's Enter is a new line: its button sends.
                if (!matchMedia('(pointer: fine)').matches) return
                event.preventDefault()
                // An empty box sends nothing, and says nothing either; its files alone it sends.
                if (event.currentTarget.value.trim() || attachments.files.length > 0) {
                  event.currentTarget.form?.requestSubmit()
                }
              }}
              placeholder={placeholder}
              aria-label={placeholder}
              className="relative block min-h-9 w-full resize-none bg-transparent px-1.5 py-1.5 leading-snug whitespace-pre-wrap outline-none [overflow-wrap:break-word] placeholder:text-muted focus-visible:outline-none!"
              data-testid="composer-text"
            />
          </div>
          <button
            // Not while a file is uploading, which it would leave behind.
            disabled={attachments.busy}
            className={`${button.primary} min-h-9 px-3 py-1.5 disabled:cursor-wait disabled:opacity-60`}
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
 * What of the box's text will be a mention once it is sent (`marks`, as [start, end]), on the
 * blue of a sent mention, behind the box (`box`), whose own text stands on it: here the words are
 * transparent, and wrap and scroll as the box's do, so that each mark stands under its words.
 */
function Marks({
  text,
  marks,
  box,
}: {
  text: string
  marks: [number, number][]
  box: RefObject<HTMLTextAreaElement | null>
}) {
  const shown = useRef<HTMLDivElement>(null)
  // As wide as the box's lines, which the box's scroll bar narrows, and scrolled as the box is.
  useLayoutEffect(() => {
    const field = box.current
    const marked = shown.current
    if (!field || !marked) return
    marked.style.width = `${field.clientWidth}px`
    marked.scrollTop = field.scrollTop
  })
  useEffect(() => {
    const field = box.current
    const follow = () => {
      if (field && shown.current) shown.current.scrollTop = field.scrollTop
    }
    field?.addEventListener('scroll', follow, { passive: true })
    return () => field?.removeEventListener('scroll', follow)
  }, [box])
  const pieces: ReactNode[] = []
  let at = 0
  for (const [start, end] of marks) {
    pieces.push(
      text.slice(at, start),
      <span
        key={start}
        className="rounded-[3px] bg-blue-tint shadow-[0_0_0_2px_var(--color-blue-tint)]"
        data-testid="composer-mention"
      >
        {text.slice(start, end)}
      </span>,
    )
    at = end
  }
  // A last line that is empty is a line of the box's too.
  pieces.push(`${text.slice(at)}\u200b`)
  return (
    <div
      ref={shown}
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 h-full overflow-hidden px-1.5 py-1.5 leading-snug whitespace-pre-wrap text-transparent [overflow-wrap:break-word]"
    >
      {pieces}
    </div>
  )
}

/**
 * The box's "+": "Attach a file" (rule 70), where files are on and scripts run (`attach`, which
 * opens the field that picks them), and of a project's channel "Link to a task", with every task
 * of the project, done ones grey, each with whose it is and its day or that it is done (the
 * prototype's Uncertain choice 30; screen 7). A `<details>`, which opens without scripts, whose
 * choices are the form's: the task picked goes with the message; with scripts, picking one
 * closes it, and a click elsewhere does too. On a keyboard the arrows move through the tasks
 * (`mark`), as through any radio buttons, Enter or Space picks the one marked (`pick`), and
 * Escape closes it.
 */
function PlusMenu({
  attach,
  tasks,
  task,
  mark,
  pick,
  picker,
}: {
  attach: (() => void) | null
  tasks: ChannelTask[]
  task: string | null
  mark: (id: string) => void
  pick: (id: string) => void
  picker: RefObject<HTMLDetailsElement | null>
}) {
  const label =
    attach && tasks.length > 0
      ? 'Attach a file or link to a task'
      : attach
        ? 'Attach a file'
        : 'Link to a task'
  useEffect(() => {
    const close = (event: MouseEvent) => {
      const open = picker.current
      if (open?.open && !open.contains(event.target as Node)) open.open = false
    }
    const escape = (event: KeyboardEvent) => {
      const open = picker.current
      if (event.key !== 'Escape' || !open?.open) return
      open.open = false
      open.querySelector('summary')?.focus()
    }
    document.addEventListener('click', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('click', close)
      document.removeEventListener('keydown', escape)
    }
  }, [picker])
  return (
    <details ref={picker} className="flex-none" data-testid="composer-plus">
      <summary
        className="grid size-9 cursor-pointer list-none place-items-center rounded-full text-xl text-muted hover:bg-paper-2 hover:text-ink [&::-webkit-details-marker]:hidden"
        aria-label={label}
        title={label}
      >
        <Icon name="plus" />
      </summary>
      <div
        className="absolute right-3 bottom-full left-3 z-10 mb-1 panel py-2 shadow-lg sm:right-auto sm:w-[300px]"
        data-testid="task-picker"
      >
        {attach && (
          <button
            type="button"
            onClick={attach}
            className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-2 text-left font-semibold hover:bg-paper-2"
            data-testid="attach-file"
          >
            <Icon name="file" className="text-blue" />
            Attach a file
          </button>
        )}
        {tasks.length > 0 && (
          <p
            className={`px-4 pt-1 pb-2 text-[13px] font-extrabold tracking-[0.07em] text-muted uppercase ${attach ? 'mt-1 border-t border-line pt-3' : ''}`}
          >
            Link to a task
          </p>
        )}
        <ul className="max-h-[min(360px,50dvh)] overflow-y-auto">
          {tasks.map((each) => (
            <li key={each.id}>
              <label
                className="flex w-full cursor-pointer flex-col px-4 py-2 text-left hover:bg-paper-2 has-checked:bg-blue-tint has-focus-visible:outline-[3px] has-focus-visible:-outline-offset-[3px] has-focus-visible:outline-blue has-focus-visible:outline-solid"
                // A click, not the arrows, which mark the next one as they move to it.
                onClick={(event) => {
                  if (event.detail > 0) pick(each.id)
                }}
                data-testid="task-option"
              >
                <input
                  type="radio"
                  name="task"
                  value={each.id}
                  checked={task === each.id}
                  onChange={() => mark(each.id)}
                  onKeyDown={(event) => {
                    // Enter would else send the box's form.
                    if (event.key !== 'Enter' && event.key !== ' ') return
                    event.preventDefault()
                    pick(each.id)
                  }}
                  className="sr-only"
                />
                <span className={`font-semibold ${each.done ? 'text-muted' : ''}`}>
                  {each.title}
                </span>
                <span className="text-[13px] text-muted">
                  {each.who ?? whoHasLabel([])}
                  {each.done
                    ? ' · Done'
                    : each.due
                      ? ` · ${dueLabel(each.due, each.dueToday)}`
                      : ''}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </div>
    </details>
  )
}

/** How many people an @ offers at most: the first of those whose name fits what is typed. */
const OFFERED_AT_MOST = 20

/**
 * What an @ offers for what is typed after it (`typed`; none: nothing is typed after an @):
 * `@channel` first, where the reader may write it (`everyone`), and the channel's people
 * whose name, or a word of it, begins with it.
 */
function offeredFor(
  typed: string | null,
  people: Picked[],
  everyone: number | null,
): (Picked | 'channel')[] {
  if (typed === null) return []
  const start = typed.toLowerCase()
  const fits = (name: string) =>
    name.toLowerCase().startsWith(start) ||
    name
      .toLowerCase()
      .split(/\s+/)
      .some((word) => word.startsWith(start))
  return [
    ...(everyone !== null && 'channel'.startsWith(start) ? ['channel' as const] : []),
    ...people.filter(({ name }) => fits(name)).slice(0, OFFERED_AT_MOST),
  ]
}

/**
 * The suggestions above the box (the prototype's screen 10): `@channel` with how many it reaches,
 * then each person with their circle; the one the arrows stand on is `active`.
 */
function Suggestions({
  offered,
  active,
  everyone,
  pick,
}: {
  offered: (Picked | 'channel')[]
  active: number
  everyone: number | null
  pick: (who: Picked | 'channel') => void
}) {
  return (
    <ul
      className="absolute right-3 bottom-full left-3 z-10 mb-1 max-h-56 overflow-y-auto panel py-1.5 shadow-lg sm:right-auto sm:w-72"
      role="listbox"
      aria-label="Mention"
      data-testid="suggestions"
    >
      {offered.map((who, index) => (
        <li key={who === 'channel' ? who : who.id} role="option" aria-selected={index === active}>
          <button
            type="button"
            // The box keeps the focus, and with it the caret.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => pick(who)}
            className={`flex w-full cursor-pointer items-center gap-2.5 px-3 py-1.5 text-left hover:bg-paper-2 ${index === active ? 'bg-paper-2' : ''}`}
            data-testid="suggestion"
          >
            {who === 'channel' ? (
              <>
                <span className="grid size-[26px] flex-none place-items-center rounded-full bg-blue-tint text-[13px] font-extrabold text-blue">
                  @
                </span>
                <span className="font-semibold">channel</span>
                <span className="text-[14px] text-muted">all {membersLabel(everyone ?? 0)}</span>
              </>
            ) : (
              <>
                <Avatar name={who.name} size={26} />
                <span className="truncate font-semibold">{who.name}</span>
              </>
            )}
          </button>
        </li>
      ))}
    </ul>
  )
}
