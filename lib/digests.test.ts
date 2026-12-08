import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET, POST } from '@/app/api/messages/unsubscribe/route'
import { setDigest } from '@/data/digests'
import type { Person } from '@/data/people'
import { prisma } from '@/data/prisma'
import { createGroup, createPerson } from '@/test/factories'
import { digestChangeOf, runDigests } from './digests'
import { EmailError, setEmailTransport, type OutgoingEmail } from './email'
import { forgetEmailLinkKey, readStops } from './email-links'

// The loop of the email of the hub's new projects (rule 69 of data/rules.ts), on a small world:
// people in New York and California, weekly, monthly and never, and projects listed for everyone
// at moments of the tests' own, which the loop's `now` passes. The transport is Resend as its
// documentation has it, as in lib/message-emails.test.ts: one email per idempotency key, the
// same key with another body refused as already sent. What each person may read is
// data/digests.test.ts's.

let east: Person, west: Person, monthly: Person, never: Person

/** What the fake Resend delivered, and what it is to do with the next emails it is handed. */
let delivered: OutgoingEmail[]
let next: ('refuse' | 'lose-after')[]

const at = (iso: string) => new Date(iso)

/** The person's emails as the fake Resend delivered them. */
const to = (person: Person) => delivered.filter((email) => email.to === person.email)

/** An email's text on one line, as its words read. */
const words = (email: OutgoingEmail) => email.text.replace(/\s+/g, ' ')

/** A project listed for everyone at `listed`, as the database notes it. */
async function listed(
  name: string,
  listedAt: string,
  data: Parameters<typeof createGroup>[0] = {},
) {
  const project = await createGroup({
    kind: 'collab',
    name,
    slug: name.toLowerCase().replaceAll(' ', '-'),
    ...data,
  })
  await prisma.group.update({ where: { id: project.id }, data: { listedAt: at(listedAt) } })
  return project
}

