import { describe, expect, it } from 'vitest'
import { createGroup, createMembership, createPerson, given } from '@/test/factories'
import { deletePersonRow, personToDelete } from './deletion'
import { prisma } from './prisma'

describe('deleting a person', () => {
  it('names the groups a person leads, so that the command can refuse', async () => {
    const lead = await createPerson()
    await createGroup({ name: 'Town halls', leadId: lead.id })
    expect((await personToDelete(lead.email))?.leads).toEqual(['Town halls'])
    expect(await personToDelete('nobody@example.com')).toBeNull()
  })

  it('takes everything that hangs on the row along, and leaves a decision without its decider', async () => {
    const person = await createPerson()
    const decider = await createPerson()
    const group = await createGroup()
    const forEveryone = await prisma.task.create({
      data: {
        groupId: group.id,
        position: 2,
        title: 'S',
        everyone: true,
        steps: { create: { position: 1, title: 'Step' } },
      },
      select: { id: true, steps: { select: { id: true } } },
    })
    await createMembership(person.id, group.id, 'member')
    await prisma.taskProgress.create({ data: { userId: person.id, taskId: forEveryone.id } })
    await prisma.taskStepTick.create({
      data: { userId: person.id, stepId: forEveryone.steps[0].id },
    })
    await prisma.feedback.create({ data: { userId: person.id, text: 'Hi', page: '/' } })
    const task = await prisma.task.create({
      data: { groupId: group.id, position: 1, title: 'T', people: given(person.id) },
    })
    const other = await createMembership(decider.id, (await createGroup()).id, 'member')
    await prisma.membership.update({ where: { id: other.id }, data: { decidedById: person.id } })

    expect((await personToDelete(person.email))?.rows).toMatchObject({
      memberships: 1,
      tasksDone: 1,
      stepsTicked: 1,
      taskPlaces: 1,
      feedback: 1,
    })
    expect(await deletePersonRow(person.id)).toBe(true)
    expect(await prisma.user.count({ where: { id: person.id } })).toBe(0)
    expect(await prisma.membership.count({ where: { userId: person.id } })).toBe(0)
    expect(await prisma.taskProgress.count({ where: { userId: person.id } })).toBe(0)
    expect(await prisma.taskStepTick.count({ where: { userId: person.id } })).toBe(0)
    expect(await prisma.feedback.count({ where: { userId: person.id } })).toBe(0)
    expect(await prisma.taskPerson.count({ where: { taskId: task.id } })).toBe(0)
    expect(
      (await prisma.membership.findUnique({ where: { id: other.id } }))?.decidedById,
    ).toBeNull()
    expect(await deletePersonRow(person.id)).toBe(false)
  })
})
