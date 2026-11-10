import type { ReactNode } from 'react'
import { requestLink } from './actions'

/** The frame of the pages a signed-out visitor sees. */
export function SignInFrame({ notice, children }: { notice?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-12">
      <p className="border-t-4 border-red pt-4 text-sm font-bold tracking-wide uppercase">
        People for a Pause
      </p>
      <h1 className="mt-6 text-3xl font-bold">Sign in</h1>
      {notice && (
        <p role="status" className="mt-4 font-bold text-red">
          {notice}
        </p>
      )}
      {children}
    </main>
  )
}

/** Asks for a sign-in link by email. */
export function LinkRequestForm({ email, label }: { email?: string; label: string }) {
  return (
    <form action={requestLink} className="mt-6 space-y-4">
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
      <SubmitButton>{label}</SubmitButton>
    </form>
  )
}

export function SubmitButton({ children }: { children: ReactNode }) {
  return (
    <button className="w-full bg-blue px-6 py-3 font-bold text-white hover:bg-blue-deep">
      {children}
    </button>
  )
}