/** The subjects of the person's emails. */
const subjects = (person: Person) => to(person).map(({ subject }) => subject)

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
  east = await createPerson({ name: 'Erin East', state: 'NY' })
  west = await createPerson({ name: 'Wes West', state: 'CA' })
  monthly = await createPerson({ name: 'Mo Monthly', state: 'NY', projectDigest: 'monthly' })
  never = await createPerson({ name: 'Nev Never', state: 'NY', projectDigest: 'never' })
  // The loop first sees them on Tuesday 2026-12-08: each has had that week's Monday, December 7,
  // from its 8 in the morning by their clock (13:00 UTC in New York, 16:00 in California).
  await runDigests(at('2026-12-08T15:00:00Z'))
  // Listed before New York's morning of the 7th, between the two mornings, in the week, and on
  // the morning of the 14th after New York's 8 and before California's.
  await listed('Archive', '2026-12-07T12:00:00Z')
  await listed('Banner painting', '2026-12-07T14:00:00Z', {
    description: 'We paint banners for the rallies.\n\nBring old sheets.',
    commitment: '2–3 hours a week',
  })
  await listed('Calling Congress', '2026-12-10T12:00:00Z')
  await listed('Door knocking', '2026-12-14T14:00:00Z')
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('rule 69: the email of the hub’s new projects, by its loop', () => {
  it('leaves on Monday at 8 by the reader’s clock with what was listed since their last, once', async () => {
    // Whoever the loop saw first had the 7th: nothing that week.
    expect(delivered).toEqual([])
    await runDigests(at('2026-12-14T12:59:00Z'))
    expect(delivered).toEqual([])
    await runDigests(at('2026-12-14T13:00:00Z'))
    expect(subjects(east)).toEqual(['2 new projects in the volunteer hub'])
    expect(delivered).toHaveLength(1)
    const [email] = to(east)
    expect(email.from).toBe('People for a Pause <no-reply@notify.example>')
    expect(words(email)).toContain('These projects are new in the volunteer hub this week.')
    expect(words(email)).toContain('Banner painting')
    expect(words(email)).toContain('Calling Congress')
    expect(words(email)).not.toContain('Archive')
    expect(words(email)).not.toContain('Door knocking')
    // California's morning comes three hours later, with what was listed up to it.
    await runDigests(at('2026-12-14T15:59:00Z'))
    expect(to(west)).toEqual([])
    await runDigests(at('2026-12-14T16:00:00Z'))
    expect(subjects(west)).toEqual(['2 new projects in the volunteer hub'])
    expect(words(to(west)[0])).toContain('Door knocking')
    expect(words(to(west)[0])).not.toContain('Banner painting')
    // Once: nothing more that week, and New York's next lists what came after its last.
    await runDigests(at('2026-12-20T20:00:00Z'))
    expect(delivered).toHaveLength(2)
    await runDigests(at('2026-12-21T13:00:00Z'))
    expect(subjects(east)).toEqual([
      '2 new projects in the volunteer hub',
      'New project in the volunteer hub: Door knocking',
    ])
    // Nothing new for California: no email, and its week counts as had.
    await runDigests(at('2026-12-21T16:00:00Z'))
    expect(to(west)).toHaveLength(1)
    const rows = await prisma.projectDigest.findMany({ where: { userId: west.id } })
    expect(rows.map(({ outcome }) => outcome).sort()).toEqual(['empty', 'empty', 'sent'])
    // Whoever set it to never gets none, ever, nor a row.
    expect(to(never)).toEqual([])
    expect(await prisma.projectDigest.count({ where: { userId: never.id } })).toBe(0)
  })

  it('comes on the first Monday of a month, monthly, with all that month', async () => {
    await runDigests(at('2026-12-14T13:00:00Z'))
    await runDigests(at('2026-12-28T13:00:00Z'))
    expect(to(monthly)).toEqual([])
    await runDigests(at('2027-01-04T13:00:00Z'))
    expect(subjects(monthly)).toEqual(['3 new projects in the volunteer hub'])
    const text = words(to(monthly)[0])
    expect(text).toContain('These projects are new in the volunteer hub this month.')
    expect(text).toContain('We email you the hub’s new projects once a month.')
    for (const name of ['Banner painting', 'Calling Congress', 'Door knocking']) {
      expect(text).toContain(name)
    }
  })

  it('says of each project its name, which opens its page, the line on its card and its time, and how to change it', async () => {
    await runDigests(at('2026-12-14T13:00:00Z'))
    const [email] = to(east)
    expect(words(email)).toContain(
      'Banner painting https://hub.test/projects/banner-painting We paint banners for the rallies. 2–3 hours a week',
    )
    expect(words(email)).not.toContain('Bring old sheets')
    expect(email.html).toContain('href="https://hub.test/projects/calling-congress"')
    expect(email.html).toContain('href="https://hub.test/projects"')
    expect(words(email)).toContain('See all projects')
    expect(words(email)).toContain('The People for a Pause team')
    expect(words(email)).toContain(
      'We email you the hub’s new projects once a week. Change what we email you',
    )
    // No sign-in link: the pages themselves.
    expect(email.html).not.toContain('token=')
    // The page that changes how often it comes, without signing in, and the one click.
    const settings = /href="(https:\/\/hub\.test\/emails\?[^"]+)"/.exec(email.html)![1]
    const query = Object.fromEntries(new URL(settings.replaceAll('&amp;', '&')).searchParams)
    expect(await readStops(query)).toEqual({ person: east.id, lines: [], digest: true })
    const unsubscribe = /^<(.+)>$/.exec(email.headers!['List-Unsubscribe'])![1]
    expect(email.headers!['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
    const opened = await GET(new Request(unsubscribe))
    expect(opened.headers.get('location')).toContain('/emails?')
    expect((await POST(new Request(unsubscribe, { method: 'POST' }))).status).toBe(200)
    const after = await prisma.user.findUniqueOrThrow({ where: { id: east.id } })
    expect(after.projectDigest).toBe('never')
    await listed('Phone bank', '2026-12-15T12:00:00Z')
    await runDigests(at('2026-12-21T13:00:00Z'))
    expect(to(east)).toHaveLength(1)
  })

  it('goes once, across two processes, a lost answer and a refusal', async () => {
    // New York's emails alone, so that what the fake Resend is to do next befalls them.
    await setDigest(west, 'never')
    // Two processes at the same moment: one email.
    await Promise.all([
      runDigests(at('2026-12-14T13:00:00Z')),
      runDigests(at('2026-12-14T13:00:00Z')),
    ])
    expect(to(east)).toHaveLength(1)
    // An answer that was lost: tried again once its hold is over, under the same key, which
    // Resend sends once.
    next = ['lose-after']
    await runDigests(at('2026-12-21T13:00:00Z'))
    expect(to(east)).toHaveLength(2)
    const row = (day: string) =>
      prisma.projectDigest.findUniqueOrThrow({
        where: { userId_day: { userId: east.id, day: new Date(day) } },
      })
    expect((await row('2026-12-21')).doneAt).toBeNull()
    await runDigests(at('2026-12-21T13:01:00Z'))
    expect((await row('2026-12-21')).doneAt).toBeNull()
    await runDigests(at('2026-12-21T13:02:00Z'))
    expect((await row('2026-12-21')).outcome).toBe('sent')
    expect(to(east)).toHaveLength(2)
    // Refused: again a minute later, under a new key.
    await listed('Phone bank', '2026-12-22T12:00:00Z')
    next = ['refuse']
    await runDigests(at('2026-12-28T13:00:00Z'))
    expect(to(east)).toHaveLength(2)
    await runDigests(at('2026-12-28T13:01:00Z'))
    expect(subjects(east)[2]).toBe('New project in the volunteer hub: Phone bank')
    expect(delivered.at(-1)!.idempotencyKey).toBe(`project-digest/${east.id}/2026-12-28/2`)
  })

  it('gives up an email that has not gone a day after its claim', async () => {
    next = ['refuse']
    await runDigests(at('2026-12-14T13:00:00Z'))
    await runDigests(at('2026-12-15T13:01:00Z'))
    expect(to(east)).toEqual([])
    const row = await prisma.projectDigest.findUniqueOrThrow({
      where: { userId_day: { userId: east.id, day: new Date('2026-12-14') } },
    })
    expect(row.outcome).toBe('given_up')
  })

  it('counts whoever had none in six weeks as new: theirs comes the Monday after', async () => {
    const away = await createPerson({ name: 'Al Away', state: 'NY', projectDigest: 'never' })
    await setDigest(away, 'weekly')
    // Their last email, long ago.
    await prisma.projectDigest.create({
      data: {
        userId: away.id,
        day: new Date('2026-10-05'),
        since: at('2026-09-28T12:00:00Z'),
        until: at('2026-10-05T12:00:00Z'),
        doneAt: at('2026-10-05T12:00:00Z'),
        outcome: 'sent',
      },
    })
    await listed('Before', '2026-12-10T12:00:00Z')
    await runDigests(at('2026-12-14T13:00:00Z'))
    expect(to(away)).toHaveLength(0)
    await listed('After', '2026-12-16T12:00:00Z')
    await runDigests(at('2026-12-21T13:00:00Z'))
    const text = words(to(away)[0])
    expect(text).toContain('After')
    expect(text).not.toContain('Before')
  })

  it('goes to the admins alone while its switch says so, and to nobody without the address it comes from', async () => {
    const admin = await createPerson({ name: 'Ada Admin', state: 'NY', isAdmin: true })
    vi.stubEnv('PROJECT_DIGEST', 'admins')
    await runDigests(at('2026-12-08T15:00:00Z'))
    await runDigests(at('2026-12-14T13:00:00Z'))
    expect(delivered.map(({ to: address }) => address)).toEqual([admin.email])
    vi.stubEnv('PROJECT_DIGEST', 'everyone')
    vi.stubEnv('MESSAGE_EMAILS_FROM', '')
    await runDigests(at('2026-12-14T13:05:00Z'))
    expect(delivered).toHaveLength(1)
    expect(
      await prisma.projectDigest.count({ where: { userId: east.id, day: new Date('2026-12-14') } }),
    ).toBe(0)
  })

  it('reads a change of how often from a form of email settings, where there is one', () => {
    const form = (digest: string, was: string) => {
      const data = new FormData()
      data.set('digest', digest)
      data.set('was:digest', was)
      return data
    }
    expect(digestChangeOf(form('monthly', 'weekly'))).toBe('monthly')
    expect(digestChangeOf(form('weekly', 'weekly'))).toBeNull()
    expect(digestChangeOf(form('daily', 'weekly'))).toBeNull()
    expect(digestChangeOf(new FormData())).toBeNull()
  })
})
