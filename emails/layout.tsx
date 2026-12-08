import { Body, Button, Container, Head, Html, Link, Preview, Text } from '@react-email/components'
import { Fragment, type ReactNode } from 'react'
import { partsOf } from '@/lib/messages'

// The frame and the pieces every email of the hub is built from. Mail clients ignore
// stylesheets, so the styles are inline.

const ink = '#0e1116'
const blue = '#173a8f'
const red = '#d7263d'
const muted = '#5b6370'

const text = { margin: '0 0 16px', fontSize: '16px', lineHeight: '24px', color: ink }

/**
 * `header`: the bold "People for a Pause" above it all. The email on being added to a team or a
 * project begins with its greeting instead (Simon's text of 2026-12-08); every other keeps it.
 */
export function EmailLayout({
  preview,
  header = true,
  children,
}: {
  preview: string
  header?: boolean
  children: ReactNode
}) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body
        style={{
          margin: 0,
          backgroundColor: '#ffffff',
          fontFamily: 'Helvetica, Arial, sans-serif',
        }}
      >
        <Container
          style={{ maxWidth: '520px', padding: '32px 24px', borderTop: `4px solid ${red}` }}
        >
          {header && <Text style={{ ...text, fontWeight: 700 }}>People for a Pause</Text>}
          {children}
        </Container>
      </Body>
    </Html>
  )
}

export function Paragraph({ children }: { children: ReactNode }) {
  return <Text style={text}>{children}</Text>
}

/**
 * An email that an admin wrote in the hub and sends from there (lib/admin-email.ts): their text
 * as plain paragraphs, its line breaks kept, a web address in it a link, as messaging finds one
 * (`partsOf`) and as it stands in the text, then what the hub adds (`children`). Its preview in
 * the inbox is the text's beginning, as a personal email's is.
 */
export function AdminEmail({ text, children }: { text: string; children: ReactNode }) {
  return (
    <EmailLayout preview={text.slice(0, 300).replace(/\s+/g, ' ')}>
      {text.split('\n\n').map((paragraph, index) => (
        <Paragraph key={index}>
          {paragraph.split('\n').map((line, at) => (
            <Fragment key={at}>
              {at > 0 && <br />}
              {partsOf(line, [], false).map((part, n) =>
                part.kind === 'link' ? (
                  <Link
                    key={n}
                    href={part.href}
                    style={{ color: blue, textDecoration: 'underline' }}
                  >
                    {part.href}
                  </Link>
                ) : (
                  <Fragment key={n}>{part.text}</Fragment>
                ),
              )}
            </Fragment>
          ))}
        </Paragraph>
      ))}
      {children}
    </EmailLayout>
  )
}

/**
 * How this file's pieces read in an email's plain-text part, beyond the renderer's own
 * conversion (lib/email.ts hands it over): a button is a line of its own, its label and then
 * its address. A link is inline there, so two buttons in a row ran the first one's address into
 * the second one's label ("…token=…See our events"), and a mail program that makes links of
 * plain text took the label's first word into the address.
 */
export const TEXT_SELECTORS = [
  {
    selector: '[data-button]',
    format: 'block',
    options: { leadingLineBreaks: 1, trailingLineBreaks: 1 },
  },
]

/**
 * An email's button. Two in a row stand side by side (P 10): the first then is `red`, the
 * main one, and the second blue. The `span` around it is what the plain-text part knows a
 * button by (`TEXT_SELECTORS`); it is inline, so the HTML looks as it did without it.
 */
export function ActionButton({
  href,
  red: main = false,
  children,
}: {
  href: string
  red?: boolean
  children: ReactNode
}) {
  return (
    <span data-button="">
      <Button
        href={href}
        style={{
          margin: '8px 12px 24px 0',
          padding: '12px 24px',
          backgroundColor: main ? red : blue,
          color: '#ffffff',
          fontSize: '16px',
          fontWeight: 700,
          textDecoration: 'none',
        }}
      >
        {children}
      </Button>
    </span>
  )
}

/**
 * The line at an email's foot: why it came, and the page that changes what we email its reader,
 * without signing in (`settings`, lib/email-links.ts): messaging's (M 19), and that of a local
 * group established near them (rule 64).
 */
export function Foot({ settings, children }: { settings: string; children: string }) {
  return (
    <Text
      style={{
        margin: '32px 0 0',
        paddingTop: '16px',
        borderTop: '1px solid #d6dae0',
        fontSize: '14px',
        lineHeight: '20px',
        color: muted,
      }}
    >
      {children}{' '}
      <Link href={settings} style={{ color: muted, textDecoration: 'underline' }}>
        Change what we email you
      </Link>
    </Text>
  )
}
