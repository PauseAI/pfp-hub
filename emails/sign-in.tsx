import { ActionButton, EmailLayout, Paragraph } from './layout'

export const signInSubject = 'Your sign-in link for People for a Pause'
export const signedUpAgainSubject = 'Welcome back to People for a Pause'

/**
 * Sent when someone asks for a link on the sign-in page (Spec 5), and, worded for it
 * (`signedUpAgain`), when an address the hub has is signed up again on the website (Spec 4).
 * It names nobody: whoever signed an address up typed the name next to it, and that may not
 * have been its owner.
 */
export function SignInEmail({
  url,
  signedUpAgain = false,
}: {
  url: string
  signedUpAgain?: boolean
}) {
  return (
    <EmailLayout
      preview={signedUpAgain ? 'You’re already signed up.' : 'Sign in to the volunteer hub.'}
    >
      <Paragraph>
        {signedUpAgain
          ? 'You’re already signed up, so here is your link to the People for a Pause volunteer hub:'
          : 'Here is your link to the People for a Pause volunteer hub:'}
      </Paragraph>
      <ActionButton href={url}>Sign in</ActionButton>
      <Paragraph>
        {signedUpAgain
          ? 'It works once and expires in an hour. If you didn’t sign up again, ignore this email.'
          : 'It works once and expires in an hour. If you didn’t ask for it, ignore this email.'}
      </Paragraph>
    </EmailLayout>
  )
}
