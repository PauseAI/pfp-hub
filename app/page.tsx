import { requirePerson } from '@/lib/session'
import { signOut } from './sign-in/actions'

// Stands in for the main page (Spec 7–10) until it is built.
export default async function Home() {
  const person = await requirePerson()
  return (
    <main className="mx-auto max-w-sm px-6 py-12">
      <p className="border-t-4 border-red pt-4 text-sm font-bold tracking-wide uppercase">
        People for a Pause
      </p>
      <h1 className="mt-6 text-3xl font-bold">{person.name || person.email}</h1>
      <p className="mt-2 text-muted">{person.email}</p>
      <form action={signOut} className="mt-8">
        <button className="border-2 border-blue px-6 py-3 font-bold text-blue hover:bg-blue hover:text-white">
          Sign out
        </button>
      </form>
    </main>
  )
}
