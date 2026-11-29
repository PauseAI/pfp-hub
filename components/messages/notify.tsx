'use client'

import Link from 'next/link'
import { useState } from 'react'
import { at, messagesPage } from '@/lib/links'
import { DEFAULT_NOTIFY, type Conversation, type Frequency, type Notify, type View } from '@/world'
import { Icon } from '../icon'
import { Avatar, GroupMark } from './parts'
import type { Messaging } from './store'
import { useMessaging } from './store'

// What a member gets by email (Spec 12): per channel "Mentions and replies" and "Everything
// else", per DM one line for all its messages, each within 10 minutes, once a day or never. It
// is set in a conversation's header and on the profile, which lists every setting.

const FREQUENCIES: Record<Frequency, string> = {
  soon: 'Within 10 minutes',
  daily: 'Once a day',
  never: 'Never',
}

/** The lines of a conversation's setting, by the part of `Notify` each sets. */
function linesOf(conversation: Conversation): [keyof Notify, string][] {
  return conversation.kind === 'dm'
    ? [['mentions', 'Messages']]
    : [
        ['mentions', 'Mentions and replies'],
        ['rest', 'Everything else'],
      ]
}

/** The bell in a conversation's header, and what it opens: the setting as radio buttons. */
export function NotifyChoice({
  conversation,
  setNotify,
}: {
  conversation: Conversation
  setNotify: Messaging['setNotify']
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative flex-none">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-control border border-line-strong px-2.5 text-[15px] font-bold hover:border-ink"
        aria-expanded={open}
        aria-label="Email me about"
        title="Email me about"
        data-testid="notify"
      >
        <Icon name="bell" className="text-blue" />
        <Icon name="down" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            className="absolute top-11 right-0 z-30 w-[300px] max-w-[calc(100vw-32px)] panel py-2 shadow-xl"
            data-testid="notify-menu"
          >
            <p className="px-4 pt-1 text-[13px] font-extrabold tracking-[0.07em] text-muted uppercase">
              Email me about
            </p>
            {linesOf(conversation).map(([part, label]) => (
              <fieldset key={part} className="pt-2" data-testid={`notify-${part}`}>
                <legend className="px-4 pt-2 pb-1 font-extrabold">{label}</legend>
                {(Object.keys(FREQUENCIES) as Frequency[]).map((value) => (
                  <label
                    key={value}
                    className="flex cursor-pointer items-center gap-3 px-4 py-2 text-[15px] font-semibold hover:bg-paper-2"
                  >
                    <input
                      type="radio"
                      name={`notify-${conversation.id}-${part}`}
                      checked={conversation.notify[part] === value}
                      onChange={() =>
                        setNotify(conversation, { ...conversation.notify, [part]: value })
                      }
                      className="size-4 accent-[var(--color-blue)]"
                    />
                    <span>
                      {FREQUENCIES[value]}
                      {DEFAULT_NOTIFY[part] === value && (
                        <span className="font-normal whitespace-nowrap text-muted"> (default)</span>
                      )}
                    </span>
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

/**
 * The profile's list of what comes by email: every channel the member is in, then every DM
 * that has a message, each with its setting, the one in its header.
 */
export function NotifyList({ view }: { view: View }) {
  const { conversations, setNotify } = useMessaging(view)
  const listed = [
    ...conversations.filter((conversation) => conversation.group),
    ...conversations.filter(
      (conversation) => conversation.kind === 'dm' && conversation.messages.length > 0,
    ),
  ]
  return (
    <ul className="panel overflow-hidden" data-testid="notify-list">
      {listed.map((conversation) => (
        <li
          key={conversation.id}
          className="flex flex-wrap items-start gap-x-4 gap-y-2.5 border-line px-4 py-3.5 not-first:border-t"
          data-testid="notify-row"
        >
          <span className="flex min-w-0 flex-1 basis-[220px] items-center gap-3 pt-1.5 font-bold">
            {conversation.group ? (
              <GroupMark kind={conversation.group.kind} size={32} />
            ) : (
              <Avatar name={conversation.name} size={32} />
            )}
            <Link
              href={at(view.state, messagesPage(conversation.page))}
              className="min-w-0 hover:underline"
            >
              {conversation.name}
            </Link>
          </span>
          <span className="flex w-full flex-col gap-2 sm:w-[420px]">
            {linesOf(conversation).map(([part, label]) => (
              <label
                key={part}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"
              >
                <span className="text-[15px] text-muted">{label}</span>
                <select
                  value={conversation.notify[part]}
                  onChange={(event) =>
                    setNotify(conversation, {
                      ...conversation.notify,
                      [part]: event.target.value as Frequency,
                    })
                  }
                  className="input-box w-full cursor-pointer px-3 py-2 leading-[1.45] sm:w-[250px]"
                  data-testid={`notify-select-${part}`}
                >
                  {(Object.keys(FREQUENCIES) as Frequency[]).map((value) => (
                    <option key={value} value={value}>
                      {FREQUENCIES[value]}
                      {DEFAULT_NOTIFY[part] === value ? ' (default)' : ''}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </span>
        </li>
      ))}
    </ul>
  )
}
