import { Text } from '@react-email/components'
import { Fragment } from 'react'
import type { FeedbackKind } from '@/generated/prisma/client'
import { ActionButton, AdminEmail, EmailLayout, Paragraph } from './layout'

// To every admin when feedback comes in (app/feedback/actions.ts). Like the emails of applying,
// it names nobody and quotes nothing: the admins read it in the hub. What kind it is, its
// subject says (the project ",create hub v2", Spec 21.1). And to whoever sent it, an admin's
// reply (since 2026-11-30; the vault's item `let admins reply to feedback by email from the
// hub`), which quotes what they wrote.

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

export const feedbackReplySubject = 'Your feedback on the volunteer hub'

// What somebody wrote, as the reply quotes it: as messaging's emails quote a message.
const muted = '#5b6370'
const quote = {
  margin: '0 0 16px',
  padding: '0 0 0 12px',
  borderLeft: '4px solid #d6dae0',
  fontSize: '16px',
  lineHeight: '24px',
  color: '#0e1116',
}

/** The line above what somebody wrote, below an admin's reply to it: `day` is its `dayOf`. */
export const wroteOn = (day: string) => `On ${day} you wrote:`

/**
 * To whoever sent a piece of feedback, an admin's reply (Spec 2 of the vault's item `let admins
 * reply to feedback by email from the hub`): the admin's text as an admin's email has it
 * (`AdminEmail`), and below it what they wrote, with its day, its line breaks kept.
 */
export function FeedbackReplyEmail({
  text,
  wrote,
  day,
}: {
  text: string
  wrote: string
  day: string
}) {
  return (
    <AdminEmail text={text}>
      <Text style={{ margin: '24px 0 4px', fontSize: '14px', lineHeight: '20px', color: muted }}>
        {wroteOn(day)}
      </Text>
      <Text style={quote}>
        {wrote.split('\n').map((line, index) => (
          <Fragment key={index}>
            {index > 0 && <br />}
            {line}
          </Fragment>
        ))}
      </Text>
    </AdminEmail>
  )
}
