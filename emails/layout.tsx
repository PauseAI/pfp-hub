import { Body, Button, Container, Head, Html, Preview, Text } from '@react-email/components'
import type { ReactNode } from 'react'

// The frame and the pieces every email of the hub is built from. Mail clients ignore
// stylesheets, so the styles are inline.

const ink = '#0e1116'
const blue = '#173a8f'
const red = '#d7263d'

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
