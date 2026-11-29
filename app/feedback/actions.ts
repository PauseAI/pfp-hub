'use server'

import { after } from 'next/server'
import { FeedbackEmail, feedbackSubject } from '@/emails/feedback'
import { sendFeedback as store } from '@/data/feedback'
import { tellAdmins } from '@/lib/admin-alarm'
import { env } from '@/lib/env'
import { FEEDBACK_MAILS_PER_DAY, readFeedback } from '@/lib/feedback'
import { requirePerson } from '@/lib/session'

/**
 * What the form says after Send: thanks, or why it was not sent (`refused`: no kind or no
 * text, or the day's five), with what was picked and written, which the form shows again.
 */
export type FeedbackState =
  'sent' | { refused: 'error' | 'limit'; kind: string; text: string } | null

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
  return 'sent'
}
