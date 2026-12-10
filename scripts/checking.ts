// The accounts of a check on production (`npm run check-accounts`; README, Messaging, "A check
// on production"; the vault's project ",implement messaging in the hub", Spec 30.4): a check
// writes to no real person and emails none, so it makes accounts of its own, marked TEST, in
// the hub and no admins, on addresses of ours, with a project of their own to write in, so
// that they join nobody's; and deletes them when it is done, each by its address, never by a
// pattern. Their project is created and joined as the hub's own pages do it
// (data/projects.ts, data/memberships.ts).
import { deletePersonRow, personToDelete } from '@/data/deletion'
import { joinOpen } from '@/data/memberships'
import { prisma } from '@/data/prisma'
import { createProject } from '@/data/projects'
import { AGREEMENT_VERSION } from '@/lib/agreement'
import { deletionRecord, eraseTraces, tracesOf } from '@/lib/deletion'
import { normalizeEmail } from '@/lib/email-address'
import { env } from '@/lib/env'
import { channelPath, dmPath, groupPath } from '@/lib/links'
import { createSignInUrl, LINK_LIFETIME } from '@/lib/sign-in'

/** What marks an account as a check's own: its name begins so, and it came from here. */
const NAME = 'TEST'
const SOURCE = 'check'
const NUMBERS = ['One', 'Two', 'Three', 'Four', 'Five', 'Six']

/** The addresses as the hub stores them; throws on one that cannot be an address, and on none. */
function addressesOf(typed: string[]): string[] {
  const addresses = typed.map((address) => {
    const email = normalizeEmail(address)
    if (!email) throw new Error(`${address} is no email address.`)
    return email
  })
  if (addresses.length === 0) throw new Error('Name the addresses: of mailboxes of ours.')
  if (new Set(addresses).size !== addresses.length) throw new Error('An address is named twice.')
  return addresses
}

/**
 * Makes an account for each address: named "TEST One", "TEST Two", …, in the hub as a member,
 * no admin, without a ZIP code, so that it is on no dot of the map, and marked as welcomed, so
 * that the hub sends it no welcome, and as past the volunteer agreement, so that its page stops
 * no check. The first creates a project, "TEST project", which is
 * listed nowhere, and the others join it. Refuses, making nothing, where one of the addresses
 * has an account already. What it returns the command prints: a sign-in link for each, and
 * where their project and its channel are.
 */
export async function makeAccounts(typed: string[]) {
  const addresses = addressesOf(typed)
  const taken = await prisma.user.findMany({
    where: { email: { in: addresses } },
    select: { email: true },
  })
  if (taken.length > 0) {
    throw new Error(
      `Nothing was made: ${taken.map(({ email }) => email).join(', ')} has an account already.`,
    )
  }
  const now = new Date()
  const people = []
  for (const [index, email] of addresses.entries()) {
    people.push(
      await prisma.user.create({
        data: {
          email,
          name: `${NAME} ${NUMBERS[index] ?? index + 1}`,
          emailVerified: true,
          source: SOURCE,
          standing: 'member',
          acceptedAt: now,
          welcomedAt: now,
          // A check's account, no person's: past the volunteer agreement's page (rule 66).
          agreementVersion: AGREEMENT_VERSION,
          agreementName: NAME,
          agreementSignedAt: now,
        },
      }),
    )
  }
  const project = await createProject(people[0], {
    name: `${NAME} project`,
    description: 'For a check of the hub. Nobody else is in it.',
    list: false,
    byApplication: false,
    template: null,
    team: null,
  })
  if (!project) throw new Error('The project could not be created.')
  for (const person of people.slice(1)) {
    if (!(await joinOpen(person, project.slug))) throw new Error(`${person.email} could not join.`)
  }
  const { id } = await prisma.group.findUniqueOrThrow({
    where: { slug: project.slug },
    select: { id: true },
  })
  const links = []
  for (const person of people) {
    links.push({
      name: person.name,
      email: person.email,
      link: await createSignInUrl(person.id, LINK_LIFETIME.welcome),
      // Where the others write to them (the vault's project ",implement messaging in the hub",
      // Spec 5): the DM's address names the other person.
      dm: env.BETTER_AUTH_URL + dmPath(person.id),
    })
  }
  return {
    people: links,
    project: env.BETTER_AUTH_URL + groupPath(project),
    channel: env.BETTER_AUTH_URL + channelPath(id),
  }
}

/**
 * Deletes the accounts of a check, each by its address, with the projects they created, and
 * with all the hub has of them (data/deletion.ts), what they wrote in Messages among it, so
 * that no "Deleted account" is left of a check, at MailerLite and on Discord too where
 * something of them got there (lib/deletion.ts). Refuses, deleting nothing, where an address
 * is the account of somebody a check did not make, or where somebody else has a part in one
 * of their projects. An address that has no account is passed over. Returns a line for each
 * thing it did.
 */
export async function deleteAccounts(typed: string[]): Promise<string[]> {
  const addresses = addressesOf(typed)
  const people = await prisma.user.findMany({
    where: { email: { in: addresses } },
    select: { id: true, email: true, name: true, source: true, isAdmin: true },
  })
  const real = people.filter(
    ({ name, source, isAdmin }) => !name.startsWith(`${NAME} `) || source !== SOURCE || isAdmin,
  )
  if (real.length > 0) {
    throw new Error(
      `Nothing was deleted: ${real.map(({ email }) => email).join(', ')} is no account of a check.`,
    )
  }
  const ids = people.map(({ id }) => id)
  const projects = await prisma.group.findMany({
    where: { creatorId: { in: ids } },
    select: {
      id: true,
      name: true,
      slug: true,
      memberships: {
        where: { userId: { notIn: ids } },
        select: { user: { select: { name: true } } },
      },
      tasks: { where: { people: { some: { userId: { notIn: ids } } } }, select: { id: true } },
    },
  })
  const shared = projects.filter(({ memberships, tasks }) => memberships.length + tasks.length > 0)
  if (shared.length > 0) {
    throw new Error(
      `Nothing was deleted: somebody else has a part in ${shared.map(({ name, slug }) => `${name} (${slug})`).join(', ')}.`,
    )
  }
  const done: string[] = []
  if (!env.MAILERLITE_API_KEY) done.push('MailerLite was not asked: MAILERLITE_API_KEY is not set')
  for (const address of addresses) {
    if (!people.some(({ email }) => email === address)) done.push(`${address}: no account`)
  }
  for (const { id, name, slug } of projects) {
    await prisma.group.deleteMany({ where: { id } })
    done.push(`deleted the project ${name} (${slug}), with its channel`)
  }
  for (const { email } of people) {
    const person = await personToDelete(email)
    const traces = await tracesOf(person, email, { newsletter: true })
    await eraseTraces(person, traces)
    if (person) await deletePersonRow(person.id, true)
    done.push(deletionRecord('check-accounts', person?.id ?? null, traces))
  }
  return done
}
