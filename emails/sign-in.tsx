import { ActionButton, EmailLayout, Paragraph } from './layout'

export const signInSubject = 'Your sign-in link for People for a Pause'

/**
 * Sent when someone asks for a link on the sign-in page (Spec 5), and when an address the hub
 * has is signed up again on the website (Spec 4). It names nobody: whoever signed an address up
 * typed the name next to it, and that may not have been its owner.
 */
export function SignInEmail({ url }: { url: string }) {
  return (
    <EmailLayout preview="Sign in to the volunteer hub.">
      <Paragraph>Here is your link to the People for a Pause volunteer hub:</Paragraph>
      <ActionButton href={url}>Sign in</ActionButton>
      <Paragraph>
        It works once and expires in an hour. If you didn’t ask for it, ignore this email.
      </Paragraph>
    </EmailLayout>
  )
}
