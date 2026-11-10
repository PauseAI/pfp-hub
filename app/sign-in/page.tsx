import { redirect } from 'next/navigation'
import { currentPerson } from '@/lib/session'
import { LinkRequestForm, SignInFrame } from './frame'

const notices: Record<string, string> = {
  invalid: 'Enter a valid email address.',
  'rate-limited': 'Too many attempts. Try again later.',
}

export default async function SignInPage({ searchParams }: PageProps<'/sign-in'>) {
  if (await currentPerson()) redirect('/')
  const { sent, error } = await searchParams
  if (sent) {
    return (
      <SignInFrame>
        <p role="status" className="mt-4 text-lg">
          Check your inbox.
        </p>
      </SignInFrame>
    )
  }
  return (
    <SignInFrame
      notice={
        typeof error === 'string' && Object.hasOwn(notices, error) ? notices[error] : undefined
      }
    >
      <LinkRequestForm label="Email me a sign-in link" />
    </SignInFrame>
  )
}
