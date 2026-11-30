import type { FeedbackKind } from '@/generated/prisma/client'
import { ActionButton, EmailLayout, Paragraph } from './layout'

// To every admin when feedback comes in (app/feedback/actions.ts). Like the emails of applying,
// it names nobody and quotes nothing: the admins read it in the hub. What kind it is, its
// subject says (the project ",create hub v2", Spec 21.1).

const SAID: Record<FeedbackKind, { subject: string; line: string }> = {
  question: {
    subject: 'New question in the hub',
    line: 'Someone asked a question through the hub.',
  },
  problem: {
    subject: 'New bug or problem in the hub',
    line: 'Someone reported a bug or problem in the hub.',
  },
  report: {
    subject: 'New report of someone in the hub',
    line: 'Someone reported a person through the hub.',
  },
  other: { subject: 'New feedback in the hub', line: 'Someone sent feedback through the hub.' },
}

export const feedbackSubject = (kind: FeedbackKind) => SAID[kind].subject

export function FeedbackEmail({ url, kind }: { url: string; kind: FeedbackKind }) {
  return (
    <EmailLayout preview={SAID[kind].line}>
      <Paragraph>{SAID[kind].line}</Paragraph>
      <ActionButton href={url}>Read it</ActionButton>
    </EmailLayout>
  )
}
