import { beforeEach, describe, expect, it } from 'vitest'
import { createGroup, createMembership, createPerson, secondsAgo } from '@/test/factories'
import { dateOfDay, hubToday } from '@/lib/days'
import type { EventContent } from '@/lib/manage'
import {
  addEvent,
  eventEmailsOf,
  newEventEmails,
  ownEventEmails,
  removeEvent,
  setEventEmails,
  updateEvent,
} from './events'
import { getManaged } from './manage'
import type { Person } from './people'
import { prisma } from './prisma'
import { getProject, listProjects } from './projects'
import { getTeam, listTeams } from './teams'

// Rule 71 of data/rules.ts: the events of a project or a team (since 2026-12-10, round 2 of the
// vault's item "consider revamping projects so it's not project level quest vs collab but task
// level", Spec 10), on a small world: a local group with its lead and a member, a local circle
// with a member, a project with its creator and a member, an admin, and somebody in nothing.

const dayOf = (offset: number) =>
  new Date(Date.parse(hubToday()) + offset * 86_400_000).toISOString().slice(0, 10)
const EVENT = {
  title: 'Weekly call',
  day: null,
  time: 'Tuesdays, 8 pm ET',
  location: 'Online',
  link: null,
}

let admin: Person, lead: Person, inGroup: Person, inCircle: Person, creator: Person
let inProject: Person, stranger: Person
let group: { id: string; slug: string }, circle: { id: string; slug: string }
let project: { id: string; slug: string }

beforeEach(async () => {
  admin = await createPerson({ isAdmin: true })
  lead = await createPerson()
  inGroup = await createPerson()
  inCircle = await createPerson()
  creator = await createPerson()
  inProject = await createPerson()
  stranger = await createPerson()
  group = await createGroup({ kind: 'local_group', byApplication: false, leadId: lead.id })
  await createMembership(lead.id, group.id, 'member')
  await createMembership(inGroup.id, group.id, 'member')
  circle = await createGroup({ kind: 'local_community', byApplication: false })
  await createMembership(inCircle.id, circle.id, 'member')
  project = await createGroup({ byApplication: false, creatorId: creator.id })
  await createMembership(creator.id, project.id, 'member')
  await createMembership(inProject.id, project.id, 'member')
})

describe('rule 71: whoever edits a project’s or a team’s texts adds, changes and removes its events', () => {
  it('lets its lead, its creator, a local circle’s member and an admin', async () => {
    for (const [person, where] of [
      [lead, group],
      [creator, project],
      [inCircle, circle],
      [admin, group],
    ] as const) {
      expect(await addEvent(person, where.id, EVENT)).toMatchObject({ slug: where.slug })
      const event = await prisma.event.findFirstOrThrow({ where: { groupId: where.id } })
      const changed = { title: 'Monthly meeting', day: dayOf(3), link: 'https://lu.ma/pfp' }
      expect(await updateEvent(person, event.id, changed)).toMatchObject({ slug: where.slug })
      expect(await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).toMatchObject({
        title: 'Monthly meeting',
        day: dateOfDay(dayOf(3)),
        time: 'Tuesdays, 8 pm ET',
        link: 'https://lu.ma/pfp',
      })
      expect(await removeEvent(person, event.id)).toMatchObject({ slug: where.slug })
      expect(await prisma.event.count()).toBe(0)
    }
  })

  it('changes nothing for anybody else, nor of a template, a project that has ended or a vacancy', async () => {
    const event = await prisma.event.create({ data: { groupId: group.id, title: 'Meeting' } })
    for (const person of [inGroup, inProject, inCircle, stranger, creator]) {
      expect(await addEvent(person, group.id, EVENT)).toBeNull()
      expect(await updateEvent(person, event.id, { title: 'Taken over' })).toBeNull()
      expect(await removeEvent(person, event.id)).toBeNull()
    }
    for (const person of [inGroup, inCircle, stranger, lead]) {
      expect(await addEvent(person, project.id, EVENT)).toBeNull()
    }
    // Whoever is not in the hub, an admin too.
    const outside = await createPerson({ standing: 'signed_up', isAdmin: true })
    expect(await addEvent(outside, group.id, EVENT)).toBeNull()
    expect(await removeEvent(outside, event.id)).toBeNull()
    const template = await createGroup({ template: true })
    const ended = await createGroup({ creatorId: creator.id, ended: 'done' })
    const vacancy = await createGroup({ kind: 'vacancy' })
    for (const where of [template, ended, vacancy]) {
      expect(await addEvent(admin, where.id, EVENT)).toBeNull()
    }
    expect(await addEvent(creator, ended.id, EVENT)).toBeNull()
    expect(await prisma.event.findMany()).toMatchObject([{ id: event.id, title: 'Meeting' }])
  })

  it('adds an event once when its Save is sent twice', async () => {
    await addEvent(lead, group.id, EVENT)
    await addEvent(lead, group.id, EVENT)
    expect(await prisma.event.count()).toBe(1)
    await addEvent(lead, group.id, { ...EVENT, day: dayOf(7) })
    expect(await prisma.event.count()).toBe(2)
  })

  it('shows on the page whose day is today or ahead, the nearest first, then those without a day; on the card the next one’s day', async () => {
    await prisma.event.createMany({
      data: [
        { groupId: group.id, title: 'Weekly call', createdAt: secondsAgo(5) },
        { groupId: group.id, title: 'Last week', day: dateOfDay(dayOf(-7)) },
        { groupId: group.id, title: 'Next month', day: dateOfDay(dayOf(30)) },
        { groupId: group.id, title: 'Today', day: dateOfDay(dayOf(0)) },
        { groupId: group.id, title: 'Monthly call', createdAt: secondsAgo(1) },
        {
          groupId: project.id,
          title: 'Movie night',
          day: dateOfDay(dayOf(12)),
          time: '7 pm ET',
          location: 'Pack Library',
        },
      ],
    })
    const titles = (events: { title: string }[] | null | undefined) =>
      events?.map(({ title }) => title)
    for (const person of [stranger, inGroup, admin]) {
      expect(titles((await getTeam(person, group.slug))?.events)).toEqual([
        'Today',
        'Next month',
        'Weekly call',
        'Monthly call',
      ])
      const card = (await listTeams(person)).local.find(({ slug }) => slug === group.slug)
      expect(card?.nextEvent).toBe(dayOf(0))
      expect((await getProject(person, project.slug))?.events).toEqual([
        {
          id: expect.any(String),
          title: 'Movie night',
          day: dayOf(12),
          time: '7 pm ET',
          location: 'Pack Library',
          link: null,
        },
      ])
    }
    expect((await listProjects(inProject)).yours).toMatchObject([
      { slug: project.slug, nextEvent: dayOf(12) },
    ])
    // Manage has those the page shows; a team without events has no next one.
    expect(titles((await getManaged(lead, { id: group.id }))?.events)).toHaveLength(4)
    expect((await getTeam(inCircle, circle.slug))?.events).toEqual([])
    const card = (await listTeams(inCircle)).yours.find(({ slug }) => slug === circle.slug)
    expect(card?.nextEvent).toBeNull()
    // A project that has ended shows none.
    await prisma.group.update({ where: { id: project.id }, data: { ended: 'done' } })
    expect((await getProject(inProject, project.slug))?.events).toEqual([])
  })
})

