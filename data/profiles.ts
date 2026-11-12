import type { Hours, Prisma } from '@/generated/prisma/client'
import { stateOfZip } from '@/lib/zip'
import type { Person } from './people'
import { prisma } from './prisma'
import { SHARED } from './rules'

const profileFields = {
  id: true,
  name: true,
  zip: true,
  state: true,
  hours: true,
  about: true,
  whyAiRisk: true,
  wantedWork: true,
  discordName: true,
} satisfies Prisma.UserSelect

export type Profile = Prisma.UserGetPayload<{ select: typeof profileFields }>

/**
 * Rule 6: someone's profile as `viewer` may see it, null if they may not. The Discord name
 * shows only to viewers who have connected Discord themselves (Spec 17), and to admins.
 */
export async function getProfile(viewer: Person, userId: string): Promise<Profile | null> {
  const own = viewer.id === userId
  const visible: Prisma.UserWhereInput[] = [
    { ledGroups: { some: {} } },
    {
      memberships: {
        some: {
          status: 'member',
          group: {
            // Not a stream without application or a vacancy: they show nobody to anybody.
            kind: { in: [...SHARED] },
            memberships: { some: { userId: viewer.id, status: 'member' } },
          },
        },
      },
    },
    { memberships: { some: { group: { leadId: viewer.id } } } },
  ]
  const profile = await prisma.user.findFirst({
    where: own || viewer.isAdmin ? { id: userId } : { id: userId, OR: visible },
    select: profileFields,
  })
  if (!profile) return null
  const seesDiscord = own || viewer.isAdmin || viewer.discordUserId !== null
  return seesDiscord ? profile : { ...profile, discordName: null }
}

export type ProfileChanges = {
  name?: string
  zip?: string
  about?: string
  /** Null takes the answer away. */
  whyAiRisk?: string | null
  wantedWork?: string | null
  hours?: Hours
}

/**
 * Rule 9: a person changes their own profile, and of it only their name, their ZIP code (the
 * state follows from it), their answers to the onboarding and their hours. The caller has
 * checked the values (lib/profile.ts).
 */
export async function updateOwnProfile(person: Person, changes: ProfileChanges): Promise<void> {
  const { name, zip, about, whyAiRisk, wantedWork, hours } = changes
  const state = zip === undefined ? undefined : stateOfZip(zip)
  await prisma.user.update({
    where: { id: person.id },
    data: { name, zip, state, about, whyAiRisk, wantedWork, hours },
  })
}
