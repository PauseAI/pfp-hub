import type { ReactNode } from 'react'
import { HubFrame } from '@/components/hub-frame'
import { button, ExternalMark, PageHead, textLink } from '@/components/ui'
import { JOIN_URL } from '@/lib/links'
import { requestLink } from './actions'

/**
 * The frame of the pages a signed-out visitor sees: the hub's, without a person. `title` is a
 * sign-in link's where its button leads to the application ("Apply to join").
 */
export function SignInFrame({
  title = 'Sign in',
  notice,
  children,
}: {
  title?: string
  notice?: ReactNode
  children: ReactNode
}) {
  return (
    <HubFrame person={null}>
      <div className="mx-auto max-w-sm sm:pt-8">
        <PageHead eyebrow="Volunteer hub" title={title} />
        {notice && (
          <p role="status" className="font-bold text-red">
            {notice}
          </p>
        )}
        {children}
      </div>
    </HubFrame>
  )
}

/** Asks for a sign-in link by email; the link leads on to `next` (`pageAfterSignIn`). */
export function LinkRequestForm({
  email,
  label,
  next,
}: {
  email?: string
  label: string
  next: string
}) {
  return (
    <form action={requestLink} className="mt-4 space-y-4">
      <input type="hidden" name="next" value={next} />
      <label className="block font-bold">
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={email}
          className="mt-1.5 block w-full border-2 border-ink bg-paper px-3 py-2.5 font-normal focus:border-blue focus:outline-none"
        />
      </label>
      <button className={button.secondary}>{label}</button>
    </form>
  )
}

/** The button that signs in: the one main action of these pages. */
export function SubmitButton({ testId, children }: { testId?: string; children: ReactNode }) {
  return (
    <button className={button.primary} data-testid={testId}>
      {children}
    </button>
  )
}

/**
 * Below the sign-in form and its "Check your inbox.": signing up is the website's form (Spec 4),
 * and the sign-in page says nothing of whether an address has (CLAUDE.md, rule 8).
 */
export function SignUpLine() {
  return (
    <p className="mt-6 text-[15px] text-muted" data-testid="sign-up">
      Not signed up yet?{' '}
      <a href={JOIN_URL} className={`${textLink} text-ink`}>
        Sign up
        <ExternalMark />
      </a>
    </p>
  )
}
