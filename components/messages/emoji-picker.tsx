'use client'

import {
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { createPortal } from 'react-dom'
import { react } from '@/app/messages/actions'
import type { EMOJI } from '@/lib/emoji'
import { Icon } from '../icon'
import { afterPick, placeBy, useScripts } from './menu'
import { TOOL } from './parts'

// The reaction picker (the vault's project ",implement messaging in the hub", Spec 25; the
// prototype's Spec 10, its Uncertain choice 31 and screen 6): every standard emoji, by Unicode's
// groups, with a field that finds one by its name, as Slack's picker has. On a phone it stands
// along the window's foot. Its list is loaded only once it opens (lib/emoji.ts, 45 KB). It needs
// scripts: without them a message's menu has its six reactions (menu.tsx).

/**
 * "Add a reaction": on a laptop the bar's button, in the menu "More reactions" (`more`); it opens
 * the picker, and the emoji picked is the reader's reaction on the message `message`, or no
 * longer where it was theirs (`mine`). `back`: the page, as the action's form names it.
 */
export function AddReaction({
  message,
  mine,
  back,
  more = false,
}: {
  message: string
  mine: string[]
  back: string
  more?: boolean
}) {
  const scripts = useScripts()
  const [at, setAt] = useState<CSSProperties | null>(null)
  // What opened it: the focus goes back there as it closes, or to the message's ⋯ where that is
  // gone with the menu that held it ("More reactions").
  const opener = useRef<HTMLButtonElement | null>(null)
  const close = useCallback(() => {
    setAt(null)
    const button = opener.current
    const shows = button?.isConnected && button.getClientRects().length > 0
    afterPick(
      shows
        ? button
        : (button?.closest('[data-testid="message-actions"]')?.querySelector('summary') ?? null),
    )
  }, [])
  if (!scripts) return null
  const pick = (emoji: string) => {
    close()
    const form = new FormData()
    form.set('message', message)
    form.set(mine.includes(emoji) ? 'drop' : 'add', emoji)
    form.set('back', back)
    startTransition(async () => {
      try {
        await react(form)
      } catch {
        // The hub could not be reached: the message shows what it has.
      }
    })
  }
  return (
    <>
      <button
        type="button"
        onClick={(event) => {
          opener.current = event.currentTarget
          setAt(placeBy(event.currentTarget, true))
        }}
        className={
          more
            ? 'grid size-9 cursor-pointer place-items-center rounded-control text-xl text-muted hover:bg-paper-2'
            : `${TOOL} pointer-coarse:hidden`
        }
        aria-label={more ? 'More reactions' : 'Add a reaction'}
        title={more ? 'More reactions' : 'Add a reaction'}
        data-testid={more ? 'more-reactions' : 'add-reaction'}
      >
        <Icon name="smilePlus" />
      </button>
      {at && createPortal(<EmojiPicker at={at} close={close} pick={pick} />, document.body)}
    </>
  )
}

function EmojiPicker({
  at,
  close,
  pick,
}: {
  at: CSSProperties
  close: () => void
  pick: (emoji: string) => void
}) {
  const [groups, setGroups] = useState<typeof EMOJI | null>(null)
  const [query, setQuery] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    let open = true
    import('@/lib/emoji').then((module) => {
      if (open) setGroups(module.EMOJI)
    })
    // A keyboard types at once; on a phone the keyboard would cover half the emoji.
    if (window.matchMedia('(pointer: fine)').matches) field.current?.focus()
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('keydown', escape)
    return () => {
      open = false
      document.removeEventListener('keydown', escape)
    }
  }, [close])
  const words = query.trim().toLowerCase()
  const found = words
    ? (groups ?? []).flatMap(([, each]) => each).filter(([, name]) => name.includes(words))
    : null
  const grid = (emoji: [string, string][]) => (
    <div className="grid grid-cols-8">
      {emoji.map(([char, name]) => (
        <button
          key={char}
          type="button"
          onClick={() => pick(char)}
          className="grid aspect-square cursor-pointer place-items-center rounded-control text-[26px] leading-none hover:bg-paper-2"
          title={name}
          aria-label={name}
          data-testid="emoji"
        >
          {char}
        </button>
      ))}
    </div>
  )
  return (
    <>
      <div className="fixed inset-0 z-40" onClick={close} aria-hidden="true" />
      <div
        className="fixed z-50 flex h-[420px] max-h-[60dvh] w-[360px] max-w-[calc(100vw-16px)] flex-col overflow-hidden panel shadow-xl max-sm:w-auto"
        style={at}
        role="dialog"
        aria-label="Pick a reaction"
        data-testid="emoji-picker"
      >
        <div className="flex-none border-b border-line p-2.5">
          <label className="flex items-center gap-2 input-box px-3 focus-within:border-blue">
            <Icon name="search" className="text-muted" />
            <input
              ref={field}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              // Enter takes the first emoji found; Tab reaches the others.
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.nativeEvent.isComposing || !found?.[0]) return
                event.preventDefault()
                pick(found[0][0])
              }}
              placeholder="Find an emoji"
              className="min-w-0 flex-1 bg-transparent py-2 outline-none placeholder:text-muted focus-visible:outline-none!"
              aria-label="Find an emoji"
              data-testid="emoji-search"
            />
          </label>
        </div>
        {!found && groups && (
          <nav className="flex flex-none justify-between border-b border-line px-1.5 py-1">
            {groups.map(([name, emoji], index) => (
              <button
                key={name}
                type="button"
                onClick={() => {
                  const head = list.current?.querySelector<HTMLElement>(`[data-group="${index}"]`)
                  if (list.current && head) list.current.scrollTop = head.offsetTop
                }}
                className="grid size-9 cursor-pointer place-items-center rounded-control text-xl grayscale hover:bg-paper-2 hover:grayscale-0"
                title={name}
                aria-label={name}
              >
                {emoji[0][0]}
              </button>
            ))}
          </nav>
        )}
        <div ref={list} className="relative min-h-0 flex-1 overflow-y-auto px-1.5 pb-2">
          {found ? (
            found.length > 0 ? (
              <div className="pt-1.5">{grid(found)}</div>
            ) : (
              <p className="px-2.5 pt-4 text-muted">No emoji found.</p>
            )
          ) : (
            groups?.map(([name, emoji], index) => (
              <section key={name} data-group={index}>
                <h3 className="sticky top-0 bg-paper px-1.5 pt-2.5 pb-1 text-[12px] font-extrabold tracking-[0.07em] text-muted uppercase">
                  {name}
                </h3>
                {grid(emoji)}
              </section>
            ))
          )}
        </div>
      </div>
    </>
  )
}
