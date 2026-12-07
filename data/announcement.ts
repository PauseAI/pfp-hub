import type { AnnouncementContent } from '@/lib/announcement'
import { dateOfDay, dayOfDate, hubToday } from '@/lib/days'
import type { Person } from './people'
import { prisma } from './prisma'
import { inHub, isAdmin } from './rules'

// Announcements (rule 16): what the core team tells everyone in the hub, all kept once posted.
// Before that one may be a draft, which admins alone read, change, post or delete: nobody else
// learns of it. A posted one is current until an admin takes it down or its last day ("Show
// until"; none: until taken down) has passed, the hub's day, and past from then on: the day ends
// it, with nothing written. While current it stands where its admin put it, for as long as it is
// current: the bar below the top bar of every page, Projects too, or a line below the title of
// Projects (components/announcement.tsx). Several may be current at once; posting one takes none
// down (Simon, 2026-12-07). One may have instructions and be a task, on a page of its own, which
// anyone in the hub opens by its address; whoever is in the hub marks a task done there, a mark
// only they see, and admins read how many marked it, never who. The list of them all, the drafts
// and the current ones first, is the admins'.

/** An announcement as its page, the list and its line say it. */
export type Announcement = {
  id: number
  title: string
  /** Its instructions, markdown; empty: none. */
  body: string
  isTask: boolean
  /** It has a page worth opening: instructions, or a task to mark done, or for admins a draft. */
  opens: boolean
  /** The hub's day it was posted; of a draft, the day it was last saved. */
  day: string
  /** Where it stands while current: the bar below the top bar of every page; else on Projects. */
  bar: boolean
  /** The last day it is current; null: until it is taken down. */
  showUntil: string | null
  current: boolean
  /** Not posted: the admins' alone. */
  draft: boolean
  /** Of a past one, the hub's day it ended: taken down, or its last day. */
  ended: string | null
  /** A task the reader marked done. */
  done: boolean
  /** The reader changes it and takes it down: an admin. */
  edit: boolean
  /** Of a posted task, for admins: how many marked it done. Null for anybody else. */
  doneCount: number | null
}

/** Ids are a sequence's (the migration `announcement_history`): what an address may name. */
const isId = (id: number) => Number.isInteger(id) && id > 0 && id <= 2_147_483_647

const readBy = (person: Person) =>
  ({
    id: true,
    title: true,
    body: true,
    isTask: true,
    bar: true,
    showUntil: true,
    postedAt: true,
    updatedAt: true,
    takenDownAt: true,
    done: { where: { userId: person.id }, select: { userId: true } },
    _count: { select: { done: true } },
  }) as const

type Row = {
  id: number
  title: string
  body: string
  isTask: boolean
  bar: boolean
  showUntil: Date | null
  postedAt: Date | null
  updatedAt: Date
  takenDownAt: Date | null
  done: { userId: string }[]
  _count: { done: number }
}

function announcementOf(person: Person, row: Row, today: string): Announcement {
  const edit = isAdmin(person)
  const draft = !row.postedAt
  const showUntil = dayOfDate(row.showUntil)
  const takenDown = row.takenDownAt && hubToday(row.takenDownAt)
  const lapsed = showUntil !== null && showUntil < today ? showUntil : null
  // Whichever came first, of one taken down after its last day had passed.
  const ended = [takenDown, lapsed].filter((day) => day !== null).sort()[0] ?? null
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    isTask: row.isTask,
    // A draft's page is the admins' look at it before it is posted, whatever it holds.
    opens: draft || row.body !== '' || row.isTask,
    day: hubToday(row.postedAt ?? row.updatedAt),
    bar: row.bar,
    showUntil,
    current: !draft && !ended,
    draft,
    ended: draft ? null : ended,
    done: row.isTask && row.done.length > 0,
    edit,
    doneCount: edit && row.isTask && !draft ? row._count.done : null,
  }
}

/** Posted: no draft (rule 16). */
const POSTED = { postedAt: { not: null } }

/** Current on `today`: posted, not taken down, and its last day, if any, not passed. */
const currentOn = (today: string) => ({
  ...POSTED,
  takenDownAt: null,
  OR: [{ showUntil: null }, { showUntil: { gte: dateOfDay(today)! } }],
})

/** The newest first: the last posted, and the drafts, which are not, before them. */
const NEWEST_FIRST = [{ postedAt: { sort: 'desc', nulls: 'first' } }, { id: 'desc' }] as const

/**
 * Rule 16: the current announcements on `today`, the hub's day, the newest first, for anyone in
 * the hub; null for anybody else.
 */
export async function currentAnnouncements(
  person: Person,
  today = hubToday(),
): Promise<Announcement[] | null> {
  if (!inHub(person)) return null
  const rows = await prisma.announcement.findMany({
    where: currentOn(today),
    orderBy: [...NEWEST_FIRST],
    select: readBy(person),
  })
  return rows.map((row) => announcementOf(person, row, today))
}

