import { redirect } from 'next/navigation'
import { keptFor } from '@/lib/kept'
import { pageAfterSignIn, withNext } from '@/lib/links'
import { signsInLocally } from '@/lib/local-sign-in'
import { currentPerson } from '@/lib/session'
import { LinkRequestForm, SignInFrame, SignUpLine } from './frame'

const notices: Record<string, string> = {
  invalid: 'Enter a valid email address.',
  'rate-limited': 'Too many attempts. Try again later.',
}

// `next` is the page the visitor asked for (`requirePerson` sends them here with it): the
// emailed link leads on to it, and whoever is signed in already goes there at once. A request
// that was refused comes back with the address as it was typed (`?kept=`, lib/kept.ts).
export default async function SignInPage({ searchParams }: PageProps<'/sign-in'>) {
  const { sent, deleted, error, next: asked, kept } = await searchParams
  const next = pageAfterSignIn(asked)
  if (await currentPerson()) redirect(next)
  // `npm run local`: signed in at once as the seed's admin (lib/local-sign-in.ts).
  if (!sent && !deleted && !error && (await signsInLocally())) {
    redirect(withNext('/sign-in/local', next))
  }
  if (sent || deleted) {
    return (
      <SignInFrame>
        <p role="status" className="text-lg" data-testid="sign-in-status">
          {sent ? 'Check your inbox.' : 'Your account has been deleted.'}
        </p>
        {sent && <SignUpLine />}
      </SignInFrame>
    )
  }
  return (
    <SignInFrame
      notice={
        typeof error === 'string' && Object.hasOwn(notices, error) ? notices[error] : undefined
      }
    >
      <LinkRequestForm
        label="Email me a sign-in link"
        next={next}
        email={keptFor(null, kept)?.value('email')}
      />
      <SignUpLine />
    </SignInFrame>
  )
}
