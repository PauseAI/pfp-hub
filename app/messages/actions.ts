'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { markRead, sendDm, sendMessage } from '@/data/messages'
import { channelPath, dmPath, threadPath } from '@/lib/links'
import { readKey, readMessage } from '@/lib/messages'
import { requireInHub } from '@/lib/session'
import { oneLine } from '@/lib/text'

// What a person does in Messages (the vault's project ",implement messaging in the hub", whose
// Spec is "M N" here). Unlike every other action of the hub, these answer in place (M 22): a
// conversation is a page that somebody stays on, and a `redirect()` would mount it anew, with
// what was typed, the place it was scrolled to and the open connection gone. So an action here
// writes, calls `revalidatePath('/', 'layout')`, which renders the page again in the same
// answer and has the browser fetch every other page afresh, and returns what its form shows.
// A browser without scripts sends the same form: there the action ends in a `redirect()` to
// the page it was sent from (`inPlace` says which of the two asked), so that a reload sends
// nothing again.

/** Whether scripts sent this action: Next names it in a header then, and a plain form does not. */
async function inPlace(): Promise<boolean> {
  return (await headers()).has('next-action')
}

/**
 * What the box says after Send: nothing, or why its message was not sent, with the text, which
 * stays in the box: `ended`, its project has ended meanwhile; `gone`, the person may no longer
 * write there; `minute` and `day`, a limit of M 14.
 */
export type SendState = { refused: 'ended' | 'gone' | 'minute' | 'day'; text: string } | null

/**
 * Send, of a conversation's box or a thread's (components/messages/composer.tsx): the message
 * is written by rule 56 into a channel (`channel`, its group's id), in reply to its message
 * `thread` where the box is a thread's, and then into the channel too where `also` is ticked,
 * or linked to its project's `task`; or by rule 57 into a DM (`dm`, the other person's id).
 * Under the id its box made (`key`; M 14); data/messages.ts tells whoever has it on a page. An
 * empty box sends nothing.
 */
export async function send(_: SendState, formData: FormData): Promise<SendState> {
  const person = await requireInHub()
  const dm = oneLine(formData.get('dm'))
  const channel = oneLine(formData.get('channel'))
  const thread = oneLine(formData.get('thread')) || null
  const text = readMessage(formData.get('text'))
  if (text) {
    const key = readKey(formData.get('key'))
    const sent = dm
      ? await sendDm(person, dm, text, key)
      : await sendMessage(person, channel, text, key, {
          thread,
          also: formData.get('also') === 'on',
          task: oneLine(formData.get('task')) || null,
        })
    if (sent !== 'sent') return { refused: sent ?? 'gone', text }
    revalidatePath('/', 'layout')
  }
  if (!(await inPlace())) {
    redirect(dm ? dmPath(dm) : thread ? threadPath(channel, thread) : channelPath(channel))
  }
  return null
}

/**
 * The person has read a conversation up to the message with this id, the newest that stood on
 * their screen while the page was in front, or, from a thread's pane (`inThread`), the thread
 * (M 12): their browser says so (components/messages/conversation.tsx), never a page as it
 * renders. The page renders again in place, and every other page afresh, with its counts.
 */
export async function read(messageId: string, inThread = false): Promise<void> {
  const person = await requireInHub()
  if (await markRead(person, oneLine(messageId), inThread === true)) {
    revalidatePath('/', 'layout')
  }
}
