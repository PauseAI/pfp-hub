import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@/data/prisma'
import { WELCOME_CAP_PER_HOUR } from '@/data/welcome'
import { netlifySignature } from '@/test/netlify'
import { outbox } from '@/test/outbox'
import { setEmailTransport } from './email'
import { handleJoin } from './join'
import { NEWSLETTER_GROUP_ID, setNewsletterFetch } from './newsletter'

/** The work `join` leaves for after its response (`after()`), run by `runLater`. */
const pending: (() => Promise<void>)[] = []
const handle = (request: Request) => handleJoin(request, (task) => void pending.push(task))
async function runLater() {
  for (const task of pending.splice(0)) await task()
}
beforeEach(() => void pending.splice(0))

const jane = { name: 'Jane Doe', email: 'jane@example.com', zip: '52240' }

function request(body: BodyInit, headers: Record<string, string> = {}): Request {
  return new Request('https://hub.test/api/join', { method: 'POST', body, headers })
}

/** As the website sends it: form data, through Netlify's proxy for `visitor`. */
function join(fields: Record<string, string>, headers: Record<string, string> = {}) {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) form.set(name, value)
  return handle(request(form, headers))
}

const throughNetlify = (visitor: string) => ({
  'x-forwarded-for': '198.51.100.1',
  'x-nf-client-connection-ip': visitor,
})

describe('a signup', () => {
  it('creates the person with their profile', async () => {
    const response = await join({ ...jane, email: ' Jane@Example.com ', src: 'march-email' })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true })
    expect(await prisma.user.findMany()).toMatchObject([
      {
        email: 'jane@example.com',
        name: 'Jane Doe',
        zip: '52240',
        state: 'IA',
        source: 'march-email',
        emailVerified: false,
        isAdmin: false,
        welcomedAt: null,
      },
    ])
  })

  it('is read from JSON and from a plain form as well', async () => {
    const json = request(JSON.stringify({ ...jane, email: 'json@example.com' }), {
      'content-type': 'application/json',
    })
    const plain = request(new URLSearchParams({ ...jane, email: 'plain@example.com' }))

    expect((await handle(json)).status).toBe(200)
    expect((await handle(plain)).status).toBe(200)
    expect(await prisma.user.count()).toBe(2)
  })

  it('sends a form posted without JavaScript on to the confirmation', async () => {
    const response = await join(jane, { accept: 'text/html,application/xhtml+xml' })

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('https://peopleforapause.org/join#joined')
    expect(await prisma.user.count()).toBe(1)
  })

  it('keeps a name on one line', async () => {
    await join({ ...jane, name: '  Jane\r\n\tvan   Doe\u0000 ' })

    expect((await prisma.user.findFirst())?.name).toBe('Jane van Doe')
  })

  it('ignores fields it does not know, whatever they are called', async () => {
    const body = JSON.stringify({ ...jane, isAdmin: true, __proto__: { isAdmin: true }, id: 'x' })
    const response = await handle(request(body, { 'content-type': 'application/json' }))

    expect(response.status).toBe(200)
    expect(await prisma.user.findFirst()).toMatchObject({ isAdmin: false, emailVerified: false })
    expect((await prisma.user.findFirst())?.id).not.toBe('x')
  })

  it('has no state where the ZIP is in no known region', async () => {
    await join({ ...jane, zip: '00000' })

    expect(await prisma.user.findFirst()).toMatchObject({ zip: '00000', state: null })
  })

  it('is idempotent on the address: sent again, it adds nobody and changes nothing', async () => {
    await join({ ...jane, src: 'first' })
    const again = await join({
      name: 'Jane D.',
      email: 'JANE@example.com',
      zip: '10001',
      src: 'second',
    })

    expect(again.status).toBe(200)
    expect(await again.json()).toEqual({ ok: true })
    expect(await prisma.user.findMany()).toMatchObject([
      { email: 'jane@example.com', name: 'Jane Doe', zip: '52240', state: 'IA', source: 'first' },
    ])
  })

  it('cannot be used to change a person, signed in or not', async () => {
    await join(jane)
    await join({ ...jane, name: 'Mallory was here', zip: '99501' }, throughNetlify('203.0.113.66'))
    await prisma.user.updateMany({ data: { emailVerified: true } })
    await join({ ...jane, name: 'Mallory again', zip: '99501' }, throughNetlify('203.0.113.67'))

    expect(await prisma.user.findMany()).toMatchObject([{ name: 'Jane Doe', zip: '52240' }])
  })

  it('stores sound text even when it is sent broken text', async () => {
    const body = `{"name":"Jane \\ud83d Doe","email":"jane@example.com","zip":"52240","src":"${'🙂'.repeat(120)}"}`
    const response = await handle(request(body, { 'content-type': 'application/json' }))

    expect(response.status).toBe(200)
    const person = await prisma.user.findFirstOrThrow()
    expect(person.name).toBe('Jane \ufffd Doe')
    expect(person.source).toBe('🙂'.repeat(100))
  })

  it('pretends to work when the honeypot is filled in', async () => {
    const response = await join({ ...jane, _gotcha: 'I am a bot' })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true })
    expect(await prisma.user.count()).toBe(0)
  })
})

