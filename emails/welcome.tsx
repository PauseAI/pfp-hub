import { EVENTS_URL } from '@/lib/links'
import { ActionButton, EmailLayout, Paragraph } from './layout'

export const welcomeSubject = 'Welcome to People for a Pause!'

/**
 * Sent once to everyone who signed up (Spec 5). Its first three paragraphs and its sign-off
 * are the core team's, word for word (Simon's document of 2026-11-12; a copy is in the
 * vault's item "fill the hub with the launch content and approve the welcome email"). New
 * with v2 (the project ",create hub v2", Spec 7; P 10), and the core team's to change: the
 * fourth paragraph, which says why one applies (members see each other, so a person reads
 * each application), and leads to the application, which `url` opens signed in, and to our
 * events beside it. The sender is the hub's own (`FROM`) and the sign-off names no person. It
 * names nothing the hub holds, so it stays true whatever the content is. `name` is
 * `greetingNameOf` of the stored name, or null. `invited`: the fourth paragraph and the first
 * button, which `url` opens, are worded for whoever's account carries a direct link's
 * invitation (rule 25), whose profile is filled in already and who needs no application: every
 * sign-in link the hub mails them is this email (the vault's item "let whoever has a prepared
 * hub account in when they sign up with its address", Spec 4; the core team's to change).
 */
export function WelcomeEmail({
  url,
  name,
  invited = false,
}: {
  url: string
  name: string | null
  invited?: boolean
}) {
  return (
    <EmailLayout preview="We’re so glad you’re with us. Here’s how to get started.">
      <Paragraph>{name ? `Hi ${name},` : 'Hi,'}</Paragraph>
      <Paragraph>Welcome to People for a Pause! We’re so glad you’re with us.</Paragraph>
      <Paragraph>
        We’re a community of Americans working to stop the race to superintelligent AI, to protect
        our lives, our communities, and our future.
      </Paragraph>
      <Paragraph>
        You don’t need any AI expertise to make a difference. Whatever your background or your
        politics, there’s a place for you here.
      </Paragraph>
      {invited ? (
        <Paragraph>
          Our volunteer hub is where our local groups and projects are. You told us about yourself
          before the hub existed, so your profile is already filled in and you don’t need to apply.
          Your personal link below takes you in. Volunteers can see each other there, so look over
          what your profile says.
        </Paragraph>
      ) : (
        <Paragraph>
          Our volunteer hub is where our local groups and projects are. Volunteers can see each
          other there, so we ask everyone to apply first, and one of us reads every application.
          Your personal link below takes you to the application. Or come and meet us at an event
          first.
        </Paragraph>
      )}
      <ActionButton href={url} red>
        {invited ? 'Open your profile' : 'Apply to join the volunteer hub'}
      </ActionButton>
      <ActionButton href={EVENTS_URL}>See our events</ActionButton>
      <Paragraph>We look forward to working with you!</Paragraph>
      <Paragraph>Thank you for standing with us,</Paragraph>
      <Paragraph>The People for a Pause team</Paragraph>
    </EmailLayout>
  )
}

export const capReachedSubject = 'The hub has reached its cap of welcome emails'

/**
 * To every admin, once a day at most, when the hub has sent as many welcome emails within an
 * hour as it sends (`WELCOME_CAP_PER_HOUR`): signups in honest numbers never get there.
 * `waiting` is how many people are still to welcome.
 */
export function CapReachedEmail({ cap, waiting }: { cap: number; waiting: number }) {
  return (
    <EmailLayout preview={`${cap} welcome emails within an hour.`}>
      <Paragraph>
        The hub has sent {cap} welcome emails within an hour, and it sends no more than that.
      </Paragraph>
      <Paragraph>
        No signup is lost: every one is recorded, and whoever is over the cap gets the welcome email
        later, up to {cap} an hour. Right now{' '}
        {waiting === 1 ? '1 person waits' : `${waiting} people wait`} for theirs.
      </Paragraph>
      <Paragraph>
        So many signups within an hour mean that a mailing or a post did very well, or that somebody
        is feeding the signup form addresses. If you know of nothing that explains them, have the
        newest signups looked at before the hub writes to them all (the hub’s README, Welcome
        email).
      </Paragraph>
      <Paragraph>This is the only email about it for a day.</Paragraph>
    </EmailLayout>
  )
}
