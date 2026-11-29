'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { EMOJI } from '@/world/emoji'
import { Icon } from '../icon'

/**
 * The picker of a reaction (Spec 10): every standard emoji, by Unicode's groups, with a field
 * that finds one by its name, as Slack's picker has. On a phone it stands along the window's
 * foot. The emoji are loaded only once it opens (world/emoji.ts, 45 KB).
 */
export function EmojiPicker({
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
    import('@/world/emoji').then((module) => setGroups(module.EMOJI))
    // A keyboard types at once; on a phone the keyboard would cover half the emoji.
    if (window.matchMedia('(pointer: fine)').matches) field.current?.focus()
  }, [])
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
        >
          {char}
        </button>
      ))}
    </div>
  )
  return (
    <>
      <div className="fixed inset-0 z-20" onClick={close} aria-hidden="true" />
      <div
        className="fixed z-30 flex h-[420px] max-h-[60dvh] w-[360px] max-w-[calc(100vw-16px)] flex-col overflow-hidden panel shadow-xl max-sm:w-auto"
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