describe('what a signup refuses', () => {
  it.each([
    [{ ...jane, email: 'jane' }, 'invalid email'],
    [{ ...jane, email: '' }, 'invalid email'],
    [{ ...jane, email: `${'a'.repeat(250)}@example.com` }, 'invalid email'],
    [{ ...jane, email: 'jane@example.com,joe@example.com' }, 'invalid email'],
    [{ ...jane, zip: '5224' }, 'invalid zip'],
    [{ ...jane, zip: '52240-1234' }, 'invalid zip'],
    [{ ...jane, name: 'J'.repeat(101) }, 'invalid name'],
    [{ ...jane, email: 'ja\u200bne@example.com' }, 'invalid email'],
    [{ ...jane, email: 'jane@127.0.0.1' }, 'invalid email'],
  ])('%o: %s', async (fields, error) => {
    const response = await join(fields)

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ ok: false, error })
    expect(await prisma.user.count()).toBe(0)
  })

  it('answers an error as JSON even to a form posted without JavaScript', async () => {
    const response = await join({ ...jane, zip: 'abcde' }, { accept: 'text/html' })

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ ok: false, error: 'invalid zip' })
  })

  it.each([
    ['broken JSON', '{"name":', 'application/json'],
    ['JSON that is no object', '"jane@example.com"', 'application/json'],
    ['a body of another type', 'name=Jane', 'text/plain'],
    [
      'a body too long for a signup',
      `name=${'x'.repeat(20_000)}`,
      'application/x-www-form-urlencoded',
    ],
  ])('%s', async (_what, body, type) => {
    const response = await handle(request(body, { 'content-type': type }))

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ ok: false, error: 'bad request' })
  })
})

