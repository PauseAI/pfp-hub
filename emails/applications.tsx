import { ActionButton, EmailLayout, Paragraph } from './layout'

// The emails of applying and its review (Spec 14, 16, 18, 22). None names the applicant or
// quotes what they wrote: the name is theirs to choose, and a lead reads the rest in the hub.
// What they name is a group, whose name its lead or the core team typed in.

type Of = { group: string; url: string }

export const newApplicationSubject = (group: string) => `New application: ${group}`

/** To the lead of the group, or to the admins where it has none: one came in. */
export function NewApplicationEmail({ group, url }: Of) {
  return (
    <EmailLayout preview={`Someone has applied to ${group}.`}>
      <Paragraph>Someone has applied to {group}.</Paragraph>
      <ActionButton href={url}>Review it</ActionButton>
    </EmailLayout>
  )
}

export const acceptedSubject = (group: string) => `You’re in: ${group}`

/** To the applicant, accepted into a project or a national team. */
export function AcceptedEmail({ group, url }: Of) {
  return (
    <EmailLayout preview={`Your application to ${group} was accepted.`}>
      <Paragraph>Your application to {group} was accepted. Welcome!</Paragraph>
      <ActionButton href={url}>Open {group}</ActionButton>
    </EmailLayout>
  )
}

export const rejectedSubject = (group: string) => `Your application to ${group}`

/** To the applicant, rejected; they can apply again. */
export function RejectedEmail({ group, url, vacancy }: Of & { vacancy: boolean }) {
  return (
    <EmailLayout preview={`About your application to ${group}.`}>
      <Paragraph>
        Thank you for applying to {group}. We can’t take your application further this time.
      </Paragraph>
      <Paragraph>
        {vacancy
          ? 'There are many other ways to help in the hub.'
          : 'You’re welcome to apply again later, and there are many other ways to help in the hub.'}
      </Paragraph>
      <ActionButton href={url}>Open the hub</ActionButton>
    </EmailLayout>
  )
}

export const vacancyReplySubject = (vacancy: string) => `Your application: ${vacancy}`

/**
 * To the applicant for a vacancy whom the core team wants to meet (Spec 16): a call. Replies go
 * to the admin who accepted.
 */
export function VacancyReplyEmail({ group, decider }: { group: string; decider: string }) {
  return (
    <EmailLayout preview="Let’s set up a call.">
      <Paragraph>Thank you for applying to {group}. We’d like to set up a call with you.</Paragraph>
      <Paragraph>
        Just reply to this email with a few times that suit you over the next week.
      </Paragraph>
      <Paragraph>{decider}, People for a Pause</Paragraph>
    </EmailLayout>
  )
}
