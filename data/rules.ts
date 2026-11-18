import type { Group, MembershipStatus, Prisma } from '@/generated/prisma/client'
import { PROJECTS, TEAMS, type Joining } from '@/lib/kinds'
import type { Person } from './people'

/**
 * The access rules: today's, in v2's kinds (lib/kinds.ts; CLAUDE.md, The data). Who is in the
 * hub at all (the project ",create hub v2", Spec 6) is not among them yet. A function in
 * this folder that takes a `Person` answers for that signed-in person and gives them no more
 * than these allow:
 *
 * 1. Anyone signed in reads the public content: a group's page texts, steps, lead and size,
 *    and the questions its apply page asks.
 * 2. A person reads their own rows: their profile, their memberships with what they wrote
 *    when applying, their progress.
 * 3. A member reads what their group keeps for members: instructions, resources, the Discord
 *    channel, and who else is a member (not of a project anybody joins or a quest nobody
 *    joins: 7; and whoever is accepted for a vacancy is a member of nothing).
 * 4. A lead also reads every membership of their groups: the applications, whatever came of
 *    them, with what a lead reviews of each applicant.
 * 5. Admins read and manage everything; they alone have the one list of every application
 *    that waits, hub-wide.
 * 6. A profile is read by its owner; by anyone if it is a lead's, whose name stands on public
 *    pages; by the members of a team, or of a project joined by application, that the person
 *    is a member of; by the lead of a group they are in or applied to.
 *
 * 7. Everyone signed in is a member of Get started (`enrolls`), without joining it and without
 *    a membership of their own, and nobody leaves it. Anyone signed in joins what is not
 *    joined by application at once, with one click, until it has ended: a project, a local
 *    community. Everything else is joined by an application that its lead accepts. Being in
 *    Get started or in a project anybody joins shows nobody to anybody: not in a list of its
 *    members, not by opening a profile to those who are in it too.
 * 8. A member marks their own progress on the steps of their quest, and everyone on those of
 *    Get started: nobody else's, and not on the steps of a quest they are not a member of.
 * 9. A person changes their own profile, and of it only their name, ZIP code, their answers to
 *    the onboarding (about text, why AI risk, what work) and hours.
 * 10. The lead of a group and admins change what its pages show: its name, lines and texts,
 *     the questions its apply page asks, and a quest's steps. Nobody else changes any of it,
 *     and a lead nothing of a group that is not theirs.
 * 11. Admins alone add a group to the hub, name or change its lead (who becomes a member with
 *     that), change its page's address, hide it and show it again, and take it out of the hub.
 *     What is joined by application is added with its lead: the admin who adds it, unless they
 *     name another. A quest nobody joins (7) is there for everyone it enrolls: nobody adds it,
 *     hides it or takes it out.
 * 12. Anyone signed in applies to what is joined by application (a project, a local group, a
 *     national team, a vacancy), with a text or with their answers to its questions: not to
 *     one they lead, are in or wait on already, and not to a project that has ended, whose
 *     applications that wait are still decided (13). Whoever was rejected applies again.
 * 13. The lead of a group and admins decide its applications: accept or reject one that waits,
 *     and undo a decision, which makes it wait again. Admins alone decide those of a vacancy
 *     and of a group without a lead. A lead's own membership is nobody's to undo.
 * 14. A hidden group is left out of every list and page for whoever does not manage it, and
 *     takes no applications; a hidden one that anybody could join nobody joins.
 * 15. A member of what carries a Discord role (lib/kinds.ts, `carriesDiscord`: a team, a
 *     listed project), and every admin, connects Discord: links a Discord account to
 *     themselves, one that no other person has linked. The bot then gives them on the server
 *     the roles of what they are a member of, and only those of the hub's roles
 *     (lib/discord.ts). Nobody else gets onto the server through the hub.
 * 16. Anyone signed in reads the announcement until its last day has passed; admins alone set
 *     it, change it, and take it down (data/announcement.ts).
 * 17. An admin joins what is joined by application, but a vacancy, at once, without an
 *     application: a member from then on, like one whose application was accepted. Nobody
 *     else does.
 * 18. Anyone signed in sends feedback, up to five in 24 hours; admins alone read it, with who
 *     sent it (data/feedback.ts).
 * 19. The lead of a group and admins remove a member of a project or a team: the membership
 *     ends as if there had been none, and whoever was removed may apply, or join, again. An
 *     admin removes anyone, themselves included; nobody removes the group's lead, who is a
 *     member while they lead it (11).
 * 20. A person deletes their own account, and with it everything the hub has of them
 *     (data/deletion.ts): not while they are an admin or lead a group, which someone else
 *     takes over first. Nobody deletes anyone else's in the hub; the team does, on request,
 *     with `npm run delete-person`.
 * 21. A person withdraws an application of theirs that waits, and leaves a project or a team
 *     they are a member of: not one they lead, which someone else leads first (11). The
 *     membership ends as if there had been none (19), with what they wrote, and nobody is
 *     emailed; they may apply, or join, again. Nobody leaves a quest nobody joins (7), and
 *     nobody but the person ends their application this way.
 *
 * A read that is not allowed returns null, exactly like a row that does not exist; a write
 * that is not allowed changes nothing. Functions without a `Person` serve what happens before
 * sign-in (the signup form, sign-in links).
 * Each rule has a test in rules.test.ts; a new rule gets a line here and a test there.
 */