describe('the limits on signups', () => {
  it('count the visitor, not the proxy every visitor comes through', async () => {
    // A mailing: many people at once, all forwarded by the same Netlify address.
    for (let n = 0; n < 60; n++) {
      const response = await join(
        { ...jane, email: `visitor${n}@example.com` },
        throughNetlify(`203.0.113.${n}`),
      )
      expect(response.status).toBe(200)
    }
    expect(await prisma.user.count()).toBe(60)
  })

  it('stop one visitor after a hundred signups in ten minutes', async () => {
    for (let n = 0; n < 100; n++) {
      const response = await join(
        { ...jane, email: `n${n}@example.com` },
        throughNetlify('203.0.113.7'),
      )
      expect(response.status).toBe(200)
    }
    const refused = await join(
      { ...jane, email: 'n100@example.com' },
      throughNetlify('203.0.113.7'),
    )
    const neighbour = await join(
      { ...jane, email: 'other@example.com' },
      throughNetlify('203.0.113.8'),
    )

    expect(refused.status).toBe(429)
    expect(await refused.json()).toEqual({ ok: false, error: 'rate limited' })
    expect(neighbour.status).toBe(200)
    expect(await prisma.user.count()).toBe(101)
  })

  it('count every address of one IPv6 network as one visitor', async () => {
    for (let n = 0; n < 100; n++) {
      await join({ ...jane, _gotcha: 'x' }, throughNetlify(`2001:db8:1:2::${n.toString(16)}`))
    }

    expect((await join(jane, throughNetlify('2001:db8:1:2:aaaa:bbbb:cccc:dddd'))).status).toBe(429)
    expect((await join(jane, throughNetlify('2001:db8:1:3::1'))).status).toBe(200)
  })

  it('stop a caller who skips Netlify and names a new visitor every time', async () => {
    const forged = (n: number) => ({
      'x-forwarded-for': '192.0.2.66',
      'x-nf-client-connection-ip': `10.${n >> 16}.${(n >> 8) & 255}.${n & 255}`,
    })
    // The honeypot keeps these out of the database; they count all the same.
    for (let n = 0; n < 1000; n++) await join({ ...jane, _gotcha: 'x' }, forged(n))

    const refused = await join(jane, forged(1000))
    const elsewhere = await join(jane, { 'x-forwarded-for': '192.0.2.67' })

    expect(refused.status).toBe(429)
    expect(elsewhere.status).toBe(200)
  })

  it('do not let a refused caller use up a visitor’s allowance', async () => {
    const forged = { 'x-forwarded-for': '192.0.2.66', 'x-nf-client-connection-ip': '203.0.113.7' }
    for (let n = 0; n < 1000; n++)
      await join({ ...jane, _gotcha: 'x' }, { 'x-forwarded-for': '192.0.2.66' })
    // Refused for its own flood, the caller goes on naming the visitor it wants to shut out.
    for (let n = 0; n < 150; n++) expect((await join(jane, forged)).status).toBe(429)

    expect((await join(jane, throughNetlify('203.0.113.7'))).status).toBe(200)
  })

  it('have nothing to count per address: sent ten times, it is recorded once', async () => {
    for (let n = 0; n < 10; n++) {
      const response = await join(jane, throughNetlify(`203.0.113.${n}`))
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ ok: true })
    }

    expect(await prisma.user.count()).toBe(1)
  })
})

