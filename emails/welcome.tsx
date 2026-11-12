import { ActionButton, EmailLayout, Paragraph } from './layout'

export const welcomeSubject = 'Welcome to People for a Pause!'

/**
 * Sent once to everyone who signed up (Spec 5). The text is the core team's, word for word
 * (Simon's document of 2026-11-12; a copy is in the vault's item "fill the hub with the launch
 * content and approve the welcome email"): change it only on their word. Simon's change of
 * 2026-11-12, after Matilda's feedback: the sender is the hub's own (`FROM`) and the sign-off
 * names no person, since recipients don't know Ben and Felix. It names nothing the
 * hub holds, so it stays true whatever the content is. `name` is `greetingNameOf` of the
 * stored name, or null.
 */
export function WelcomeEmail({ url, name }: { url: string; name: string | null }) {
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
      <Paragraph>
        Your personal link below signs you right in to our volunteer hub, where you can choose how
        you’d like to get involved:
      </Paragraph>
      <ActionButton href={url}>Open your volunteer hub</ActionButton>
      <Paragraph>
        We’d love to welcome you into one of our local groups or nationwide volunteer opportunities,
        and we look forward to working with you!
      </Paragraph>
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
