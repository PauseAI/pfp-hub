import type { Person } from './people'
import { prisma } from './prisma'

// Deleting a person, with everything the hub has of them; lib/deletion.ts does the rest
// (MailerLite, Discord). Two ways: the person themselves, from their profile (rule 20), and
// the team on a request through the contact form, with `npm run delete-person`, which no
// signed-in person runs, so that no access rule applies: whoever runs it holds the database's
// address.

async function toDelete(where: { email: string } | { id: string }) {
  const user = await prisma.user.findUnique({
    where,
    select: {
      id: true,
      email: true,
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
          messages: true,
          dmsFirst: true,
          dmsSecond: true,
          readMarks: true,
          threadReads: true,
          linesAbout: true,
          reactions: true,
          mentions: true,
          emailSettings: true,
          messageEmails: true,
        },
      },
    },
  })
  if (!user) return null
  return {
    id: user.id,
    email: user.email,
    isAdmin: user.isAdmin,
    discordUserId: user.discordUserId,
    leads: user.ledGroups.map(({ name }) => name),
    rows: {
      memberships: user._count.memberships,
      stepProgress: user._count.progress,
      sessions: user._count.sessions,
      signInLinks: user._count.signInLinks,
      feedback: user._count.feedback,
      messages: user._count.messages,
      // A DM goes whole, the other person's half too (the vault's project ",implement
      // messaging in the hub", Spec 6).
      directMessages: user._count.dmsFirst + user._count.dmsSecond,
      readMarks: user._count.readMarks + user._count.threadReads,
      // The hub's lines that name them: that they joined, that they marked a task done, that a
      // task of theirs is past its day; this one stays without their name where it begins a
      // thread that somebody else answered (Spec 2.5, 6).
      hubLines: user._count.linesAbout,
      // Their reactions, and the messages that mention them (Spec 6, 9).
      reactions: user._count.reactions,
      mentions: user._count.mentions,
      // What they are emailed of messaging (Spec 16 to 19): their settings and the emails the
      // hub claimed for them, with what each held and the loop's mark of them.
      emailSettings: user._count.emailSettings,
      emails: user._count.messageEmails,
    },
  }
}

/** For the command: what the hub has of the person with this address (lower-cased by the caller); null: nobody. */
export function personToDelete(email: string) {
  return toDelete({ email })
}

/**
 * Rule 20: the same of the signed-in person's own account, for its page: whether they are an
 * admin, which groups they lead.
 */
export function ownAccount(person: Person) {
  return toDelete({ id: person.id })
}

/**
 * For the command: deletes the person's row, and with it (the schema's cascades) their
 * applications and memberships, step progress, feedback with what an admin replied to it by
 * email, sessions, sign-in links, linked accounts, the pages they opened, what they wrote in Messages and how far they read it, their
 * reactions, whom their messages mentioned and the mentions of them, the hub's lines that name
 * them, and their direct messages whole, the other person's half too (the vault's project
 * ",implement messaging in the hub", Spec 6); a message of theirs that somebody else answered in
 * its thread stays, as "Message deleted", without its text, their name, its mentions and its
 * reactions, and its replies with it (Spec 2.5: the trigger `keep_answered` of the migrations
 * `threads_and_lines` and `mentions_reactions_cards`). A decision they made on someone's application stays, without their
 * name. What history has of them goes too, their messages and their DMs among it: the database
 * does that for whatever deletes the row (the migrations `history` and `dms_and_reads`). False
 * if the row was gone already.
 */
export async function deletePersonRow(id: string): Promise<boolean> {
  const { count } = await prisma.user.deleteMany({ where: { id } })
  return count > 0
}

/**
 * Rule 20: deletes the signed-in person's own row as `deletePersonRow` does, unless they are an
 * admin or lead a group. False if it was not deleted.
 */
export async function deleteOwnAccount(person: Person): Promise<boolean> {
  const { count } = await prisma.user.deleteMany({
    where: { id: person.id, isAdmin: false, ledGroups: { none: {} } },
  })
  return count > 0
}
