import type { Group, MembershipStatus, Prisma } from '@/generated/prisma/client'
import { PROJECTS, TEAMS, type Joining } from '@/lib/kinds'
import type { Person } from './people'

/**
 * The access rules (the project ",create hub v2", Spec 6 to 11): rules 1 to 21 are those of
 * before v2, in v2's kinds (lib/kinds.ts; CLAUDE.md, The data), and hold for whoever is in the
 * hub, which rule 22 says: wherever they say "anyone signed in", read "anyone in the hub". A
 * function in this folder that takes a `Person` answers for that signed-in person and gives
 * them no more than these allow:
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
 * 6. A profile is read by its owner, and of whoever is in the hub by everyone in the hub, who
 *    finds them on People (the project ",create hub v2", Spec 16). Of whoever is not (someone
 *    invited, an application of before v2), as before v2: by anyone if it is a lead's, whose
 *    name stands on public pages; by the members of a team, or of a project joined by
 *    application, that the person is a member of; by the lead of a group they are in or applied
 *    to. A profile shows the teams the person is in, of those the reader may see (14). The
 *    email address reaches admins alone; a Discord name, whoever has connected Discord.
 *
 * 7. Everyone signed in is a member of Get started (`enrolls`), without joining it and without
 *    a membership of their own, and nobody leaves it. Anyone signed in joins what is not
 *    joined by application at once, with one click, until it has ended: a project, a local
 *    community. Everything else is joined by an application that its lead accepts. Being in
 *    Get started or in a project anybody joins shows nobody to anybody: not in a list of its
 *    members, not by opening a profile to those who are in it too.
 * 8. A member marks their own progress on the steps of their quest, and everyone on those of
 *    Get started: nobody else's, and not on the steps of a quest they are not a member of.
 * 9. A person changes their own profile, and of it only their name, ZIP code and the
 *    application's answers (lib/profile.ts): in the hub, and before it until the application
 *    is sent. What was sent they cannot change while it waits (23).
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
 * 15. Everyone in the hub connects Discord (Spec 17): links a Discord account to themselves,
 *     one that no other person has linked. The bot then gives them on the server the roles of
 *     what they are a member of, of what carries one (lib/kinds.ts, `carriesDiscord`: a team,
 *     a listed project), and only those of the hub's roles (lib/discord.ts). Nobody else gets
 *     onto the server through the hub.
 * 16. Anyone signed in reads the announcement until its last day has passed, and the Resources
 *     page (Spec 14.5); admins alone set the announcement, change it, and take it down
 *     (data/announcement.ts), and change the Resources page (data/resources.ts).
 * 17. An admin joins what is joined by application, but a vacancy, at once, without an
 *     application: a member from then on, like one whose application was accepted. Nobody
 *     else does.
 * 18. Anyone signed in sends feedback, up to five in 24 hours; admins alone read it, with who
 *     sent it (data/feedback.ts).
 * 19. The lead of a group and admins remove a member of a project or a team: the membership
 *     ends as if there had been none, and whoever was removed may apply, or join, again. An
 *     admin removes anyone, themselves included; nobody removes the group's lead, who is a
 *     member while they lead it (11).
 * 20. A person deletes their own account, in the hub or not, and with it everything the hub
 *     has of them (data/deletion.ts): not while they are an admin or lead a group, which
 *     someone else takes over first. Nobody deletes anyone else's in the hub; the team does, on request,
 *     with `npm run delete-person`.
 * 21. A person withdraws an application of theirs that waits, and leaves a project or a team
 *     they are a member of: not one they lead, which someone else leads first (11). The
 *     membership ends as if there had been none (19), with what they wrote, and nobody is
 *     emailed; they may apply, or join, again. Nobody leaves a quest nobody joins (7), and
 *     nobody but the person ends their application this way.
 *
 * Who is in the hub (data/hub.ts, data/direct-links.ts):
 *
 * 22. In the hub is whoever a human let in: a trial member or a member (`users.standing`), the
 *     two with the same rights. Rules 1 to 19 and 21 hold for them alone. To everybody else,
 *     whoever has signed up, is invited, has applied, was rejected or was taken out, every
 *     function here that takes a `Person` gives nothing of any person, team or project and
 *     changes nothing, whatever else they are: a member of a group since before v2, its lead,
 *     an admin. Theirs are their own account (20), their own answers until they are sent (9),
 *     and the way in (23 to 25).
 * 23. Whoever has signed up applies to the hub, once the application's answers are on their
 *     row: it waits, and they are `applied` until it is decided. Admins alone read the
 *     applications, with all they say and the applicant's address, and decide them: Accept
 *     makes a trial member, Reject leaves them signed up, to apply again. Undo makes a
 *     decision of the last 30 days wait again; whoever was accepted is out of the hub with
 *     that, as in 27.
 * 24. Whoever is invited lets themselves in with one click, a trial member at once: at the
 *     switch, whoever a lead had accepted or who leads a group; later, whoever a lead or an
 *     admin accepts into a project or a team, or names its lead, while they are outside the
 *     hub (an application from before the switch). An Undo of that acceptance takes the
 *     invitation back, unless another acceptance or a group they lead still carries it.
 * 25. A direct link lets in, as a trial member, whoever opens it signed in or signs in with a
 *     link that carries its invitation, through its last day and until an admin ends it.
 *     Admins alone make one, read them with who came in through each, and end one.
 * 26. A trial member whose month is over, 30 days after they got in, asks to become a member.
 *     Admins alone decide it: Accept makes a member, Decline leaves a trial member, who may
 *     ask again; Undo as in 23, and a member is a trial member again.
 * 27. Admins alone take a person out of the hub: their memberships and applications end, their
 *     open tasks are open again, and they are signed up again, on record as rejected. Not an
 *     admin, and not who leads a group, which someone else leads first.
 * 28. What a rejected applicant wrote, their answers and what they wrote applying to a project
 *     or a team, is deleted 30 days after the rejection, with its record, unless they have
 *     applied again or got in since.
 *
 * A read that is not allowed returns null, exactly like a row that does not exist; a write
 * that is not allowed changes nothing. Functions without a `Person` serve what happens before
 * sign-in (the signup form, sign-in links).
 * Each rule has a test in rules.test.ts; a new rule gets a line here and a test there.
 */

