import type { Person } from './people'
import { prisma } from './prisma'
import { inHub, isAdmin } from './rules'

// The Resources page (rule 16; the project ",create hub v2", Spec 14.5): one markdown text,
// one row or none, at id 1.

const ID = 1

/** Rule 16: the Resources page's text for anyone in the hub, empty while there is none; null for anybody else. */
export async function getResources(person: Person): Promise<string | null> {
  if (!inHub(person)) return null
  const row = await prisma.resourcesPage.findUnique({ where: { id: ID } })
  return row?.text ?? ''
}

/** Rule 16: admins alone change it. False for anybody else. */
export async function setResources(person: Person, text: string): Promise<boolean> {
  if (!isAdmin(person)) return false
  await prisma.resourcesPage.upsert({
    where: { id: ID },
    create: { id: ID, text },
    update: { text },
  })
  return true
}
