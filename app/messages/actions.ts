'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { sendMessage } from '@/data/messages'
import { channelPath } from '@/lib/links'
import { readMessage } from '@/lib/messages'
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
 * What the box says after Send: nothing, or why its message was not sent (`ended`: its project
 * has ended meanwhile; `gone`: the person may no longer write there), with the text, which
 * stays in the box.
 */
export type SendState = { refused: 'ended' | 'gone'; text: string } | null

/**
 * Send, of a channel's box (components/messages/composer.tsx): the message is written by rule
 * 56 (data/messages.ts), which tells whoever has the channel on a page. An empty box sends
 * nothing.
 */
export async function send(_: SendState, formData: FormData): Promise<SendState> {
  const person = await requireInHub()
  const channel = oneLine(formData.get('channel'))
  const text = readMessage(formData.get('text'))
  if (text) {
    const sent = await sendMessage(person, channel, text)
    if (sent !== 'sent') return { refused: sent ?? 'gone', text }
    revalidatePath('/', 'layout')
  }
  if (!(await inPlace())) redirect(channelPath(channel))
  return null
}
