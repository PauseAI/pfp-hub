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

export function EmailLayout({ preview, children }: { preview: string; children: ReactNode }) {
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
          <Text style={{ ...text, fontWeight: 700 }}>People for a Pause</Text>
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
 * An email's button. Two in a row stand side by side (P 10): the first then is `red`, the
 * main one, and the second blue.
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
