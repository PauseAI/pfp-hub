import { ActionButton, EmailLayout, Paragraph } from './layout'

export const signInSubject = 'Your sign-in link for People for a Pause'
export const signedUpAgainSubject = 'Welcome back to People for a Pause'
export const invitationSubject = 'Your link to the People for a Pause volunteer hub'

const WORDING = {
  signIn: {
    preview: 'Sign in to the volunteer hub.',
    lead: 'Here is your link to the People for a Pause volunteer hub:',
    button: 'Sign in',
    close: 'It works once and expires in an hour. If you didn’t ask for it, ignore this email.',
  },
  signedUpAgain: {
    preview: 'You’re already signed up.',
    lead: 'You’re already signed up, so here is your link to the People for a Pause volunteer hub:',
    button: 'Sign in',
    close: 'It works once and expires in an hour. If you didn’t sign up again, ignore this email.',
  },
  invited: {
    preview: 'Your way into the volunteer hub.',
    lead: 'Here is your link into the People for a Pause volunteer hub:',
    button: 'Join the volunteer hub',
    close: 'It works once, within 14 days. If you didn’t ask for it, ignore this email.',
  },
}

/**
 * Sent when someone asks for a link on the sign-in page (Spec 5); worded for it
 * (`signedUpAgain`) when an address the hub has is signed up again on the website (Spec 4);
 * and (`invited`) when someone asks for their way in on a direct link's page: that link
 * carries the invitation (the project ",create hub v2", Spec 8; a placeholder text, Spec 20).
 * It names nobody: whoever signed an address up typed the name next to it, and that may not
 * have been its owner.
 */
export function SignInEmail({ url, as = 'signIn' }: { url: string; as?: keyof typeof WORDING }) {
  const { preview, lead, button, close } = WORDING[as]
  return (
    <EmailLayout preview={preview}>
      <Paragraph>{lead}</Paragraph>
      <ActionButton href={url}>{button}</ActionButton>
      <Paragraph>{close}</Paragraph>
    </EmailLayout>
  )
}
