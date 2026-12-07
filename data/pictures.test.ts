import { describe, expect, it } from 'vitest'
import { PICTURES_PER_DAY } from '@/lib/pictures'
import { createPerson } from '@/test/factories'
import { addPicture, getPicture } from './pictures'
import { prisma } from './prisma'

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const idOf = (path: string) => path.split('/').pop()!

describe('rule 68: pictures in texts', () => {
  it('stores a picture of whoever is in the hub, at an address nobody guesses', async () => {
    const member = await createPerson({ standing: 'trial' })
    const path = await addPicture(member, JPEG)
    expect(path).toMatch(/^\/api\/pictures\/[A-Za-z0-9_-]{22}$/)
    expect(await addPicture(member, JPEG)).not.toBe(path)
    // Whoever else is in the hub sees it as it was sent.
    const other = await createPerson({ standing: 'member' })
    expect(await getPicture(other, idOf(path as string))).toEqual({
      bytes: JPEG,
      type: 'image/jpeg',
    })
  })

  it('takes a JPEG, a PNG and a WebP, and nothing else', async () => {
    const member = await createPerson({ standing: 'member' })
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])
    const webp = new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ')
    for (const [bytes, type] of [
      [png, 'image/png'],
      [webp, 'image/webp'],
    ] as const) {
      const path = await addPicture(member, bytes)
      expect((await getPicture(member, idOf(path as string)))?.type).toBe(type)
    }
    for (const text of [
      '<svg onload="alert(1)"/>',
      '<html><script>alert(1)</script>',
      'GIF89a',
      '',
    ]) {
      expect(await addPicture(member, new TextEncoder().encode(text))).toBeNull()
    }
    expect(await prisma.picture.count()).toBe(2)
  })

  it(`takes ${PICTURES_PER_DAY} a day of whoever is no admin, and any number of an admin`, async () => {
    const member = await createPerson({ standing: 'member' })
    for (let n = 0; n < PICTURES_PER_DAY; n++) {
      expect(await addPicture(member, JPEG)).not.toBe('day')
    }
    expect(await addPicture(member, JPEG)).toBe('day')
    // Whoever else is in the hub has their own.
    expect(await addPicture(await createPerson({ standing: 'member' }), JPEG)).not.toBe('day')
    const admin = await createPerson({ standing: 'member', isAdmin: true })
    for (let n = 0; n <= PICTURES_PER_DAY; n++) {
      expect(await addPicture(admin, JPEG)).not.toBe('day')
    }
  })

  it('gives nobody outside the hub a picture, and no id that is not one', async () => {
    const member = await createPerson({ standing: 'member' })
    const id = idOf((await addPicture(member, JPEG)) as string)
    for (const standing of ['signed_up', 'applied', 'invited'] as const) {
      expect(await getPicture(await createPerson({ standing, isAdmin: true }), id)).toBeNull()
    }
    for (const other of ['', 'x', `${id}x`, `../${id}`]) {
      expect(await getPicture(member, other)).toBeNull()
    }
  })
})
