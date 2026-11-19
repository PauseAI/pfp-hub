import { prisma } from './prisma'

export type Signup = {
  /** Lower-cased. */
  email: string
  name: string
  zip: string
  state: string | null
  source: string | null
  /**
   * Set for whoever signs up on a direct link's page: their one email is the link that lets
   * them in, and no welcome email follows (the project ",create hub v2", Spec 8).
   */
  welcomedAt?: Date
}

/**
 * The website's signup form (Spec 4): one person per address, however often it is sent.
 * The form only ever adds a person. Anyone can type anyone's address into it, so it never
 * changes a person the hub already has: they correct their profile in the hub, signed in.
 */
export async function recordSignup(signup: Signup): Promise<'created' | 'exists'> {
  // ON CONFLICT DO NOTHING: one statement, the same for a new address and a known one.
  const created = await prisma.user.createMany({ data: [signup], skipDuplicates: true })
  return created.count > 0 ? 'created' : 'exists'
}
