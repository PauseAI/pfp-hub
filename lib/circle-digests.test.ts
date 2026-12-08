import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET, POST } from '@/app/api/messages/unsubscribe/route'
import { setCircles } from '@/data/circle-digests'
import type { Person } from '@/data/people'
import { prisma } from '@/data/prisma'
import { createGroup, createMembership, createPerson } from '@/test/factories'
import { circlesChangeOf, runDigests } from './circle-digests'
import { EmailError, setEmailTransport, type OutgoingEmail } from './email'
import { forgetEmailLinkKey, readStops } from './email-links'

// The loop of the email of new local circles near its reader (rule 69 of data/rules.ts), on a
// small world: people in New York and Los Angeles, and circles started near them at moments of
// the tests' own, which the loop's `now` passes. The transport is Resend as its documentation has
// it, as in lib/message-emails.test.ts: one email per idempotency key, the same key with another
// body refused as already sent. What each person may read is data/circle-digests.test.ts's.

let east: Person, west: Person, off: Person, jane: Person

/** What the fake Resend delivered, and what it is to do with the next emails it is handed. */
let delivered: OutgoingEmail[]
let next: ('refuse' | 'lose-after')[]

const at = (iso: string) => new Date(iso)

/** The person's emails as the fake Resend delivered them. */
const to = (person: Person) => delivered.filter((email) => email.to === person.email)

/** An email's text on one line, as its words read. */
const words = (email: OutgoingEmail) => email.text.replace(/\s+/g, ' ')

/** The subjects of the person's emails. */
const subjects = (person: Person) => to(person).map(({ subject }) => subject)

/** A local circle started at `created` at a ZIP code, by Jane unless told otherwise, with its starter in it. */
async function started(
  name: string,
  created: string,
  zip: string,
  data: Parameters<typeof createGroup>[0] = {},
) {
  const circle = await createGroup({
    kind: 'local_community',
    byApplication: false,
    listed: false,
    name,
    slug: name.toLowerCase().replaceAll(' ', '-'),
    zip,
    creatorId: jane.id,
    createdAt: at(created),
    ...data,
  })
  if (circle.creatorId) await createMembership(circle.creatorId, circle.id, 'member')
  return circle
}

