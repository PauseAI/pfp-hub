import type { AnnouncementContent } from '@/lib/announcement'
import type { Person } from './people'
import { prisma } from './prisma'

// The announcement bar below the top bar (rule 16): one row or none, at id 1.

export type Announcement = { text: string; url: string | null; lastDay: string }

const ID = 1
const day = (date: Date) => date.toISOString().slice(0, 10)

/** Rule 16: what the bar shows today, for anyone signed in; null when there is none. */
export async function currentAnnouncement(
  _person: Person,
  today: string,
): Promise<Announcement | null> {
  const row = await prisma.announcement.findFirst({
    where: { id: ID, lastDay: { gte: new Date(today) } },
  })
  return row && { text: row.text, url: row.url, lastDay: day(row.lastDay) }
}

/** Rule 16: the announcement as admins edit it, also once it is over; null for anybody else. */
export async function getAnnouncement(person: Person): Promise<Announcement | null> {
  if (!person.isAdmin) return null
  const row = await prisma.announcement.findUnique({ where: { id: ID } })
  return row && { text: row.text, url: row.url, lastDay: day(row.lastDay) }
}

/** Rule 16: admins alone set it, or take it down with null. False for anybody else. */
export async function setAnnouncement(
  person: Person,
  content: AnnouncementContent | null,
): Promise<boolean> {
  if (!person.isAdmin) return false
  if (!content) {
    await prisma.announcement.deleteMany({ where: { id: ID } })
    return true
  }
  const data = { text: content.text, url: content.url, lastDay: new Date(content.lastDay) }
  await prisma.announcement.upsert({ where: { id: ID }, create: { id: ID, ...data }, update: data })
  return true
}
