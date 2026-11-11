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
