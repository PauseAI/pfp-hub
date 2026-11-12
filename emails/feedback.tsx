import { ActionButton, EmailLayout, Paragraph } from './layout'

// To every admin when feedback comes in (app/feedback/actions.ts). Like the emails of applying,
// it names nobody and quotes nothing: the admins read it in the hub.

export const feedbackSubject = 'New feedback in the hub'

export function FeedbackEmail({ url }: { url: string }) {
  return (
    <EmailLayout preview="Someone sent feedback through the hub.">
      <Paragraph>Someone sent feedback through the hub.</Paragraph>
      <ActionButton href={url}>Read it</ActionButton>
    </EmailLayout>
  )
}
