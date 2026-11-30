'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { listFeedback, replyToFeedback } from '@/data/feedback'
import { readEmailText, replyDraft, tellOfReply } from '@/lib/admin-email'
import { sendBack } from '@/lib/kept'
import { readKey } from '@/lib/messages'
import { requireInHub } from '@/lib/session'
import { oneLine } from '@/lib/text'

/** Why "Send reply" sent nothing where the feedback is gone, or is answered in a DM now. */
const NOT_BY_EMAIL = 'This feedback can no longer be answered by email.'

/**
 * "Send reply", of the page that "Reply by email" opens (the vault's item `let admins reply to
 * feedback by email from the hub`, Spec 1 to 3): it sends the admin's text, from them, with what
 * the writer wrote below it, and notes who replied and when; it resolves nothing. A text that is
 * empty, or says no more than the greeting and the name its page put in, comes back as it was
 * typed, with why (`readEmailText`), and so does one whose feedback is gone or is answered in a
 * DM now (`replyToFeedback`). Sent twice, it is one email: its form's key is Resend's.
 */
export async function sendReply(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const id = oneLine(formData.get('feedback'))
  const listed = await listFeedback(person)
  const feedback = listed && [...listed.open, ...listed.resolved].find((one) => one.id === id)
  const why: string[] = []
  const draft = feedback ? replyDraft(feedback.user.name, person.name) : undefined
  const text = readEmailText(formData, why, { draft })
  if (text === null) return sendBack(person, formData, why)
  const reply = await replyToFeedback(person, id)
  if (!reply) return sendBack(person, formData, [NOT_BY_EMAIL])
  const key = readKey(formData.get('key'))
  after(() => tellOfReply(reply, person, text, key))
  revalidatePath('/', 'layout')
  redirect('/feedback')
}
