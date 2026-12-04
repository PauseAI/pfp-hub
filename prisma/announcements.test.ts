import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { prisma } from '@/data/prisma'

// The migration `several_current_announcements` (rule 16; Simon, 2026-12-04): current is "not
// taken down" from then on. Before it, only the newest was current, and those before it were past
// without being taken down: each is taken down as the next one was posted, and nothing else moves.
const SQL = readFileSync(
  join(
    process.cwd(),
    'prisma/migrations/20261204190000_several_current_announcements/migration.sql',
  ),
  'utf8',
)

it('takes down each announcement that a newer one replaced, as that one was posted', async () => {
  const at = (day: number) => new Date(Date.UTC(2026, 10, day, 18))
  const ended = await prisma.announcement.create({
    data: { title: 'Ended', createdAt: at(1), takenDownAt: at(3) },
  })
  const replaced = await prisma.announcement.create({
    data: { title: 'Replaced', createdAt: at(5) },
  })
  const newest = await prisma.announcement.create({ data: { title: 'Newest', createdAt: at(9) } })
  await prisma.$executeRawUnsafe(SQL)
  const rows = await prisma.announcement.findMany({ orderBy: { id: 'asc' } })
  expect(rows.map(({ id, takenDownAt }) => ({ id, takenDownAt }))).toEqual([
    { id: ended.id, takenDownAt: at(3) },
    { id: replaced.id, takenDownAt: at(9) },
    { id: newest.id, takenDownAt: null },
  ])
})
