import type { ResourceContent } from '@/lib/resources'
import type { Person } from './people'
import { prisma } from './prisma'
import { inHub, isAdmin } from './rules'

// The Resources page (rule 16; the project ",create hub v2", Spec 14.5): its sections, each a
// card, with their resources, in their order. Everyone in the hub reads it; admins alone add,
// change, move and remove sections and resources, on the page.

const ORDER = [{ position: 'asc' as const }, { id: 'asc' as const }]

/** Rule 16: the sections with their resources, in their order, for anyone in the hub; null for anybody else. */
export async function getResources(person: Person) {
  if (!inHub(person)) return null
  return prisma.resourceSection.findMany({
    orderBy: ORDER,
    select: {
      id: true,
      name: true,
      resources: {
        orderBy: ORDER,
        select: { id: true, title: true, url: true, description: true },
      },
    },
  })
}

export type ResourceSections = NonNullable<Awaited<ReturnType<typeof getResources>>>

/**
 * `ids` with `id` one place up (`by` -1) or down (1), each with its number, in the same order
 * of rows always: two who move in one list at the same moment wait for each other instead of
 * blocking each other for good. Null where `id` is not in the list or stands at its end.
 */
function moved(ids: string[], id: string, by: -1 | 1): { id: string; position: number }[] | null {
  const from = ids.indexOf(id)
  const to = from + by
  if (from < 0 || to < 0 || to >= ids.length) return null
  ids[from] = ids[to]
  ids[to] = id
  return ids
    .map((one, index) => ({ id: one, position: index + 1 }))
    .sort((a, b) => a.id.localeCompare(b.id))
}

/** Rule 16: a new section, at the end of the page. Its id; null for anybody but an admin. */
export async function addSection(person: Person, name: string): Promise<string | null> {
  if (!isAdmin(person)) return null
  const last = await prisma.resourceSection.aggregate({ _max: { position: true } })
  const section = await prisma.resourceSection.create({
    data: { name, position: (last._max.position ?? 0) + 1 },
  })
  return section.id
}

/** Rule 16: a section's new name. Its id; null for anybody but an admin, and for a section there is no more. */
export async function renameSection(
  person: Person,
  id: string,
  name: string,
): Promise<string | null> {
  if (!isAdmin(person)) return null
  const { count } = await prisma.resourceSection.updateMany({ where: { id }, data: { name } })
  return count ? id : null
}

/** Rule 16: moves a section one place up or down the page; at the end it stays. */
export async function moveSection(person: Person, id: string, by: -1 | 1): Promise<boolean> {
  if (!isAdmin(person)) return false
  const sections = await prisma.resourceSection.findMany({ orderBy: ORDER, select: { id: true } })
  const places = moved(
    sections.map((section) => section.id),
    id,
    by,
  )
  if (places) {
    await prisma.$transaction(
      places.map(({ id, position }) =>
        prisma.resourceSection.updateMany({ where: { id }, data: { position } }),
      ),
    )
  }
  return true
}

/** Rule 16: removes a section, with its resources. */
export async function removeSection(person: Person, id: string): Promise<boolean> {
  if (!isAdmin(person)) return false
  const { count } = await prisma.resourceSection.deleteMany({ where: { id } })
  return count > 0
}

/** The place after the last resource of a section. */
async function endOf(sectionId: string): Promise<number> {
  const last = await prisma.resource.aggregate({ where: { sectionId }, _max: { position: true } })
  return (last._max.position ?? 0) + 1
}

const exists = async (sectionId: string) =>
  (await prisma.resourceSection.count({ where: { id: sectionId } })) > 0

/**
 * Rule 16: a new resource, at the end of its section. The section's id; null for anybody but
 * an admin, and for a section there is no more.
 */
export async function addResource(
  person: Person,
  content: ResourceContent,
): Promise<string | null> {
  if (!isAdmin(person) || !(await exists(content.sectionId))) return null
  await prisma.resource.create({ data: { ...content, position: await endOf(content.sectionId) } })
  return content.sectionId
}

/**
 * Rule 16: what was changed of a resource. Into another section it goes at the end. The id of
 * the section it is in; null for anybody but an admin, and for what there is no more.
 */
export async function updateResource(
  person: Person,
  id: string,
  content: Partial<ResourceContent>,
): Promise<string | null> {
  if (!isAdmin(person)) return null
  const resource = await prisma.resource.findUnique({ where: { id }, select: { sectionId: true } })
  if (!resource) return null
  const { sectionId = resource.sectionId, ...rest } = content
  const moves = sectionId !== resource.sectionId
  if (moves && !(await exists(sectionId))) return null
  const { count } = await prisma.resource.updateMany({
    where: { id },
    data: moves ? { ...rest, sectionId, position: await endOf(sectionId) } : rest,
  })
  return count ? sectionId : null
}

/**
 * Rule 16: moves a resource one place up or down its section; at the end it stays. The id of
 * its section; null for anybody but an admin, and for one there is no more.
 */
export async function moveResource(person: Person, id: string, by: -1 | 1): Promise<string | null> {
  if (!isAdmin(person)) return null
  const resource = await prisma.resource.findUnique({ where: { id }, select: { sectionId: true } })
  if (!resource) return null
  const { sectionId } = resource
  const resources = await prisma.resource.findMany({
    where: { sectionId },
    orderBy: ORDER,
    select: { id: true },
  })
  const places = moved(
    resources.map((one) => one.id),
    id,
    by,
  )
  if (places) {
    await prisma.$transaction(
      places.map(({ id, position }) =>
        prisma.resource.updateMany({ where: { id, sectionId }, data: { position } }),
      ),
    )
  }
  return sectionId
}

/** Rule 16: removes a resource. The id of the section it was in; null for anybody but an admin, and for one there is no more. */
export async function removeResource(person: Person, id: string): Promise<string | null> {
  if (!isAdmin(person)) return null
  const resource = await prisma.resource.findUnique({ where: { id }, select: { sectionId: true } })
  if (!resource) return null
  await prisma.resource.deleteMany({ where: { id } })
  return resource.sectionId
}
