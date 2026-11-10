import type { Group, MembershipStatus } from '@/generated/prisma/client'
import type { Person } from './people'

/**
 * The access rules (Spec 21). A function in this folder that takes a `Person` answers for
 * that signed-in person and gives them no more than these allow:
 *
 * 1. Anyone signed in reads the public content: a group's page texts, steps, lead and size.
 * 2. A person reads their own rows: their profile, their memberships with what they wrote
 *    when applying, their progress.
 * 3. A member reads what their group keeps for members: instructions, resources, the next
 *    meeting, the Discord channel, and who else is a member (not of Quick actions: 7).
 * 4. A lead also reads every membership of their groups: the applications, whatever came of
 *    them, with what a lead reviews of each applicant.
 * 5. Admins read and manage everything.
 * 6. A profile is read by its owner; by anyone if it is a lead's, whose name stands on public
 *    pages; by the members of a group the person is a member of; by the lead of a group they
 *    are in or applied to (Spec 17).
 *
 * 7. Anyone signed in joins Quick actions, at once. Everything else is joined by an application
 *    that its lead accepts. Having joined Quick actions shows nobody to anybody: not in a list
 *    of its members, not by opening a profile to those who joined it too.
 * 8. A member marks their own progress on the steps of their group: nobody else's, and not on
 *    the steps of a group they are not a member of.
 * 9. A person changes their own profile, and of it only their name, ZIP code, about text and
 *    hours.
 *
 * A read that is not allowed returns null, exactly like a row that does not exist; a write
 * that is not allowed changes nothing. Functions without a `Person` serve what happens before
 * sign-in (the signup form, sign-in links).
 * Each rule has a test in rules.test.ts; a new rule gets a line here and a test there.
 */

type Led = Pick<Group, 'leadId'>

/** Rules 4 and 5: the group's lead, or an admin. */
export function canManage(person: Person, group: Led): boolean {
  return person.isAdmin || group.leadId === person.id
}

/** Rule 3: `membership` is the person's own status in the group, null if they have none. */
export function seesMemberContent(
  person: Person,
  group: Led,
  membership: MembershipStatus | null,
): boolean {
  return membership === 'member' || canManage(person, group)
}
