import { randomBytes } from 'node:crypto'
import { firstOf } from '@/lib/format'
import { fileStore } from '@/lib/file-store'
import { BYTES_PER_DAY, FILE_ID, FILE_MAX, imageType, isBlocked, type ImageType } from '@/lib/files'
import { allow } from '@/lib/rate-limit'
import { oneLine } from '@/lib/text'
import { messagesReadBy } from './messages'
import type { Person } from './people'
import { prisma } from './prisma'
import { hasMessaging, isAdmin } from './rules'

// Files in messages (rule 70; the vault's item "let people send files in the hub's messages",
// whose Spec is "Files N" here): whoever writes in a conversation uploads a file as soon as they
// pick it (app/api/files/route.ts), and sends it with their message (`sendMessage`, `sendDm` of
// data/messages.ts); whoever reads the message opens it (app/api/files/[id]/route.ts). Its bytes
// are in the file store (lib/file-store.ts), its row in `message_files`. A file goes with its
// message, also where that leaves "Message deleted" (data/messages.ts); one never sent goes
// after a day (`sweepFiles`). Whatever deleted its row, its bytes are deleted in the store after
// it (`dropStored`), from the list the database keeps of them (`file_deletions`).

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Files 3: how many files whoever is no admin uploads in 24 hours, counted in the server's
 * memory (lib/rate-limit.ts), besides the bytes the database counts: those count only what is
 * still stored, and a file sent and deleted again costs an upload all the same.
 */
export const UPLOADS_PER_DAY = 100

/** A file as the box shows it once it is uploaded: its card before it is sent. */
export type Uploaded = { id: string; name: string; size: number; image: boolean }

/**
 * What the browser sends of a file: its name as it was picked, its bytes, and of a picture its
 * size in pixels as the browser read it, which only lays it out.
 */
export type Upload = {
  name: string
  bytes: Uint8Array
  width?: number | null
  height?: number | null
}

/**
 * Rule 70: stores a file that the person uploads to send with a message, where they have
 * messaging and files are on (lib/file-store.ts), and returns it as the box shows it. Refused,
 * storing nothing: `large`, more than `FILE_MAX`; `kind`, a program or a script (`isBlocked`);
 * `day`, where they are no admin and uploaded `BYTES_PER_DAY`, or `UPLOADS_PER_DAY` files, in
 * the last 24 hours. Null for whoever has no messaging, and where files are off.
 */
export async function addFile(
  person: Person,
  upload: Upload,
): Promise<Uploaded | 'large' | 'kind' | 'day' | null> {
  const store = fileStore()
  if (!hasMessaging(person) || !store) return null
  const name = fileNameOf(upload.name)
  const size = upload.bytes.length
  if (size > FILE_MAX) return 'large'
  if (isBlocked(name)) return 'kind'
  if (!isAdmin(person)) {
    const { _sum } = await prisma.messageFile.aggregate({
      where: { uploaderId: person.id, createdAt: { gt: new Date(Date.now() - DAY_MS) } },
      _sum: { size: true },
    })
    if ((_sum.size ?? 0) + size > BYTES_PER_DAY) return 'day'
    if (!allow('files', person.id, { limit: UPLOADS_PER_DAY, windowMs: DAY_MS })) return 'day'
  }
  const type = imageType(upload.bytes)
  const shown = type && pixelsOf(upload.width, upload.height)
  const id = randomBytes(16).toString('base64url')
  const ref = await store.put(id, upload.bytes, type ?? 'application/octet-stream')
  try {
    await prisma.messageFile.create({
      data: {
        id,
        uploaderId: person.id,
        name,
        size,
        type: shown ? type : null,
        width: shown ? shown.width : null,
        height: shown ? shown.height : null,
        ref,
      },
    })
  } catch (error) {
    await store.remove(id, ref).catch(() => {})
    throw error
  }
  return { id, name, size, image: shown !== null }
}

/** A file as it is opened: its name, its size, what it is of a picture, and its bytes. */
export type Opened = {
  name: string
  size: number
  type: ImageType | null
  body: ReadableStream<Uint8Array>
}

/**
 * Rule 70: the file with this id, for whoever reads the message it was sent with (rules 56
 * and 57, as they stand at this moment: whoever left a channel no longer opens its files), and
 * before it is sent for its uploader alone. Null for anybody else, for whoever has no
 * messaging, for an id nobody has, and where files are off.
 */
export async function getFile(person: Person, id: string): Promise<Opened | null> {
  const store = fileStore()
  if (!hasMessaging(person) || !store || !FILE_ID.test(id)) return null
  const file = await prisma.messageFile.findFirst({
    where: {
      id,
      OR: [{ messageId: null, uploaderId: person.id }, { message: messagesReadBy(person) }],
    },
    select: { name: true, size: true, type: true, ref: true },
  })
  const body = file && (await store.get(id, file.ref))
  return file && body
    ? { name: file.name, size: file.size, type: file.type as ImageType | null, body }
    : null
}

/**
 * Files 7: deletes the files that were not sent within a day of their upload, and then, in the
 * store, the bytes of every file whose row went (`dropStored`). Hourly (instrumentation.ts); no
 * signed-in person runs it. How many of each.
 */
export async function sweepFiles(): Promise<{ unsent: number; dropped: number }> {
  const { count } = await prisma.messageFile.deleteMany({
    where: { messageId: null, createdAt: { lt: new Date(Date.now() - DAY_MS) } },
  })
  return { unsent: count, dropped: await dropStored() }
}

/**
 * Deletes in the store the bytes of the files whose row went (`file_deletions`, which the
 * trigger `file_deleted` writes), up to 1,000 at a time: after whatever deletes a message, a
 * conversation or a person, and hourly. One that fails is logged and stays for the next time.
 * Nothing where files are off. How many it deleted.
 */
export async function dropStored(): Promise<number> {
  const store = fileStore()
  if (!store) return 0
  let dropped = 0
  for (const { id, ref } of await prisma.fileDeletion.findMany({
    orderBy: { at: 'asc' },
    take: 1000,
  })) {
    try {
      await store.remove(id, ref)
      await prisma.fileDeletion.deleteMany({ where: { id } })
      dropped += 1
    } catch (error) {
      console.error(`[files] deleting the bytes of ${id} failed`, error)
    }
  }
  return dropped
}

/**
 * A file's name as it was picked, as one line of its first 200 characters, without the
 * characters that turn a text around (a name that would show "exe.jpg" for "jpg.exe"); "file"
 * where nothing is left.
 */
function fileNameOf(raw: string): string {
  return firstOf(oneLine(raw.replace(/[‎‏‪-‮⁦-⁩]/g, '')), 200) || 'file'
}

/** A picture's size in pixels as the browser sent it; null where that is no size at all. */
function pixelsOf(
  width: number | null | undefined,
  height: number | null | undefined,
): { width: number; height: number } | null {
  const fits = (value: number | null | undefined): value is number =>
    Number.isInteger(value) && value! >= 1 && value! <= 100_000
  return fits(width) && fits(height) ? { width, height } : null
}
