import { afterEach, describe, expect, it } from 'vitest'
import { deletionRecord, eraseTraces, tracesOf } from './deletion'
import { setNewsletterFetch } from './newsletter'

const person = { id: 'u1', discordUserId: null }

describe('what deleting a person reaches beyond the hub', () => {
  afterEach(() => {
    delete process.env.MAILERLITE_API_KEY
    setNewsletterFetch(undefined)
  })

  it('leaves out MailerLite where it is not set up, as on the local stack', async () => {
    setNewsletterFetch(() => Promise.reject(new Error('no request expected')))
    const traces = await tracesOf(person, 'jane@example.com', { newsletter: true })
    expect(traces).toEqual({ subscriber: null, roles: null, newsletter: true })
    await eraseTraces(person, traces)
    expect(deletionRecord('delete-person', 'u1', traces)).toMatch(
      /^\[delete-person\] \S+ deleted: hub user u1; not in MailerLite; no Discord roles$/,
    )
  })

  it('forgets the subscriber, and throws where MailerLite fails, before anything is deleted', async () => {
    process.env.MAILERLITE_API_KEY = 'key'
    const calls: string[] = []
    setNewsletterFetch(async (url, init) => {
      calls.push(`${init?.method ?? 'GET'} ${String(url)}`)
      return Response.json({ data: { id: 's1', status: 'active', groups: [] } })
    })
    const traces = await tracesOf(person, 'jane@example.com', { newsletter: true })
    expect(traces.subscriber).toMatchObject({ id: 's1' })
    await eraseTraces(person, traces)
    expect(calls).toEqual([
      'GET https://connect.mailerlite.com/api/subscribers/jane%40example.com',
      'POST https://connect.mailerlite.com/api/subscribers/s1/forget',
    ])

    setNewsletterFetch(async () => new Response(null, { status: 500 }))
    await expect(tracesOf(person, 'jane@example.com', { newsletter: true })).rejects.toThrow(
      'MailerLite answered 500',
    )
  })

  it('leaves the newsletter alone when a person deletes their own account (Spec 6)', async () => {
    process.env.MAILERLITE_API_KEY = 'key'
    setNewsletterFetch(() => Promise.reject(new Error('no request expected')))
    const traces = await tracesOf(person, 'jane@example.com', { newsletter: false })
    expect(traces).toEqual({ subscriber: null, roles: null, newsletter: false })
    await eraseTraces(person, traces)
    expect(deletionRecord('delete-account', 'u1', traces)).toMatch(
      /^\[delete-account\] \S+ deleted: hub user u1; MailerLite left as it is; no Discord roles$/,
    )
  })
})
