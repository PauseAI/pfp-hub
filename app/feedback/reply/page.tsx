import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EmailDraft } from '@/components/email-draft'
import { Replies } from '@/components/feedback-replies'
import { FormActions, FormCard, NotSaved, TextArea } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { button, PageHead, quietAction, textLink } from '@/components/ui'
import { listFeedback } from '@/data/feedback'
import { feedbackReplySubject } from '@/emails/feedback'
import { replyDraft, senderOf } from '@/lib/admin-email'
import { dayOf } from '@/lib/format'
import { FEEDBACK_KINDS } from '@/lib/feedback'
import { keptFor } from '@/lib/kept'
import { requireInHub } from '@/lib/session'
import { sendReply } from './actions'

// "Reply by email" of a piece of feedback (the vault's item `let admins reply to feedback by
// email from the hub`, Spec 1, 2 and 5), for admins, from Feedback, of a feedback they answer by
// email (not in a DM: `dm` of `listFeedback`, Spec 4 there): that feedback, who sent it, its kind, its day, the page it came
// from and its text, and the reply as it will go, of the welcome's parts (`EmailDraft`): from the
// admin, replies to them, its subject, and the text in one field, which starts with the greeting
// and ends with the admin's first name (`replyDraft`). What the email quotes below that text, what
// was written, with its day (`FeedbackReplyEmail`), the page does not show again: it stands above
// the form (Simon, 2026-11-30). Between the feedback and the form stand its replies so far, each
// by email with its text open (`Replies`; Spec 7 there), so that whoever opens "Reply by email"
// again reads what was sent. "Send reply" sends it and leads back to Feedback, and so does
// Cancel. A form that was not sent comes back as it was typed (`?kept=`, lib/kept.ts), saying why,
// with the key it was opened with, so that a form sent twice is one email; where the feedback is
// gone or is answered in a DM now, what was typed stands to copy (`NotSaved`). Anybody else finds
// nothing.
const TEXTS = { text: 'Text' }

export default async function ReplyPage({ searchParams }: PageProps<'/feedback/reply'>) {
  const person = await requireInHub()
  const [listed, { id, kept: keptId }] = await Promise.all([listFeedback(person), searchParams])
  const kept = keptFor(person, keptId)
  const feedback = listed && [...listed.open, ...listed.resolved].find((one) => one.id === id)
  if (!feedback || feedback.dm) {
    if (kept) return <NotSaved person={person} kept={kept} fields={TEXTS} />
    notFound()
  }
  const { user, kind, page, createdAt, text, replies } = feedback

  return (
    <HubFrame person={person}>
      <Crumb href="/feedback">Feedback</Crumb>
      <PageHead title={`Reply to ${user.name || user.email}`}>
        <p className="mt-3 text-[15px] text-muted [overflow-wrap:anywhere]" data-testid="writer">
          {[user.email, kind && FEEDBACK_KINDS[kind], dayOf(createdAt)].filter(Boolean).join(' · ')}{' '}
          ·{' '}
          <Link href={page} className={textLink}>
            {page}
          </Link>
        </p>
      </PageHead>
      <p className="mb-6 panel px-4 py-3 whitespace-pre-line" data-testid="feedback-written">
        {text}
      </p>
      {replies.length > 0 && (
        <div className="mb-6 px-4">
          <Replies replies={replies} open />
        </div>
      )}
      <FormCard action={sendReply} kept={kept} testId="reply-form">
        <input type="hidden" name="feedback" value={feedback.id} />
        <input type="hidden" name="key" value={kept?.value('key') ?? crypto.randomUUID()} />
        <EmailDraft sender={senderOf(person)} subject={feedbackReplySubject}>
          <TextArea
            name="text"
            label={TEXTS.text}
            unlabelled
            rows={8}
            defaultValue={replyDraft(user.name, person.name)}
            kept={kept}
            required
            testId="email-text"
          />
        </EmailDraft>
        <FormActions>
          <button className={button.ink} data-testid="send-reply">
            Send reply
          </button>
          <Link href="/feedback" className={`${quietAction} px-1.5`} data-testid="cancel">
            Cancel
          </Link>
        </FormActions>
      </FormCard>
    </HubFrame>
  )
}
