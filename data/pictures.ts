import { randomBytes } from 'node:crypto'
import {
  PICTURE_ID,
  picturePath,
  PICTURES_PER_DAY,
  pictureType,
  type PictureType,
} from '@/lib/pictures'
import { allow } from '@/lib/rate-limit'
import type { Person } from './people'
import { prisma } from './prisma'
import { inHub, isAdmin } from './rules'

// Pictures in texts (rule 68; lib/pictures.ts): whoever is in the hub adds one to a text of
// markdown they write, and whoever is in the hub sees it by its address. A picture names nobody
// and is never changed; nothing deletes it, also where no text shows it any more.

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Rule 68: stores a picture that the person adds to a text, and returns its address; `day`,
 * storing nothing, where they are no admin and added `PICTURES_PER_DAY` in the last 24 hours
 * (counted in the server's memory: lib/rate-limit.ts); null, storing nothing, for whoever is
 * outside the hub, and for anything that is no JPEG, PNG or WebP.
 */
export async function addPicture(
  person: Person,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<string | 'day' | null> {
  if (!inHub(person)) return null
  const type = pictureType(bytes)
  if (!type) return null
  if (
    !isAdmin(person) &&
    !allow('pictures', person.id, { limit: PICTURES_PER_DAY, windowMs: DAY_MS })
  ) {
    return 'day'
  }
  const id = randomBytes(16).toString('base64url')
  await prisma.picture.create({ data: { id, bytes, type } })
  return picturePath(id)
}

/** Rule 68: a picture, for whoever is in the hub; null for anybody else and for an unknown id. */
export async function getPicture(
  person: Person,
  id: string,
): Promise<{ bytes: Uint8Array<ArrayBuffer>; type: PictureType } | null> {
  if (!inHub(person) || !PICTURE_ID.test(id)) return null
  const picture = await prisma.picture.findUnique({
    where: { id },
    select: { bytes: true, type: true },
  })
  return picture && { bytes: picture.bytes, type: picture.type as PictureType }
}
