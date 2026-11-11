import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/data/prisma'
import { handleNewsletterWebhook, unsubscribedEmails } from './newsletter'

const secret = 'webhook-secret-for-tests'
const sign = (body: string) => createHmac('sha256', secret).update(body).digest('hex')

function webhook(body: string, signature: string | null = sign(body)) {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (signature !== null) headers.signature = signature
  return handleNewsletterWebhook(
    new Request('https://hub.test/api/newsletter/webhook', { method: 'POST', body, headers }),
  )
}

const unsubscribed = JSON.stringify({
  id: '1',
  email: 'Jane@Example.com',
  status: 'unsubscribed',
  event: 'subscriber.unsubscribed',
  account_id: 0,
})

describe("MailerLite's unsubscribe webhook", () => {
  beforeEach(async () => {
    process.env.MAILERLITE_WEBHOOK_SECRET = secret
    await prisma.user.create({ data: { email: 'jane@example.com', name: 'Jane' } })
  })
  afterEach(() => {
    delete process.env.MAILERLITE_WEBHOOK_SECRET
  })

  const flag = async () => (await prisma.user.findFirstOrThrow()).newsletterUnsubscribedAt

  it('sets the flag on the profile', async () => {
    const response = await webhook(unsubscribed)

    expect(response.status).toBe(200)
    expect(await flag()).not.toBeNull()
  })

  it.each([
    ['without a signature', null],
    ['with a wrong signature', sign('something else')],
    ['with a signature that is no hex', 'zz'],
  ])('refuses a request %s', async (_what, signature) => {
    const response = await webhook(unsubscribed, signature)

    expect(response.status).toBe(401)
    expect(await flag()).toBeNull()
  })

  it('stops reading a body that goes on beyond the limit, whatever length it names', async () => {
    let sent = 0
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1
        controller.enqueue(new Uint8Array(64 * 1024))
      },
    })
    const response = await handleNewsletterWebhook(
      new Request('https://hub.test/api/newsletter/webhook', {
        method: 'POST',
        body: endless,
        headers: { signature: sign('') },
        duplex: 'half',
      } as RequestInit),
    )

    expect(response.status).toBe(413)
    // 1 MB is 16 such chunks: a few more may have been asked for ahead, not the whole stream.
    expect(sent).toBeLessThan(32)
  })

  it('refuses everything while no secret is set', async () => {
    delete process.env.MAILERLITE_WEBHOOK_SECRET
    expect((await webhook(unsubscribed, sign(unsubscribed))).status).toBe(401)
  })

  it('answers 200 to an address the hub does not have and to other events', async () => {
    const stranger = unsubscribed.replace('Jane@Example.com', 'nobody@example.com')
    const other = unsubscribed.replace('subscriber.unsubscribed', 'subscriber.created')

    expect((await webhook(stranger)).status).toBe(200)
    expect((await webhook(other)).status).toBe(200)
    expect(await flag()).toBeNull()
  })

  it('reads a batch of events as well', () => {
    expect(
      unsubscribedEmails({
        events: [
          { type: 'subscriber.unsubscribed', subscriber: { email: 'a@example.com' } },
          { type: 'campaign.open', subscriber: { email: 'b@example.com' } },
        ],
        total: 2,
      }),
    ).toEqual(['a@example.com'])
  })
})
