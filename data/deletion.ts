import { prisma } from './prisma'

// Deleting a person on their request (the privacy page promises it): `npm run delete-person`.
// No signed-in person asks for it, so no access rule applies; whoever runs the script holds
// the database's address. lib/deletion.ts does the rest (MailerLite, Discord).

/** What the hub has of the person with this address (lower-cased by the caller); null: nobody. */
export async function personToDelete(email: string) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      isAdmin: true,
      discordUserId: true,
      ledGroups: { select: { name: true }, orderBy: { name: 'asc' } },
      _count: {
        select: {
          memberships: true,
          progress: true,
          sessions: true,
          signInLinks: true,
          feedback: true,
        },
      },
    },
  })
  if (!user) return null
  return {
    id: user.id,
    isAdmin: user.isAdmin,
    discordUserId: user.discordUserId,
    leads: user.ledGroups.map(({ name }) => name),
    rows: {
      memberships: user._count.memberships,
      stepProgress: user._count.progress,
      sessions: user._count.sessions,
      signInLinks: user._count.signInLinks,
      feedback: user._count.feedback,
    },
  }
}

/**
 * Deletes the person's row, and with it (the schema's cascades) their applications and
 * memberships, step progress, feedback, sessions, sign-in links and linked accounts. A
 * decision they made on someone's application stays, without their name. False if the row was gone already.
 */
export async function deletePersonRow(id: string): Promise<boolean> {
  const { count } = await prisma.user.deleteMany({ where: { id } })
  return count > 0
}