describe('rule 72: a new event is emailed to its group’s other members (since 2026-12-11)', () => {
  const to = (emails: Awaited<ReturnType<typeof newEventEmails>>) =>
    emails!.to.map(({ email }) => email).sort()
  const add = async (person: Person, where: { id: string }, event: EventContent = EVENT) =>
    (await addEvent(person, where.id, event))!.added!

  it('goes to whoever else is a member and in the hub, but those who turned it off', async () => {
    const trial = await createPerson({ standing: 'trial' })
    await createMembership(trial.id, group.id, 'member')
    const off = await createPerson({ eventEmails: false })
    await createMembership(off.id, group.id, 'member')
    const applicant = await createPerson()
    await createMembership(applicant.id, group.id, 'pending')
    const outside = await createPerson({ standing: 'signed_up', emailVerified: true })
    await createMembership(outside.id, group.id, 'member')
    const added = await add(lead, group, { ...EVENT, day: dayOf(3) })
    const emails = await newEventEmails(lead, added)
    expect(emails).toMatchObject({
      event: {
        id: added,
        title: 'Weekly call',
        day: dayOf(3),
        time: 'Tuesdays, 8 pm ET',
        location: 'Online',
      },
      group: { kind: 'local_group', slug: group.slug },
    })
    // Not whoever added it, nor whoever turned it off, waits, is outside the hub or in no
    // group of its (the stranger, the admin).
    expect(to(emails)).toEqual([inGroup.email, trial.email].sort())
    // Of a project its members, and of a local circle the others in it.
    expect(to(await newEventEmails(creator, await add(creator, project)))).toEqual([
      inProject.email,
    ])
    const another = await createPerson()
    await createMembership(another.id, circle.id, 'member')
    expect(to(await newEventEmails(inCircle, await add(inCircle, circle)))).toEqual([another.email])
  })

  it('adds nothing to email for the same Save sent twice', async () => {
    expect(await addEvent(lead, group.id, EVENT)).toMatchObject({ added: expect.any(String) })
    expect(await addEvent(lead, group.id, EVENT)).toEqual({
      kind: 'local_group',
      slug: group.slug,
      added: null,
    })
  })

  it('is nobody’s to read who does not change the group’s events, and goes for no group that does not show', async () => {
    const added = await add(lead, group)
    for (const person of [inGroup, stranger, creator]) {
      expect(await newEventEmails(person, added)).toBeNull()
    }
    const outside = await createPerson({ standing: 'signed_up', isAdmin: true })
    expect(await newEventEmails(outside, added)).toBeNull()
    await prisma.group.update({ where: { id: group.id }, data: { hidden: true } })
    expect(await newEventEmails(lead, added)).toBeNull()
    // A project of a hidden team, which its members do not see.
    await prisma.group.update({ where: { id: project.id }, data: { teamId: group.id } })
    expect(await newEventEmails(creator, await add(creator, project))).toBeNull()
  })

  it('is each one’s to turn off and on, in the hub alone, and on the profile of whoever is in a group that shows', async () => {
    expect(eventEmailsOf(inGroup)).toBe(true)
    expect(await ownEventEmails(inGroup)).toBe(true)
    expect(await setEventEmails(inGroup, false)).toBe(true)
    const off = await prisma.user.findUniqueOrThrow({ where: { id: inGroup.id } })
    expect(eventEmailsOf(off)).toBe(false)
    expect(await ownEventEmails(off)).toBe(false)
    expect(await setEventEmails(off, true)).toBe(true)
    // Whoever is in no team and no project has no such row, nor whoever is only in one hidden.
    expect(await ownEventEmails(stranger)).toBeNull()
    await prisma.group.update({ where: { id: group.id }, data: { hidden: true } })
    expect(await ownEventEmails(inGroup)).toBeNull()
    const outside = await createPerson({ standing: 'signed_up', eventEmails: true })
    expect(eventEmailsOf(outside)).toBeNull()
    expect(await ownEventEmails(outside)).toBeNull()
    expect(await setEventEmails(outside, false)).toBe(false)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: outside.id } })).eventEmails).toBe(
      true,
    )
  })
})
