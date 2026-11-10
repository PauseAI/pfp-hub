import type { Prisma } from '@/generated/prisma/client'
import type { Person } from './people'
import { prisma } from './prisma'

const profileFields = {
  id: true,
  name: true,
  zip: true,
  state: true,
  hours: true,
  about: true,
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
          group: { memberships: { some: { userId: viewer.id, status: 'member' } } },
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
