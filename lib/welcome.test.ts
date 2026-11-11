import { describe, expect, it } from 'vitest'
import { prisma } from '@/data/prisma'
import { findSignInLink } from '@/data/sign-in-links'
import { listUnwelcomed } from '@/data/welcome'
import { createPerson } from '@/test/factories'
import { outbox } from '@/test/outbox'
import { setEmailTransport } from './email'
import { sendWelcome } from './welcome'

const DAY = 24 * 60 * 60 * 1000
const welcomedAt = async (email: string) =>
  (await prisma.user.findUniqueOrThrow({ where: { email } })).welcomedAt

describe('the welcome email', () => {
  it('greets by first name and carries a sign-in link that works for 14 days', async () => {
    await createPerson({ email: 'jane@example.com', name: 'jane van Doe' })

    expect(await sendWelcome('jane@example.com')).toBe('sent')

    const [email] = outbox
    expect(email).toMatchObject({
      from: 'Ben and Felix from People for a Pause <hello@pfpai.org>',
      to: 'jane@example.com',
      subject: 'Welcome to People for a Pause',
      idempotencyKey: expect.stringMatching(/^welcome\//),
    })
    expect(email.text).toContain('Hi Jane,')
    const url = /https:\/\/hub\.test\/sign-in\/link\?token=([\w-]{43})/.exec(email.text)
    expect(email.html).toContain(url?.[0])
    expect(await findSignInLink(url?.[1] ?? '')).toMatchObject({ status: 'valid' })
    const [link] = await prisma.signInLink.findMany()
    expect(link.expiresAt.getTime() - Date.now()).toBeGreaterThan(13.9 * DAY)
    expect(await welcomedAt('jane@example.com')).not.toBeNull()
  })

  it('greets nobody by a name that does not look like one', async () => {
    await createPerson({ email: 'jane@example.com', name: 'www.evil.example click here' })

    await sendWelcome('jane@example.com')

    expect(outbox[0].text).toMatch(/^Hi,$/m)
    expect(outbox[0].text).not.toContain('evil')
  })

  it('goes to one person once, however often it is asked for', async () => {
    await createPerson({ email: 'jane@example.com' })

    const results = await Promise.all([1, 2, 3].map(() => sendWelcome('jane@example.com')))

    expect(results.sort()).toEqual(['sent', 'skipped', 'skipped'])
    expect(outbox).toHaveLength(1)
  })

  it('goes to one inbox once, whichever +tag signed up', async () => {
    await createPerson({ email: 'jane@example.com' })
    await createPerson({ email: 'jane+pfp@example.com' })
    await createPerson({ email: 'jane+other@example.com' })

    await sendWelcome('jane+pfp@example.com')
    await sendWelcome('jane@example.com')
    await sendWelcome('jane+other@example.com')

    expect(outbox.map((email) => email.to)).toEqual(['jane+pfp@example.com'])
  })

  it('goes to nobody who unsubscribed, and to nobody unknown', async () => {
    await createPerson({ email: 'jane@example.com', newsletterUnsubscribedAt: new Date() })

    expect(await sendWelcome('jane@example.com')).toBe('skipped')
    expect(await sendWelcome('nobody@example.com')).toBe('skipped')
    expect(outbox).toEqual([])
  })

  it('leaves the person to welcome again when it could not be sent', async () => {
    await createPerson({ email: 'jane@example.com' })
    setEmailTransport({
      async send() {
        throw new Error('Resend refused the email')
      },
    })
    try {
      await expect(sendWelcome('jane@example.com')).rejects.toThrow('Resend refused')
    } finally {
      setEmailTransport({ send: async (email) => void outbox.push(email) })
    }

    expect(await welcomedAt('jane@example.com')).toBeNull()
    expect(await sendWelcome('jane@example.com')).toBe('sent')
  })
})

describe('the run to everyone not yet welcomed', () => {
  it('lists one address per inbox, oldest first, without the welcomed and the unsubscribed', async () => {
    await createPerson({ email: 'old@example.com', createdAt: new Date('2026-11-01') })
    await createPerson({ email: 'new@example.com', createdAt: new Date('2026-11-09') })
    await createPerson({ email: 'new+2@example.com', createdAt: new Date('2026-11-10') })
    await createPerson({ email: 'done@example.com', welcomedAt: new Date() })
    await createPerson({ email: 'done+2@example.com' })
    await createPerson({ email: 'gone@example.com', newsletterUnsubscribedAt: new Date() })

    expect(await listUnwelcomed()).toEqual(['old@example.com', 'new@example.com'])

    for (const email of await listUnwelcomed()) await sendWelcome(email)
    expect(await listUnwelcomed()).toEqual([])
    expect(outbox).toHaveLength(2)
  })
})