type Led = Pick<Group, 'leadId'>

/** What a project or a team is, of the kinds: everything but the vacancy. */
const JOINABLE = [...PROJECTS, ...TEAMS]

/**
 * Rules 3 and 6: the groups whose members see each other: a team, and a project joined by
 * application. Everyone is in Get started and joins a project that anybody joins alone, and
 * whoever is accepted for a vacancy is a member of nothing.
 */
export function shares({ kind, byApplication, enrolls }: Joining): boolean {
  if (enrolls !== null || kind === 'vacancy') return false
  return TEAMS.some((team) => team === kind) || byApplication
}

/** The same as a filter. */
export const SHARED = {
  enrolls: null,
  OR: [{ kind: { in: [...TEAMS] } }, { kind: { in: [...PROJECTS] }, byApplication: true }],
} satisfies Prisma.GroupWhereInput

/**
 * Rules 19 and 21: the groups whose members leave, or are removed: a project and a team.
 * Nobody leaves a quest nobody joins (7), and whoever is accepted for a vacancy is a member of
 * nothing.
 */
export function leavable({ kind, enrolls }: Pick<Joining, 'kind' | 'enrolls'>): boolean {
  return enrolls === null && kind !== 'vacancy'
}

/** The same as a filter. */
export const LEAVABLE = {
  kind: { in: JOINABLE },
  enrolls: null,
} satisfies Prisma.GroupWhereInput

/** Rule 7: the quest everyone signed in is a member of, without a membership: Get started. */
export const FOR_EVERYONE = { enrolls: 'everyone' } satisfies Prisma.GroupWhereInput

/**
 * Rules 2 and 7: the person's own status in a group, from their membership, if any: in Get
 * started everyone is a member. The quest that comes with a local community is nobody's yet
 * (the project ",create hub v2", Spec 12).
 */
export function statusIn(
  group: Pick<Joining, 'enrolls'>,
  own: { status: MembershipStatus }[],
): MembershipStatus | null {
  if (group.enrolls === 'everyone') return 'member'
  return group.enrolls === null ? (own[0]?.status ?? null) : null
}

/** Rules 4, 5 and 10: the group's lead, or an admin. */
export function canManage(person: Person, group: Led): boolean {
  return person.isAdmin || group.leadId === person.id
}

/**
 * The same as a filter: the groups the person manages. A write that carries it changes
 * nothing for anybody else, whatever happened between the page and the click.
 */
export function managedBy(person: Person): Prisma.GroupWhereInput {
  return person.isAdmin ? {} : { leadId: person.id }
}

/** Rule 14: the groups the person may see at all: every one they manage, and those not hidden. */
export function visibleTo(person: Person): Prisma.GroupWhereInput {
  return person.isAdmin ? {} : { OR: [{ hidden: false }, { leadId: person.id }] }
}

/** Rule 3: `membership` is the person's own status in the group, null if they have none. */
export function seesMemberContent(
  person: Person,
  group: Led,
  membership: MembershipStatus | null,
): boolean {
  return membership === 'member' || canManage(person, group)
}
