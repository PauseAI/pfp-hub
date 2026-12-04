import { NAME_MAX, nameTooLong } from '@/lib/text'
import { prisma } from './prisma'

export type Signup = {
  /** Lower-cased. */
  email: string
  name: string
  zip: string
  state: string | null
  source: string | null
  /**
   * Whether the website's form had "I want to volunteer" ticked (the vault's item "keep the
   * signup form's volunteer box in the hub"): for the core team's counts alone, shown by no
   * page and not mirrored to MailerLite. Left out on a direct link's page, which does not ask.
   */
  wantsToVolunteer?: boolean
  /**
   * Set for whoever signs up on a direct link's page: their one email is the link that lets
   * them in, and no welcome email follows (the project ",create hub v2", Spec 8).
   */
  welcomedAt?: Date
}

/**
 * The website's signup form (Spec 4): one person per address, however often it is sent.
 * The form only ever adds a person. Anyone can type anyone's address into it, so it never
 * changes a person the hub already has: they correct their profile in the hub, signed in. A
 * name longer than a name may be (`NAME_MAX` of lib/text.ts), which both its callers answer
 * before (lib/join.ts), it refuses by throwing.
 */
export async function recordSignup(signup: Signup): Promise<'created' | 'exists'> {
  if (nameTooLong(signup.name)) throw new RangeError(`A name has ${NAME_MAX} characters at most.`)
  // ON CONFLICT DO NOTHING: one statement, the same for a new address and a known one.
  const created = await prisma.user.createMany({ data: [signup], skipDuplicates: true })
  return created.count > 0 ? 'created' : 'exists'
}
