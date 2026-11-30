'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { feedbackToReply, noteReply } from '@/data/feedback'
import { readEmailText, replyDraft, tellOfReply } from '@/lib/admin-email'
import { sendBack } from '@/lib/kept'
import { readKey } from '@/lib/messages'
import { requireInHub } from '@/lib/session'
import { oneLine } from '@/lib/text'

/** Why "Send reply" sent nothing where the feedback is gone, or is answered in a DM now. */
const NOT_BY_EMAIL = 'This feedback can no longer be answered by email.'

/** Why "Send reply" kept no reply where its email did not go, or may not have. */
const NOT_SENT = {
  refused: 'The email could not be sent.',
  unknown: 'The hub could not tell whether the email went. Sent again as it is, it goes once.',
}

/**
 * "Send reply", of the page that "Reply by email" opens (the vault's item `let admins reply to
 * feedback by email from the hub`, Spec 1, 2 and 7): it sends the admin's text, from them, with
 * what the writer wrote below it, before it answers, and once the email went keeps the reply:
 * who sent it, when, and that text; it resolves nothing. A text that is empty, or says no more
 * than the greeting and the name its page put in, comes back as it was typed, with why
 * (`readEmailText`), and so does one whose feedback is gone or is answered in a DM now
 * (`feedbackToReply`), and one whose email did not go, or may not have (`NOT_SENT`), with nothing
 * kept. Sent twice, it is one email and one reply: its form's key is Resend's and the reply's
 * id, which a form that comes back keeps, but after a refusal, where it gets a new one for the
 * next try.
 */
export async function sendReply(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const id = oneLine(formData.get('feedback'))
  const reply = await feedbackToReply(person, id)
  const why: string[] = []
  const draft = reply ? replyDraft(reply.writer.name, person.name) : undefined
  const text = readEmailText(formData, why, { draft })
  if (text === null) return sendBack(person, formData, why)
  if (!reply) return sendBack(person, formData, [NOT_BY_EMAIL])
  const key = readKey(formData.get('key'))
  const outcome = await tellOfReply(reply, person, text, key)
  if (outcome !== 'sent') {
    if (outcome === 'refused') formData.delete('key')
    else formData.set('key', key)
    return sendBack(person, formData, [NOT_SENT[outcome]])
  }
  await noteReply(person, id, key, text)
  revalidatePath('/', 'layout')
  redirect('/feedback')
}
