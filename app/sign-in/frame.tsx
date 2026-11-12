import type { ReactNode } from 'react'
import { HubFrame } from '@/components/hub-frame'
import { button, PageHead } from '@/components/ui'
import { requestLink } from './actions'

/** The frame of the pages a signed-out visitor sees: the hub's, without a person. */
export function SignInFrame({ notice, children }: { notice?: ReactNode; children: ReactNode }) {
  return (
    <HubFrame person={null}>
      <div className="mx-auto max-w-sm sm:pt-8">
        <PageHead eyebrow="Volunteer hub" title="Sign in" />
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
export function SubmitButton({ children }: { children: ReactNode }) {
  return <button className={button.primary}>{children}</button>
}
