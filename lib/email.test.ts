import { createElement, Fragment } from 'react'
import { describe, expect, it } from 'vitest'
import { ActionButton, EmailLayout, Paragraph } from '@/emails/layout'
import { outbox } from '@/test/outbox'
import { sendEmail } from './email'

describe('an email’s plain-text part', () => {
  it('has every button on a line of its own, also two in a row', async () => {
    const link = 'https://hub.test/sign-in/link?token=abc&next=%2Fjoin%2Fold-form%3Fthen%3Dprofile'

    await sendEmail({
      kind: 'test',
      to: 'jane@example.com',
      subject: 'Two buttons',
      body: EmailLayout({
        preview: 'Two buttons',
        children: createElement(
          Fragment,
          null,
          Paragraph({ children: 'Before.' }),
          ActionButton({ href: link, red: true, children: 'Open your profile' }),
          ActionButton({ href: 'https://luma.com/pfp', children: 'See our events' }),
          Paragraph({ children: 'After.' }),
          ActionButton({ href: 'https://hub.test/', children: 'Open the volunteer hub' }),
        ),
      }),
    })

    // No label runs into the address before it, where a mail program that makes links of plain
    // text would take its first word into the address.
    expect(outbox[0].text).toContain(
      `\n\nBefore.\n\nOpen your profile ${link}\nSee our events https://luma.com/pfp\n\n` +
        'After.\n\nOpen the volunteer hub https://hub.test/',
    )
    // In the HTML the two stand side by side as before, with nothing between them.
    expect(outbox[0].html).toContain('</a></span><span data-button=""><a ')
  })
})