type Led = Pick<Group, 'leadId'>

/** Rule 22: whether the person is in the hub: a trial member or a member. */
export function inHub(person: Pick<Person, 'standing'>): boolean {
  return person.standing === 'trial' || person.standing === 'member'
}

/** The same as a filter on people. */
export const IN_HUB = { standing: { in: ['trial', 'member'] } } satisfies Prisma.UserWhereInput

/** Rules 5 and 22: an admin who is in the hub, as every admin is (`npm run sign-in-link`). */
export function isAdmin(person: Pick<Person, 'standing' | 'isAdmin'>): boolean {
  return inHub(person) && person.isAdmin
}

/** Rule 22: a filter that no group passes: what there is for whoever is not in the hub. */
const NOTHING = { id: { in: [] } } satisfies Prisma.GroupWhereInput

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
  return inHub(person) && (person.isAdmin || group.leadId === person.id)
}

/**
 * The same as a filter: the groups the person manages. A write that carries it changes
 * nothing for anybody else, whatever happened between the page and the click.
 */
export function managedBy(person: Person): Prisma.GroupWhereInput {
  if (!inHub(person)) return NOTHING
  return person.isAdmin ? {} : { leadId: person.id }
}

/**
 * Rules 14 and 22: the groups the person may see at all: every one they manage, and those not
 * hidden; none for whoever is not in the hub.
 */
export function visibleTo(person: Person): Prisma.GroupWhereInput {
  if (!inHub(person)) return NOTHING
  return person.isAdmin ? {} : { OR: [{ hidden: false }, { leadId: person.id }] }
}

/** Rule 3: `membership` is the person's own status in the group, null if they have none. */
export function seesMemberContent(
  person: Person,
  group: Led,
  membership: MembershipStatus | null,
): boolean {
  return inHub(person) && (membership === 'member' || canManage(person, group))
}
