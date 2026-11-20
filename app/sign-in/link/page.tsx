import { redirect } from 'next/navigation'
import { findSignInLink } from '@/data/sign-in-links'
import { pageAfterSignIn, withNext } from '@/lib/links'
import { currentPerson } from '@/lib/session'
import { redeemLink } from '../actions'
import { LinkRequestForm, SignInFrame, SubmitButton } from '../frame'

// Where a sign-in link lands (Spec 5). Opening it changes nothing, so a mail scanner that
// fetches the link cannot use it up: only the button signs in. The button says where it leads
// (the project ",create hub v2", Spec 6): "Apply now" where the application follows, under the
// application's title, "Sign in" elsewhere. A link that is used up or expired offers a fresh
// one to the address it was sent to; whoever is signed in already (the link opened a second
// time) goes on to the hub instead. The hub is the main page, or `next`, the page that was
// asked for when the link was sent for.
export default async function SignInLinkPage({ searchParams }: PageProps<'/sign-in/link'>) {
  const { token, next: asked } = await searchParams
  const next = pageAfterSignIn(asked)
  const link = typeof token === 'string' ? await findSignInLink(token, next) : null
  if (!link || typeof token !== 'string') redirect(withNext('/sign-in', next))

  if (link.status === 'valid') {
    return (
      <SignInFrame title={link.applies ? 'Apply to join' : 'Sign in'}>
        <p className="text-lg">{link.email}</p>
        <form action={redeemLink} className="mt-5">
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="next" value={next} />
          <SubmitButton testId="sign-in">{link.applies ? 'Apply now' : 'Sign in'}</SubmitButton>
        </form>
      </SignInFrame>
    )
  }
  if (await currentPerson()) redirect(next)
  return (
    <SignInFrame
      notice={
        link.status === 'used' ? 'This link has already been used.' : 'This link has expired.'
      }
    >
      <LinkRequestForm email={link.email} label="Email me a new link" next={next} />
    </SignInFrame>
  )
}
