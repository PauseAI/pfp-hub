import { describe, expect, it } from 'vitest'
import { outbox } from '@/test/outbox'
import { notifyApplicant, notifyReviewers, readApplication } from './applications'

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

const group = { id: 'g', kind: 'stream', name: 'Town halls', slug: 'town-halls' } as const
const decider = { email: 'dana@example.org', name: 'Dana Whitfield' }
const applicant = { id: 'jo', email: 'jo@example.com' }

describe('readApplication', () => {
  it('reads the text as plain lines, and for a stream wants the commitment ticked', () => {
    expect(
      readApplication('stream', form({ text: ' I can help \r\n\r\n\r\na lot ', commit: 'on' })),
    ).toBe('I can help\n\na lot')
    expect(readApplication('stream', form({ text: 'I can help' }))).toBeNull()
    expect(readApplication('local_group', form({ text: 'I live nearby' }))).toBe('I live nearby')
    expect(readApplication('vacancy', form({ text: '   ' }))).toBeNull()
    expect(readApplication('vacancy', form({ text: 'x'.repeat(5001) }))).toBeNull()
  })
})

describe('the emails', () => {
  it('tells each reviewer that an application came in, linking Manage, naming nobody', async () => {
    await notifyReviewers({ group, reviewers: ['dana@example.org', 'ben@example.org'] })

    expect(outbox.map(({ to }) => to)).toEqual(['dana@example.org', 'ben@example.org'])
    expect(outbox[0]).toMatchObject({ subject: 'New application: Town halls' })
    expect(outbox[0].text).toContain('https://hub.test/manage/town-halls#applications')
  })

  it('tells the accepted the way to their group', async () => {
    await notifyApplicant({ status: 'member', group, applicant, decider })

    expect(outbox).toMatchObject([{ to: 'jo@example.com', subject: 'You’re in: Town halls' }])
    expect(outbox[0].text).toContain('https://hub.test/s/town-halls')
    expect(outbox[0].replyTo).toBe('felix@pfpai.org')
  })

  it('tells the rejected that they can apply again', async () => {
    await notifyApplicant({ status: 'rejected', group, applicant, decider })

    expect(outbox).toMatchObject([
      { to: 'jo@example.com', subject: 'Your application to Town halls' },
    ])
    expect(outbox[0].text).toContain('apply again')
  })

  it('answers an accepted vacancy with a call, replies to the admin who accepted', async () => {
    const vacancy = { kind: 'vacancy', name: 'Media outreach', slug: 'media-outreach' } as const
    await notifyApplicant({ status: 'member', group: vacancy, applicant, decider })

    expect(outbox).toMatchObject([
      {
        to: 'jo@example.com',
        replyTo: 'dana@example.org',
        subject: 'Your application: Media outreach',
      },
    ])
    expect(outbox[0].text).toContain('set up a call')
    expect(outbox[0].text).toContain('Dana, People for a Pause')
  })

  it('keeps going when an email cannot be sent', async () => {
    const { setEmailTransport } = await import('./email')
    setEmailTransport({
      async send() {
        throw new Error('refused')
      },
    })
    try {
      await expect(
        notifyApplicant({ status: 'member', group, applicant, decider }),
      ).resolves.toBeUndefined()
    } finally {
      setEmailTransport({
        async send(email) {
          outbox.push(email)
        },
      })
    }
  })
})
