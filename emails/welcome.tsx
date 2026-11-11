import { ActionButton, EmailLayout, Paragraph } from './layout'

export const welcomeSubject = 'Welcome to People for a Pause'
export const WELCOME_FROM = 'Ben and Felix from People for a Pause <hello@pfpai.org>'

/**
 * Sent once to everyone who signed up (Spec 5; text: the vault's note "welcome email for the
 * volunteer hub prototype"). `name` is `greetingNameOf` of the stored name, or null.
 */
export function WelcomeEmail({ url, name }: { url: string; name: string | null }) {
  return (
    <EmailLayout preview="Your place in our volunteer hub is ready.">
      <Paragraph>{name ? `Hi ${name},` : 'Hi,'}</Paragraph>
      <Paragraph>
        Thanks for signing up, and welcome. We’re Americans from all walks of life, working together
        to stop the race to superintelligent AI: with an international treaty, and with laws here at
        home.
      </Paragraph>
      <Paragraph>
        You’re on our newsletter now, and your place in our volunteer hub is ready.
      </Paragraph>
      <ActionButton href={url}>Open your volunteer hub</ActionButton>
      <Paragraph>The button signs you in; no password needed.</Paragraph>
      <Paragraph>
        In the hub, pick a local group near you or one of our nationwide efforts to join, like town
        halls or op-eds. Your first action takes two minutes, and you can take it right away. Once
        you’re accepted, you join our Discord from there too.
      </Paragraph>
      <Paragraph>No AI expertise needed. Glad to have you with us!</Paragraph>
      <Paragraph>
        Ben and Felix
        <br />
        People for a Pause
      </Paragraph>
      <Paragraph>
        P.S. Just want to stay informed? That’s what the newsletter is for; you don’t need to do
        anything else.
      </Paragraph>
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