describe('Netlify’s signature on a signup', () => {
  afterEach(() => void vi.restoreAllMocks())

  it('is only logged yet: signed, unsigned or forged, the signup is recorded alike', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const visitor = throughNetlify('203.0.113.7')

    const answers = [
      await join(jane, { ...visitor, 'x-nf-sign': netlifySignature() }),
      await join({ ...jane, email: 'unsigned@example.com' }, visitor),
      await join(
        { ...jane, email: 'forged@example.com' },
        { ...visitor, 'x-nf-sign': netlifySignature({ secret: 'a guess' }) },
      ),
      await join({ ...jane, email: 'direct@example.com' }, { 'x-nf-sign': 'garbage' }),
    ]

    expect(answers.map((response) => response.status)).toEqual([200, 200, 200, 200])
    expect(await prisma.user.count()).toBe(4)
    const lines = log.mock.calls
      .map(([line]) => String(line))
      .filter((line) => / Netlify, /.test(line))
    expect(lines).toEqual([
      expect.stringMatching(/^\[join\] through Netlify, signed \(production, \d+ s left\)$/),
      '[join] through Netlify, unsigned',
      expect.stringMatching(/^\[join\] through Netlify, signature refused: forged \{/),
      expect.stringMatching(/^\[join\] not through Netlify, signature refused: not a JWS \{/),
    ])
  })
})

describe('the newsletter mirror of a signup', () => {
  afterEach(() => {
    delete process.env.MAILERLITE_API_KEY
    setNewsletterFetch(undefined)
  })

  function mailerLite(answer: () => Promise<Response>) {
    process.env.MAILERLITE_API_KEY = 'test-key'
    const sent: unknown[] = []
    setNewsletterFetch(async (_url, init) => {
      sent.push(JSON.parse(String(init?.body)))
      return answer()
    })
    return sent
  }

  it('sends a new signup to the group after the response', async () => {
    const sent = mailerLite(async () => Response.json({ data: { status: 'active' } }))
    const response = await join(jane)

    expect(response.status).toBe(200)
    expect(sent).toEqual([])
    await runLater()
    expect(sent).toEqual([
      {
        email: 'jane@example.com',
        fields: { name: 'Jane Doe', state: 'IA', z_i_p: '52240' },
        groups: [NEWSLETTER_GROUP_ID],
      },
    ])
  })

  it('sends nothing for an address the hub already has', async () => {
    const sent = mailerLite(async () => Response.json({ data: { status: 'active' } }))
    await join(jane)
    await runLater()
    await join({ ...jane, name: 'Mallory' })
    await runLater()

    expect(sent).toHaveLength(1)
  })

  it('keeps the signup when MailerLite fails or cannot be reached', async () => {
    mailerLite(async () => {
      throw new Error('network down')
    })
    const response = await join(jane)
    await runLater()

    expect(response.status).toBe(200)
    expect(await prisma.user.count()).toBe(1)
  })

  it('sets the flag for an address that unsubscribed in MailerLite', async () => {
    mailerLite(async () =>
      Response.json(
        { errors: { email: ['This subscriber is unsubscribed and cannot be imported'] } },
        { status: 422 },
      ),
    )
    await join(jane)
    await runLater()

    expect((await prisma.user.findFirstOrThrow()).newsletterUnsubscribedAt).not.toBeNull()
  })
})

describe('the welcome email of a signup', () => {
  afterEach(() => void delete process.env.HUB_LIVE)

  it('is not sent before the hub is live', async () => {
    await join(jane)
    await runLater()

    expect(outbox).toEqual([])
    expect((await prisma.user.findFirstOrThrow()).welcomedAt).toBeNull()
  })

  it('is sent after the response once the hub is live, and only to a new address', async () => {
    process.env.HUB_LIVE = 'true'
    await join(jane)
    expect(outbox).toEqual([])
    await runLater()
    await join({ ...jane, name: 'Mallory' })
    await runLater()

    expect(outbox).toMatchObject([
      { to: 'jane@example.com', text: expect.stringContaining('Hi Jane,') },
    ])
    expect((await prisma.user.findFirstOrThrow()).welcomedAt).not.toBeNull()
  })

  it('over the hourly cap records the signup as always and sends nothing', async () => {
    process.env.HUB_LIVE = 'true'
    await prisma.user.createMany({
      data: Array.from({ length: WELCOME_CAP_PER_HOUR }, (_, i) => ({
        email: `welcomed${i}@example.com`,
        welcomedAt: new Date(),
      })),
    })

    const response = await join(jane)
    await runLater()

    expect(response.status).toBe(200)
    expect(outbox).toEqual([])
    const signup = await prisma.user.findUniqueOrThrow({ where: { email: 'jane@example.com' } })
    expect(signup).toMatchObject({ name: 'Jane Doe', welcomedAt: null })
  })

  it('failing keeps the signup and leaves the person to welcome again', async () => {
    process.env.HUB_LIVE = 'true'
    setEmailTransport({
      async send() {
        throw new Error('Resend down')
      },
    })
    try {
      const response = await join(jane)
      await runLater()
      expect(response.status).toBe(200)
    } finally {
      setEmailTransport({ send: async (email) => void outbox.push(email) })
    }

    expect((await prisma.user.findFirstOrThrow()).welcomedAt).toBeNull()
  })
})