beforeEach(async () => {
  vi.stubEnv('MESSAGE_EMAILS_FROM', 'no-reply@notify.example')
  forgetEmailLinkKey()
  delivered = []
  next = []
  const keys = new Map<string, string>()
  setEmailTransport({
    async send(email) {
      const key = email.idempotencyKey!
      const known = keys.get(key)
      if (known !== undefined) {
        if (known === email.html) return
        throw new EmailError('sent', 'invalid_idempotent_request')
      }
      const doing = next.shift()
      if (doing === 'refuse') throw new EmailError('refused', 'validation_error')
      keys.set(key, email.html)
      delivered.push(email)
      if (doing === 'lose-after') throw new EmailError('unknown', 'no answer came')
    },
  })
  // Manhattan, Los Angeles, Manhattan again with it off, and Boston, far from the circles Jane starts.
  east = await createPerson({ name: 'Erin East', state: 'NY', zip: '10001' })
  west = await createPerson({ name: 'Wes West', state: 'CA', zip: '90012' })
  off = await createPerson({ name: 'Nev Never', state: 'NY', zip: '10001', circleEmails: false })
  jane = await createPerson({ name: 'Jane Doe', state: 'MA', zip: '02108' })
  // The loop first sees them on Tuesday 2026-12-08: each has had that week's Monday, December 7,
  // from its 8 in the morning by their clock (13:00 UTC in New York, 16:00 in California).
  await runDigests(at('2026-12-08T15:00:00Z'))
  // Started before New York's morning of the 7th, between the two mornings, in the week, and on
  // the morning of the 14th after New York's 8 and before California's.
  await started('Chelsea circle', '2026-12-07T12:00:00Z', '10011')
  await started('Brooklyn circle', '2026-12-07T14:00:00Z', '11201')
  await started('Hoboken circle', '2026-12-10T12:00:00Z', '07030', { creatorId: null })
  await started('Echo Park circle', '2026-12-14T14:00:00Z', '90026')
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('rule 69: the email of new local circles near you, by its loop', () => {
  it('leaves on Monday at 8 by the reader’s clock with the circles started near them since their last, once', async () => {
    // Whoever the loop saw first had the 7th: nothing that week.
    expect(delivered).toEqual([])
    await runDigests(at('2026-12-14T12:59:00Z'))
    expect(delivered).toEqual([])
    await runDigests(at('2026-12-14T13:00:00Z'))
    expect(subjects(east)).toEqual(['2 new local circles near you'])
    expect(delivered).toHaveLength(1)
    const [email] = to(east)
    expect(email.from).toBe('People for a Pause <no-reply@notify.example>')
    expect(words(email)).toContain('These local circles started near you:')
    expect(words(email)).not.toContain('Chelsea circle')
    expect(words(email)).not.toContain('Echo Park circle')
    // California's morning comes three hours later, with what started up to it, near it alone.
    await runDigests(at('2026-12-14T15:59:00Z'))
    expect(to(west)).toEqual([])
    await runDigests(at('2026-12-14T16:00:00Z'))
    expect(subjects(west)).toEqual(['A new local circle near you: Echo Park circle'])
    // Once: nothing more that week, and New York's next lists what started after its last.
    await runDigests(at('2026-12-20T20:00:00Z'))
    expect(delivered).toHaveLength(2)
    await started('Queens circle', '2026-12-16T12:00:00Z', '11101')
    await runDigests(at('2026-12-21T13:00:00Z'))
    expect(subjects(east)).toEqual([
      '2 new local circles near you',
      'A new local circle near you: Queens circle',
    ])
    // Nothing new for California: no email, and its week counts as had.
    await runDigests(at('2026-12-21T16:00:00Z'))
    expect(to(west)).toHaveLength(1)
    const rows = await prisma.circleDigest.findMany({ where: { userId: west.id } })
    expect(rows.map(({ outcome }) => outcome).sort()).toEqual(['empty', 'empty', 'sent'])
    // Whoever turned it off gets none, ever, nor a row; nor does Jane, near none of them.
    expect(to(off)).toEqual([])
    expect(await prisma.circleDigest.count({ where: { userId: off.id } })).toBe(0)
    expect(to(jane)).toEqual([])
  })

  it('says of each circle its name, which opens its page, how far, who started it and who else is in it', async () => {
    await runDigests(at('2026-12-14T13:00:00Z'))
    const [email] = to(east)
    const text = words(email)
    expect(text).toContain('Hi Erin,')
    expect(text).toMatch(
      /Hoboken circle https:\/\/hub\.test\/teams\/hoboken-circle \d miles? from you, nobody in it yet/,
    )
    expect(text).toMatch(
      /Brooklyn circle https:\/\/hub\.test\/teams\/brooklyn-circle \d miles? from you, started by Jane D\., nobody else in it yet/,
    )
    expect(text).toContain('Want to join one of them?')
    expect(text).toContain('The People for a Pause team')
    expect(text).toContain(
      'We email you on Mondays when a local circle starts within 30 miles of you. Change what we email you',
    )
    // One circle is a sentence and its button.
    await runDigests(at('2026-12-14T16:00:00Z'))
    expect(words(to(west)[0])).toMatch(
      /Hi Wes, Jane D\. started a local circle \d miles? from you: Echo Park circle\. Nobody else is in it yet\. Want to be the first to join\? Open Echo Park circle/,
    )
    // With others in it.
    const silverLake = await started('Silver Lake circle', '2026-12-16T12:00:00Z', '90026')
    await createMembership((await createPerson()).id, silverLake.id, 'member')
    await runDigests(at('2026-12-21T16:00:00Z'))
    expect(words(to(west)[1])).toContain(
      'Silver Lake circle. So far one other person is in it. Want to join them?',
    )
    // No sign-in link: the pages themselves.
    expect(email.html).not.toContain('token=')
  })

  it('is turned off by the page of its foot’s link or by its one click', async () => {
    await runDigests(at('2026-12-14T13:00:00Z'))
    const [email] = to(east)
    const settings = /href="(https:\/\/hub\.test\/emails\?[^"]+)"/.exec(email.html)![1]
    const query = Object.fromEntries(new URL(settings.replaceAll('&amp;', '&')).searchParams)
    expect(await readStops(query)).toEqual({ person: east.id, lines: [], circles: true })
    const unsubscribe = /^<(.+)>$/.exec(email.headers!['List-Unsubscribe'])![1]
    expect(email.headers!['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
    const opened = await GET(new Request(unsubscribe))
    expect(opened.headers.get('location')).toContain('/emails?')
    expect((await POST(new Request(unsubscribe, { method: 'POST' }))).status).toBe(200)
    const after = await prisma.user.findUniqueOrThrow({ where: { id: east.id } })
    expect(after.circleEmails).toBe(false)
    await started('Queens circle', '2026-12-15T12:00:00Z', '11101')
    await runDigests(at('2026-12-21T13:00:00Z'))
    expect(to(east)).toHaveLength(1)
  })

  it('goes once, across two processes, a lost answer and a refusal', async () => {
    // New York's emails alone, so that what the fake Resend is to do next befalls them.
    await setCircles(west, false)
    // Two processes at the same moment: one email.
    await Promise.all([
      runDigests(at('2026-12-14T13:00:00Z')),
      runDigests(at('2026-12-14T13:00:00Z')),
    ])
    expect(to(east)).toHaveLength(1)
    // An answer that was lost: tried again once its hold is over, under the same key, which
    // Resend sends once.
    await started('Queens circle', '2026-12-16T12:00:00Z', '11101')
    next = ['lose-after']
    await runDigests(at('2026-12-21T13:00:00Z'))
    expect(to(east)).toHaveLength(2)
    const row = (day: string) =>
      prisma.circleDigest.findUniqueOrThrow({
        where: { userId_day: { userId: east.id, day: new Date(day) } },
      })
    expect((await row('2026-12-21')).doneAt).toBeNull()
    await runDigests(at('2026-12-21T13:01:00Z'))
    expect((await row('2026-12-21')).doneAt).toBeNull()
    await runDigests(at('2026-12-21T13:02:00Z'))
    expect((await row('2026-12-21')).outcome).toBe('sent')
    expect(to(east)).toHaveLength(2)
    // Refused: again a minute later, under a new key.
    await started('Harlem circle', '2026-12-22T12:00:00Z', '10027')
    next = ['refuse']
    await runDigests(at('2026-12-28T13:00:00Z'))
    expect(to(east)).toHaveLength(2)
    await runDigests(at('2026-12-28T13:01:00Z'))
    expect(subjects(east)[2]).toBe('A new local circle near you: Harlem circle')
    expect(delivered.at(-1)!.idempotencyKey).toBe(`circles/${east.id}/2026-12-28/2`)
  })

  it('gives up an email that has not gone a day after its claim', async () => {
    next = ['refuse']
    await runDigests(at('2026-12-14T13:00:00Z'))
    await runDigests(at('2026-12-15T13:01:00Z'))
    expect(to(east)).toEqual([])
    const row = await prisma.circleDigest.findUniqueOrThrow({
      where: { userId_day: { userId: east.id, day: new Date('2026-12-14') } },
    })
    expect(row.outcome).toBe('given_up')
  })

  it('counts whoever had none in six weeks as new: theirs comes the Monday after', async () => {
    const away = await createPerson({ name: 'Al Away', state: 'NY', zip: '10001' })
    // Their last email, long ago.
    await prisma.circleDigest.create({
      data: {
        userId: away.id,
        day: new Date('2026-10-05'),
        since: at('2026-09-28T12:00:00Z'),
        until: at('2026-10-05T12:00:00Z'),
        doneAt: at('2026-10-05T12:00:00Z'),
        outcome: 'sent',
      },
    })
    await started('Before circle', '2026-12-10T12:00:00Z', '10011')
    await runDigests(at('2026-12-14T13:00:00Z'))
    expect(to(away)).toHaveLength(0)
    await started('After circle', '2026-12-16T12:00:00Z', '10011')
    await runDigests(at('2026-12-21T13:00:00Z'))
    const text = words(to(away)[0])
    expect(text).toContain('After circle')
    expect(text).not.toContain('Before circle')
  })

  it('claims none without the address it comes from, nor of whoever has no ZIP code', async () => {
    const nowhere = await createPerson({ name: 'No Where', state: 'NY' })
    vi.stubEnv('MESSAGE_EMAILS_FROM', '')
    await runDigests(at('2026-12-14T13:05:00Z'))
    expect(delivered).toEqual([])
    expect(
      await prisma.circleDigest.count({ where: { userId: east.id, day: new Date('2026-12-14') } }),
    ).toBe(0)
    vi.stubEnv('MESSAGE_EMAILS_FROM', 'no-reply@notify.example')
    await runDigests(at('2026-12-14T13:06:00Z'))
    expect(await prisma.circleDigest.count({ where: { userId: nowhere.id } })).toBe(0)
  })

  it('reads a change from a form of email settings, where there is one', () => {
    const form = (circles: string, was: string) => {
      const data = new FormData()
      data.set('circles', circles)
      data.set('was:circles', was)
      return data
    }
    expect(circlesChangeOf(form('never', 'on'))).toBe(false)
    expect(circlesChangeOf(form('on', 'never'))).toBe(true)
    expect(circlesChangeOf(form('on', 'on'))).toBeNull()
    expect(circlesChangeOf(form('weekly', 'on'))).toBeNull()
    expect(circlesChangeOf(new FormData())).toBeNull()
  })
})
