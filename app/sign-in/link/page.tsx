import { redirect } from 'next/navigation'
import { findSignInLink } from '@/data/sign-in-links'
import { redeemLink } from '../actions'
import { LinkRequestForm, SignInFrame, SubmitButton } from '../frame'

// Where a sign-in link lands (Spec 5). Opening it changes nothing, so a mail scanner that
// fetches the link cannot use it up: only the button signs in. A link that is used up or
// expired offers a fresh one to the address it was sent to.
export default async function SignInLinkPage({ searchParams }: PageProps<'/sign-in/link'>) {
  const { token } = await searchParams
  const link = typeof token === 'string' ? await findSignInLink(token) : null
  if (!link || typeof token !== 'string') redirect('/sign-in')

  if (link.status === 'valid') {
    return (
      <SignInFrame>
        <p className="mt-4 text-lg">{link.email}</p>
        <form action={redeemLink} className="mt-6">
          <input type="hidden" name="token" value={token} />
          <SubmitButton>Sign in</SubmitButton>
        </form>
      </SignInFrame>
    )
  }
  return (
    <SignInFrame
      notice={
        link.status === 'used' ? 'This link has already been used.' : 'This link has expired.'
      }
    >
      <LinkRequestForm email={link.email} label="Email me a new link" />
    </SignInFrame>
  )
}
