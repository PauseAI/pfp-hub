'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { FeedbackEmail, feedbackSubject } from '@/emails/feedback'
import type { FeedbackKind } from '@/generated/prisma/client'
import { setFeedbackResolved, sendFeedback as store } from '@/data/feedback'
import { tellAdmins } from '@/lib/admin-alarm'
import { env } from '@/lib/env'
import { FEEDBACK_MAILS_PER_DAY, readFeedback } from '@/lib/feedback'
import { requireInHub, requirePerson } from '@/lib/session'
import { oneLine } from '@/lib/text'

/**
 * What the form says after Send: thanks, by the kind that was sent (`sent`), or why it was not
 * sent (`refused`: no kind or no text, or the day's five), with what was picked and written,
 * which the form shows again.
 */
export type FeedbackState =
  { sent: FeedbackKind } | { refused: 'error' | 'limit'; kind: string; text: string } | null

/**
 * Send, of the feedback button (components/feedback.tsx), for whoever is signed in: stored by
 * rule 18, and the admins get an email that names its kind after the response, up to
 * `FEEDBACK_MAILS_PER_DAY` a day hub-wide. Answers the form in place, so that the page stays
 * as it was.
 */
export async function sendFeedback(_: FeedbackState, formData: FormData): Promise<FeedbackState> {
  const person = await requirePerson()
  const typed = (field: string) => {
    const value = formData.get(field)
    return typeof value === 'string' ? value : ''
  }
  const kept = { kind: typed('kind'), text: typed('text') }
  const content = readFeedback(formData)
  if (!content) return { refused: 'error', ...kept }
  const result = await store(person, content)
  if (result === 'limit') return { refused: 'limit', ...kept }
  after(() =>
    tellAdmins(
      'feedback',
      feedbackSubject(content.kind),
      async () => FeedbackEmail({ url: `${env.BETTER_AUTH_URL}/feedback`, kind: content.kind }),
      '[feedback] the admins could not be told',
      { limit: FEEDBACK_MAILS_PER_DAY, windowMs: 24 * 60 * 60 * 1000 },
    ),
  )
  return { sent: content.kind }
}

/**
 * Resolve and Reopen of a feedback on /feedback (rule 18), by its id: for anybody but admins
 * nothing changes. Every page is fetched afresh, as the number on Projects' "Feedback" changes.
 */
async function mark(formData: FormData, resolved: boolean): Promise<never> {
  const person = await requireInHub()
  await setFeedbackResolved(person, oneLine(formData.get('feedback')), resolved)
  revalidatePath('/', 'layout')
  redirect('/feedback')
}

/** Resolve: it leaves what is open, for "Resolved" below it. */
export async function resolveFeedback(formData: FormData): Promise<void> {
  await mark(formData, true)
}

/** Reopen: it stands among what is open again, in its place by when it was sent. */
export async function reopenFeedback(formData: FormData): Promise<void> {
  await mark(formData, false)
}
