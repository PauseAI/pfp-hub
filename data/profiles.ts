import type { Prisma } from '@/generated/prisma/client'
import type { Answers } from '@/lib/profile'
import { stateOfZip } from '@/lib/zip'
import type { Person } from './people'
import { prisma } from './prisma'
import { inHub, isAdmin, SHARED } from './rules'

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
 * shows only to viewers who have connected Discord themselves, and to admins.
 */
export async function getProfile(viewer: Person, userId: string): Promise<Profile | null> {
  if (!inHub(viewer)) return null
  const own = viewer.id === userId
  const visible: Prisma.UserWhereInput[] = [
    { ledGroups: { some: {} } },
    {
      memberships: {
        some: {
          status: 'member',
          group: {
            // Not a project anybody joins or a vacancy: they show nobody to anybody.
            ...SHARED,
            memberships: { some: { userId: viewer.id, status: 'member' } },
          },
        },
      },
    },
    { memberships: { some: { group: { leadId: viewer.id } } } },
  ]
  const profile = await prisma.user.findFirst({
    where: own || isAdmin(viewer) ? { id: userId } : { id: userId, OR: visible },
    select: profileFields,
  })
  if (!profile) return null
  const seesDiscord = own || isAdmin(viewer) || viewer.discordUserId !== null
  return seesDiscord ? profile : { ...profile, discordName: null }
}

/** Null takes an answer away. */
export type ProfileChanges = Partial<Answers> & { name?: string; zip?: string }

/**
 * Rule 9: a person changes their own profile, and of it only their name, their ZIP code (the
 * state follows from it) and the application's answers, of these what it is given. The caller
 * has checked the values (lib/profile.ts). Nothing changes while their application to the hub
 * waits: what was sent stays as it was sent (rule 23).
 */
export async function updateOwnProfile(person: Person, changes: ProfileChanges): Promise<void> {
  const { name, zip, about, whyAiRisk, interests, wantedWork, experience, hours } = changes
  const { beenToEvent, whichEvent } = changes
  const state = zip === undefined ? undefined : stateOfZip(zip)
  await prisma.user.updateMany({
    where: { id: person.id, standing: { not: 'applied' } },
    data: {
      ...{ name, zip, state, about, whyAiRisk, interests, wantedWork, experience, hours },
      ...{ beenToEvent, whichEvent },
    },
  })
}
