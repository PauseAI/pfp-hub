import { prisma } from '@/data/prisma'

/** How many rows of history (the migration `history`) name this person, anywhere in them. */
export async function historyNaming(id: string): Promise<number> {
  const named = `%${id}%`
  const [{ count }] = await prisma.$queryRaw<{ count: number }[]>`
    SELECT count(*)::int AS count FROM history
    WHERE before::text LIKE ${named} OR after::text LIKE ${named}`
  return count
}
