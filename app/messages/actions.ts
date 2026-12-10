'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { dropStored } from '@/data/files'
import {
  deleteMessage,
  editMessage,
  markRead,
  react as setReaction,
  sendDm,
  sendMessage,
  setEmailSetting,
} from '@/data/messages'
import { FILE_ID, FILES_PER_MESSAGE } from '@/lib/files'
import { channelPath, dmPath, pageAfterSignIn, threadPath } from '@/lib/links'
import { readFrequency, readKey, readMessage, readOf } from '@/lib/messages'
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

/** Without scripts, back to the page the form was sent from (`back`, a page of the hub). */
async function goBack(formData: FormData): Promise<void> {
  if (!(await inPlace())) redirect(pageAfterSignIn(oneLine(formData.get('back'))))
}

/**
 * What the box says after Send: nothing, or why its message was not sent, with the text, which
 * stays in the box: `ended`, its project has ended meanwhile; `gone`, the person may no longer
 * write there; `minute`, `day`, `dms` and `long`, a limit of M 14; `files`, a file it sends
 * is not there any more (rule 70).
 */
export type SendState = {
  refused: 'ended' | 'gone' | 'minute' | 'day' | 'dms' | 'long' | 'files'
  text: string
} | null

/**
 * Send, of a conversation's box or a thread's (components/messages/composer.tsx), or of a task's
 * discussion on its page: the message is written by rule 56 into a channel (`channel`, its
 * group's id), in reply to its message `thread` where the box is a thread's, and then into the
 * channel too where `also` is ticked, or linked to its project's `task`, mentioning whom the
 * box's suggestions put in (`mention`, each by id: M 9); or by rule 57 into a DM (`dm`, the
 * other person's id), with the card its address named (`about`, a team's or project's id, or
 * `feedback`: M 10). Under the id its box made (`key`; M 14); data/messages.ts tells whoever
 * has it on a page. With it go the files the box uploaded (`file`, each by its id, up to
 * `FILES_PER_MESSAGE`: rule 70), which a message may hold without a text. An empty box sends
 * nothing. Without scripts the page comes back: the conversation's, or the one the form names
 * (`back`).
 */
export async function send(_: SendState, formData: FormData): Promise<SendState> {
  const person = await requireInHub()
  const dm = oneLine(formData.get('dm'))
  const channel = oneLine(formData.get('channel'))
  const thread = oneLine(formData.get('thread')) || null
  const text = readMessage(formData.get('text'))
  const files = formData
    .getAll('file')
    .map(oneLine)
    .filter((id) => FILE_ID.test(id))
    .slice(0, FILES_PER_MESSAGE)
  if (text || files.length > 0) {
    const key = readKey(formData.get('key'))
    const sent = dm
      ? await sendDm(
          person,
          dm,
          text,
          key,
          {
            group: oneLine(formData.get('about')) || null,
            feedback: oneLine(formData.get('feedback')) || null,
          },
          files,
        )
      : await sendMessage(person, channel, text, key, {
          thread,
          also: formData.get('also') === 'on',
          task: oneLine(formData.get('task')) || null,
          mentions: formData.getAll('mention').map(oneLine).filter(Boolean),
          files,
        })
    if (sent !== 'sent') return { refused: sent ?? 'gone', text }
    revalidatePath('/', 'layout')
  }
  if (!(await inPlace())) {
    // From a task's page, back there (`back`); else to the conversation's own.
    const back = formData.get('back')
    redirect(
      back
        ? pageAfterSignIn(oneLine(back))
        : dm
          ? dmPath(dm)
          : thread
            ? threadPath(channel, thread)
            : channelPath(channel),
    )
  }
  return null
}

/**
 * What an edit's form says after Save: nothing, or why it was not saved, with the text, which
 * stays in the form: `ended`, its project has ended meanwhile; `gone`, the person may no longer
 * write there; `minute`, `day` and `long`, a limit of M 14.
 */
export type EditState = {
  refused: 'ended' | 'gone' | 'minute' | 'day' | 'long'
  text: string
} | null

/**
 * Save, of a message's edit (components/messages/edit.tsx): the person's own message `message`
 * says `text` from now on (rule 58), and the page shows it; an empty text changes nothing.
 * Without scripts, back to the page without the edit (`back`).
 */
export async function edit(_: EditState, formData: FormData): Promise<EditState> {
  const person = await requireInHub()
  const text = readMessage(formData.get('text'))
  if (text) {
    const edited = await editMessage(person, oneLine(formData.get('message')), text)
    if (edited !== 'edited') return { refused: edited ?? 'gone', text }
    revalidatePath('/', 'layout')
  }
  await goBack(formData)
  return null
}

/**
 * Delete, of a message's menu: the message `message` goes, the person's own (rule 58; M 2.5,
 * 4.3), and its files with it, whose bytes the store deletes after the response (rule 70).
 */
export async function remove(formData: FormData): Promise<void> {
  const person = await requireInHub()
  if (await deleteMessage(person, oneLine(formData.get('message')))) {
    after(() => dropStored().catch((error: unknown) => console.error('[files] dropping', error)))
    revalidatePath('/', 'layout')
  }
  await goBack(formData)
}

/**
 * A reaction (rule 58; the prototype's Spec 10), from the reactions below a message, its menu or
 * the picker: the person's emoji on the message `message` is there (`add`, the emoji) or no
 * longer (`drop`), as the button pressed names it; the same twice changes nothing more.
 */
export async function react(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const add = formData.get('add')
  const drop = formData.get('drop')
  const emoji = typeof add === 'string' ? add : typeof drop === 'string' ? drop : ''
  if (await setReaction(person, oneLine(formData.get('message')), emoji, typeof add === 'string')) {
    revalidatePath('/', 'layout')
  }
  await goBack(formData)
}

/**
 * The person has read a conversation up to the message with this id, the newest that stood on
 * their screen while the page was in front, or, from a thread's pane (`inThread`), the thread
 * (M 12): their browser says so (components/messages/conversation.tsx), never a page as it
 * renders. Where it asks (`renders`), the page renders again in place, and every other page
 * afresh, with its counts: of a thread, whose "1 new" stands beside it, and the first time a
 * conversation is read on a page. A message that came while the page stood open changes nothing
 * that page shows (its count is left out there), and its fresh render had every other page
 * fetched afresh already: so a reader of a busy conversation costs the hub one render of their
 * page per message, not two.
 */
export async function read(messageId: string, inThread = false, renders = true): Promise<void> {
  const person = await requireInHub()
  if ((await markRead(person, oneLine(messageId), inThread === true)) && renders !== false) {
    revalidatePath('/', 'layout')
  }
}

/**
 * A choice of the email setting in a conversation's head (M 16; components/email-settings.tsx,
 * `EmailChoices`): the line its button names (`mentions`, `rest`) of the conversation `of`
 * names is emailed as the button says, for what is written from now on.
 */
export async function setEmail(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const of = readOf(formData.get('of'))
  for (const line of ['mentions', 'rest'] as const) {
    const frequency = readFrequency(formData.get(line))
    if (of && frequency && (await setEmailSetting(person, of, line, frequency))) {
      revalidatePath('/', 'layout')
    }
  }
  await goBack(formData)
}