/**
 * Rule 16: every announcement, for admins: the drafts, the current ones, then the past ones, each
 * the newest first. Null for anybody else.
 */
export async function listAnnouncements(
  person: Person,
  today = hubToday(),
): Promise<Announcement[] | null> {
  if (!isAdmin(person)) return null
  const rows = await prisma.announcement.findMany({
    orderBy: [...NEWEST_FIRST],
    select: readBy(person),
  })
  const all = rows.map((row) => announcementOf(person, row, today))
  return [
    ...all.filter(({ draft }) => draft),
    ...all.filter(({ current }) => current),
    ...all.filter(({ ended }) => ended),
  ]
}

/**
 * Rule 16: one announcement, current or past, for anyone in the hub, and a draft for admins;
 * null for anybody else.
 */
export async function getAnnouncement(
  person: Person,
  id: number,
  today = hubToday(),
): Promise<Announcement | null> {
  if (!inHub(person) || !isId(id)) return null
  const row = await prisma.announcement.findUnique({
    where: { id, ...(!isAdmin(person) && POSTED) },
    select: readBy(person),
  })
  return row && announcementOf(person, row, today)
}

/**
 * Rule 16: whoever is in the hub marks an announcement that is a task done, or not done
 * again, for themselves, current or past. False for anybody else, and of one that is no task
 * or not posted.
 */
export async function setAnnouncementDone(
  person: Person,
  id: number,
  done: boolean,
): Promise<boolean> {
  if (!inHub(person) || !isId(id)) return false
  const task = await prisma.announcement.findFirst({
    where: { id, isTask: true, ...POSTED },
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
function rowOf({ showUntil, ...rest }: Partial<AnnouncementContent>) {
  return { ...rest, ...(showUntil !== undefined && { showUntil: dateOfDay(showUntil) }) }
}

/**
 * Rule 16: admins post a new announcement, current from then on, beside the current ones. Its
 * id; null for anybody else.
 */
export async function postAnnouncement(
  person: Person,
  content: AnnouncementContent,
): Promise<number | null> {
  if (!isAdmin(person)) return null
  const now = new Date()
  const row = await prisma.announcement.create({
    data: { ...content, showUntil: dateOfDay(content.showUntil), createdAt: now, postedAt: now },
    select: { id: true },
  })
  return row.id
}

/**
 * Rule 16: admins save a new announcement as a draft, which nobody else reads. Its id; null for
 * anybody else.
 */
export async function draftAnnouncement(
  person: Person,
  content: AnnouncementContent,
): Promise<number | null> {
  if (!isAdmin(person)) return null
  const row = await prisma.announcement.create({
    data: { ...content, showUntil: dateOfDay(content.showUntil), postedAt: null },
    select: { id: true },
  })
  return row.id
}

/**
 * Rule 16: admins post a draft, posted that moment, as `postAnnouncement` posts a new one. False
 * for anybody else, and of one that is no longer a draft.
 */
export async function postDraft(person: Person, id: number): Promise<boolean> {
  if (!isAdmin(person) || !isId(id)) return false
  const { count } = await prisma.announcement.updateMany({
    where: { id, postedAt: null },
    data: { postedAt: new Date() },
  })
  return count > 0
}

/**
 * Rule 16: admins delete a draft, which nobody else ever read. A posted announcement stays. False
 * for anybody else, and of one that is no draft.
 */
export async function removeDraft(person: Person, id: number): Promise<boolean> {
  if (!isAdmin(person) || !isId(id)) return false
  const { count } = await prisma.announcement.deleteMany({ where: { id, postedAt: null } })
  return count > 0
}

/**
 * Rule 16: admins change an announcement, of what its form sent only what was changed
 * (`changed` in lib/manage.ts): a typo fixed keeps who marked it done. `draft`: only while it is
 * one, so that what was meant for a draft never changes a posted one. False for anybody else,
 * and where there is no such announcement.
 */
export async function changeAnnouncement(
  person: Person,
  id: number,
  changes: Partial<AnnouncementContent>,
  draft = false,
): Promise<boolean> {
  if (!isAdmin(person) || !isId(id)) return false
  const data = rowOf(changes)
  const where = { id, ...(draft && { postedAt: null }) }
  // Given no field at all, Prisma writes nothing and counts nothing: whether it is there is asked
  // alone.
  const count = Object.keys(data).length
    ? (await prisma.announcement.updateMany({ where, data })).count
    : await prisma.announcement.count({ where })
  return count > 0
}

/**
 * Rule 16: admins take a current announcement down, a past one from then on; the other current
 * ones stay up. False for anybody else, and where it is not current on `today`: no draft is taken
 * down, nor one whose last day has passed.
 */
export async function takeDownAnnouncement(
  person: Person,
  id: number,
  today = hubToday(),
): Promise<boolean> {
  if (!isAdmin(person) || !isId(id)) return false
  const { count } = await prisma.announcement.updateMany({
    where: { id, ...currentOn(today) },
    data: { takenDownAt: new Date() },
  })
  return count > 0
}
