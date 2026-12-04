import type { AnnouncementContent } from '@/lib/announcement'
import { dateOfDay, dayOfDate, hubToday } from '@/lib/days'
import type { Person } from './people'
import { prisma } from './prisma'
import { inHub, isAdmin } from './rules'

// Announcements (rule 16): what the core team tells everyone in the hub, all kept. The current
// ones are those no admin took down, usually one (Simon, 2026-12-04: several at once may be): each
// a line on Projects below its title, or, through the last day an admin set for that, a line of
// the bar below the top bar of every page instead (components/announcement.tsx). Posting one
// takes the current ones down, unless its admin keeps them up. One may have instructions and be a
// task, on a page of its own, which anyone in the hub opens by its address; whoever is in the hub
// marks a task done there, a mark only they see, and admins read how many marked it, never who.
// The list of them all, the current ones first, is the admins'.

/** An announcement as its page, the list and its line say it. */
export type Announcement = {
  id: number
  title: string
  /** Its instructions, markdown; empty: none. */
  body: string
  isTask: boolean
  /** It has a page worth opening: instructions, or a task to mark done. */
  opens: boolean
  /** The hub's day it was posted. */
  day: string
  /** The last day it is the bar below the top bar of every page; null: none. */
  barUntil: string | null
  current: boolean
  /** A task the reader marked done. */
  done: boolean
  /** The reader changes it and takes it down: an admin. */
  edit: boolean
  /** Of a task, for admins: how many marked it done. Null for anybody else. */
  doneCount: number | null
}

/** A current one, and whether it is a line of the bar below the top bar of every page today. */
export type CurrentAnnouncement = Announcement & { bar: boolean }

/** Ids are a sequence's (the migration `announcement_history`): what an address may name. */
const isId = (id: number) => Number.isInteger(id) && id > 0 && id <= 2_147_483_647

const readBy = (person: Person) =>
  ({
    id: true,
    title: true,
    body: true,
    isTask: true,
    barUntil: true,
    createdAt: true,
    takenDownAt: true,
    done: { where: { userId: person.id }, select: { userId: true } },
    _count: { select: { done: true } },
  }) as const

type Row = {
  id: number
  title: string
  body: string
  isTask: boolean
  barUntil: Date | null
  createdAt: Date
  takenDownAt: Date | null
  done: { userId: string }[]
  _count: { done: number }
}

function announcementOf(person: Person, row: Row, current: boolean): Announcement {
  const edit = isAdmin(person)
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    isTask: row.isTask,
    opens: row.body !== '' || row.isTask,
    day: hubToday(row.createdAt),
    barUntil: dayOfDate(row.barUntil),
    current,
    done: row.isTask && row.done.length > 0,
    edit,
    doneCount: edit && row.isTask ? row._count.done : null,
  }
}

/** Current: no admin took it down (rule 16). */
const CURRENT = { takenDownAt: null }

/**
 * Rule 16: the current announcements, the newest first, for anyone in the hub, each with
 * whether it is a line of the bar on `today`, the hub's day; null for anybody else.
 */
export async function currentAnnouncements(
  person: Person,
  today = hubToday(),
): Promise<CurrentAnnouncement[] | null> {
  if (!inHub(person)) return null
  const rows = await prisma.announcement.findMany({
    where: CURRENT,
    orderBy: { id: 'desc' },
    select: readBy(person),
  })
  return rows.map((row) => {
    const announcement = announcementOf(person, row, true)
    const bar = announcement.barUntil !== null && announcement.barUntil >= today
    return { ...announcement, bar }
  })
}

/**
 * Rule 16: every announcement, for admins: the current ones, then the past ones, each the
 * newest first. Null for anybody else.
 */
export async function listAnnouncements(person: Person): Promise<Announcement[] | null> {
  if (!isAdmin(person)) return null
  const rows = await prisma.announcement.findMany({
    orderBy: { id: 'desc' },
    select: readBy(person),
  })
  const of = (row: Row) => announcementOf(person, row, !row.takenDownAt)
  return [...rows.filter((row) => !row.takenDownAt), ...rows.filter((row) => row.takenDownAt)].map(
    of,
  )
}

/** Rule 16: one announcement, current or past, for anyone in the hub; null for anybody else. */
export async function getAnnouncement(person: Person, id: number): Promise<Announcement | null> {
  if (!inHub(person) || !isId(id)) return null
  const row = await prisma.announcement.findUnique({ where: { id }, select: readBy(person) })
  return row && announcementOf(person, row, !row.takenDownAt)
}

/**
 * Rule 16: whoever is in the hub marks an announcement that is a task done, or not done
 * again, for themselves, current or past. False for anybody else, and of one that is no task.
 */
export async function setAnnouncementDone(
  person: Person,
  id: number,
  done: boolean,
): Promise<boolean> {
  if (!inHub(person) || !isId(id)) return false
  const task = await prisma.announcement.findFirst({
    where: { id, isTask: true },
    select: { id: true },
  })
  if (!task) return false
  if (done) {
    // ON CONFLICT DO NOTHING: a second click on Mark done finds it done already.
    await prisma.announcementDone.createMany({
      data: [{ userId: person.id, announcementId: id }],
      skipDuplicates: true,
    })
  } else {
    await prisma.announcementDone.deleteMany({ where: { userId: person.id, announcementId: id } })
  }
  return true
}

/** What a form's content writes. */
function rowOf({ barUntil, ...rest }: Partial<AnnouncementContent>) {
  return { ...rest, ...(barUntil !== undefined && { barUntil: dateOfDay(barUntil) }) }
}

/**
 * Rule 16: admins post a new announcement, a current one from then on. The current ones before
 * it are taken down, past with their done marks, unless `keep`: then they stay up beside it. Its
 * id; null for anybody else.
 */
export async function postAnnouncement(
  person: Person,
  content: AnnouncementContent,
  keep = false,
): Promise<number | null> {
  if (!isAdmin(person)) return null
  const now = new Date()
  const row = await prisma.$transaction(async (tx) => {
    if (!keep) await tx.announcement.updateMany({ where: CURRENT, data: { takenDownAt: now } })
    return tx.announcement.create({
      data: { ...content, barUntil: dateOfDay(content.barUntil), createdAt: now },
      select: { id: true },
    })
  })
  return row.id
}

/**
 * Rule 16: admins change an announcement, of what its form sent only what was changed
 * (`changed` in lib/manage.ts): a typo fixed keeps who marked it done. False for anybody
 * else, and where there is no such announcement.
 */
export async function changeAnnouncement(
  person: Person,
  id: number,
  changes: Partial<AnnouncementContent>,
): Promise<boolean> {
  if (!isAdmin(person) || !isId(id)) return false
  const data = rowOf(changes)
  // Given no field at all, Prisma writes nothing and counts nothing: whether it is there is asked
  // alone.
  const count = Object.keys(data).length
    ? (await prisma.announcement.updateMany({ where: { id }, data })).count
    : await prisma.announcement.count({ where: { id } })
  return count > 0
}

/**
 * Rule 16: admins take a current announcement down, a past one from then on; the other current
 * ones stay up. False for anybody else, and where it is no longer current.
 */
export async function takeDownAnnouncement(person: Person, id: number): Promise<boolean> {
  if (!isAdmin(person) || !isId(id)) return false
  const { count } = await prisma.announcement.updateMany({
    where: { id, ...CURRENT },
    data: { takenDownAt: new Date() },
  })
  return count > 0
}
